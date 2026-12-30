import type { Geometry } from './format.ts'
import { type Plate, plateMesh } from './plate.ts'

export type Model = Geometry & { texture: TexImageSource | { localUri: string } }
/** Angles in radians. Positive yaw reveals the nose. Baseline in pixels from the top. */
type Pose = {
  yaw: number
  pitch: number
  paint: string
  width: number
  height: number
  shadow: boolean
  baseline?: number
  /** Framed by what this side of it needs, and not by its length, so the front fills it too. */
  close?: boolean
}
/** How wide and how tall it stands seen from there, in millimetres. */
export function extent(
  { length: L, width: W, height: H }: Pick<Geometry, 'length' | 'width' | 'height'>,
  yaw: number,
  pitch: number,
) {
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw))
  return {
    across: c * L + s * W,
    up: H * Math.cos(pitch) + (c * W + s * L) * Math.abs(Math.sin(pitch)),
  }
}
const TURN = `
uniform vec4 camera;
uniform vec3 frame;
uniform vec3 size;
vec3 rotate(vec3 a) {
 float z=a.x*camera.y+a.z*camera.x;
 return vec3(a.x*camera.x-a.z*camera.y,a.y*camera.z-z*camera.w,z*camera.z+a.y*camera.w);
}
vec4 place(vec3 v){return vec4(v.x*frame.x,v.y*frame.y+frame.z,-v.z/size.x,1.);}`
const plateVertex = `
attribute vec3 position, color;
varying vec3 ink;
${TURN}
void main(){
 ink=color*(.8+.2*abs(camera.y));
 gl_Position=place(rotate(position));
}`
const plateFragment = `
precision mediump float;
varying vec3 ink;
void main(){gl_FragColor=vec4(ink,1.);}`
const vertex = `
attribute vec3 position, normal;
attribute float material;
attribute vec2 uv, blend;
${TURN}
uniform bool ground;
varying vec3 n,p;
varying vec2 st,weights;
varying float kind;
void main(){
 st=uv;
 weights=blend;
 kind=material;
 p=position*.1;
 n=rotate(normal);
 vec3 v=rotate(p);
 if(ground){
    p=position;
    v=vec3(position.x*(abs(camera.x)*size.x+abs(camera.y)*size.z)*.6,
      position.y*(size.x*.052+abs(camera.w)*(abs(camera.x)*size.z+abs(camera.y)*size.x)*.65),0.);
    p.xy=v.xy/size.x;
 }
 gl_Position=place(v);
}`
const fragment = `
precision highp float;
varying vec3 n,p;
varying vec2 st,weights;
varying float kind;
uniform sampler2D atlas;
uniform vec4 camera;
float contact(vec2 pos,float x,float z){
 vec2 at=vec2(x*camera.x-z*camera.y,-(x*camera.y+z*camera.x)*camera.w);
 vec2 delta=(pos-at)/vec2(.081,.011+abs(camera.w)*.08);
 return exp(-dot(delta,delta)*1.6);
}
uniform vec3 paint,size;
uniform vec4 axles;
uniform bool ground;
void main(){
 if(ground){
   float ratio=size.z/size.x;
   vec2 q=p.xy/vec2(.57*(abs(camera.x)+abs(camera.y)*ratio),.04+abs(camera.w)*(.55*abs(camera.x)*ratio+.55*abs(camera.y)));
   float d=dot(q,q);
   float a=.37*exp(-2.4*d)*(1.-smoothstep(.7,1.,d));
   // A motorcycle stands on the middle of its width.
   float z=axles.w<0.?0.:.42*ratio;
   float x=axles.x/size.x;
   float y=axles.z/size.x;
   if(axles.y>0.) a+=.52*max(max(contact(p.xy,x,z),contact(p.xy,x,-z)),max(contact(p.xy,y,z),contact(p.xy,y,-z)));
   gl_FragColor=vec4(0.,0.,0.,a);
   return;
 }
 vec3 N=normalize(n);
 vec4 tex;
 if(kind>3.5){
   tex=mix(vec4(.90,.90,.90,.251),vec4(.095,.10,.12,1.),smoothstep(.42,.58,max(weights.x,weights.y)));
 } else if(kind>2.5){
   tex=texture2D(atlas,st);
   if(tex.a<.21) discard;
   // An edge fades through the alpha that means paint, so ask the texels beside it.
   vec2 near=vec2(.0007,.0014);
   tex.a=max(tex.a,max(max(texture2D(atlas,st+vec2(near.x,0.)).a,texture2D(atlas,st-vec2(near.x,0.)).a),
     max(texture2D(atlas,st+vec2(0.,near.y)).a,texture2D(atlas,st-vec2(0.,near.y)).a)));
 } else {
   tex=texture2D(atlas,vec2(st.x,clamp(st.y,.002,.998)/3.));
   if(kind<.5){
     float r=p.x<0.?axles.y:abs(axles.w);
     float x=p.x-(p.x<0.?axles.x:axles.z);
     float arch=length(vec2(x,max(0.,p.y-r)))/r;
     if(arch<1.075 && abs(p.z)>size.z*.32) discard;
     float z=p.z/size.z;
     float v=clamp(1.-p.y/size.y,.003,.997);
     vec4 face=texture2D(atlas,vec2(p.x>0.?.25-z*.5:.75+z*.5,(1.+v)/3.));
     vec4 roof=texture2D(atlas,vec2(st.x,(2.5+z)/3.));
     // Let the nearest orthographic view carry the fine panel edges.
     float end=smoothstep(.28,.74,weights.x)*smoothstep(.01,.13,abs(camera.y)+abs(camera.w));
     float top=smoothstep(.4,.56,weights.y);
     tex=mix(tex,mix(face,roof,top),max(end,top*weights.x*smoothstep(.02,.2,abs(camera.w))));
     if(arch<1.105 || p.y<.22*size.y && abs(z)<.33 && abs(p.x)<size.x*.42) tex=vec4(.045,.046,.05,1.);
   } else {
     tex.a=1.;
     if(kind>1.5){gl_FragColor=vec4(.036,.037,.043,1.);return;}
   }
 }
 float fixedPart=clamp((tex.a-.251)*1.335,0.,1.);
 float tone=tex.g/.895;
 float facing=abs(N.z);
 float sky=smoothstep(-.3,.7,N.y);
 float strip=exp(-pow(abs(N.y-.29)*5.,2.));
 float rim=pow(1.-min(facing,1.),3.);
 vec3 base=mix(vec3(.035),vec3(1.),paint);
 float dark=1.-smoothstep(.04,.65,max(paint.r,max(paint.g,paint.b)));
 float gloss=dark*(.048*sky+.052*strip+.032*rim);
 vec3 coat=base*tone*(.81+.135*sky+.048*N.x)+
    vec3(.88,.93,1.)*(gloss+.017+.043*sky+.082*strip+.095*rim+max(tone-1.,0.)*.81);
 vec3 trim=tex.rgb*(.89+.14*sky)+vec3(.7,.8,1.)*(.034*strip+.06*rim);
 if(kind<.5) trim*=mix(.23+.73*max(paint.r,max(paint.g,paint.b)),1.,smoothstep(.76,.985,fixedPart));
 if(kind>.5 && kind<2.5) trim=tex.rgb*(.62+.38*facing);
 gl_FragColor=vec4(mix(coat,trim,fixedPart),1.);
}`

function link(gl: WebGLRenderingContext, vertexSource: string, fragmentSource: string) {
  const program = gl.createProgram()
  if (!program) throw new Error('GL program unavailable')
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('GL shader unavailable')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? 'Link failed')
  return program
}

export function create(gl: WebGLRenderingContext, model: Model) {
  const program = link(gl, vertex, fragment)
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL program binding
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const camera = uniform('camera'),
    frame = uniform('frame'),
    paint = uniform('paint'),
    ground = uniform('ground')
  const { length: L, height: H, width: W, wheels } = model
  gl.uniform3f(uniform('size'), L, H, W)
  gl.uniform4f(
    uniform('axles'),
    wheels[0]?.x ?? 0,
    wheels[0]?.radius ?? 0,
    wheels[1]?.x ?? 0,
    (wheels[1]?.radius ?? 0) * (model.kind === 'cycle' ? -1 : 1),
  )
  const vertices = gl.createBuffer(),
    indices = gl.createBuffer(),
    quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  // Expo's native overload accepts a local PNG URI in place of a DOM image.
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    model.texture as TexImageSource,
  )
  const attributes = ['position', 'normal', 'material', 'uv', 'blend'].map((name) =>
    gl.getAttribLocation(program, name),
  )
  function attribute(
    index: number,
    count: number,
    type: number,
    normalized: boolean,
    offset: number,
    stride = 16,
  ) {
    const id = attributes[index]
    if (id === undefined || id < 0) return
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, count, type, normalized, stride, offset)
  }
  let worn: { program: WebGLProgram; buffer: WebGLBuffer; count: number } | null = null
  /** Puts a number plate on both ends, or takes it off. */
  function wear(plate: Plate | null) {
    const mesh = plate ? plateMesh(plate, model.plates, model.kind === 'cycle' ? 0.62 : 1) : null
    if (!mesh?.length) {
      if (worn) worn.count = 0
      return
    }
    worn ??= {
      program: link(gl, plateVertex, plateFragment),
      buffer: gl.createBuffer() as WebGLBuffer,
      count: 0,
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, worn.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
    worn.count = mesh.length / 6
  }
  function drawPlates(view: [number, number, number, number], fit: [number, number, number]) {
    if (!worn?.count) return
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL program binding
    gl.useProgram(worn.program)
    const { program: own } = worn
    gl.uniform4f(gl.getUniformLocation(own, 'camera'), ...view)
    gl.uniform3f(gl.getUniformLocation(own, 'frame'), ...fit)
    gl.uniform3f(gl.getUniformLocation(own, 'size'), L, H, W)
    for (const id of attributes) if (id >= 0) gl.disableVertexAttribArray(id)
    gl.bindBuffer(gl.ARRAY_BUFFER, worn.buffer)
    const used = ['position', 'color'].map((name) => gl.getAttribLocation(own, name))
    used.forEach((id, i) => {
      gl.enableVertexAttribArray(id)
      gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 24, i * 12)
    })
    gl.drawArrays(gl.TRIANGLES, 0, worn.count)
    for (const id of used) gl.disableVertexAttribArray(id)
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL program binding
    gl.useProgram(program)
  }
  function draw(pose: Pose) {
    const { width, height, shadow, pitch, baseline = height * 0.94 } = pose
    if (width <= 0 || height <= 0) return
    const c = Math.cos(pose.yaw),
      s = Math.sin(pose.yaw),
      d = Math.cos(pitch),
      u = Math.sin(pitch)
    const depth = (Math.abs(c) * W + Math.abs(s) * L) * Math.abs(u)
    const scale = Math.min(
      width /
        (pose.close
          ? extent(model, pose.yaw, pitch).across * 1.1
          : Math.max(L, Math.abs(c) * L + Math.abs(s) * W)),
      baseline / (H * d + depth),
    )
    const rgb = pose.paint.replace(/^#/, '')
    const color = Number.parseInt(rgb.length === 3 ? rgb.replace(/./g, '$&$&') : rgb, 16)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform3f(
      paint,
      ((color >> 16) & 255) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
    )
    gl.uniform4f(camera, c, s, d, u)
    const fit: [number, number, number] = [
      (2 * scale) / width,
      (2 * scale) / height,
      1 - (2 * baseline) / height + (depth * scale) / height,
    ]
    gl.uniform3f(frame, ...fit)
    if (shadow) {
      gl.disable(gl.DEPTH_TEST)
      gl.uniform1i(ground, 1)
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      for (const id of attributes) if (id >= 0) gl.disableVertexAttribArray(id)
      attribute(0, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    gl.enable(gl.DEPTH_TEST)
    gl.uniform1i(ground, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
    attribute(0, 3, gl.SHORT, false, 0)
    attribute(1, 3, gl.BYTE, true, 6)
    attribute(2, 1, gl.UNSIGNED_BYTE, false, 9)
    attribute(3, 2, gl.UNSIGNED_SHORT, true, 10)
    attribute(4, 2, gl.UNSIGNED_BYTE, true, 14)
    gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0)
    drawPlates([c, s, d, u], fit)
  }
  function dispose() {
    for (const b of [vertices, indices, quad]) gl.deleteBuffer(b)
    gl.deleteTexture(texture)
    gl.deleteProgram(program)
    if (worn) {
      gl.deleteBuffer(worn.buffer)
      gl.deleteProgram(worn.program)
    }
  }
  return { draw, wear, dispose }
}
