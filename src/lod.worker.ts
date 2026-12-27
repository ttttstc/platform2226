import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

export type LodJob={id:number,index:Uint32Array,position:Float32Array,errors:number[]}
// Leaves out only what is smaller than each error, in metres, and keeps every
// remaining vertex where it was, so all levels share one vertex buffer.
self.onmessage=async({data}:MessageEvent<LodJob>)=>{
  await MeshoptSimplifier.ready
  const {id,index,position,errors}=data
  let from=index
  const levels=errors.map(error=>{
    from=MeshoptSimplifier.simplify(from,position,3,0,error,['ErrorAbsolute','Prune','Permissive'])[0]
    return from
  })
  self.postMessage({id,levels},{transfer:[...new Set(levels.map(l=>l.buffer as ArrayBuffer))].filter(b=>b!==index.buffer)})
}
