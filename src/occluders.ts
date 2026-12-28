import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { suitable } from './lod'

export type Occluder={depth:T.Mesh,source?:T.Mesh}
const material=()=>new MeshBasicNodeMaterial({fog:false,colorWrite:false})

// Prime early Z in the existing scene pass with position-only draws.
// Copy actual triangles, never boxes: gaps in the roof, rails and gates matter.
// The depth is that of the full shape. A shape that can be drawn simplified lies a
// finger's width behind it then, so it gets a draw of its own that can be left out.
export function stationOccluders(root:T.Group){
  const fixed:number[]=[],found:Occluder[]=[],shader=material()
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
  const add=(positions:number[],source?:T.Mesh)=>{
    if(!positions.length)return
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    const depth=new T.Mesh(geometry,shader)
    depth.renderOrder=-10
    depth.matrixAutoUpdate=false
    depth.visible=false
    depth.frustumCulled=!!source
    found.push({depth,source})
  }
  for(const mesh of root.children){
    if(!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || !mesh.visible)continue
    const m=mesh.material
    if(m.side!==T.FrontSide || m.transparent || !m.depthWrite || m.alphaTest ||
       m.polygonOffset || m.positionNode || m.userData.organic)continue
    const g=mesh.geometry as T.BufferGeometry
    if(!g.index)continue
    const p=g.attributes.position.array, ix=g.index.array
    const own=suitable(mesh)?[] as number[]:undefined,positions=own??fixed
    const [start,count]=mesh.userData.whole as [number,number]|undefined??[0,ix.length]
    let area=0
    for(let i=start;i<start+count;i+=3){
      const j=ix[i]*3, k=ix[i+1]*3, l=ix[i+2]*3
      a.fromArray(p,j)
      // Small details and distant buildings cost more to submit than they save.
      if(Math.abs(a.x)>16 || Math.abs(a.z)>80)continue
      b.fromArray(p,k).sub(a)
      c.fromArray(p,l).sub(a)
      const size=b.cross(c).lengthSq()
      if(size<.01)continue // area < 0.05 m²
      area+=Math.sqrt(size)/2
      positions.push(a.x,a.y,a.z,p[k],p[k+1],p[k+2],p[l],p[l+1],p[l+2])
    }
    if(own&&area>4)add(own,mesh)
  }
  add(fixed)
  return found
}
