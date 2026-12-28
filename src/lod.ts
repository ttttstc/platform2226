import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { nextFrame } from './startup'
import type { LodJob } from './lod.worker'
import { arrange } from './fleet'
import { puddleLevel } from './waterline'

// Largest departure from the full shape, in metres. The mirror in the floor is drawn at
// half resolution and then blurred, so it never needs the finest ones.
const errors=[.01,.035,.1,.3]
let mirrored=2
export const plainMirrors=()=>{mirrored=4}
type Item={mesh:T.Mesh,full:T.BufferGeometry,levels:T.BufferGeometry[],sphere:T.Sphere}
const items=new WeakMap<T.Scene,Item[]>()
const v=new T.Vector3()

export function suitable(o:T.Object3D):o is T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>{
  if(!(o instanceof T.Mesh)||!o.geometry.index||o instanceof T.SkinnedMesh||o.userData.near)return false
  const m=o.material as T.MeshStandardMaterial&{positionNode?:unknown}
  const {organic,sway,swim,finish,core}=m.userData
  // The bells of the piers stand a finger's width in front of a dark core.
  if(finish==='pier'||core)return false
  // Panes and lamps lie a finger's width on the shell of the 2026 nose, which must not move through them.
  if((finish==='carbody'||finish==='darkGlass')&&!o.userData.fleet)return false
  if(m.transparent||m.alphaTest||m.alphaMap||m.positionNode||organic||sway||swim||o.userData.studs||o.userData.underwater)return false
  if(o.geometry instanceof T.InstancedBufferGeometry)return false
  return o.geometry.index.count*(o.userData.fleet??(o instanceof T.InstancedMesh?o.count:1))>=1800
}

// Runs once the era can already be entered; until it is done everything stays in full.
export async function simplify(scene:T.Scene,renderer:WebGPURenderer){
  const jobs=new Map<string,{meshes:T.Mesh[],index:Uint32Array,position:Float32Array,normal:Float32Array}>()
  const found:T.Mesh[]=[]
  scene.traverse(o=>{if(suitable(o))found.push(o)})
  let since=performance.now()
  for(const o of found){
    if(performance.now()-since>4){await nextFrame();since=performance.now()}
    const g=o.geometry,index=g.index!,whole=o.userData.whole as [number,number]|undefined
    const [start,count]=whole??[0,index.count]
    const key=index.id+':'+start,known=jobs.get(key)
    if(known){known.meshes.push(o);continue}
    const p=g.attributes.position,array=index.array
    if(!array.length||!(p instanceof T.InterleavedBufferAttribute?p.data.array:p.array).length)continue
    // Only the vertices in use travel to the worker.
    const slot=new Int32Array(p.count).fill(-1),used:number[]=[],local=new Uint32Array(count)
    for(let i=0;i<count;i++){
      const a=array[start+i]
      if(slot[a]<0){slot[a]=used.length;used.push(a)}
      local[i]=slot[a]
    }
    const position=new Float32Array(used.length*3)
    used.forEach((a,i)=>{position[i*3]=p.getX(a);position[i*3+1]=p.getY(a);position[i*3+2]=p.getZ(a)})
    const normal=new Float32Array(used.length*3),n=g.attributes.normal
    if(n)used.forEach((a,i)=>{normal[i*3]=n.getX(a);normal[i*3+1]=n.getY(a);normal[i*3+2]=n.getZ(a)})
    jobs.set(key,{meshes:[o],index:local,position,normal})
    o.userData.lodVertices=used
  }
  const list=[...jobs.values()]
  if(!list.length)return
  const worker=new Worker(new URL('./lod.worker.ts',import.meta.url),{type:'module'}),done:Item[]=[]
  items.set(scene,done)
  const backend=renderer.backend as unknown as {createIndexAttribute(a:T.BufferAttribute):void}
  let id=0
  const next=()=>{
    const job=list[id]
    if(!job){worker.terminate();return}
    worker.postMessage({id,index:job.index,position:job.position,normal:job.normal,errors} satisfies LodJob,[job.index.buffer,job.position.buffer,job.normal.buffer])
  }
  worker.onmessage=({data}:MessageEvent<{levels:Uint32Array[]}>)=>{
    const {meshes}=list[id++],src=meshes[0].geometry,used=meshes[0].userData.lodVertices as number[]
    delete meshes[0].userData.lodVertices
    const wide=src.attributes.position.count>65535
    const levels=data.levels.map(l=>{
      const g=new T.BufferGeometry(),index=new (wide?Uint32Array:Uint16Array)(Math.max(3,l.length))
      for(let i=0;i<l.length;i++)index[i]=used[l[i]]
      g.attributes=src.attributes
      const attribute=new T.BufferAttribute(index,1)
      g.setIndex(attribute)
      // Static meshes skip the renderer's own update, so upload the list here.
      backend.createIndexAttribute(attribute)
      attribute.array=new (index.constructor as typeof Uint32Array)(0)
      g.userData.count=index.length
      g.boundingBox=src.boundingBox;g.boundingSphere=src.boundingSphere
      return g
    })
    for(const mesh of meshes){
      const full=mesh.geometry
      let sphere=mesh instanceof T.InstancedMesh?mesh.boundingSphere:full.boundingSphere
      if(!sphere){
        if(mesh instanceof T.InstancedMesh)mesh.computeBoundingSphere();else full.computeBoundingSphere()
        sphere=(mesh instanceof T.InstancedMesh?mesh.boundingSphere:full.boundingSphere)!
      }
      const item={mesh,full,levels,sphere}
      mesh.userData.lod=item
      if(!mesh.userData.fleet)done.push(item)
    }
    next()
  }
  worker.onerror=e=>{console.warn('level of detail',e.message);worker.terminate()}
  next()
}

export function levelAt(distance:number,focal:number,tolerance:number){
  let level=0
  for(let i=0;i<errors.length;i++)if(errors[i]*focal<tolerance*distance)level=i+1
  return level
}
// Take the coarsest level whose departure stays below the tolerance, in pixels, at this distance.
export function chooseLevels(scene:T.Scene,camera:T.PerspectiveCamera,height:number,tolerance=.8){
  const focal=camera.projectionMatrix.elements[5]*height*.5
  arrange(scene,camera,focal,tolerance,puddleLevel)
  const list=items.get(scene)
  if(!list)return
  for(const {mesh,full,levels,sphere} of list){
    const d=v.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(camera.position)-sphere.radius
    const level=levelAt(d,focal,tolerance)
    mesh.geometry=level?levels[level-1]:full
  }
}
export const mirrorLevel=(mesh:T.Mesh)=>(mesh.userData.lod as Item|undefined)?.levels[mirrored-1]
