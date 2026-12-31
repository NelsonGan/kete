import type { Custom } from '@kete/shared'
import type { Geometry } from './format.ts'
import { type Part, partMesh } from './parts.ts'

/**
 * What an owner may change on a drawing, worked out from where on the vehicle a pixel
 * is, so it needs nothing new from the model files. A stock vehicle never runs any of it.
 *
 * Lengths are in millimetres on the vehicle: x to the nose, y up, z across.
 */

/** How far the body stands from where the factory put it, over wheels that stay down. */
const HEIGHTS: Record<string, number> = { low: -42, high: 62 }
const lift = (custom: Custom | null | undefined, kind: Geometry['kind']): number =>
  kind === 'cycle' ? 0 : (HEIGHTS[custom?.stance ?? ''] ?? 0)

type Mesh = Pick<Geometry, 'vertices' | 'indices'>
/** What is bolted on, by the word for it. A word for a car does nothing to a motorcycle. */
const PARTS: Record<string, readonly Part[]> = {
  lip: ['lip'],
  wing: ['wing'],
  bars: ['bars'],
  box: ['bars', 'box'],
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
  (PARTS[word] ?? []).every((name) => part(model, name) !== null)

const worn = (model: Geometry, custom: Custom | null | undefined) =>
  [custom?.spoiler, custom?.carrier].flatMap((word) =>
    word && Object.hasOwn(PARTS, word) && fits(model, word) ? (PARTS[word] ?? []) : [],
  )

/** How the body stands, and how tall and long that makes it, parts and all. */
export function stance(model: Geometry, custom: Custom | null | undefined) {
  const drop = lift(custom, model.kind)
  let { height, length } = model
  for (const name of worn(model, custom)) {
    const made = part(model, name)
    if (!made) continue
    height = Math.max(height, made.top)
    // It is drawn about its middle, so what hangs over one end needs the room at both.
    length = Math.max(length, 2 * made.reach)
  }
  return { drop, height: height + Math.max(0, drop), length }
}

/** The vehicle with its parts on, or as it is when it has none. */
export function dressed(model: Geometry, custom: Custom | null | undefined): Mesh {
  const parts = worn(model, custom).flatMap((name) => part(model, name) ?? [])
  if (!parts.length) return model
  const all: Mesh[] = [model, ...parts]
  const vertices = new Uint8Array(all.reduce((sum, m) => sum + m.vertices.length, 0))
  const indices = new Uint16Array(all.reduce((sum, m) => sum + m.indices.length, 0))
  let v = 0
  let i = 0
  for (const mesh of all) {
    vertices.set(mesh.vertices, v)
    for (let n = 0; n < mesh.indices.length; n += 1)
      indices[i + n] = (mesh.indices[n] as number) + v / 16
    v += mesh.vertices.length
    i += mesh.indices.length
  }
  return { vertices, indices }
}

const FINISH: Record<string, number> = { metallic: 1, pearl: 2, matte: 3 }
const STRIPE: Record<string, number> = { twin: 1, offset: 2, side: 3, slash: 4, lower: 5 }
const WHEEL: Record<string, number> = {
  five: 1,
  split: 2,
  multi: 3,
  mesh: 4,
  dish: 5,
  turbine: 6,
  aero: 7,
  steel: 8,
}
/** The film's colour, and how much of the glass it covers. */
const TINT: Record<string, readonly [number, number, number, number]> = {
  dark: [0.045, 0.048, 0.055, 0.92],
  blue: [0.09, 0.25, 0.52, 0.88],
  purple: [0.28, 0.16, 0.46, 0.88],
  bronze: [0.42, 0.27, 0.13, 0.88],
  silver: [0.56, 0.6, 0.65, 0.88],
}

type Four = [number, number, number, number]
const NONE: Four = [0, 0, 0, 0]
/** A colour, or none for a value no phone of this version writes. */
const colour = (hex: string | undefined, last = 1): Four => {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return NONE
  const n = Number.parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, last]
}
/** Polished alloy, for a new wheel nobody chose a colour for. */
const ALLOY = '#C9CED6'

/** The shader's settings for these choices. A word it does not know changes nothing. */
export function settings(custom: Custom, model: Pick<Geometry, 'kind' | 'wheels'>) {
  const bike = model.kind === 'cycle'
  const wheel = bike ? 0 : (WHEEL[custom.wheel ?? ''] ?? 0)
  const stripe = bike ? 0 : (STRIPE[custom.stripe ?? ''] ?? 0)
  const tint = bike ? undefined : TINT[custom.tint ?? '']
  return {
    roofing: bike ? NONE : colour(custom.roof),
    striping: stripe ? colour(custom.stripe_paint ?? '#F4F4F2', stripe) : NONE,
    rims: colour(custom.rim ?? (wheel ? ALLOY : undefined)),
    brakes: colour(custom.brake),
    glass: tint ? ([...tint] as Four) : NONE,
    // A motorcycle's wheels are narrow, and what is further out is in front of them.
    style: [
      wheel,
      FINISH[custom.finish ?? ''] ?? 0,
      bike ? (model.wheels[0]?.width ?? 0) : 0,
      bike ? (model.wheels[1]?.width ?? 0) : 0,
    ] as Four,
  }
}
export type Settings = ReturnType<typeof settings>

export const VERTEX = {
  head: 'varying vec3 own;',
  main: 'own=normal;',
}

/** Everything is drawn from distances with an edge one pixel soft: the phone's snapshots have no other smoothing. */
const HEAD = `
varying vec3 own;
uniform float pixel;
uniform vec4 roofing,striping,rims,brakes,glass,style;
float within(float d,float soft){return 1.-smoothstep(-soft,soft,d);}
float band(float v,float a,float b,float soft){return within(max(a-v,v-b),soft);}
// How much more blue than red there is round a place in the picture.
float cool(vec2 uv){
 vec2 d=vec2(.0035,.003);
 vec4 c=texture2D(atlas,uv+d)+texture2D(atlas,uv-d)
   +texture2D(atlas,uv+vec2(d.x,-d.y))+texture2D(atlas,uv+vec2(-d.x,d.y))+texture2D(atlas,uv);
 return (c.b-c.r)*.2;
}
// How far across a spoke this is, for so many of them round the wheel.
float spoke(float k,float turn,float count){
 float step=6.2831853/count;
 return k*sin(mod(turn+step*.5,step)-step*.5);
}
vec3 metal(vec2 q,float k,float edge){
 float sky=.5+.5*q.y/max(k,.001);
 vec3 c=rims.rgb*(.70+.34*sky)*mix(.80,1.04,k);
 return c*mix(.5,1.,edge)+vec3(.13,.135,.145)*edge*sky*k;
}
// A wheel of our own: k goes from 0 at the hub to 1 at the edge of the rim.
vec3 alloy(vec2 at,vec3 tyre,float soft){
 float R=.765;
 vec2 q=at/R;
 float k=length(q);
 float s=soft/R;
 float turn=atan(q.x,q.y);
 float w=style.x;
 // Below zero is metal.
 float d=k-.29;
 float polish=0.;
 if(w<1.5) d=min(d,abs(spoke(k,turn,5.))-mix(.125,.155,k));
 else if(w<2.5) d=min(d,abs(abs(spoke(k,turn,5.))-(.035+.135*k))-.047);
 else if(w<3.5) d=min(d,abs(spoke(k,turn,10.))-mix(.030,.052,k));
 else if(w<4.5) d=min(d,min(abs(spoke(k,turn+.62*k,9.)),abs(spoke(k,turn-.62*k,9.)))-.034);
 else if(w<5.5){
   d=max(min(d,abs(spoke(k,turn,6.))-mix(.10,.125,k)),k-.76);
   d=min(d,abs(k-.735)-.035);
   polish=within(.77-k,s);
 }
 else if(w<6.5) d=min(d,abs(spoke(k,turn+.75*k*k,12.))-mix(.012,.085,k));
 else if(w<7.5){
   vec2 slot=abs(vec2(spoke(k,turn,5.),k-.74))-vec2(.20,.045);
   d=.03-(length(max(slot,0.))+min(max(slot.x,slot.y),0.));
 } else {
   float step=6.2831853/10.;
   float t=mod(turn+step*.5,step)-step*.5;
   d=.078-length(k*vec2(sin(t),cos(t))-vec2(0.,.64));
 }
 // The lip every rim has.
 d=min(d,.925-k);
 float cover=within(d,s);
 float edge=clamp(-d/.03,0.,1.);
 // Behind the spokes: the dark barrel, the disc and what grips it.
 vec3 back=vec3(.055,.058,.065);
 float disc=band(k,.30,.66,s);
 back=mix(back,vec3(.33,.34,.36)*(.8+.25*q.y/max(k,.001)),disc);
 float grip=band(k,.43,.73,s)*within(abs(turn-1.15)-.46,s*2.);
 back=mix(back,brakes.a>.5?brakes.rgb*(.85+.2*q.y):vec3(.17,.175,.19),grip);
 vec3 face=metal(q,k,edge);
 if(w>6.5&&w<7.5) face*=1.-.18*band(k,.40,.42,s)-.18*band(k,.90,.915,s);
 if(w>7.5) face*=1.-.30*band(k,.44,.47,s)-.35*band(k,.83,.86,s);
 vec3 lip=vec3(.80,.82,.85)*(.62+.5*abs(sin(turn*1.+.6)))*(1.-.35*band(k,.77,.80,s));
 if(polish>0.){face=mix(face,lip,polish);cover=max(cover,polish);}
 vec3 c=mix(back,face,cover);
 // Nuts, and a plain cap.
 float five=6.2831853/5.;
 float t=mod(turn+five*.5,five)-five*.5;
 c=mix(c,vec3(.07),within(length(k*vec2(sin(t),cos(t))-vec2(0.,.205))-.026,s)*.85);
 c=mix(c,rims.rgb*(.62+.4*(.5+.5*q.y/.13)),within(k-.125,s));
 c*=1.-.45*band(k,.122,.138,s);
 return mix(c,tyre,smoothstep(1.-s,1.+s,k));
}
// The wheel it came with, in another colour: its metal is what is lighter than the gaps.
vec3 repaint(vec3 was,vec2 at,float inner,float outer,float soft){
 float d=length(at);
 float light=max(was.r,max(was.g,was.b));
 float zone=band(d,inner,outer,soft);
 float face=smoothstep(.17,.27,light)*zone;
 // The disc behind keeps its steel.
 face*=1.-band(d,.31,.43,soft)*(1.-smoothstep(.02,.05,distance(was,vec3(.29,.31,.33))));
 vec3 c=mix(was,rims.rgb*(.62+.52*smoothstep(.2,.85,light))+vec3(.055)+.05*light,face*rims.a);
 if(brakes.a>.5&&inner<.1){
   float turn=atan(at.x,at.y);
   float grip=band(d,.32,.55,soft)*within(abs(turn-1.15)-.46,soft*2.)*(1.-smoothstep(.2,.32,light));
   c=mix(c,brakes.rgb*.85,grip);
 }
 return c;
}`

const WHEELS = `
 {
   vec3 hub=p.x<0.?vec3(axles.xy,style.z):vec3(axles.z,abs(axles.w),style.w);
   vec2 at=vec2((p.x-hub.x)*sign(p.z),p.y-hub.y)/hub.y;
   float soft=pixel/hub.y*.75;
   float d=length(at);
   if(kind>.5&&kind<1.5&&own.z*p.z>0.&&d<.93){
     if(style.x>.5) tex.rgb=alloy(at,tex.rgb,soft);
     else if(rims.a+brakes.a>.5) tex.rgb=repaint(tex.rgb,at,.0,.76,soft);
   } else if(axles.w<0.&&kind>2.5&&kind<3.5&&rims.a>.5&&d<.84&&abs(p.z)<hub.z*.37&&tex.a>.9){
     float light=max(tex.r,max(tex.g,tex.b));
     // The rim and the outer half of the spokes. The disc inside keeps its steel.
     tex.rgb=mix(tex.rgb,rims.rgb*(.55+1.1*min(light,.5)),band(d,.60,.80,soft));
   }
 }`

const GLASS = `
 // Satin black plastic, so the shape of a box or a wing shows.
 if(kind>3.5&&st.x>.9&&tex.a>.9) tex.rgb=vec3(.105,.11,.125)+vec3(.13,.137,.15)*smoothstep(-.2,1.,own.y)
   +vec3(.10)*exp(-pow((own.y-.35)*5.,2.)); if(glass.a>0.&&kind<.5){
   // Its edge is by how light it is: the picture keeps lightness finer than colour.
   float film=smoothstep(.105,.15,tex.g)*(1.-smoothstep(.255,.31,tex.g))*smoothstep(.9,1.,tex.a)
     *smoothstep(.56,.575,p.y/size.y)*glass.a;
   if(film>0.){
     // Black plastic is as dark, and has less blue in it than glass.
     float z=p.z/size.z;
     float v=clamp(1.-p.y/size.y,.003,.997);
     float end=smoothstep(.28,.74,weights.x)*smoothstep(.01,.13,abs(camera.y)+abs(camera.w));
     float blue=mix(cool(vec2(st.x,clamp(st.y,.002,.998)/3.)),
       cool(vec2(p.x>0.?.25-z*.5:.75+z*.5,(1.+v)/3.)),end);
     blue=mix(blue,cool(vec2(st.x,(2.5+z)/3.)),smoothstep(.4,.56,weights.y));
     film*=smoothstep(.0215,.0275,blue);
   }
   tex.rgb=mix(tex.rgb,glass.rgb*(.55+2.4*tex.g),film);
 }`

const PAINT = `
 float high=p.y/size.y;
 if(roofing.a>.5){
   // One level cut all the way round, over the lid of any boot.
   float top=kind<.5?1.-within(high-.885,pixel/size.y*.75)
     :kind>3.5&&abs(p.z)>size.z*.43&&high>.45?1.:0.;
   hue=mix(hue,roofing.rgb,top);
 }
 if(striping.a>.5&&(kind<.5||kind>3.5)){
   float across=p.z/size.z;
   float fine=pixel/size.z*.75;
   float s=0.;
   float flank=smoothstep(.35,.45,abs(own.z));
   float level=pixel/size.y*.75;
   float back=axles.x+axles.y*1.3;
   float ahead=axles.z-abs(axles.w)*1.3;
   if(striping.a<1.5) s=band(abs(across),.035,.150,fine);
   else if(striping.a<2.5) s=max(band(across,.055,.235,fine),band(across,.262,.282,fine));
   else if(striping.a<3.5){
     float lean=p.x-p.y*.55;
     float length=band(lean,back-size.y*.1,ahead-size.y*.25,pixel);
     s=max(band(high,.300,.365,level),band(high,.383,.395,level))*length*flank;
   } else if(striping.a<4.5){
     float u=(p.x-p.y*.62-back)/size.y;
     s=max(band(u,.0,.13,level),max(band(u,.17,.25,level),band(u,.29,.33,level)))*flank*within(high-.7,level);
   } else s=within(high-.385,level);
   hue=mix(hue,striping.rgb,s);
 }`

const COAT = `
 if(style.y>2.5) coat=mix(base,vec3(dot(base,vec3(.3,.59,.11))),.10)*mix(tone,1.,.35)*(.72+.20*sky+.03*N.x)+vec3(.035)*(1.+sky);
 else if(style.y>1.5){
   vec3 turned=mix(base,base.gbr,.55)+vec3(.10);
   coat=mix(coat,turned*tone*(.86+.16*sky),clamp(.12+.55*smoothstep(.0,.9,N.y)+.5*rim,0.,.62))+vec3(.9,.95,1.)*.07*strip;
 } else if(style.y>.5){
   coat=base*tone*(.50+.54*sky+.08*N.x)
     +mix(vec3(1.),base,.35)*(gloss*1.2+.02+.09*sky+.27*strip+.16*rim+max(tone-1.,0.)*.9);
 }`

export const FRAGMENT = { head: HEAD, wheels: WHEELS, glass: GLASS, paint: PAINT, coat: COAT }
