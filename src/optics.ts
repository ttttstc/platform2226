import * as T from 'three'
import { NodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu'
import {
  Fn, If, Loop, abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, inverseSqrt, ivec2,
  length, mat2, mat3, max, min, mix, normalize, pow, round, sRGBTransferOETF,
  screenCoordinate, select, sin, smoothstep, step, texture, textureLoad, uniform,
  uv, vec2, vec3, vec4, viewportSize
} from 'three/tsl'
import { sunDir, summerSun, nose, trainLength, craftAt, craftStep } from './daylight'
import { arrival, transit, reveal, collapse, schedule } from './transit'
import { createTimeFrontTSL, lensCurve } from './chronology'
import { createShallowsTSL, reflectionView } from './water'
import { ripples } from './waterline'
import { ticketFlight } from './lift'
import { gpuReady, uploadCanvases } from './startup'
import type { AgeMaps } from './patina'
import type { createAvatar } from './avatar'
import { avatarShadowPass, avatarVisibility, walkingShadow } from './avatarShadow'
import { avatarFade } from './avatarFade'

function makeTarget(useRG11B10:boolean, depthBuffer=false, alpha=false) {
  const rg11=!alpha && useRG11B10
  return new T.RenderTarget(1,1,{
    depthBuffer,samples:0,
    format:rg11?T.RGBFormat:T.RGBAFormat,
    type:rg11?T.UnsignedInt101111Type:T.HalfFloatType
  })
}

// 16-sample Halton (2, 3), of which a picture drawn in full takes the first half:
//  sub-pixel jitter sequence centered in [-0.5, +0.5] px.
const HALTON:readonly [number,number][]=[
  [.5-1/2, .5-1/3],
  [.5-1/4, .5-2/3],
  [.5-3/4, .5-1/9],
  [.5-1/8, .5-4/9],
  [.5-5/8, .5-7/9],
  [.5-3/8, .5-2/9],
  [.5-7/8, .5-5/9],
  [.5-1/16, .5-8/9],
  [.5-9/16, .5-1/27],
  [.5-5/16, .5-10/27],
  [.5-13/16, .5-19/27],
  [.5-3/16, .5-4/27],
  [.5-11/16, .5-13/27],
  [.5-7/16, .5-22/27],
  [.5-15/16, .5-7/27],
  [.5-1/32, .5-16/27],
]

// 2026 and 2126 have clean halls with the sky or a city beyond, 2006 a pale winter sky.
// 2226 has its own haze in the water pass; the others have that of their materials, and
// more of it here only washed out the sky. For the sky: brightness, middle, contrast.
export const moods:{sky:[number,number,number],shafts:[number,number,number]}[]=[
  {sky:[.6,.62,1.6],shafts:[1.3,1.12,.9]},
  {sky:[.86,1,1.2],shafts:[1.05,.68,.32]},
  {sky:[0,1,1],shafts:[.94,.98,.89]},
  {sky:[.66,.5,1.6],shafts:[.12,.11,.09]}
]

export type World={era:number,scene:T.Scene,sun:T.DirectionalLight}
export function optics(renderer:WebGPURenderer, camera:T.PerspectiveCamera, first:World, weather:AgeMaps,avatar?:ReturnType<typeof createAvatar>) {
  const useRG11B10=renderer.hasFeature('rg11b10ufloat-renderable')
  const frame=makeTarget(useRG11B10,true,true)
  frame.depthTexture=new T.DepthTexture(1,1,T.FloatType)
  const taaHistory=[makeTarget(useRG11B10),makeTarget(useRG11B10)]
  // Resolve scene depth once into a 1x R32F linear view-depth buffer (-p.z)
  // so AO, SSR, TRAA, shafts and motion blur share one format and skip per-tap unprojection.
  const linearZ=new T.RenderTarget(1,1,{
    depthBuffer:false,samples:0,format:T.RedFormat,type:T.FloatType,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
  // Half-resolution AO target storing [ao, linearZ] for depth-aware bilateral upsampling.
  const aoRT=new T.RenderTarget(1,1,{
    depthBuffer:false,samples:0,format:T.RGFormat,type:T.HalfFloatType,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
  // Quarter-resolution volumetric shafts target storing [shaftRGB, linearZ] for bilateral upsampling.
  const rays=new T.RenderTarget(1,1,{
    depthBuffer:false,samples:0,format:T.RGBAFormat,type:T.HalfFloatType,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
  const blur=Array.from({length:5},()=>makeTarget(useRG11B10))
  const flooded=makeTarget(useRG11B10,false,true)
  const present=makeTarget(useRG11B10,false,true)
  const ruins=makeTarget(useRG11B10,false,true)

  // px and res: the scene as drawn. outPx: the finished picture, `grown` times as fine.
  const px=uniform(new T.Vector2())
  const outPx=uniform(new T.Vector2()),outRes=uniform(new T.Vector2(1,1)),grown=uniform(1)
  const res=uniform(new T.Vector2(1,1))
  const maxCoord=uniform(new T.Vector2(0,0))
  const aoRes=uniform(new T.Vector2(1,1))
  const aoMaxCoord=uniform(new T.Vector2(0,0))
  const raysRes=uniform(new T.Vector2(1,1))
  const raysMaxCoord=uniform(new T.Vector2(0,0))
  const projScale=uniform(new T.Vector2(1,1))
  const unproject=uniform(camera.projectionMatrixInverse)
  const jitterNDC=uniform(new T.Vector2(0,0))
  const ditherU=uniform(0)
  const taaResetU=uniform(1)
  const cameraWorld=uniform(camera.matrixWorld)
  const sunDirU=uniform(sunDir.clone())
  const shadowTex=texture(first.sun.shadow.map!.depthTexture!)
  const worldToSun=uniform(first.sun.shadow.matrix.clone())
  const player=avatar?.root
  const proxy=avatar?undefined:walkingShadow()
  const drawAvatarShadow=avatarShadowPass(renderer,avatar??proxy!,shadowTex,worldToSun)
  const fade=player && avatarFade(renderer,camera,player)
  const abandoned=uniform(0)
  const granite=uniform(0)
  // 1 where the steel deck of 2126 keeps its gloss but shows no picture of the hall.
  const satin=uniform(0)
  let satinDeck=false
  // How far 2006 leans to the picture of a small old camera: softer colour, lifted shadows.
  const overcast=uniform(0)
  // Shade as wide as a bench or a coach. Not in 2226, nor among the thin racks and fans of the green coach.
  const wide=uniform(0)
  let adapted=0,glare=0,rested=0
  let stale=false
  const stood=new T.Vector3(),heading=new T.Quaternion()
  const toSRGB=uniform(1)

  const skyTone=uniform(new T.Vector3())
  const shafts=uniform(new T.Vector3())
  // Reciprocal of the distance in focus, held in a single pixel and followed over time.
  const focus=[0,1].map(()=>new T.RenderTarget(1,1,{depthBuffer:false,samples:0,format:T.RedFormat,type:T.FloatType,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter}))
  let focusAt=0
  const heldFocus=texture(focus[0].texture),priorFocus=texture(focus[0].texture),pull=uniform(1),lensU=uniform(0)

  const downTexel=uniform(new T.Vector2())
  const downFrame=texture(frame.texture)

  const sunStartU=uniform(new T.Vector3())
  const viewToSunU=uniform(new T.Matrix3())
  const sunDirViewU=uniform(new T.Vector3())
  const sunMat3=new T.Matrix3(), camMat3=new T.Matrix3(), currentVP=new T.Matrix4()
  const hasMotionU=uniform(1)

  const previous=new T.Matrix4(), screenSun=new T.Vector3()
  const timeU=uniform(0)
  const motionU=uniform(0)
  const exposureU=uniform(1.08)
  // 1 under the open canopy, 0 once the eye is inside the green coach.
  const openU=uniform(1)
  const sunUV=uniform(screenSun)
  const previousView=uniform(previous)
  const deltaU=uniform(0)
  const still=new T.Vector4(-1,0,0,0)
  const transitU=uniform(still.clone())

  const rtUV=(u:any)=>vec2(u.x,u.y.oneMinus())
  const stNode=()=>vec2(uv().x,uv().y.oneMinus())
  const fragCoord=()=>vec2(screenCoordinate.x,viewportSize.y.sub(screenCoordinate.y))
  const noise=(p:any)=>fract(fract(dot(p,vec2(.06711056,.00583715))).mul(52.9829189))

  const readLinearZ=(u:any)=>{
    const c=clamp(floor(vec2(u.x,u.y.oneMinus()).mul(res)),vec2(0),maxCoord)
    return textureLoad(linearZ.texture,ivec2(c)).r
  }

  const point=Fn(([u]:[any])=>{
    const d=readLinearZ(u)
    return vec3(u.mul(2).sub(1).mul(projScale).mul(d),d.negate())
  })

  const ambientOcclusion=Fn(([u,p]:[any,any])=>{
    const out=float(1).toVar()
    const pz=p.z.negate()
    If(pz.lessThanEqual(40),()=>{
      const c0=floor(vec2(u.x,u.y.oneMinus()).mul(res)).toVar()
      const baseProj=u.mul(2).sub(1).mul(projScale).toVar()
      const projStep=px.mul(2).mul(projScale).toVar()
      const tapDelta=(off:any)=>{
        const cc=clamp(c0.add(vec2(off.x,off.y.negate())),vec2(0),maxCoord)
        const z=textureLoad(linearZ.texture,ivec2(cc)).r
        return vec3(baseProj.add(off.mul(projStep)).mul(z).sub(p.xy),pz.sub(z))
      }
      const a=tapDelta(vec2(1,0))
      const b=tapDelta(vec2(-1,0)).negate()
      const c=tapDelta(vec2(0,1))
      const d=tapDelta(vec2(0,-1)).negate()
      const dx=select(abs(a.z).lessThan(abs(b.z)),a,b)
      const dy=select(abs(c.z).lessThan(abs(d.z)),c,d)
      // Materialize before the loop so TSL doesn't emit the four normal
      // reconstruction taps inside every horizon sample.
      const normal=normalize(cross(dx,dy)).toVar()
      // The dither moves with the temporal samples, so it averages out instead of showing as cloth.
      const angle=noise(fragCoord().add(ditherU.mul(5.588238))).mul(6.283)
      const dir=vec2(cos(angle),sin(angle)).toVar()
      const occ=float(0).toVar(),room=float(0).toVar()
      const rScaled=min(wide.mul(42).add(128),wide.mul(.36).add(.38).div(pz.mul(px.y))).mul(1/324).toVar()
      const turn=mat2(-.73737,.67549,-.67549,-.73737)
      Loop(18,({i})=>{
        const t=float(i).add(.5)
        const off=round(dir.mul(float(1.5).add(rScaled.mul(t).mul(t))))
        const v=tapDelta(off)
        const dist2=dot(v,v)
        const horizon=max(0,dot(normal,v).mul(inverseSqrt(max(dist2,1e-8))).sub(.075))
        occ.addAssign(horizon.mul(max(0,float(1).sub(dist2.mul(3)))))
        // The same samples further out: the shade below a bench, a cart or a coach.
        room.addAssign(min(horizon,.6).mul(max(0,float(1).sub(dist2.mul(.62)))))
        dir.assign(turn.mul(dir))
      })
      const ao=clamp(float(1).sub(occ.mul(select(granite.greaterThan(1.5),.216,select(overcast.greaterThan(.5),.2,.155))).mul(wide.mul(.3).add(1))).sub(room.mul(select(overcast.greaterThan(.5),.06,.045)).mul(wide)),select(granite.greaterThan(1.5),.19,.34),1)
      const world=cameraWorld.mul(vec4(p,1)).xyz
      out.assign(avatar?mix(ao,1,avatar.softenOcclusion(world,.85,.78)):ao)
    })
    return out
  })

  const sampleBilateralAO=Fn(([u,pz]:[any,any])=>{
    const f=vec2(u.x,u.y.oneMinus()).mul(aoRes).sub(.5)
    const base=floor(f)
    const frac=clamp(f.sub(base),vec2(0),vec2(1))
    const invDepth=float(1).div(max(pz,.15))
    const sumAO=float(0).toVar()
    const sumW=float(0).toVar()
    const accum=(ox:number,oy:number,sw:any)=>{
      const ic=ivec2(clamp(base.add(vec2(ox,oy)),vec2(0),aoMaxCoord))
      const s=textureLoad(aoRT.texture,ic)
      const dz=abs(s.g.sub(pz)).mul(invDepth)
      const w=sw.div(float(.002).add(dz.mul(dz).mul(180)))
      sumAO.addAssign(s.r.mul(w))
      sumW.addAssign(w)
    }
    const fx=frac.x, fy=frac.y, ifx=fx.oneMinus(), ify=fy.oneMinus()
    // Three texels wide: exactly one period of the dither, so no pattern is left on plain walls.
    const wx=[ifx,float(1),float(1),fx],wy=[ify,float(1),float(1),fy]
    for(let j=0;j<4;j++)for(let i=0;i<4;i++)accum(i-1,j-1,wx[i].mul(wy[j]))
    return sumAO.div(sumW)
  })

  const contact=Fn(([pixel,u,p]:[any,any,any])=>{
    const luma=dot(pixel,vec3(.33))
    const out=pixel.toVar()
    const pz=p.z.negate()
    If(luma.lessThan(1).and(pz.lessThanEqual(40)),()=>{
      const ao=sampleBilateralAO(u,pz)
      // Overcast light leaves its only shadows where things touch.
      // Light bounced within a corner keeps the colour of its walls: green stays green in the shade.
      const tint=pixel.div(max(max(pixel.r,max(pixel.g,pixel.b)),.0001))
      const depth=overcast.mul(openU.mul(.6).add(.05)).add(1.05)
      out.assign(pixel.mul(mix(pow(vec3(max(ao,.001)),tint.oneMinus().mul(wide.mul(.16)).add(1).mul(depth)),vec3(1),smoothstep(.35,1,luma))))
    })
    return out
  })

  function quad(fragmentNode:any) {
    const material=new NodeMaterial()
    material.depthTest=false
    material.depthWrite=false
    material.fog=false
    material.fragmentNode=fragmentNode
    return new QuadMesh(material)
  }

  const lod0=float(0)
  // Linearise scene depth once into a 1x R32F texture (-viewZ).
  const resolveZ=quad(Fn(()=>{
    const z=texture(frame.depthTexture!,uv()).r
    const h=unproject.mul(vec4(0,0,z,1))
    return vec4(h.z.negate().div(h.w),0,0,1)
  })())

  // Half-resolution 18-tap horizon AO pass storing [ao, linearZ].
  const aoPass=quad(Fn(()=>{
    const u=stNode()
    const p=point(u)
    const ao=ambientOcclusion(u,p)
    return vec4(ao,p.z.negate(),0,1)
  })())

  const heldSky=Fn(([given,p]:[any,any])=>{
    const color=vec3(given).toVar()
    const dist=length(p)
    // Exposed for the shade of the roofs, a bright sky would lose every cloud. Hold it back as
    // a photographer's graduated filter does; only the sun itself stays white.
    If(dist.greaterThan(400).and(skyTone.x.greaterThan(0)),()=>{
      const l=max(dot(color,vec3(.24,.68,.08)),.0001)
      const held=color.mul(skyTone.x.mul(pow(l.div(skyTone.y),skyTone.z)).div(l))
      color.assign(mix(held,color,max(smoothstep(4,14,l),transitU.y)))
    })
    return color
  })

  // The lens settles on whatever lies in the middle of the picture.
  const focusPass=quad(Fn(()=>{
    const near=float(0).toVar()
    for(let i=0;i<9;i++){
      const r=i?.028:0,a=i*.7854
      near.addAssign(float(1).div(max(readLinearZ(vec2(.5+Math.cos(a)*r*.6,.5+Math.sin(a)*r)),.3)).div(9))
    }
    return vec4(mix(priorFocus.sample(vec2(.5)).level(lod0).r,near,pull),0,0,1)
  })())

  const sampleBilateralVolume=Fn(([u,pz]:[any,any])=>{
    const f=vec2(u.x,u.y.oneMinus()).mul(raysRes).sub(.5)
    const base=floor(f)
    const frac=clamp(f.sub(base),vec2(0),vec2(1))
    const invDepth=float(1).div(max(pz,.5))
    const sumRGB=vec3(0).toVar()
    const sumW=float(0).toVar()
    const accum=(ox:number,oy:number,sw:any)=>{
      const ic=ivec2(clamp(base.add(vec2(ox,oy)),vec2(0),raysMaxCoord))
      const s=textureLoad(rays.texture,ic)
      const dz=abs(s.a.sub(pz)).mul(invDepth)
      const w=sw.div(float(.004).add(dz.mul(dz).mul(120)))
      sumRGB.addAssign(s.rgb.mul(w))
      sumW.addAssign(w)
    }
    const fx=frac.x, fy=frac.y, ifx=fx.oneMinus(), ify=fy.oneMinus()
    accum(0,0,ifx.mul(ify))
    accum(1,0,fx.mul(ify))
    accum(0,1,ifx.mul(fy))
    accum(1,1,fx.mul(fy))
    return sumRGB.div(sumW)
  })

  // Contact shade goes in ahead of the temporal resolve. Laid over the resolved
  // picture, its moving depth and dither would leave every edge trembling.
  const shade=quad(Fn(()=>{
    const u=stNode()
    const c=clamp(floor(vec2(u.x,u.y.oneMinus()).mul(res)),vec2(0),maxCoord)
    const p=point(u).toVar()
    const pixel=vec3(heldSky(contact(textureLoad(frame.texture,ivec2(c)).rgb,u,p),p)).toVar()
    // Polished stone shares the puddle camera, with a broader reflection lobe. It is laid on
    // before the frames are put together: afterwards the depth of each frame, a fraction of a
    // pixel off, would make the floor sparkle.
    If(granite.greaterThan(.5),()=>{
      const at=cameraWorld.mul(vec4(p,1)).xyz
      If(abs(at.y).lessThan(.12).and(abs(at.x).lessThan(3.008).or(abs(at.x).greaterThan(12.65))),()=>{
        // Crystals smaller than a pixel must average out, not sparkle.
        const fleck=noise(floor(at.xz.mul(390))).sub(.5).mul(smoothstep(1.4,3.6,p.z.negate()).oneMinus())
        const face=noise(floor(at.xz.div(.8))).sub(.5)
        const steelFloor=granite.greaterThan(1.5)
        const uvG=u.add(vec2(fleck.mul(.001),fleck.mul(.005).add(face.mul(.0045))).mul(select(steelFloor,2.7,1)))
        // Polished stone is slightly wavy, so a lamp becomes one long soft streak.
        const lobe=face.mul(.5).add(1).mul(smoothstep(2,14,p.z.negate()).mul(.7).add(.5))
        const f=pow(clamp(float(1).sub(abs(cameraWorld.mul(vec4(normalize(p),0)).y)),0,1),4)
        const amount=f.mul(.175).add(.027).add(fleck.mul(.016)).add(face.mul(.017)).mul(smoothstep(.048,.12,abs(at.y)).oneMinus()).toVar()
        const mirror=(offset:number)=>min(reflected.puddleMirror.sample(uvG.add(vec2(0,float(offset).mul(lobe)))).level(lod0).rgb,vec3(2.6))
        const shine=vec3(.62,.65,.69).toVar()
        If(satin.lessThan(.5),()=>{shine.assign(mirror(0).mul(.17).add(mirror(.008).add(mirror(-.008)).mul(.15)).add(mirror(.017).add(mirror(-.017)).mul(.12)).add(mirror(.027).add(mirror(-.027)).mul(.09)).add(mirror(.039).add(mirror(-.039)).mul(.055)))})
        // The planar mirror contains only station geometry. Occlude part of
        // its bright sky strip where the walker's body blocks that light.
        const cover=mix(float(.57),float(1),avatarVisibility(at))
        pixel.assign(mix(pixel,min(shine,vec3(1.81)),amount.mul(select(steelFloor,.58,.96)).mul(cover)))
      })
    })
    // The shafts are sampled with noise that only settles when frames are put together.
    // Against the open sky they do not show.
    const beam=sampleBilateralVolume(u,p.z.negate()).mul(overcast.mul(.93).oneMinus()).mul(step(-400,p.z))
    return vec4(pixel.add(beam.mul(mix(vec3(1),vec3(.42,.17,.074).mul(transitU.z),transitU.y))),1)
  })())

  // Volumetric shafts pass
  const volume=quad(Fn(()=>{
    const p=point(stNode())
    const len=length(p)
    const d=min(39,len)
    const viewLocal=p.div(max(len,.0001))
    const stepSun:any=vec3(viewToSunU.mul(viewLocal)).mul(d.div(32))
    const u=sunStartU.add(stepSun.mul(noise(fragCoord().add(ditherU.mul(5.588238))))).toVar()
    const lit=float(0).toVar()
    // Nothing throws a shaft under an unbroken cloud.
    If(overcast.lessThan(.5),()=>{
      Loop(32,()=>{
        const cmp:any=shadowTex.sample(u.xy).compare(u.z)
        lit.addAssign(cmp)
        u.addAssign(stepSun)
      })
    })
    const phase=float(1).div(float(.056).add(max(0,float(1).sub(dot(viewLocal,sunDirViewU)))))
    const fog=lit.div(32).mul(d).mul(float(.00052).add(phase.mul(.0004)))
    return vec4(shafts.mul(fog),p.z.negate())
  })())

  // Bloom downsample passes (separate first-stage threshold to avoid per-tap branch on levels 1..4)
  const makeBlur=(threshold:boolean)=>quad(Fn(()=>{
    const baseUV=uv()
    const tap=(offset:any)=>{
      const raw=downFrame.sample(baseUV.add(offset.mul(downTexel))).level(lod0).rgb
      return threshold?max(min(raw,vec3(9)).sub(.69),vec3(0)):raw
    }
    const total=tap(vec2(0)).mul(4).toVar()
    for(const [dx,dy] of [[1,-1],[1,1],[-1,-1],[-1,1]]){
      total.addAssign(tap(vec2(dx*.95,dy*.95)).mul(2).add(tap(vec2(dx*2.16,dy*2.16))))
    }
    return vec4(total.div(16),1)
  })())
  const blurFirst=makeBlur(true)
  const blurNext=makeBlur(false)

  const reflected=reflectionView(weather.bank,useRG11B10)
  const dryTex=texture(frame.texture)
  const makeWater=(future:World)=>quad(createShallowsTSL({
    st:stNode(),point,depth:textureLoad(linearZ.texture),contact,rtUV,cameraWorld,projScale,sunDir:sunDirU,shadowTex,worldToSun,
    time:timeU,erosion:weather.erosion,bank:weather.bank,waves:weather.waves,steps:ripples,
    trackMirror:reflected.trackMirror,puddleMirror:reflected.puddleMirror,
    stationProbe:future.scene.environment!,dry:dryTex
  }))
  let water:ReturnType<typeof makeWater>|undefined

  const sceneHDR=texture(frame.texture)
  const floodedTex=texture(flooded.texture)
  const taaCurTex=texture(frame.texture)
  const taaHistTex=texture(taaHistory[0].texture)
  const blurTex=blur.map(rt=>texture(rt.texture))

  // Use the same object motion for history lookup and shutter blur.
  const previousClip=Fn(([world]:[any])=>{
    const prior=(avatar?avatar.previousPosition(world):world).toVar()
    const onCar=abandoned.lessThan(.5)
      .and(abs(world.x.add(5.99)).lessThan(1.71))
      .and(world.z.lessThan(nose))
      .and(world.z.greaterThan(nose.sub(trainLength)))
      .and(world.y.greaterThan(-.9))
      .and(world.y.lessThan(5.53))
    If(onCar,()=>{prior.z.subAssign(transit.velocity.mul(deltaU))})
    If(granite.greaterThan(1.5).and(abs(world.x.sub(6.236)).lessThan(1.9)),()=>{
      craftAt.forEach((at,i)=>{
        const d:any=abs(world.sub(at))
        If(d.x.lessThan(1.8).and(d.y.lessThan(.75)).and(d.z.lessThan(1.9)),()=>{prior.subAssign(craftStep[i])})
      })
    })
    return previousView.mul(vec4(prior,1))
  })

  // TRAA resolve pass: 3x3 closest-depth dilation + object velocity +
  // 5-tap Catmull-Rom history + Reinhard/YCoCg variance clipping.
  const toYCoCg=(c:any)=>{
    const co=c.r.sub(c.b)
    const t=c.b.add(co.mul(.5))
    const cg=c.g.sub(t)
    const y=t.add(cg.mul(.5))
    return vec3(y,co,cg)
  }
  const fromYCoCg=(ycc:any)=>{
    const t=ycc.x.sub(ycc.z.mul(.5))
    const g=ycc.z.add(t)
    const b=t.sub(ycc.y.mul(.5))
    const r=b.add(ycc.y)
    return max(vec3(r,g,b),vec3(0))
  }
  const tonemapTAA=(c:any)=>{
    const l=dot(c,vec3(.2126,.7152,.0722))
    return c.div(float(1).add(max(l,0)))
  }
  const untonemapTAA=(c:any)=>{
    const l=dot(c,vec3(.2126,.7152,.0722))
    return c.div(max(float(1).sub(l),.001))
  }
  const sampleHistoryCatmullRom=(uvRT:any)=>{
    const pos=uvRT.mul(outRes)
    const tc1=floor(pos.sub(.5)).add(.5)
    const f=pos.sub(tc1)
    const f2=f.mul(f), f3=f2.mul(f)
    const w0=f2.sub(f3.mul(.5)).sub(f.mul(.5))
    const w1=f3.mul(1.5).sub(f2.mul(2.5)).add(1)
    const w3=f3.mul(.5).sub(f.mul(.5))
    const w2=float(1).sub(w0).sub(w1).sub(w3)
    const w12=w1.add(w2)
    const tc0=tc1.sub(1).mul(outPx)
    const tc3=tc1.add(2).mul(outPx)
    const tc12=tc1.add(w2.div(w12)).mul(outPx)
    const s0=taaHistTex.sample(vec2(tc12.x,tc0.y)).level(lod0).rgb.toVar()
    const s1=taaHistTex.sample(vec2(tc0.x,tc12.y)).level(lod0).rgb.toVar()
    const s2=taaHistTex.sample(vec2(tc12.x,tc12.y)).level(lod0).rgb.toVar()
    const s3=taaHistTex.sample(vec2(tc3.x,tc12.y)).level(lod0).rgb.toVar()
    const s4=taaHistTex.sample(vec2(tc12.x,tc3.y)).level(lod0).rgb.toVar()
    const norm=w12.x.mul(w0.y).add(w0.x.mul(w12.y)).add(w12.x.mul(w12.y)).add(w3.x.mul(w12.y)).add(w12.x.mul(w3.y))
    // Sharpened again every frame, an overshoot would grow into ripples: stay within what was read.
    const low=min(min(min(s0,s1),min(s3,s4)),s2),high=max(max(max(s0,s1),max(s3,s4)),s2)
    return clamp(s0.mul(w12.x.mul(w0.y)).add(s1.mul(w0.x.mul(w12.y))).add(s2.mul(w12.x.mul(w12.y))).add(s3.mul(w3.x.mul(w12.y))).add(s4.mul(w12.x.mul(w3.y))).div(norm),low,high)
  }
  const taaPass=quad(Fn(()=>{
    const u=stNode()
    const at=vec2(u.x,u.y.oneMinus()).mul(res).toVar()
    const c0=clamp(floor(at),vec2(0),maxCoord).toVar()
    const loadCur=(ic:any)=>taaCurTex.sample(vec2(ic).add(.5).mul(px)).level(lod0).rgb
    // Read once, used twice: for the finer picture and for the range of the history.
    const near9=[] as {x:number,y:number,c:any,t:any}[]
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const c=clamp(c0.add(vec2(x,y)),vec2(0),maxCoord).toVar()
      near9.push({x,y,c,t:tonemapTAA(loadCur(c)).toVar()})
    }
    const centerRaw=untonemapTAA(near9[4].t).toVar()
    // Fewer pixels were drawn than are shown: weigh them by how close they fell to this one.
    // Over sixteen frames their offsets fill the finer grid.
    const trust=float(1).toVar()
    If(grown.greaterThan(1.01),()=>{
      const offset=vec2(jitterNDC.x,jitterNDC.y.negate()).mul(.5).mul(res).add(.5).sub(at).toVar()
      const sum=vec3(0).toVar(),weight=float(0).toVar(),best=float(0).toVar()
      for(const {c,t} of near9){
        const d=c.add(offset),w=exp(dot(d,d).mul(-2.6)).toVar()
        sum.addAssign(t.mul(w));weight.addAssign(w);best.assign(max(best,w))
      }
      centerRaw.assign(untonemapTAA(sum.div(max(weight,1e-4))))
      trust.assign(pow(best,grown.mul(grown).mul(.9)))
    })
    const out=centerRaw.toVar()
    If(taaResetU.lessThan(.5),()=>{
      const m1=vec3(0).toVar()
      const m2=vec3(0).toVar()
      const bestD=float(1e9).toVar()
      const bestOff=vec2(0).toVar()
      for(const {x,y,c,t} of near9){
        const d=textureLoad(linearZ.texture,ivec2(c)).r.toVar()
        If(d.lessThan(bestD),()=>{
          bestD.assign(d)
          bestOff.assign(vec2(x,-y))
        })
        const cYCC=toYCoCg(t).toVar()
        m1.addAssign(cYCC)
        m2.addAssign(cYCC.mul(cYCC))
      }
      const mean=m1.div(9)
      const sigma=pow(max(m2.div(9).sub(mean.mul(mean)),vec3(0)),vec3(.5))
      const middle=c0.add(.5).mul(px)
      const dilatedU=vec2(middle.x,middle.y.oneMinus()).add(bestOff.mul(px))
      const ndcUnj=dilatedU.mul(2).sub(1).sub(jitterNDC)
      const pView=vec3(ndcUnj.mul(projScale).mul(bestD),bestD.negate())
      const before=previousClip(cameraWorld.mul(vec4(pView,1)).xyz)
      const prevUVHit=before.xy.div(max(before.w,.0001)).mul(.5).add(.5)
      const jitterUV=jitterNDC.mul(.5)
      const vel=dilatedU.sub(jitterUV).sub(prevUVHit)
      const histUV=u.sub(vel)
      const motionPx=length(vel.div(outPx)).toVar()
      // A thin wire covers a pixel in only some of the eight samples. Hold the
      // history of a still picture loosely, or the wire would blink.
      // Distant sleepers and louvres are finer than a pixel: whole patches would turn light and
      // dark from frame to frame. What is far and hardly moves may keep more of its past.
      const slack=smoothstep(9,28,bestD).mul(smoothstep(400,300,bestD)).mul(smoothstep(.5,2,motionPx).oneMinus()).mul(.16)
      const hold=sigma.mul(mix(2.6,1.25,clamp(motionPx.mul(2),0,1))).add(vec3(slack,slack.mul(.4),slack.mul(.4)))
      const cMin=mean.sub(hold),cMax=mean.add(hold)
      const inBounds=histUV.x.greaterThan(0).and(histUV.y.greaterThan(0)).and(histUV.x.lessThan(1)).and(histUV.y.lessThan(1)).and(before.w.greaterThan(.01))
      If(inBounds,()=>{
        const histRGB=sampleHistoryCatmullRom(rtUV(histUV))
        const histYCC=clamp(toYCoCg(tonemapTAA(histRGB)),cMin,cMax)
        const curYCC=toYCoCg(tonemapTAA(centerRaw))
        const alpha=mix(.08,.22,clamp(motionPx.mul(.25),0,1)).mul(mix(1,trust.mul(1.25).add(.06),step(1.01,grown)))
        const blended=mix(histYCC,curYCC,alpha)
        out.assign(untonemapTAA(fromYCoCg(blended)))
      })
    })
    return vec4(out,1)
  })())

  // Camera film pass
  const expose=Fn(([u,pos,center]:[any,any,any])=>{
    const before=previousClip(cameraWorld.mul(vec4(pos,1)).xyz)
    const velocity=u.sub(before.xy.div(before.w).mul(.5).add(.5))
    const smear=velocity.mul(min(.72,float(.006).div(max(.001,deltaU)))).toVar()
    const extent=length(smear.div(outPx))
    const out=center.toVar()
    If(extent.greaterThanEqual(1).and(before.w.greaterThanEqual(.01)),()=>{
      smear.mulAssign(min(1,float(11).div(extent)))
      const sum=vec3(0).toVar()
      const n=float(0).toVar()
      const invPosZ=float(1).div(pos.z.negate())
      Loop(7,({i})=>{
        const q=u.add(smear.mul(float(i).sub(3).mul(.16667)))
        const w=smoothstep(.01,.15,abs(readLinearZ(q).mul(invPosZ).sub(1))).oneMinus()
        sum.addAssign(sceneHDR.sample(rtUV(q)).level(lod0).rgb.mul(w))
        n.addAssign(w)
      })
      out.assign(mix(center,sum.div(max(n,1)),smoothstep(1,3.5,extent).mul(.76)))
    })
    return out
  })

  // A lens focused on something within arm's reach lets the background go soft. It is
  // stopped down again as soon as one looks further away, so the station stays sharp.
  const defocus=Fn(([u,z,center]:[any,any,any])=>{
    const out=center.toVar()
    If(lensU.greaterThan(0),()=>{
      const f=heldFocus.sample(vec2(.5)).level(lod0).r.toVar()
      const open=smoothstep(.8,1.2,f).mul(lensU).toVar()
      If(open.greaterThan(0),()=>{
        const spread=(d:any)=>{
          const off=f.sub(float(1).div(max(d,.05)))
          return min(select(off.greaterThan(0),max(0,off.sub(.07)),max(0,off.negate().sub(.25)).mul(.25)).mul(open).mul(.0105),.0095)
        }
        const radius=spread(z).toVar()
        If(radius.greaterThan(outPx.y),()=>{
          const turn=noise(fragCoord()).mul(6.283)
          const sum=center.toVar(),n=float(1).toVar()
          const aspect=px.x.div(px.y)
          Loop(12,({i})=>{
            const t=float(i).add(.75).div(12).sqrt()
            const a=float(i).mul(2.39996).add(turn)
            const q=u.add(vec2(cos(a).mul(aspect),sin(a)).mul(t).mul(radius))
            const w=smoothstep(t.mul(.5),t.mul(.95).add(.01),spread(readLinearZ(q)).div(radius))
            sum.addAssign(sceneHDR.sample(rtUV(q)).level(lod0).rgb.mul(w))
            n.addAssign(w)
          })
          out.assign(mix(center,sum.div(n),smoothstep(1,2.2,radius.div(outPx.y))))
        })
      })
    })
    return out
  })

  const sunlight=Fn(([u]:[any])=>{
    const out=vec3(0).toVar()
    If(sunUV.z.greaterThanEqual(.01).and(max(abs(sunUV.x.sub(.5)),abs(sunUV.y.sub(.5))).lessThanEqual(.49)),()=>{
      const amount=float(0).toVar()
      for(let i=0;i<5;i++){
        const tap=vec2(Math.cos(i*1.257)*.004,Math.sin(i*1.257)*.004)
        const d=readLinearZ(sunUV.xy.add(tap))
        amount.addAssign(step(392,d).mul(.2))
      }
      const r=u.sub(sunUV.xy).mul(vec2(px.y.div(px.x),1))
      const l=length(r)
      const a=atan(r.y,r.x)
      const star=pow(abs(cos(a.mul(5).add(.325))),68).mul(exp(l.mul(-47)))
      const ghost=u.sub(.5).add(sunUV.xy.sub(.5).mul(.64))
      const gl=length(ghost)
      const ring=smoothstep(.048,.072,gl).mul(smoothstep(.072,.085,gl).oneMinus())
      const halo=vec3(1,.462,.104).mul(exp(l.mul(-4.9)).mul(.128).add(exp(l.mul(-24)).mul(.52))).add(vec3(1,.77,.47).mul(star).mul(3.4))
      out.assign(halo.add(vec3(.002,.003,.001).mul(ring)).mul(amount))
    })
    return out
  })

  const shoulder=Fn(([xIn]:[any])=>{
    const x0=max(xIn.sub(.0015),vec3(0))
    const y=dot(x0,vec3(.24,.68,.08))
    const x=mix(x0,vec3(y),smoothstep(.65,3.3,y).mul(.27))
    const f=x.mul(x.mul(2.38).add(.055)).div(x.mul(x.mul(2.43).add(.79)).add(.147))
    return clamp(f,0,1)
  })

  const film=quad(Fn(()=>{
    const st=stNode()
    const lens=st.mul(2).sub(1)
    const r2=dot(lens,lens)
    const warped=lens.mul(lensCurve(lens))
    const u=warped.mul(.5).add(.5).toVar()
    const ca=warped.mul(r2).mul(float(.00037).add(overcast.mul(.00046)).add(motionU.mul(.00014))).toVar()
    const night=transitU.y
    const pulse=float(0).toVar()
    If(transitU.x.greaterThan(0),()=>{
      const beat=transitU.x.sub(reveal)
      const snap=transitU.x.sub(collapse)
      const age=select(beat.greaterThan(6),snap,beat)
      const source=select(sunUV.z.greaterThan(.04),clamp(sunUV.xy,vec2(-.3),vec2(1.3)),vec2(.5))
      const radial=u.sub(source)
      const r=length(radial.mul(vec2(px.y.div(px.x),1)))
      const wave=r.sub(age.mul(2.76)).mul(11)
      pulse.assign(smoothstep(-.16,.012,age).mul(exp(max(0,age).mul(-6.8))))
      const shell=exp(abs(wave).negate()).mul(smoothstep(-.04,.06,age)).mul(smoothstep(.27,.82,age).oneMinus())
      u.addAssign(radial.mul(shell).mul(.024).add(lens.mul(pulse).mul(.011)).sub(lens.mul(transitU.z).mul(.008)))
      ca.addAssign(radial.mul(shell).mul(.008).add(lens.mul(pulse).mul(.003)))
    })
    const uvRT=rtUV(u)
    const centerSample=sceneHDR.sample(uvRT).level(lod0)
    const pixel=vec3(
      sceneHDR.sample(rtUV(u.add(ca))).level(lod0).r,
      centerSample.g,
      sceneHDR.sample(rtUV(u.sub(ca))).level(lod0).b
    ).toVar()
    const p=point(u).toVar()
    If(hasMotionU.greaterThan(.5),()=>{pixel.assign(expose(u,p,pixel))})
    pixel.assign(defocus(u,p.z.negate(),pixel))
    const flare=blurTex[0].sample(uvRT).level(lod0).rgb.mul(.25)
      .add(blurTex[1].sample(uvRT).level(lod0).rgb.mul(.23))
      .add(blurTex[2].sample(uvRT).level(lod0).rgb.mul(.22))
      .add(blurTex[3].sample(uvRT).level(lod0).rgb.mul(.3))
      .add(blurTex[4].sample(uvRT).level(lod0).rgb.mul(.35))
    // 2226 has its shafts laid on here, the others in `shade`.
    const beam=sampleBilateralVolume(u,p.z.negate()).mul(abandoned)
    const voidMask=float(0).toVar()
    If(night.greaterThan(0),()=>{
      const view=normalize(vec3(mat3(cameraWorld).mul(p)))
      const center=normalize(sunDirU.add(vec3(.041,.061,.03).mul(transitU.z)))
      voidMask.assign(night.mul(smoothstep(.099,.143,length(view.sub(center)).div(max(.001,transitU.z))).oneMinus()))
    })
    const bloomGain=float(.066).add(night.mul(.041)).sub(abandoned.mul(.015))
    pixel.addAssign(float(1).sub(voidMask.mul(.94)).mul(flare.mul(mix(vec3(1),vec3(1.62,1.31,1.16),overcast)).mul(bloomGain).add(beam.mul(.82))))
    pixel.addAssign(night.oneMinus().mul(overcast.oneMinus()).mul(sunlight(u)).mul(mix(vec3(1),vec3(.71,1.26,2.1),abandoned)).add(vec3(.19,.154,.102).mul(pulse)))
    pixel.mulAssign(float(1).sub(float(.143).sub(abandoned.mul(.033)).mul(r2)))
    const whiteBalance=mix(mix(vec3(1.034,1.014,.978),vec3(.996,1.004,.992),overcast),vec3(1),abandoned)
    const tone=shoulder(pixel.mul(exposureU).mul(whiteBalance)).toVar()
    const luma=dot(tone,vec3(.23,.69,.08))
    tone.assign(mix(vec3(luma),tone,mix(mix(.894,.83,overcast),.928,abandoned)))
    tone.mulAssign(mix(vec3(1),mix(vec3(.89,.995,1.07),vec3(1.014,1.005,.978),smoothstep(.03,.55,luma)),abandoned))
    tone.addAssign(vec3(.0028,.0037,.0049).add(vec3(.002,.004,.006).mul(abandoned)).mul(smoothstep(0,.32,luma).oneMinus()))
    // Lifted, slightly green shadows of an early compact camera.
    // Roll off the lift before the cloud deck loses its texture.
    const lift=overcast.mul(smoothstep(.32,.9,luma).oneMinus())
    tone.addAssign(tone.mul(.085).add(vec3(.0031,.0038,.0033)).mul(lift))
    const linearOut=max(tone,vec3(0))
    const depth=select(abandoned.greaterThan(.5),floodedTex.sample(uvRT).level(lod0).a,max(1,p.z.negate()))
    const srgbOut:any=sRGBTransferOETF(linearOut)
    const encoded:any=select(toSRGB.greaterThan(.5),srgbOut,linearOut)
    // White noise: an ordered pattern reads as woven cloth on flat walls.
    const seed=fragCoord().add(fract(timeU.mul(13)).mul(243))
    const grain=fract(sin(dot(seed,vec2(12.9898,78.233))).mul(43758.5453)).sub(.5)
    const finalRGB=encoded.add(grain.mul(float(.017).add(overcast.mul(.011)).sub(luma.mul(float(.008).add(overcast.mul(.01)))).sub(abandoned.mul(.003))))
    return vec4(finalRGB,depth)
  })())

  const presentClip=uniform(new T.Matrix4()),ruinsClip=uniform(new T.Matrix4())
  const crossing=quad(createTimeFrontTSL(
    stNode(),rtUV,present.texture,ruins.texture,weather.erosion,transit.blend,timeU,
    presentClip,ruinsClip,cameraWorld,projScale
  ))
  // While two eras cross, the alpha of each finished picture holds its depth.
  const crossU=uniform(0)
  const flight=ticketFlight(renderer,camera,u=>select(crossU.greaterThan(.5),
    select(transit.blend.lessThan(.5),texture(present.texture,u).a,texture(ruins.texture,u).a),readLinearZ(rtUV(u))))
  let turn=-1

  let lastSize=[0,0],soft=.54
  let taaIndex=0, taaFrame=0, taaLastEra=-1

  function renderWorld(world:World,output:T.RenderTarget|null) {
    const after=world.era===2
    const singleEra=output===null
    const eraId=world.era
    const resetTAA=!singleEra || taaLastEra!==eraId
    sunDirU.value.copy(after?summerSun:sunDir)
    shadowTex.value=world.sun.shadow.map!.depthTexture!
    worldToSun.value.copy(world.sun.shadow.matrix)
    const mood=moods[world.era]
    shafts.value.set(...mood.shafts)
    abandoned.value=after?1:0
    granite.value=world.era===0?1:world.era===1?2:0
    satin.value=satinDeck&&world.era===1?1:0
    overcast.value=world.era===3?1:0
    if(world.era!==3||avatar)drawAvatarShadow?.(after)
    // During a fade, leave the VRM in its shadow scene until the
    // unobstructed station has been drawn from this same viewpoint.
    const fading=avatar && player?.visible && fade && avatar.opacity<1
    if(player && !fading)world.scene.add(player)
    transitU.value.copy(after?still:transit.field.value)
    // The 2006 camera meters for the dim coach, so the windows burn out behind it.
    const indoors=world.era===3&&transit.occupied&&transit.mode===3?1:0
    adapted=resetTAA?indoors:adapted+(indoors-adapted)*(1-Math.exp(-2.6*Math.max(0,deltaU.value)))
    openU.value=1-adapted
    // White panels an arm's length away would show the wide shade as dirt.
    const aboard=transit.occupied&&transit.mode===world.era?0:1
    wide.value=after?0:resetTAA?aboard:wide.value+(aboard-wide.value)*(1-Math.exp(-2.6*Math.max(0,deltaU.value)))
    // Beyond the hall the 2026 platform lies in daylight, about a stop brighter.
    const eyeZ=camera.position.z,bright=world.era===0&&!(transit.occupied&&transit.mode===0)
      ?Math.max(T.MathUtils.smoothstep(-eyeZ,24,46),T.MathUtils.smoothstep(eyeZ,40,50)):0
    glare=resetTAA?bright:glare+(bright-glare)*(1-Math.exp(-2.6*Math.max(0,deltaU.value)))
    exposureU.value=after?1.16:world.era===1?2.24:world.era===3?2.75+6.9*adapted:2.55-1.42*glare
    // First number: how bright the middle of the sky appears, whatever the exposure. From the dim coach it burns out.
    const [tone,middle,contrast]=moods[world.era].sky
    skyTone.value.set(tone/(world.era===3?2.75:exposureU.value),middle,contrast)
    toSRGB.value=output===null?1:0
    const pe=camera.projectionMatrix.elements
    projScale.value.set(camera.projectionMatrixInverse.elements[0],camera.projectionMatrixInverse.elements[5])
    // Precompute view-space sun projection and motion flag once on CPU (unjittered).
    screenSun.copy(sunDirU.value).transformDirection(camera.matrixWorldInverse)
    sunDirViewU.value.copy(screenSun)
    const depth=-screenSun.z
    screenSun.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5)
    screenSun.z=depth
    sunStartU.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(worldToSun.value)
    sunStartU.value.y=1-sunStartU.value.y
    sunMat3.setFromMatrix4(worldToSun.value)
    camMat3.setFromMatrix4(camera.matrixWorld)
    viewToSunU.value.multiplyMatrices(sunMat3,camMat3)
    const ve=viewToSunU.value.elements
    ve[1]=-ve[1];ve[4]=-ve[4];ve[7]=-ve[7]
    currentVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    let moved=false
    for(let i=0;i<16;i++)if(currentVP.elements[i]!==previous.elements[i]){moved=true;break}
    hasMotionU.value=moved||world.era===1||(!after&&transit.running&&transit.velocity.value!==0)?1:0

    let jx=0, jy=0
    if(singleEra){
      const [hx,hy]=HALTON[taaFrame&(grown.value>1.01?15:7)]
      jx=hx*2*px.value.x
      jy=hy*2*px.value.y
      pe[8]=jx; pe[9]=jy
      taaFrame++
    }
    jitterNDC.value.set(jx,jy)
    ditherU.value=(ditherU.value+1)%8
    renderer.setRenderTarget(frame)
    renderer.render(world.scene,camera)
    pe[8]=0; pe[9]=0
    // Only polished floors and water look into the mirror. The concrete of 2006 does not.
    // A blurred floor may be a frame old on graphics that fall behind, except in a turn.
    const turned=heading.angleTo(camera.quaternion)
    heading.copy(camera.quaternion)
    const keep=!after&&singleEra&&!resetTAA&&grown.value>1.6&&turned<.0015&&!stale
    stale=keep
    if(world.era!==3&&!satin.value&&!keep)reflected.draw(renderer,world.scene,camera,timeU.value,!after)
    if(fading){
      // Finish the unobstructed background before the VRM changes depth,
      // so even AO, water and shafts fade with the character.
      finish(after,fade.background)
      world.scene.add(player)
      pe[8]=jx; pe[9]=jy
      renderer.setRenderTarget(frame)
      try{fade.drawPlayer(world.scene)}finally{pe[8]=0; pe[9]=0}
    }
    finish(after,output,resetTAA)
    taaLastEra=singleEra?eraId:-1
    if(fading)fade.composite(avatar.opacity)
  }

  function finish(after:boolean,output:T.RenderTarget|null,resetTAA=false){
    renderer.setRenderTarget(linearZ)
    resolveZ.render(renderer)
    // The lens opens for someone who has stopped to look at a thing within reach, never in passing:
    // a view that blurs with every step is short sight, not cinema.
    const pace=camera.position.distanceTo(stood)/Math.max(.001,deltaU.value)
    stood.copy(camera.position)
    rested=resetTAA||pace>.15?0:rested+deltaU.value
    lensU.value=output===null&&!after?rested>.9?Math.min(1,lensU.value+deltaU.value*1.4):Math.max(0,lensU.value-deltaU.value*5):0
    if(lensU.value){
      pull.value=resetTAA?1:1-Math.exp(-5*Math.max(0,deltaU.value))
      priorFocus.value=focus[focusAt].texture
      focusAt=1-focusAt
      renderer.setRenderTarget(focus[focusAt])
      focusPass.render(renderer)
      heldFocus.value=focus[focusAt].texture
    }
    renderer.setRenderTarget(aoRT)
    aoPass.render(renderer)
    renderer.setRenderTarget(rays)
    volume.render(renderer)
    renderer.setRenderTarget(flooded)
    ;(after?water!:shade).render(renderer)
    let radiance=flooded
    if(output===null){
      const histSrc=taaHistory[taaIndex]
      const histDst=taaHistory[1-taaIndex]
      taaCurTex.value=flooded.texture
      taaHistTex.value=histSrc.texture
      taaResetU.value=resetTAA?1:0
      renderer.setRenderTarget(histDst)
      taaPass.render(renderer)
      taaIndex=1-taaIndex
      radiance=histDst
    }
    sceneHDR.value=radiance.texture
    let src=radiance
    for(const rt of blur) {
      downTexel.value.set(1/src.width,1/src.height)
      downFrame.value=src.texture
      renderer.setRenderTarget(rt)
      ;(src===radiance?blurFirst:blurNext).render(renderer)
      src=rt
    }
    renderer.setRenderTarget(output)
    film.render(renderer)
  }

  return {
    // Of the scene's size: the reflection in a polished floor.
    set mirror(share:number){soft=share},
    // Drawing the hall of 2126 a second time costs shared graphics a tenth of the frame.
    set satin(on:boolean){satinDeck=on},
    resize(w:number,h:number,scale:number,inner=1) {
      const outW=Math.ceil(w*scale), outH=Math.ceil(h*scale)
      renderer.setSize(outW,outH,false)
      outPx.value.set(1/outW,1/outH)
      outRes.value.set(outW,outH)
      const width=Math.ceil(outW*inner), height=Math.ceil(outH*inner)
      grown.value=outW/width
      px.value.set(1/width,1/height)
      res.value.set(width,height)
      maxCoord.value.set(width-1,height-1)
      const aoW=Math.ceil(width/2), aoH=Math.ceil(height/2)
      aoRes.value.set(aoW,aoH)
      aoMaxCoord.value.set(aoW-1,aoH-1)
      aoRT.setSize(aoW,aoH)
      for(const rt of [frame,linearZ,flooded])rt.setSize(width,height)
      for(const rt of [present,ruins,...taaHistory])rt.setSize(outW,outH)
      fade?.background.setSize(outW,outH)
      // The history holds the finished size and outlives a change of the scene's.
      if(outW!==lastSize[0]||outH!==lastSize[1])taaLastEra=-1
      lastSize=[outW,outH]
      reflected.track.setSize(Math.ceil(width*.75),Math.ceil(height*.75))
      reflected.puddle.setSize(Math.ceil(width*soft),Math.ceil(height*soft))
      const raysW=Math.ceil(width/4), raysH=Math.ceil(height/4)
      raysRes.value.set(raysW,raysH)
      raysMaxCoord.value.set(raysW-1,raysH-1)
      rays.setSize(raysW,raysH)
      blur.forEach((rt,i)=>rt.setSize(Math.max(1,outW>>(i+1)),Math.max(1,outH>>(i+1))))
      // Another era may be compiling for these pictures in the background. It asks for their
      // formats, which are unknown from here to the next frame unless they are made at once.
      if(renderer.hasInitialized())for(const rt of [frame,reflected.track,reflected.puddle])if(rt instanceof T.RenderTarget)renderer.initRenderTarget(rt)
    },
    loadShadow:proxy?.load,
    pose:proxy?.pose,
    async prepare(world:World,progress:(step:number)=>void){
      if(world.era===2)water=makeWater(world)
      const canvases=uploadCanvases(renderer,world.scene)
      const visible=player?.visible
      if(player){
        player.visible=true
        world.scene.add(player)
      }
      // Never leave a prewarm render target bound while the active scene draws.
      renderer.setRenderTarget(frame)
      const compiled=renderer.compileAsync(world.scene,camera)
      renderer.setRenderTarget(null)
      await compiled
      progress(1)
      const mirrors=world.era===3||satinDeck&&world.era===1?undefined:reflected.draw(renderer,world.scene,camera,0,world.era!==2,true)
      renderer.setRenderTarget(null)
      await mirrors
      if(player)player.visible=!!visible
      await canvases
      progress(2)
      renderWorld(world,present)
      renderer.setRenderTarget(null)
      await gpuReady(renderer)
      progress(3)
      previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    },
    // The passes between two eras and the walker's fade. Drawn once behind the ticket,
    // right before a normal picture covers them.
    prime(){
      if(fade){
        renderer.setRenderTarget(fade.background)
        film.render(renderer)
        renderer.setRenderTarget(ruins)
        fade.composite(1)
      }
      renderer.setRenderTarget(null)
      crossing.render(renderer)
      flight.prime()
      fade?.composite(1)
      renderer.setRenderTarget(null)
    },
    draw(t:number,motion:number,world:World,next?:World){
      deltaU.value=t-timeU.value
      timeU.value=t
      motionU.value=motion
      if(transit.blend.value===0||!next){
        turn=-1
        renderWorld(world,null)
      }else{
        // Both eras are needed for the first picture, then they take turns. Once the
        // front has left the frame, only the destination remains worth drawing.
        const opening=turn<0,arrived=transit.blend.value>.93
        turn=(turn+1)%2
        if(opening||(turn===0&&!arrived)){
          renderWorld(world,present)
          presentClip.value.copy(currentVP)
        }
        if(opening||turn===1||arrived){
          const front=nose.value
          nose.value=next.era===2?-180:schedule(arrival).z
          renderWorld(next,ruins)
          nose.value=front
          ruinsClip.value.copy(currentVP)
        }
        renderer.setRenderTarget(null)
        crossing.render(renderer)
      }
      crossU.value=turn<0?0:1
      renderer.setRenderTarget(null)
      flight.draw(deltaU.value)
      previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    }
  }
}
