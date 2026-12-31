import type { Custom } from '@kete/shared'
import type { Geometry } from './format.ts'
import { type Part, partMesh } from './parts.ts'

/**
 * What an owner may change on a drawing, worked out from where on the vehicle a pixel
 * is, so it needs nothing new from the model files. A stock vehicle never runs any of it.
 *
 * Lengths are in millimetres on the vehicle: x to the nose, y up, z across.
 */

/** Only the words of a list itself: any other row may hold any word, `constructor` too. */
const pick = <T>(list: Record<string, T>, word: string | undefined): T | undefined =>
  word !== undefined && Object.hasOwn(list, word) ? list[word] : undefined

/** How far the body stands from where the factory put it, over wheels that stay down. */
const HEIGHTS: Record<string, number> = { low: -42, high: 62 }
const lift = (custom: Custom | null | undefined, kind: Geometry['kind']): number =>
  kind === 'cycle' ? 0 : (pick(HEIGHTS, custom?.stance) ?? 0)

type Mesh = Pick<Geometry, 'vertices' | 'indices'>
/** What is bolted on, by the word for it. A word for a car does nothing to a motorcycle. */
const PARTS: Record<string, readonly Part[]> = {
  lip: ['lip'],
  wing: ['wing'],
  bars: ['bars'],
  box: ['box'],
  topbox: ['topbox'],
  basket: ['basket'],
}
type Fitted = Mesh & { top: number; reach: number }
/** How far from the middle it goes. Marks it too, so the shader knows it from a mirror. */
function measured(mesh: Mesh & { top: number }): Fitted {
  const { vertices } = mesh
  const at = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength)
  let reach = 0
  for (let i = 0; i < vertices.byteLength; i += 16) {
    reach = Math.max(reach, Math.abs(at.getInt16(i, true)) / 10)
    at.setUint16(i + 10, 0xffff, true)
  }
  return { ...mesh, reach }
}
const kept = new WeakMap<Geometry, Map<Part, Fitted | null>>()
/** One part for one vehicle. Finding its place takes a few milliseconds, so it is found once. */
function part(model: Geometry, name: Part) {
  let known = kept.get(model)
  if (!known) {
    known = new Map()
    kept.set(model, known)
  }
  let made = known.get(name)
  if (made === undefined) {
    const mesh = partMesh(model, name)
    made = mesh && measured(mesh)
    known.set(name, made)
  }
  return made
}
/** Whether there is a good place for it on this vehicle. */
export const fits = (model: Geometry, word: string): boolean =>
  (pick(PARTS, word) ?? []).every((name) => part(model, name) !== null)

/** Vertices are counted in 16 bits. */
const MOST = 65_535
function worn(model: Geometry, custom: Custom | null | undefined): Fitted[] {
  let count = model.vertices.length / 16
  return [custom?.spoiler, custom?.carrier].flatMap((word) =>
    (pick(PARTS, word) ?? []).flatMap((name) => {
      const made = part(model, name)
      if (!made || count + made.vertices.length / 16 > MOST) return []
      count += made.vertices.length / 16
      return [made]
    }),
  )
}

/** How the body stands, and how tall and long that makes it, parts and all. */
export function stance(model: Geometry, custom: Custom | null | undefined) {
  const drop = lift(custom, model.kind)
  let { height, length } = model
  for (const made of worn(model, custom)) {
    height = Math.max(height, made.top)
    // It is drawn about its middle, so what hangs over one end needs the room at both.
    length = Math.max(length, 2 * made.reach)
  }
  return { drop, height: height + Math.max(0, drop), length }
}

/**
 * The vehicle with its parts on. The wheels of a car come last, from `body` on, for the
 * shader of their own.
 */
export function dressed(
  model: Geometry,
  custom: Custom | null | undefined,
): Mesh & { body: number } {
  // As it came, for one put back as the factory made it.
  if (!custom) return { ...model, body: model.indices.length }
  const all: Mesh[] = [model, ...worn(model, custom)]
  const vertices = new Uint8Array(all.reduce((sum, m) => sum + m.vertices.length, 0))
  const indices = new Uint16Array(all.reduce((sum, m) => sum + m.indices.length, 0))
  let v = 0
  let front = 0
  let back = indices.length
  for (const mesh of all) {
    vertices.set(mesh.vertices, v)
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const wheel = mesh.vertices[(mesh.indices[i] as number) * 16 + 9] === 1
      if (wheel) back -= 3
      const to = wheel ? back : front
      for (let n = 0; n < 3; n += 1) indices[to + n] = (mesh.indices[i + n] as number) + v / 16
      if (!wheel) front += 3
    }
    v += mesh.vertices.length
  }
  return { vertices, indices, body: front }
}

/** How much of each: metallic, pearl, matte. */
const FINISH: Record<string, readonly [number, number, number]> = {
  metallic: [1, 0, 0],
  pearl: [0, 1, 0],
  matte: [0, 0, 1],
}
type Four = [number, number, number, number]
const NONE: Four = [0, 0, 0, 0]

/**
 * A stripe is up to three bands of one measure: how far from the middle, how far across,
 * how high, or how far along a leaning line. Every measure is a share of the height or the
 * width, so it falls in the same place on every vehicle.
 */
interface Stripe {
  /** Which measure: from the middle, across, up, along. */
  by: Four
  /** Where the bands start and end. One that ends before it starts is not there. */
  bands: readonly [number, number, number, number, number, number]
  /** Only on the sides. */
  flank?: true
  /** Only between the wheels. */
  between?: true
  /** Not over this height. */
  top?: number
}
const STRIPE: Record<string, Stripe> = {
  twin: { by: [1, 0, 0, 0], bands: [0.035, 0.15, 1, 0, 1, 0] },
  offset: { by: [0, 1, 0, 0], bands: [0.055, 0.235, 0.262, 0.282, 1, 0] },
  side: { by: [0, 0, 1, 0], bands: [0.3, 0.365, 0.383, 0.395, 1, 0], flank: true, between: true },
  slash: { by: [0, 0, 0, 1], bands: [0, 0.13, 0.17, 0.25, 0.29, 0.33], flank: true, top: 0.7 },
  lower: { by: [0, 0, 1, 0], bands: [-1, 0.385, 1, 0, 1, 0] },
}

/**
 * A wheel is spokes or a plate with holes. Lengths are shares of the rim, and the second
 * of a pair is what is added on the way out to its edge.
 */
interface Wheel {
  /** How many spokes or holes there are round it. */
  count: number
  /** Half the width of a spoke. */
  wide?: readonly [number, number]
  /** How far each spoke is split from its own middle. */
  split?: readonly [number, number]
  /** How far a spoke turns on its way out. Two that differ cross each other. */
  twist?: readonly [number, number]
  /** Where the holes of a plate are, half their size, and how round. */
  hole?: Four
  /** Where a polished lip starts, for one with its spokes set deep. */
  lip?: number
  /** Two pressed rings. */
  rings?: readonly [number, number]
}
const WHEEL: Record<string, Wheel> = {
  five: { count: 5, wide: [0.125, 0.03] },
  split: { count: 5, wide: [0.047, 0], split: [0.035, 0.135] },
  multi: { count: 10, wide: [0.03, 0.022] },
  mesh: { count: 9, wide: [0.034, 0], twist: [0.62, -0.62] },
  dish: { count: 6, wide: [0.1, 0.025], lip: 0.77 },
  turbine: { count: 12, wide: [0.012, 0.073], twist: [0.72, 0.72] },
  aero: { count: 5, hole: [0.72, 0.17, 0.018, 0.03], rings: [0.41, 0.905] },
  steel: { count: 10, hole: [0.64, 0, 0, 0.078], rings: [0.455, 0.845] },
}
/** The film's colour, and how much of the glass it covers. */
const TINT: Record<string, readonly [number, number, number, number]> = {
  dark: [0.045, 0.048, 0.055, 0.92],
  blue: [0.09, 0.25, 0.52, 0.88],
  purple: [0.28, 0.16, 0.46, 0.88],
  bronze: [0.42, 0.27, 0.13, 0.88],
  silver: [0.56, 0.6, 0.65, 0.88],
}

/** A colour, or none for a value no phone of this version writes. */
const colour = (hex: string | undefined, last = 1): Four => {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return NONE
  const n = Number.parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, last]
}
/** Polished alloy, for a new wheel nobody chose a colour for. */
const ALLOY = '#C9CED6'

/** The shader's settings for these choices. A word it does not know changes nothing. */
export function settings(
  custom: Custom,
  model: Omit<Geometry, 'vertices' | 'indices' | 'plates'>,
  /** Millimetres to a pixel. */
  pixel = 4,
) {
  const bike = model.kind === 'cycle'
  const wheel = bike ? undefined : pick(WHEEL, custom.wheel)
  const stripe = bike ? undefined : pick(STRIPE, custom.stripe)
  const tint = bike ? undefined : pick(TINT, custom.tint)
  const [rear, front] = model.wheels
  const along = stripe?.between
    ? [
        (rear?.x ?? 0) + 1.3 * (rear?.radius ?? 0) - model.height * 0.1,
        (front?.x ?? 0) - 1.3 * (front?.radius ?? 0) - model.height * 0.25,
      ]
    : [-99_999, 99_999]
  const [a0 = 1, a1 = 0, b0 = 1, b1 = 0, c0 = 1, c1 = 0] = stripe?.bands ?? []
  // One that leans is measured from in front of the rear wheel.
  const from = stripe?.by[3] ? ((rear?.x ?? 0) + 1.3 * (rear?.radius ?? 0)) / model.height : 0
  const across = stripe?.by[0] || stripe?.by[1] ? model.width : model.height
  const { count = 5, wide = [0, 0], split = [0, 0], twist = [0, 0] } = wheel ?? {}
  return {
    roofing: bike ? NONE : colour(custom.roof),
    striping: stripe ? colour(custom.stripe_paint ?? '#F4F4F2') : NONE,
    stripeBy: stripe?.by ?? NONE,
    stripeFrom: [a0, b0, c0, 0] as Four,
    stripeTo: [a1, b1, c1, stripe?.top ?? 9] as Four,
    // Where it runs from and to, whether only on the sides, and where it is measured from.
    stripeRun: [...along, stripe?.flank ? 1 : 0, from] as Four,
    // How fast an edge goes from none to all, to be a pixel and a half wide.
    crisp: [(0.67 * model.height) / pixel, (0.67 * across) / pixel, 0, 0] as Four,
    rims: colour(custom.rim ?? (wheel ? ALLOY : undefined)),
    brakes: bike ? NONE : colour(custom.brake),
    glass: tint ? ([...tint] as Four) : NONE,
    finish: [...(pick(FINISH, custom.finish) ?? [0, 0, 0]), 0] as Four,
    spokes: [count, ...wide, wheel?.lip ?? 2] as Four,
    spread: [...split, ...twist] as Four,
    holes: wheel?.hole ?? NONE,
    // A motorcycle's wheels are narrow, and what is further out is in front of them.
    style: [
      wheel ? 1 : 0,
      wheel?.hole ? 1 : 0,
      bike ? (rear?.width ?? 0) : 0,
      bike ? (front?.width ?? 0) : 0,
    ] as Four,
    rings: [...(wheel?.rings ?? [9, 9]), 0, 0] as Four,
  }
}
export type Settings = ReturnType<typeof settings>

export const VERTEX = {
  head: 'varying vec3 own;',
  main: 'own=normal;',
}

/**
 * Everything is drawn from distances with an edge one pixel soft: the phone's snapshots have
 * no other smoothing.
 *
 * No design has a branch of its own. They are numbers to the same few lines, because a
 * phone puts a shader together when it is first used, and one full of branches holds the
 * screen still for seconds.
 */
const EDGES = `
varying vec3 own;
uniform float pixel;
float within(float d,float soft){return clamp(.5-d*.5/soft,0.,1.);}
float band(float v,float a,float b,float soft){return within(max(a-v,v-b),soft);}`

/**
 * The wheels of a car have a shader to themselves. Together with the body's it is more
 * than some graphics drivers can put together quickly.
 */
const WHEELS = `
precision highp float;
varying vec3 n,p;
varying vec2 st;
uniform sampler2D atlas;
uniform vec4 axles,rims,brakes,style,spokes,spread,holes,rings;
${EDGES}
vec3 around(float k,float turn,float count){
 float step=6.2831853/count;
 float t=mod(turn+step*.5,step)-step*.5;
 return vec3(k*sin(t),k*cos(t),t);
}
vec3 wheelOf(vec3 was,vec2 at,float soft){
 float d=length(at);
 float turn=atan(at.x,at.y+.00001);
 float light=max(was.r,max(was.g,was.b));
 float up=at.y/max(d,.001);
 float fresh=style.x;
 // A new wheel is a little larger than the one it came with.
 float k=d/.765;
 float s=soft/.765;
 float apart=spread.x+spread.y*k;
 float wide=spokes.y+spokes.z*k;
 float bars=min(
   abs(abs(around(k,turn+spread.z*k,spokes.x).x)-apart),
   abs(abs(around(k,turn+spread.w*k,spokes.x).x)-apart))-wide;
 vec2 hole=abs(around(k,turn,spokes.x).xy-vec2(0.,holes.x))-holes.yz;
 float plate=holes.w-length(max(hole,0.));
 float lip=spokes.w;
 // Below zero is metal: spokes, or a plate, then the hub, and the lip every rim has.
 float shape=min(max(mix(bars,plate,style.y),k-lip+.01),k-.29);
 shape=min(shape,min(.925-k,abs(k-lip+.035)-.035));
 float polish=within(lip-k,s);
 float cover=max(within(shape,s),polish);
 float edge=clamp(-shape/.03,0.,1.);
 float sky=.5+.5*up;
 vec3 face=rims.rgb*(.70+.34*sky)*mix(.80,1.04,k)*mix(.5,1.,edge)+vec3(.13,.135,.145)*edge*sky*k;
 face*=1.-.3*(band(k,rings.x-.013,rings.x+.013,s)+band(k,rings.y-.013,rings.y+.013,s));
 face=mix(face,vec3(.80,.82,.85)*(.62+.5*abs(up*.83+.56*at.x/max(d,.001))),polish);
 // Behind them: the dark barrel, the disc and what grips it.
 float grip=within(abs(turn-1.15)-.46,s*2.);
 vec3 back=mix(vec3(.055,.058,.065),vec3(.33,.34,.36)*(.8+.25*up),band(k,.30,.66,s));
 back=mix(back,mix(vec3(.17,.175,.19),brakes.rgb*(.85+.2*at.y),brakes.a),grip*band(k,.43,.73,s));
 vec3 made=mix(back,face,cover);
 made=mix(made,vec3(.07),within(length(around(k,turn,5.).xy-vec2(0.,.205))-.026,s)*.85);
 made=mix(made,rims.rgb*(.62+.4*clamp(.5+3.*at.y,0.,1.)),within(k-.125,s));
 made*=1.-.45*band(k,.122,.138,s);
 made=mix(made,was,smoothstep(1.-s,1.+s,k));
 // The one it came with, in another colour. Its metal is what is lighter than the gaps,
 // but for the disc, which keeps its steel.
 float bare=smoothstep(.17,.27,light)*within(d-.76,soft)
   *(1.-band(d,.31,.43,soft)*(1.-smoothstep(.02,.05,distance(was,vec3(.29,.31,.33)))));
 vec3 kept=mix(was,rims.rgb*(.62+.52*smoothstep(.2,.85,light))+vec3(.055)+.05*light,bare*rims.a);
 kept=mix(kept,brakes.rgb*.85,brakes.a*band(d,.32,.55,soft)*grip*(1.-smoothstep(.2,.32,light)));
 return mix(kept,made,fresh);
}
void main(){
 vec3 was=texture2D(atlas,vec2(st.x,clamp(st.y,.002,.998)/3.)).rgb;
 float rear=step(p.x,0.);
 vec2 hub=mix(vec2(axles.z,abs(axles.w)),axles.xy,rear);
 vec2 at=vec2((p.x-hub.x)*sign(p.z),p.y-hub.y)/hub.y;
 vec3 c=mix(was,wheelOf(was,at,pixel/hub.y*.75),step(.0001,own.z*p.z)*step(length(at),.93));
 gl_FragColor=vec4(c*(.62+.38*abs(normalize(n).z)),1.);
}`

const HEAD = `${EDGES}
uniform vec4 roofing,striping,stripeBy,stripeFrom,stripeTo,stripeRun,crisp,rims,glass,finish,style;`

/** A motorcycle's: the rim and the outer half of the spokes. The disc inside is steel. */
const RIMS = `
 {
   float rear=step(p.x,0.);
   vec3 hub=mix(vec3(axles.z,abs(axles.w),style.w),vec3(axles.xy,style.z),rear);
   vec2 at=vec2((p.x-hub.x)*sign(p.z),p.y-hub.y)/hub.y;
   float soft=pixel/hub.y*.75;
   float d=length(at);
   float narrow=step(abs(p.z),hub.z*.37)*step(2.5,kind)*step(kind,3.5)*step(axles.w,0.);
   float light=max(tex.r,max(tex.g,tex.b));
   tex.rgb=mix(tex.rgb,rims.rgb*(.55+1.1*min(light,.5)),
     narrow*rims.a*step(.9,tex.a)*band(d,.60,.80,soft));
 }`

const BOLTED = `
 {
   // Satin black plastic, so the shape of a box or a wing shows.
   float bolted=step(3.5,kind)*step(.9,st.x)*step(.9,tex.a);
   tex.rgb=mix(tex.rgb,vec3(.105,.11,.125)+vec3(.13,.137,.15)*smoothstep(-.2,1.,own.y)
     +vec3(.10)*exp(-25.*(own.y-.35)*(own.y-.35)),bolted);
 }`

const GLASS = `
 {
   // The film's edge is by how light the glass is: the picture keeps lightness finer than colour.
   float film=smoothstep(.105,.15,tex.g)*(1.-smoothstep(.255,.31,tex.g))*smoothstep(.9,1.,tex.a)
     *smoothstep(.56,.575,p.y/size.y)*glass.a*step(kind,.5);
   if(film>0.){
     // Black plastic is as dark, and has less blue in it than glass.
     float z=p.z/size.z;
     float end=step(.5,smoothstep(.28,.74,weights.x)*smoothstep(.01,.13,abs(camera.y)+abs(camera.w)));
     vec2 uv=mix(vec2(st.x,clamp(st.y,.002,.998)/3.),
       vec2(p.x>0.?.25-z*.5:.75+z*.5,(1.+clamp(1.-p.y/size.y,.003,.997))/3.),end);
     uv=mix(uv,vec2(st.x,(2.5+z)/3.),step(.48,weights.y));
     vec4 c=texture2D(atlas,uv+vec2(.0035,.003))+texture2D(atlas,uv-vec2(.0035,.003))
       +texture2D(atlas,uv+vec2(.0035,-.003))+texture2D(atlas,uv+vec2(-.0035,.003))+texture2D(atlas,uv);
     film*=smoothstep(.0215,.0275,(c.b-c.r)*.2);
   }
   tex.rgb=mix(tex.rgb,glass.rgb*(.55+2.4*tex.g),film);
 }`

const PAINT = `
 {
   vec3 share=p/size.xyz;
   float solid=step(3.5,kind);
   float body=step(kind,.5)+solid;
   // One level cut all the way round, over the lid of any boot. The mirrors go with it.
   float top=mix(clamp((share.y-.885)*crisp.x+.5,0.,1.),step(.43,abs(share.z))*step(.45,share.y)*step(st.x,.9),solid);
   float measure=dot(stripeBy,vec4(abs(share.z),share.zy,(p.x-p.y*.62)/size.y))-stripeRun.w;
   // How far inside each of the three bands, and the deepest of them.
   vec3 inside=min(measure-stripeFrom.xyz,stripeTo.xyz-measure);
   float line=clamp(max(inside.x,max(inside.y,inside.z))*crisp.y+.5,0.,1.);
   float lean=p.x-p.y*.55;
   line*=mix(1.,clamp(abs(own.z)*10.-3.5,0.,1.),stripeRun.z)*step(share.y,stripeTo.w)
     *step(stripeRun.x,lean)*step(lean,stripeRun.y);
   hue=mix(mix(hue,roofing.rgb,top*roofing.a*body),striping.rgb,line*striping.a*body);
 }`

const COAT = `
 {
   vec3 flat_=mix(base,vec3(dot(base,vec3(.3,.59,.11))),.10)*mix(tone,1.,.35)*(.72+.20*sky+.03*N.x)
     +vec3(.035)*(1.+sky);
   vec3 deep=base*tone*(.50+.54*sky+.08*N.x)
     +mix(vec3(1.),base,.35)*(gloss*1.2+.02+.09*sky+.27*strip+.16*rim+max(tone-1.,0.)*.9);
   vec3 turned=(mix(base,base.gbr,.55)+vec3(.10))*tone*(.86+.16*sky);
   vec3 pearl=mix(coat,turned,clamp(.12+.55*smoothstep(.0,.9,N.y)+.5*rim,0.,.62))
     +vec3(.9,.95,1.)*.07*strip;
   coat=coat*(1.-finish.x-finish.y-finish.z)+deep*finish.x+pearl*finish.y+flat_*finish.z;
 }`

export const FRAGMENT = {
  head: HEAD,
  bolted: BOLTED,
  rims: RIMS,
  glass: GLASS,
  paint: PAINT,
  coat: COAT,
  wheels: WHEELS,
}
