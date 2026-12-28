import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

export type LodJob={id:number,index:Uint32Array,position:Float32Array,normal:Float32Array,errors:number[]}
// Leaves out only what is smaller than each error, in metres, and keeps every
// remaining vertex where it was, so all levels share one vertex buffer.
self.onmessage=async({data}:MessageEvent<LodJob>)=>{
  await MeshoptSimplifier.ready
  const {id,index,position,normal,errors}=data
  let from=index
  const levels=errors.map(error=>{
    // A normal that turns by a radian counts as five centimetres, so hard edges survive.
    from=MeshoptSimplifier.simplifyWithAttributes(from,position,3,normal,3,[.05,.05,.05],null,0,error,['ErrorAbsolute','Prune','Permissive'])[0]
    return from
  })
  self.postMessage({id,levels},{transfer:[...new Set(levels.map(l=>l.buffer as ArrayBuffer))].filter(b=>b!==index.buffer)})
}
