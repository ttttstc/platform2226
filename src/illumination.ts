import * as T from 'three'
import { CubeRenderTarget, NodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import {
  Fn, cameraProjectionMatrix, cameraViewMatrix, distance, dot, exp, float, mat3, max,
  min, mix, normalize, positionGeometry, shadow as createShadowNode, smoothstep, texture, uniform, varying, vec2, vec3, vec4
} from 'three/tsl'
import { grunge } from './weathering'
import { winterSun, solarPower, skyRadianceTSL, sunDir, summerSun, summerPower } from './daylight'
import { createEclipseSky, turbulence } from './singularity'
import { transit } from './transit'
import { gpuReady, uploadCanvases, yieldPage } from './startup'
import { isMobile } from './device'
import { sortFrom } from './order'

// Directional shadows here are opaque depth-only (PCFShadowMap, no transmitted color),
// so omit the unused 8192x4096 RGBA8 color attachment (128 MiB per scene).
function depthOnlyShadowNode(light:T.DirectionalLight, lightShadow:T.DirectionalLightShadow) {
  const node=createShadowNode(light,lightShadow) as unknown as {
    setupRenderTarget:(s:T.LightShadow,b:any)=>{shadowMap:T.RenderTarget,depthTexture:T.DepthTexture}
  }
  node.setupRenderTarget=(s,builder)=>{
    const depthTexture=new T.DepthTexture(s.mapSize.width,s.mapSize.height)
    depthTexture.name='ShadowDepthTexture'
    depthTexture.compareFunction=builder.renderer.reversedDepthBuffer
      ? T.GreaterEqualCompare : T.LessEqualCompare
    const shadowMap=builder.createRenderTarget(s.mapSize.width,s.mapSize.height,{count:0})
    shadowMap.depthTexture=depthTexture
    return {shadowMap,depthTexture}
  }
  return node
}

function skyDome(panorama:T.Texture,future:boolean,orbital=false,legacy=false) {
  const sunVec=future?summerSun:sunDir
  const sunNode=uniform(sunVec)
  const transitNode=uniform(future?new T.Vector4(-1,0,0,0):transit.field.value)
  const dir=varying(positionGeometry,'vSkyDir')
  const material=new NodeMaterial()
  material.side=T.BackSide
  material.depthWrite=false
  material.fog=false
  material.vertexNode=Fn(()=>{
    const viewDir=mat3(cameraViewMatrix).mul(positionGeometry)
    const p=cameraProjectionMatrix.mul(vec4(viewDir,1))
    return vec4(p.xy,0,p.w)
  })()
  const eclipseSky=future?null:createEclipseSky(turbulence(),sunNode,transitNode)
  material.fragmentNode=Fn(()=>{
    const ray=normalize(dir)
    const d=distance(ray,sunNode)
    const hdr=max(skyRadianceTSL(panorama,sunVec,ray,future,orbital),vec3(0))
    const disc=vec3(1,.94,.82).mul(float(.006).div(d.mul(d).add(.002)).add(smoothstep(.005,.008,d).oneMinus().mul(35)))
    if(future){
      // Separate the neutral scattering in cumulus clouds from blue sky.
      const clouds=smoothstep(.46,.93,hdr.r.div(max(.001,hdr.b)))
      const clear=mix(vec3(.097,.41,1.04),vec3(.012,.146,.69),smoothstep(.02,.75,ray.y))
      const blue=clear.mul(float(.67).add(min(2,hdr.b).mul(1.34)))
      return vec4(min(mix(blue,hdr.mul(vec3(1.83,2.02,2.26)),clouds).add(disc),vec3(42)),1)
    }
    // Rolls of cloud seen from below, closing up towards the horizon.
    const flat=ray.xz.div(max(.09,ray.y.add(.11)))
    const stratus=(uv:any,lod:number)=>texture(grunge(),uv).level(float(lod)).r
    if(legacy){
      // An unbroken but high layer of stratus, its rolls and gaps to be seen right down to the roofs.
      const roll=stratus(flat.mul(vec2(.034,.046)),2).mul(.52)
        .add(stratus(flat.mul(vec2(.11,.15)).add(.4),1.5).mul(.3))
        .add(stratus(flat.mul(.38),1).mul(.18))
      const thickness=smoothstep(.34,.72,roll)
      const cloud=mix(vec3(.255,.285,.33),vec3(.64,.66,.685),thickness)
      const veil=vec3(1,.944,.87).mul(exp(d.mul(-2.8)).mul(.16))
      return vec4(eclipseSky!(ray,mix(vec3(.47,.5,.54),cloud,smoothstep(-.04,.05,ray.y)).add(veil)),1)
    }
    if(!orbital){
      // Morning light on thin cloud, photographed. Only a trace of haze is left at the horizon.
      const high=mix(vec3(.19,.4,.78),hdr.mul(vec3(.38,.46,.65)),.82)
      const air=mix(vec3(.36,.47,.62),high,smoothstep(-.02,.2,ray.y))
      // Thin, pale banks of cloud, without which the low sky is one flat tint.
      const bank=stratus(flat.mul(vec2(.05,.075)).add(.17),1.5).mul(.55).add(stratus(flat.mul(vec2(.16,.23)).add(.6),1).mul(.3)).add(stratus(flat.mul(.47),1).mul(.15))
      const thin=smoothstep(.38,.7,bank)
      const base=mix(air.mul(vec3(.66,.86,.93)),vec3(.62,.71,.78),thin.mul(.66))
      const halo=vec3(1,.851,.678).mul(float(.034).div(d.mul(d).add(.014)).add(smoothstep(.007,.009,d).oneMinus().mul(38)))
      const glow=vec3(1,.78,.61).mul(min(vec3(.53),hdr.mul(.049))).mul(exp(d.mul(-2.9)))
      return vec4(eclipseSky!(ray,base.add(halo).add(glow)),1)
    }
    // An even, clean blue behind the photographed clouds, whose own light and shade is drawn out.
    const clouds=smoothstep(.46,.93,hdr.r.div(max(.001,hdr.b)))
    const clear=mix(vec3(.28,.45,.69),vec3(.115,.25,.51),smoothstep(.0,.6,ray.y))
    const blue=clear.mul(float(.72).add(min(1.2,hdr.b).mul(1.2)))
    const lit=dot(hdr,vec3(.21,.72,.07))
    const cumulus=hdr.mul(vec3(1.83,2.02,2.26)).mul(mix(.62,1.08,smoothstep(.25,1.1,lit)))
    const sky=min(mix(blue,cumulus,clouds).add(disc),vec3(42))
    // Low clouds lie behind more air and are darker than the bright ones overhead.
    const low=mix(vec3(.6,.7,.84),vec3(1),smoothstep(.0,.24,ray.y))
    return vec4(eclipseSky!(ray,sky.mul(low)),1)
  })()
  const sky=new T.Mesh(new T.SphereGeometry(1,48,24),material)
  sky.frustumCulled=false
  sky.renderOrder=1000
  return sky
}

// Use the final reflection shader during the probe capture too. The empty
// target contributes no light until the station has been filtered into it.
// Three r187 filters the 384px faces to a 256px PMREM ending at 8px.
function reflectionTarget() {
  const target=new CubeRenderTarget(256,{
    type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,
    colorSpace:T.LinearSRGBColorSpace,depthBuffer:false,generateMipmaps:false
  })
  target.texture.isPMREMTexture=true
  target.texture.mipmapsAutoUpdate=false
  const levels:T.CompressedTextureMipmap[]=[]
  for(let size=target.width;size>=8;size>>=1){
    levels.push({width:size,height:size} as T.CompressedTextureMipmap)
  }
  target.texture.mipmaps=levels
  return target
}

// Photograph the surroundings of one point and filter them for every roughness.
async function photograph(scene:T.Scene,renderer:WebGPURenderer,filter:PMREMGenerator,at:T.Vector3,into:CubeRenderTarget,pose?:()=>()=>void){
  const cube=new CubeRenderTarget(384,{type:T.HalfFloatType})
  const capture=new T.CubeCamera(.05,385,cube)
  capture.position.copy(at)
  capture.updateMatrixWorld()
  const undo=pose?.()
  renderer.setRenderTarget(cube)
  const compiled=renderer.compileAsync(scene,capture.children[0] as T.Camera)
  renderer.setRenderTarget(null)
  undo?.()
  await Promise.all([compiled,uploadCanvases(renderer,scene)])
  return async()=>{
    // One face at a time: the first also draws the shadow map, and all six in a
    // single submission would freeze an era that is already on screen.
    capture.coordinateSystem=renderer.coordinateSystem
    capture.updateCoordinateSystem()
    for(let i=0;i<6;i++){
      const back=pose?.()
      renderer.setRenderTarget(cube,i)
      renderer.render(scene,capture.children[i] as T.Camera)
      renderer.setRenderTarget(null)
      back?.()
      await gpuReady(renderer)
      await yieldPage()
    }
    return async()=>{
      filter.fromCubemap(cube.texture,into)
      await gpuReady(renderer)
      cube.dispose()
    }
  }
}

// What the windows and fittings of a coach reflect while one sits inside it.
export function coachPicture(){return reflectionTarget()}
export async function lightCoach(scene:T.Scene,renderer:WebGPURenderer,filter:PMREMGenerator,at:T.Vector3,into:CubeRenderTarget,pose:()=>()=>void){
  await filter.compileCubemapShader()
  await(await(await photograph(scene,renderer,filter,at,into,pose))())()
}

export async function illuminate(scene:T.Scene, renderer:WebGPURenderer, panorama:T.Texture,
                           select:(camera:T.Camera,target:T.RenderTarget|null)=>void,
                           filter:PMREMGenerator,progress:(step:number)=>void,future=false,orbital=false,legacy=false) {
  const dusk=new T.Color(.27,.36,.49), night=new T.Color(.037,.082,.106)
  if(future)dusk.setRGB(.255,.529,.83)
  if(legacy)dusk.setRGB(.42,.46,.51)
  const fog=scene.fog=new T.FogExp2(dusk,.0076)
  let captured=false
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    sortFrom(camera)
    if(captured)select(camera,renderer.getRenderTarget())
    const fade=future?0:transit.field.value.y
    fog.color.lerpColors(dusk,night,fade)
    fog.density=future?.0079:(orbital?.0036:.0021)+.002*fade
  }
  const sun=new T.DirectionalLight(future?summerPower:solarPower,legacy?winterSun:1)
  sun.position.copy(future?summerSun:sunDir).multiplyScalar(128)
  sun.castShadow=true
  const {shadow}=sun
  const backend=renderer.backend as unknown as {device?:{limits:{maxTextureDimension2D:number}}}
  const max=backend.device?.limits.maxTextureDimension2D??8192
  const w=Math.min(isMobile?4096:8192,max)
  // An overcast sky has no edge to its shade: a coarse map, read a metre wide.
  if(legacy)shadow.mapSize.set(768,384)
  else shadow.mapSize.set(w,w/2)
  Object.assign(shadow.camera,{left:-46,right:46,bottom:-22,top:24,near:2,far:223})
  if(future)Object.assign(shadow.camera,{left:-54,right:54,bottom:-38,top:38})
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias=legacy?.4:.008
  shadow.bias=legacy?-.0022:-.000013
  shadow.radius=legacy?3.6:1.58
  shadow.autoUpdate=false
  shadow.needsUpdate=true
  ;(shadow as unknown as {shadowNode?:unknown}).shadowNode=depthOnlyShadowNode(sun,shadow)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  scene.add(sun,sun.target,skyDome(panorama,future,orbital,legacy))

  // Pre-filter the sunlit station itself, including emission and baked bounce,
  // for the view-dependent reflections in glass and brushed metal.
  const radiance=reflectionTarget()
  renderer.initRenderTarget(radiance)
  scene.environment=radiance.texture
  scene.environmentIntensity=0
  progress(0)
  await filter.compileCubemapShader()
  const shoot=await photograph(scene,renderer,filter,new T.Vector3(2,1.57,8.4),radiance)
  progress(1)
  const develop=await shoot()
  captured=true
  await gpuReady(renderer)
  progress(2)
  await develop()
  scene.environmentIntensity=future?.88:1.09
  await gpuReady(renderer)
  return sun
}
