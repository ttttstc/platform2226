import * as T from 'three'
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu'
import { buildModel, preloadKit, boundaries } from './hangzhou'
import { batchScene, configureWebGPU } from './batch'
import { isMobile } from './device'
import { sectionStation } from './visibility'
import { ageMaps, breeze } from './patina'
import { stationUI, StartupError } from './ui'
import { coachPicture, illuminate, lightCoach } from './illumination'
import { nose,trainSpeed } from './daylight'
import { checkTextureSupport, readTexture, refineTextures } from './pictures'
import { coatingsOf, skyOf, texturesOf } from './assets'
import { loadCoatings, loadSurfaces, scuffMap, setScuffMap } from './surface'
import { compressCanvases, prewarmCompression, releaseCompression, releaseUploadedCpuMemory } from './compress'
import { perfMonitor } from './perf'
import { chooseLevels, plainMirrors, simplify } from './lod'
import { adaptiveQuality } from './quality'
import { nearestFirst } from './order'
import { showWhole } from './fleet'
import { lightMaterials, loadProbes } from './materials'
import { moods,optics } from './optics'
import { walker } from './walk'
import { operations } from './operations'
import { dust } from './dust'
import { windfall } from './windfall'
import { pondPlants } from './pond'
import { riverGrass } from './rivergrass'
import { preloadPlants } from './plantAtlas'
import { shoals } from './fish'
import { arrival,coachCenters,oldCenters,schedule,stopZ,transit,years } from './transit'

import { nextFrame, paceBackground, prefetchStation, yieldPage } from './startup'

const params=new URLSearchParams(location.search)
const requestedYear=years.indexOf(Number(params.get('year')))
const first=requestedYear<0?3:requestedYear
transit.select(first,false)
const showPerf=params.get('perf')==='1'
const ui=stationUI(first===2)

async function boot() {
  void preloadKit(first)
  const canvas=document.querySelector('canvas')!
  const camera=new T.PerspectiveCamera(61,innerWidth/innerHeight,.045,420)
  camera.coordinateSystem=T.WebGPUCoordinateSystem
  ;(camera as unknown as {_reversedDepth:boolean})._reversedDepth=true
  let renderer:WebGPURenderer
  try {
    renderer=new WebGPURenderer({canvas,powerPreference:'high-performance',reversedDepthBuffer:true,trackTimestamp:true})
  } catch(error) {
    throw new StartupError('webgpu', '', error)
  }
  // The page has asked for the device already, before any of the scripts had arrived.
  const early=(globalThis as {earlyDevice?:Promise<object|null>}).earlyDevice
  const adapterReady=Promise.resolve(early).then(device=>{
    if(device)Object.assign((renderer.backend as unknown as {parameters:object}).parameters,{device})
    return renderer.init()
  }).then(()=>{
    if(!(renderer.backend as {isWebGPUBackend?:boolean}).isWebGPUBackend)throw new StartupError('webgpu')
    checkTextureSupport(renderer)
  },error=>{throw new StartupError('webgpu','',error)})
  ui.progress(2)
  const textures=new Map<string,Promise<T.Texture>>()
  let loaded=0,initial=true
  function texture(name:string){
    if(!textures.has(name))textures.set(name,readTexture(name).then(map=>{
      if(initial)ui.progress(2+Math.min(32,++loaded*1.4))
      return map
    }))
    return textures.get(name)!
  }
  const shared=ageMaps(Promise.resolve())
  const compressionReady=adapterReady.then(()=>prewarmCompression(renderer))
  // Post-processing film/crossing passes perform display sRGB encoding and
  // sRGB-space grain themselves, so write directly to the swapchain.
  renderer.outputColorSpace=T.LinearSRGBColorSpace
  nearestFirst(renderer)
  // A lost WebGPU device can leave pending startup work unanswered.
  let lost=false
  const onLost=()=>{
    lost=true
    ui.fail(new StartupError('lost'))
  }
  renderer.onDeviceLost=onLost
  let maxTexDim=4096
  const filter=new PMREMGenerator(renderer)
  const stage=()=>initial?yieldPage():nextFrame()
  const progress=(value:number)=>{if(initial)ui.progress(value)}
  const queue=years.map((_,i)=>(first+i+1)%years.length).filter(i=>i!==first)
  async function construct(era:number){
    const future=era===2,orbital=era===1
    const [sky,probes,weather]=await Promise.all([
      texture(skyOf(era)),loadProbes(future,orbital,era===3),shared,Promise.all([preloadKit(era),era===3?preloadPlants(texture,'leaves'):undefined]),
      loadSurfaces(texture,era),
      loadCoatings(texture,coatingsOf(era)),adapterReady
    ])
    if(initial){
      // First-year transfers have completed. Overlap the other kits with shader compilation.
      queue.forEach(prefetchStation)
      maxTexDim=(renderer.backend as unknown as {device?:{limits?:{maxTextureDimension2D?:number}}}).device?.limits?.maxTextureDimension2D??4096
      configureWebGPU(isMobile?Math.min(4096,maxTexDim):maxTexDim)
    }
    progress(36)
    await stage()
    const raw=await buildModel(era)
    progress(43)
    await stage()
    const model=await batchScene(raw)
    const scene=new T.Scene()
    let nature:(t:number)=>void=()=>{}
    if(future){
      await stage()
      pondPlants(model)
      await stage()
      await riverGrass(model)
      const fish=shoals(model),leaves=windfall(model)
      nature=t=>{fish(t);leaves(t)}
      nature(0)
    }
    progress(51)
    await compressionReady
    const scuffs=scuffMap()
    await compressCanvases([model],initial&&scuffs instanceof T.CanvasTexture
      ? [{texture:scuffs,hint:'singleChannel',colorSpace:'linear',apply:setScuffMap}]:[])
    progress(56)
    await stage()
    probes.userData.orbital=orbital
    probes.userData.legacy=era===3
    probes.userData.ruin=future
    const coach=future?undefined:coachPicture()
    if(coach){
      renderer.initRenderTarget(coach)
      probes.userData.cabin=coach.texture
    }
    lightMaterials(model,probes,false,future?weather:undefined)
    scene.add(model)
    const view=await sectionStation(model)
    progress(61)
    await stage()
    const sun=await illuminate(scene,renderer,sky,view,filter,i=>progress(62+6*i),future,orbital,era===3)
    await stage()
    const traffic=future?undefined:await operations(scene,probes,era)
    const particles=orbital?undefined:dust(scene,sun)
    progress(79)
    return {era,scene,sun,sky,probes,traffic,nature,particles,coach}
  }

  type Stage=Awaited<ReturnType<typeof construct>>
  const worlds:Stage[]=[]
  transit.ready=era=>!!worlds[era]
  const current=await construct(first),weather=await shared
  const film=optics(renderer,camera,current,weather)
  const perf=perfMonitor(renderer,showPerf,layout)
  ui.bindPerf(()=>perf.toggle())
  document.getElementById('toggleStats')!.onclick=()=>ui.togglePerf()
  ui.syncPerf(perf.visible)
  const quality=adaptiveQuality(renderer,()=>layout())
  // F or the buttons still choose the drawn reflection.
  if(quality.shared){
    ui.setReflections(true)
    plainMirrors()
    film.mirror=.42
    film.satin=true
  }
  const walk=walker(canvas,camera,ui)
  const {gate}=ui
  gate.onEnter(()=>{
    // The train seen from the ticket is the one now braking along the platform.
    if(!transit.future)transit.times[first]=8.4
    walk.listen()
  })
  if(import.meta.env.DEV)Object.assign(window,{station:{walk,transit,worlds,renderer,camera,quality,moods}})
  let prevMode=transit.mode
  boundaries(prevMode)
  let platformLens=61
  function layout() {
    const vw=window.visualViewport?.width??innerWidth
    const vh=window.visualViewport?.height??innerHeight
    camera.aspect=vw/vh
    camera.fov=camera.aspect<1
      ? T.MathUtils.clamp(68+(1-camera.aspect)*28,67,84)
      : T.MathUtils.clamp(63-(camera.aspect-1)*10,48,63)
    platformLens=camera.fov
    camera.updateProjectionMatrix()
    const auto=Math.min(isMobile?1.35:1.6,devicePixelRatio,Math.sqrt((isMobile?1250000:3500000)/(vw*vh)))
    const scale=(!isMobile && perf.pixelRatio) || auto
    perf.drawn=!isMobile&&perf.pixelRatio?1:quality.inner
    film.resize(vw,vh,Math.min(scale,maxTexDim/Math.max(vw,vh)),!isMobile&&perf.pixelRatio?1:quality.inner)
  }
  const width=innerWidth,height=innerHeight,dpr=devicePixelRatio
  quality.guess(Math.min(3500000,width*height*Math.min(1.6,dpr)**2))
  layout()
  // The visitor can walk as soon as the selected year has final-quality light,
  // shadows, interior, mirrors and post-processing. Keep other kits off its path.
  async function prepare(world:Stage){
    await film.prepare(world,i=>progress(80+5*i))
    worlds[world.era]=world
    // The simplifier still reads the shapes; their copies in memory go after that.
    void simplify(world.scene,renderer).catch(console.warn).then(()=>releaseUploadedCpuMemory(renderer,[world.scene],[world.sky,world.probes]))
    performance.mark('station-'+years[world.era]+'-ready')
  }
  walk.update(0,0)
  await prepare(current)
  initial=false
  paceBackground(()=>gate.waiting?48:transit.pending>=0?34:12)
  let warming=false,unlit=true
  // The inside of the coach is photographed once the platform can be walked.
  async function lightInterior(world:Stage){
    const {coach,era}=world
    if(!coach)return
    const middle=era===3?oldCenters[2]:coachCenters[2],eye=new T.Vector3(-5.99,era===3?2.27:1.5,middle)
    await lightCoach(world.scene,renderer,filter,eye,coach,()=>{
      // Another era may be on screen: put its train back after every face.
      const front=nose.value
      nose.value=stopZ
      world.traffic?.(transit.railSeconds,eye,stopZ)
      showWhole(world.scene)
      return ()=>{
        nose.value=front
        world.traffic?.(transit.railSeconds,camera.position)
      }
    })
  }
  // Full pictures: of the era on screen, then of the one coming, then the rest. The GPU
  // encoders go when every era has all of its own.
  async function refine(){
    await refineTextures(()=>[...texturesOf(transit.mode),...texturesOf(transit.pending>=0?transit.pending:transit.next)])
    if(!queue.length&&!warming)await releaseCompression()
  }
  async function warm(){
    if(warming||lost)return
    if(unlit){
      unlit=false;warming=true
      try{await lightInterior(current)}catch(error){console.warn(error)}
      if(!queue.length)filter.dispose()
      warming=false
      return
    }
    if(!queue.length)return
    const requested=queue.indexOf(transit.pending>=0?transit.pending:transit.next)
    const [era]=queue.splice(Math.max(0,requested),1)
    warming=true
    try{
      const world=await construct(era)
      await lightInterior(world)
      await prepare(world)
      if(!queue.length)filter.dispose()
      else void refine()
    }catch(error){
      console.error(error)
      // A failed optional world must not hide an already usable station or
      // drain unrelated worlds from the queue on subsequent animation frames.
      transit.failed.add(era)
    }finally{
      warming=false
      if(!queue.length)void refine()
    }
  }
  if(lost)return
  if(width!==innerWidth||height!==innerHeight||dpr!==devicePixelRatio)layout()
  window.addEventListener('resize',layout)
  window.visualViewport?.addEventListener('resize',layout)
  let prev=performance.now(),elapsed=0,dustTime=0,primed=0,rehearsed=false
  function frame(now:number) {
    const dt=Math.max(0,Math.min((now-prev)*.001,.072))
    prev=now
    if(document.hidden) {
      requestAnimationFrame(frame)
      return
    }
    // Nobody sees the station behind the ticket. Draw it a few times so that the
    // first real frame is ready, then leave the machine to the other eras.
    if(gate.waiting&&++primed>8){
      if((unlit||queue.length)&&!warming)void warm()
      requestAnimationFrame(frame)
      return
    }
    elapsed+=dt
    if(!gate.waiting)transit.advance(dt,walk.z)
    if(prevMode!==transit.mode)boundaries(prevMode=transit.mode)
    breeze.value=elapsed
    ui.display(elapsed,transit.age.value,transit.future)
    dustTime+=dt*(transit.running?Math.min(1,transit.velocity.value/trainSpeed):1)
    const world=worlds[transit.mode],next=worlds[transit.next]
    world.particles?.(transit.future?elapsed:dustTime)
    world.nature(elapsed)
    if(transit.blend.value>0&&next){
      next.nature(elapsed)
      // The era behind the front keeps its own timetable, not that of the train on screen.
      const {open,position}=transit
      transit.open=0;transit.position=schedule(arrival).z
      next.traffic?.(arrival,camera.position)
      transit.open=open;transit.position=position
    }
    const lens=transit.occupied?Math.max(70,platformLens):platformLens
    if(camera.fov!==lens){
      camera.fov=T.MathUtils.damp(camera.fov,lens,7.5,dt)
      if(Math.abs(camera.fov-lens)<.005)camera.fov=lens
      camera.updateProjectionMatrix()
    }
    const speed=walk.update(dt,elapsed)
    film.pose?.(walk.player,elapsed,walk.steps,walk.crouch)
    nose.value=transit.position
    world.traffic?.(transit.railSeconds,camera.position)
    perf.setFuture(transit.age.value>=.5)
    if(!rehearsed&&(primed>2||!gate.waiting)){
      rehearsed=true
      film.prime()
    }
    perf.begin(now)
    chooseLevels(world.scene,camera,canvas.height,quality.detail)
    if(transit.blend.value>0&&next)chooseLevels(next.scene,camera,canvas.height,quality.detail)
    quality.begin()
    film.draw(elapsed,speed,world,next)
    quality.end()
    perf.end(now)
    quality.frame(now,!queue.length&&!warming&&transit.blend.value===0)
    // Compile one world at a time, prioritising a requested destination.
    if((unlit||queue.length)&&!warming&&transit.seconds<0&&elapsed>.5)void warm()
    requestAnimationFrame(frame)
  }
  frame(prev)
  ui.progress(100)
  ui.ready()
  void film.loadShadow?.()
  void refine()
}
boot().catch(error=>{
  void releaseCompression()
  console.error(error)
  ui.fail(error)
})
