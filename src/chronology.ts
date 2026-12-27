import type * as T from 'three'
import {
  Fn, abs, dot, exp, float, length, mat3, max, min, mix, sRGBTransferOETF, sin, smoothstep,
  texture, vec2, vec3, vec4
} from 'three/tsl'

// The lens of the film pass, shared so that a stored frame can be looked up again.
export const lensCurve=(lens:any)=>float(.935).add(dot(lens,lens).mul(.032))

// Only one of the two eras is drawn in each frame of the crossing. The other
// keeps its last picture and is carried to the present viewpoint through the
// view distance in its alpha channel, so walking and looking around stay smooth.
function carried(layer:T.Texture,clip:any,st:any,rtUV:(u:any)=>any,cameraWorld:any,projScale:any){
  const lens=st.mul(2).sub(1)
  const ray=mat3(cameraWorld).mul(vec3(lens.mul(lensCurve(lens)).mul(projScale),-1)).toVar()
  const eye=cameraWorld.mul(vec4(0,0,0,1)).xyz.toVar()
  const at=st.toVar()
  for(let i=0;i<3;i++){
    const depth=texture(layer,rtUV(at)).level(float(0)).a
    const p=clip.mul(vec4(eye.add(ray.mul(depth)),1)).toVar()
    const ndc=p.xy.div(max(p.w,.05)).toVar()
    // Undo the barrel curve with a few fixed-point steps.
    const q=ndc.div(.95).toVar()
    for(let j=0;j<4;j++)q.assign(ndc.div(lensCurve(q)))
    at.assign(min(max(q.mul(.5).add(.5),vec2(.001)),vec2(.999)))
  }
  return at.sub(st)
}

// The front reaches the skyline first and then runs down the platform. Both
// frames store view distance in alpha, so foreground rubble and leaves catch
// the same advancing edge as the corresponding intact surfaces.
export function createTimeFrontTSL(
  st:any,
  rtUV:(u:any)=>any,
  present:T.Texture,
  ruins:T.Texture,
  erosion:T.Texture,
  age:any,
  time:any,
  presentClip:any,
  ruinsClip:any,
  cameraWorld:any,
  projScale:any
){
  return Fn(()=>{
    const moveA=carried(present,presentClip,st,rtUV,cameraWorld,projScale).toVar()
    const moveB=carried(ruins,ruinsClip,st,rtUV,cameraWorld,projScale).toVar()
    const a=texture(present,rtUV(st.add(moveA)))
    const b=texture(ruins,rtUV(st.add(moveB)))
    const q=st.sub(.5)
    const u=q.mul(vec2(1.78,1))
    const terrain=max(0,min(a.a,b.a))
    const farField=exp(terrain.mul(-.117)).oneMinus()
    const d=length(u)
    const local=texture(erosion,u.mul(.59).add(vec2(time.mul(.04),time.mul(.012)))).r
    const edge=texture(erosion,u.mul(2.8).sub(vec2(time.mul(.02),time.mul(.1)))).r
    const travel=mix(float(-.28),float(1.31),age)
    const span=farField.oneMinus().mul(.72).add(d.mul(.18)).add(local.sub(.5).mul(.22)).add(edge.sub(.5).mul(.085)).add(.045)
    const x=travel.sub(span)
    const f=smoothstep(-.145,.145,x)
    const glow=exp(abs(x).mul(-16))
    const rim=exp(abs(x).mul(-66))
    const shift=vec2(.5).sub(st).mul(glow.mul(.041).add(rim.mul(.018))).mul(local.add(.8))
    const before=texture(present,rtUV(st.add(moveA).add(shift))).rgb
    const after=texture(ruins,rtUV(st.add(moveB).sub(shift))).rgb
    const c=mix(before,after,f).toVar()
    c.r.assign(mix(c.r,a.r,glow.mul(.43).mul(f.oneMinus())))
    c.b.assign(mix(c.b,b.b,glow.mul(.43).mul(f)))
    c.addAssign(vec3(1,.68,.27).mul(glow.mul(.41).add(rim.mul(.51))).mul(float(.22).add(edge.mul(.8))))
    c.addAssign(vec3(.055,.081,.093).mul(sin(age.mul(Math.PI))).mul(local.add(.65)))
    const srgb:any=sRGBTransferOETF(max(c,vec3(0)))
    return vec4(srgb,1)
  })()
}
