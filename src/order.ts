import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'

type Item={object:T.Object3D,geometry:T.BufferGeometry,groupOrder:number,renderOrder:number,id:number}
type Sorted=T.Object3D&{sortAt?:number,sortBy?:number,sortCentre?:T.Vector3|null}
const eye=new T.Vector3(),v=new T.Vector3()
let turn=0

// Merged shapes all have their origin in the same place, so the renderer cannot tell
// which is nearer. Go by the middle of each: what stands in front then hides the rest
// before that is shaded. Only the first and last layers, depth and sky, stay fixed.
export function nearestFirst(renderer:WebGPURenderer){
  const distance=(o:Sorted)=>{
    if(o.sortAt===turn)return o.sortBy!
    o.sortAt=turn
    if(o.sortCentre===undefined){
      const g=(o as T.Mesh).geometry
      const box=o instanceof T.InstancedMesh?undefined:g.boundingBox
      const sphere=o instanceof T.InstancedMesh?o.boundingSphere:g.boundingSphere
      if(!box&&!sphere)return o.sortBy=1e6 // Not measured yet: ask again next time.
      o.sortCentre=box?box.getCenter(new T.Vector3()):sphere!.center.clone()
    }
    return o.sortBy=v.copy(o.sortCentre!).applyMatrix4(o.matrixWorld).distanceToSquared(eye)
  }
  const fixed=(order:number)=>order<-5||order>5
  renderer.setOpaqueSort(((a:Item,b:Item)=>{
    if(a.groupOrder!==b.groupOrder)return a.groupOrder-b.groupOrder
    if(a.renderOrder!==b.renderOrder&&(fixed(a.renderOrder)||fixed(b.renderOrder)))return a.renderOrder-b.renderOrder
    return distance(a.object)-distance(b.object)||a.id-b.id
  }) as never)
}
export function sortFrom(camera:T.Camera){turn++;eye.setFromMatrixPosition(camera.matrixWorld)}
