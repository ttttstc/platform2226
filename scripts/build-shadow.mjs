// Offline only. Run node scripts/build-shadow.mjs /path/to/AvatarSample_L.vrm
// See CREDITS.md for the source and its separate VRM license.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Object3D,Vector3,Matrix4,Box3} from 'three'
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js'

const file=readFileSync(process.argv[2]||'public/AvatarSample_L.vrm')
const end=20+file.readUInt32LE(12)
const src=JSON.parse(file.toString('utf8',20,end))
const {humanoid,meta}=src.extensions.VRMC_vrm
if(meta.name!=='AvatarSample_L'||meta.allowRedistribution!==true||meta.modification!=='allowModificationRedistribution')
  throw Error('Expected the redistributable AvatarSample_L from Tokyo Platform')
function read(id){
  const a=src.accessors[id],v=src.bufferViews[a.bufferView]
  if(v.byteStride||a.sparse||v.buffer!==0)throw Error('Expected tightly packed VRM accessors')
  const ArrayType={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
  return new ArrayType(file.buffer,file.byteOffset+end+8+v.byteOffset+(a.byteOffset||0),
    a.count*({SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type]))
}

// Bake the non-zero rest rotations into world-space pivots. Their differences
// define a new skeleton whose local rotation at rest is identity on every bone.
const original=src.nodes.map(({translation,rotation,scale})=>{
  const node=new Object3D()
  if(translation)node.position.fromArray(translation)
  if(rotation)node.quaternion.fromArray(rotation)
  if(scale)node.scale.fromArray(scale)
  return node
})
src.nodes.forEach(({children},i)=>children?.forEach(c=>original[i].add(original[c])))
const bones=Object.entries(humanoid.humanBones)
const ids=new Map(bones.map(([,b],i)=>[original[b.node],i]))
function ancestor(node){
  while(node&&!ids.has(node))node=node.parent
  return ids.get(node)
}
const pivots=bones.map(([,b])=>original[b.node].getWorldPosition(new Vector3()))
const nodes=bones.map(([name])=>({name}))
const roots=[],inverse=[]
bones.forEach(([,b],i)=>{
  const pos=pivots[i].clone(),parent=ancestor(original[b.node].parent)
  inverse.push(...new Matrix4().makeTranslation(pos.clone().negate()).elements)
  if(parent===undefined)roots.push(i)
  else{
    pos.sub(pivots[parent])
    ;(nodes[parent].children??=[]).push(i)
  }
  nodes[i].translation=pos.toArray()
})

// All three skinned meshes share the same bind space. Weld UV and material
// seams, retaining only skinning. Fold spring joints into the closest human
// ancestor before quantizing, so hair, hems and fingers turn with the gait.
const xyz=[],joints=[],weights=[],faces=[]
const hip=ids.get(original[humanoid.humanBones.hips.node])
for(const node of src.nodes.filter(n=>n.mesh!==undefined)){
  const {primitives}=src.meshes[node.mesh],skin=src.skins[node.skin]
  const remap=skin.joints.map(j=>ancestor(original[j])??hip)
  const bind=read(skin.inverseBindMatrices)
  const restSkin=skin.joints.map((j,i)=>{
    const rest=original[j]
    rest.updateWorldMatrix(true,false)
    return rest.matrixWorld.clone().multiply(new Matrix4().fromArray(bind,i*16))
  })
  const a=primitives[0].attributes,base=xyz.length/3
  const p=read(a.POSITION),j=read(a.JOINTS_0),w=read(a.WEIGHTS_0)
  const point=new Vector3(),posed=new Vector3()
  for(let i=0;i<j.length;i+=4){
    const sums=new Map()
    posed.set(0,0,0)
    for(let k=i;k<i+4;k++){
      if(!w[k])continue
      const b=remap[j[k]]
      sums.set(b,(sums.get(b)||0)+w[k])
      // The VRM's wrists are slightly rotated even at rest.
      posed.addScaledVector(point.fromArray(p,i/4*3).applyMatrix4(restSkin[j[k]]),w[k])
    }
    xyz.push(posed.x,posed.y,posed.z)
    const entries=[...sums].sort((a,b)=>b[1]-a[1])
    let sum=0,total=0
    for(let k=0;k<4;k++){
      const [id,weight]=entries[k]??[0,0]
      sum+=weight
      const quantized=Math.round(255*sum)
      joints.push(id)
      weights.push(quantized-total)
      total=quantized
    }
    if(total!==255)throw Error('Skin weights do not sum to one')
  }
  for(const part of primitives){
    if(part.attributes.POSITION!==a.POSITION)throw Error('Expected shared primitive attributes')
    for(const i of read(part.indices))faces.push(base+i)
  }
}
await MeshoptSimplifier.ready
const positions=new Float32Array(xyz)
const weld=MeshoptSimplifier.generatePositionRemap(positions,3)
const [reduced,error]=MeshoptSimplifier.simplify(Uint32Array.from(faces,i=>weld[i]),positions,3,3*12500,.0015)
const used=[...new Set(reduced)]
const lookup=new Map(used.map((v,i)=>[v,i]))
const compact=(data,size)=>used.flatMap(v=>data.slice(v*size,(v+1)*size))
const points=Float32Array.from(compact(xyz,3),v=>Math.round(v*10000)/10000)
const bounds=new Box3().setFromArray(points)

// A standard single-skin GLB can use the station's existing GLTFLoader.
const accessors=[],bufferViews=[],chunks=[]
let byteLength=0
function store(data,type,count,extra={}){
  const componentType=data instanceof Float32Array?5126:data instanceof Uint16Array?5123:5121
  const bufferView=bufferViews.length
  bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:data.byteLength})
  chunks.push(Buffer.from(data.buffer),Buffer.alloc((-data.byteLength)&3))
  byteLength+=(data.byteLength+3)&~3
  return accessors.push({bufferView,componentType,type,count,...extra})-1
}
const attributes={
  POSITION:store(points,'VEC3',used.length,{min:bounds.min.toArray(),max:bounds.max.toArray()}),
  JOINTS_0:store(new Uint8Array(compact(joints,4)),'VEC4',used.length),
  WEIGHTS_0:store(new Uint8Array(compact(weights,4)),'VEC4',used.length,{normalized:true})
}
const indices=store(Uint16Array.from(reduced,v=>lookup.get(v)),'SCALAR',reduced.length)
const skin={joints:nodes.map((_,i)=>i),inverseBindMatrices:store(new Float32Array(inverse),'MAT4',bones.length)}
roots.push(nodes.push({mesh:0,skin:0,name:'Walker'})-1)
const json=JSON.stringify({
  asset:{version:'2.0',copyright:meta.authors.join(', ')},scene:0,scenes:[{nodes:roots}],nodes,
  meshes:[{primitives:[{attributes,indices,material:0}]}],materials:[{doubleSided:true}],
  skins:[skin],accessors,bufferViews,buffers:[{byteLength}]
})
const header=Buffer.from(json.padEnd((json.length+3)&~3))
const words=(...array)=>Buffer.from(new Uint32Array(array).buffer)
const glb=Buffer.concat([words(0x46546c67,2,28+header.length+byteLength,header.length,0x4e4f534a),header,
  words(byteLength,0x004e4942),...chunks])
const compressed=gzipSync(glb,{level:9})
writeFileSync('public/textures/walker.bin',compressed)
console.log({triangles:reduced.length/3,vertices:used.length,error,bones:bones.length,bytes:compressed.length})
