import { CanvasTexture, Mesh, type Object3D, type Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js'
import { kitsByEra, probesByEra } from './assets'
import { unpackField, unpackKit } from './pack'

const uploaded=new WeakSet<Texture>()

// Once the visitor is walking, other eras are built between two frames.
// scheduler.yield() resumes ahead of rendering, so a chain of short batches
// would still hold the picture for seconds. Work instead within a slice of
// each frame, and take a larger slice when somebody is waiting for the result.
let slice:(()=>number)|null=null,sliceStart=0
// Until then there is only the ticket to keep moving: three would rest a frame after every 8 ms.
Object.assign(globalThis,{compileSlice:()=>40})
export function paceBackground(budget:()=>number){
  slice=budget
  // Read by the shader compiler of three, see vite.config.ts.
  Object.assign(globalThis,{compileSlice:budget})
  sliceStart=performance.now()
}
export function nextFrame(){
  return new Promise<void>(resolve=>{
    const resume=()=>{sliceStart=performance.now();resolve()}
    if(document.hidden)setTimeout(resume,0)
    // Leave the frame callback first, so that the picture is submitted before more work.
    else requestAnimationFrame(()=>setTimeout(resume,0))
  })
}

// A microtask would continue inside the same long task. Return control to
// the browser between CPU batches so input and the loading sign can update.
export function yieldPage() {
  if(slice)return performance.now()-sliceStart<slice()?Promise.resolve():nextFrame()
  // scheduler.yield avoids nested timer clamping while keeping input responsive.
  const scheduler=(globalThis as any).scheduler
  return scheduler?.yield ? scheduler.yield() as Promise<void> : new Promise<void>(resolve=>setTimeout(resolve,0))
}

// Upload the generated signs, posters and foliage while shaders compile. Large
// canvas transfers between draw calls would stall the next pipeline compile.
export async function uploadCanvases(renderer:WebGPURenderer,root:Object3D) {
  const maps=new Set<Texture>()
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    const map=o.material.map
    if(map instanceof CanvasTexture)maps.add(map)
  })
  let pixels=0
  for(const map of maps){
    if(uploaded.has(map))continue
    uploaded.add(map)
    renderer.initTexture(map)
    const img=map.image as {width?:number,height?:number}|undefined
    const w=img?.width??0
    const h=img?.height??0
    pixels+=w*h
    if(pixels>=4*1024*1024){
      pixels=0
      await yieldPage()
    }
  }
  await gpuReady(renderer)
}

// Don't queue another whole scene behind outstanding GPU work. Wait for
// submitted GPU work without forcing a synchronous readback.
export async function gpuReady(renderer:WebGPURenderer) {
  const backend=renderer.backend as unknown as {device?:{queue?:{onSubmittedWorkDone:()=>Promise<void>}}}
  if(backend.device?.queue) await backend.device.queue.onSubmittedWorkDone()
}

// index.html may already have asked for the files of the first era (scripts/pack-start.mjs).
const early:Map<string,Promise<Response>>=(globalThis as any).early??new Map()
export function grab(url:string,priority:RequestPriority='high'){
  const job=early.get(url)
  early.delete(url)
  return job??fetch(url,{priority})
}
const decoder=new ZSTDDecoder()
// The full length comes first, see scripts/squeeze.mjs.
export async function unzip(data:ArrayBuffer){
  await decoder.init()
  return decoder.decode(new Uint8Array(data,4),new DataView(data).getUint32(0,true))
}

const queued=new Map<string,Promise<ArrayBuffer>>()
export function prefetchStation(era:number){
  for(const file of [kitsByEra[era]+'.glb',probesByEra[era]+'.bin']){
    const job=fetchStation(file,'low')
    queued.set(file,job)
    // Defer optional errors until the individual world consumes the request.
    void job.catch(()=>{})
  }
}
export async function stationBytes(file:string){
  const job=queued.get(file)
  queued.delete(file)
  const bytes=await (job??fetchStation(file,'high'))
  if(!import.meta.env.PROD)return bytes
  const flat=await unzip(bytes)
  return file.endsWith('.bin')?unpackField(flat,192*12,4).buffer:unpackKit(flat)
}
async function fetchStation(file:string,priority:RequestPriority){
  const path=import.meta.env.PROD?'packed/'+file.replace('.glb','.kit').replace('.bin','.light'):file
  const r=await grab(import.meta.env.BASE_URL+path,priority)
  if(!r.ok)throw Error('Missing station asset '+file)
  return r.arrayBuffer()
}
