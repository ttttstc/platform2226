import { CanvasTexture, CompressedTexture, Mesh, type Object3D, type Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { transposeProbes } from './probeLayout'

const uploaded=new WeakSet<Texture>()

// Once the visitor is walking, other eras are built between two frames.
// scheduler.yield() resumes ahead of rendering, so a chain of short batches
// would still hold the picture for seconds. Work instead within a slice of
// each frame, and take a larger slice when somebody is waiting for the result.
let slice:(()=>number)|null=null,sliceStart=0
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
    if(map instanceof CanvasTexture || map instanceof CompressedTexture)maps.add(map)
  })
  let pixels=0
  for(const map of maps){
    if(uploaded.has(map))continue
    uploaded.add(map)
    renderer.initTexture(map)
    const img=map.image as {width?:number,height?:number}|undefined
    const w=img?.width??map.mipmaps?.[0]?.width??0
    const h=img?.height??map.mipmaps?.[0]?.height??0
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

// Pages does not consistently transfer arbitrary binary assets with gzip.
export const kitsByEra=['hangzhou','orbital','summer','legacy']
export const probesByEra=['daylight','orbital','afterlight','legacy']
const queued=new Map<string,Promise<ArrayBuffer>>()

export function prefetchStation(era:number){
  for(const file of [kitsByEra[era]+'.glb',probesByEra[era]+'.bin']){
    const job=fetchStation(file,'low')
    queued.set(file,job)
    // Defer optional errors until the individual world consumes the request.
    void job.catch(()=>{})
  }
}
export function stationBytes(file:string){
  const job=queued.get(file)
  queued.delete(file)
  return job??fetchStation(file,'high')
}
async function fetchStation(file:string,priority:RequestPriority){
  const base=import.meta.env.BASE_URL
  if(import.meta.env.PROD&&globalThis.DecompressionStream){
    const probe=file.endsWith('.bin')
    const r=await fetch(base+'textures/start/'+(probe?'planes-':'')+file,{priority})
    if(r.ok&&r.body){
      const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      return probe?transposeProbes(new Uint8Array(bytes),bytes.byteLength/8).buffer:bytes
    }
  }
  const raw=await fetch(base+file,{priority})
  if(!raw.ok)throw Error('Missing station asset '+file)
  return raw.arrayBuffer()
}
