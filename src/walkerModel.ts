import type { Group, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { gait } from './gait'
import type { StepCycle } from './steps'

// This chunk and its texture-free mesh are requested only after the first
// platform is ready. The VRM importer, expressions and tracking stay offline.
export async function bindWalker(root:Group,feet:Vector3[]){
  const res=await fetch(import.meta.env.BASE_URL+'textures/walker.bin',{priority:'low'})
  if(!res.ok||!res.body)throw Error('Missing walker mesh')
  const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const {scene}=await new GLTFLoader().parseAsync(bytes,'')
  const mesh=scene.getObjectByName('Walker') as SkinnedMesh
  const bounds=mesh.geometry.boundingBox!
  const scale=1.69/(bounds.max.y-bounds.min.y)
  scene.scale.setScalar(scale)
  scene.position.y=.012-bounds.min.y*scale
  mesh.frustumCulled=false
  const bones=new Map(mesh.skeleton.bones.map(b=>[b.name,b]))
  const animate=gait({scene,meta:{metaVersion:'1'},humanoid:{getNormalizedBoneNode:name=>bones.get(name)??null}})
  const ankles=[bones.get('leftFoot')!,bones.get('rightFoot')!]
  root.add(scene)
  return (time:number,steps:StepCycle,crouch:number)=>{
    animate(time,steps,crouch,root)
    for(let i=0;i<2;i++)ankles[i].localToWorld(feet[i].set(0,-.085,.055))
  }
}
