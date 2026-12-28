import * as T from 'three'
import { levelAt } from './lod'

// The coaches of a train are the same shapes over and over. Whichever of them can be
// drawn alike in this frame, at the same level of detail and with the same faces
// turned to the eye, go to the graphics unit in one call.
export type Member={matrices:T.Matrix4[],sphere:T.Sphere,start:number,count:number,hidden:boolean,version:number}
type Slot=T.InstancedMesh&{sortCentre?:T.Vector3}
type Part={slots:Slot[],own:T.BufferGeometry[],drawn:string[],members:Member[]}
const fleets=new WeakMap<T.Scene,Part[]>()
const room=8

export function member(src:T.Mesh,matrices:T.Matrix4[]):Member{
  const g=src.geometry
  if(!g.boundingSphere)g.computeBoundingSphere()
  const sphere=new T.Sphere().makeEmpty(),one=new T.Sphere()
  for(const m of matrices)sphere.union(one.copy(g.boundingSphere!).applyMatrix4(m))
  return {matrices,sphere,start:0,count:Infinity,hidden:false,version:0}
}

export function addPart(scene:T.Scene,parent:T.Object3D,src:T.Mesh,members:Member[]){
  const total=members.reduce((n,m)=>n+m.matrices.length,0),g=src.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  const part:Part={slots:[],own:[],drawn:[],members}
  for(let i=0;i<Math.min(room,members.length);i++){
    const own=new T.BufferGeometry()
    own.attributes=g.attributes;own.setIndex(g.index)
    own.boundingBox=g.boundingBox;own.boundingSphere=g.boundingSphere
    const slot:Slot=new T.InstancedMesh(own,src.material,total)
    slot.instanceMatrix.setUsage(T.DynamicDrawUsage)
    slot.castShadow=src.castShadow;slot.receiveShadow=src.receiveShadow
    slot.frustumCulled=false
    slot.name=src.name
    // Every copy is moved along the track only.
    slot.userData={...src.userData,fleet:Math.max(...members.map(m=>m.matrices.length)),minY:g.boundingBox!.min.y}
    slot.sortCentre=new T.Vector3()
    part.slots.push(slot);part.own.push(own);part.drawn.push('')
    parent.add(slot)
  }
  const list=fleets.get(scene)??[]
  fleets.set(scene,[...list,part])
  spread(part)
}

function fill(part:Part,i:number,key:string,ids:number[],geometry:T.BufferGeometry){
  const slot=part.slots[i]
  slot.visible=ids.length>0
  slot.geometry=geometry
  const name=key+'|'+ids.map(id=>id+'.'+part.members[id].version).join()
  if(part.drawn[i]===name)return
  part.drawn[i]=name
  let n=0
  slot.sortCentre!.set(0,0,0)
  for(const id of ids){
    const m=part.members[id]
    slot.sortCentre!.addScaledVector(m.sphere.center,1/ids.length)
    for(const matrix of m.matrices)slot.setMatrixAt(n++,matrix)
  }
  slot.count=n
  slot.instanceMatrix.needsUpdate=true
}

// Everything in full, with all calls in use: for pictures taken from elsewhere, and for
// the first compilation.
function spread(part:Part){
  const {slots,own,members}=part
  slots.forEach((_,i)=>{
    own[i].setDrawRange(0,Infinity)
    fill(part,i,'whole',members.flatMap((_m,id)=>id%slots.length===i?[id]:[]),own[i])
  })
}
export function showWhole(scene:T.Scene){fleets.get(scene)?.forEach(spread)}

const frusta=[new T.Frustum(),new T.Frustum()]
const mirror=new T.PerspectiveCamera(),clip=new T.Matrix4(),ball=new T.Sphere()
export function arrange(scene:T.Scene,camera:T.PerspectiveCamera,focal:number,tolerance:number,floor:number){
  const parts=fleets.get(scene)
  if(!parts)return
  // The floor shows them too: keep what either the eye or its reflection can see.
  camera.updateMatrixWorld()
  mirror.copy(camera,false)
  const q=camera.quaternion
  mirror.quaternion.set(-q.x,q.y,-q.z,q.w)
  mirror.position.y=2*floor-camera.position.y
  mirror.updateMatrixWorld()
  const reversed=(camera as unknown as {reversedDepth:boolean}).reversedDepth
  ;[camera,mirror].forEach((c,i)=>frusta[i].setFromProjectionMatrix(
    clip.multiplyMatrices(camera.projectionMatrix,c.matrixWorldInverse),T.WebGPUCoordinateSystem,reversed))
  for(const part of parts){
    const {slots,own,members}=part,lod=slots[0].userData.lod as {levels:T.BufferGeometry[]}|undefined
    slots[0].parent!.updateWorldMatrix(true,false)
    const world=slots[0].parent!.matrixWorld
    const groups=new Map<string,{ids:number[],level:number,start:number,count:number}>()
    members.forEach((m,id)=>{
      if(m.hidden)return
      ball.copy(m.sphere).applyMatrix4(world)
      if(!frusta[0].intersectsSphere(ball)&&!frusta[1].intersectsSphere(ball))return
      const level=lod?levelAt(ball.center.distanceTo(camera.position)-ball.radius,focal,tolerance):0
      const start=level?0:m.start,count=level?Infinity:m.count
      if(!count)return
      const key=level+':'+start+':'+count,known=groups.get(key)
      if(known)known.ids.push(id);else groups.set(key,{ids:[id],level,start,count})
    })
    const list=[...groups.entries()]
    // More kinds than calls: the last one takes the rest, complete and in full.
    if(list.length>slots.length){
      const rest=list.splice(slots.length-1).flatMap(([,g])=>g.ids)
      list.push(['rest',{ids:rest,level:0,start:0,count:Infinity}])
    }
    slots.forEach((_,i)=>{
      const entry=list[i]
      if(!entry){fill(part,i,'',[],own[i]);return}
      const [key,g]=entry
      if(!g.level)own[i].setDrawRange(g.start,g.count)
      fill(part,i,key,g.ids,g.level?lod!.levels[g.level-1]:own[i])
    })
  }
}
