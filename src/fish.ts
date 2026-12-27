import * as T from 'three'
import { clamp, float, fract, instanceIndex, positionLocal, sin, vec3 } from 'three/tsl'
import { random } from './parts'
import { trackLevel } from './waterline'
import { breeze } from './patina'

export function undulateTSL(){
  const part=clamp(float(.46).sub(positionLocal.z),0,1)
  const id=float(instanceIndex)
  const beat=breeze.mul(float(7.4).add(fract(id.mul(.732)).mul(3.7))).add(id.mul(1.798))
  const dx=float(.014).add(part.mul(part).mul(.158)).mul(sin(beat.sub(part.mul(4.6))))
  return positionLocal.add(vec3(dx,0,0))
}

function body(){
  const p:number[]=[],ix:number[]=[],rgb:number[]=[]
  // Longitudinal sections run from the snout back to the caudal peduncle.
  const shape=[[.5,.014],[.44,.071],[.28,.093],[.052,.088],[-.16,.053],[-.314,.022]]
  for(const [z,w] of shape){
    for(let i=0;i<10;i++){
      const a=i*Math.PI*.2,c=.76-.37*Math.sin(a)
      const j=p.length/3,k=i===9?j-9:j+1
      p.push(w*Math.cos(a),1.13*w*Math.sin(a),z)
      rgb.push(c,c,c)
      if(j>=10)ix.push(j,j-10,k,k,j-10,k-10)
    }
  }
  function fin(points:number[][]){
    const n=p.length/3
    for(const v of points){p.push(...v);rgb.push(.51,.54,.58)}
    ix.push(n,n+1,n+2,n,n+2,n+3)
  }
  for(const d of [-1,1]){
    fin([[0,0,-.29],[.09*d,.025*d,-.54],[.035*d,0,-.48],[0,0,-.444]])
    fin([[.07*d,0,.245],[.169*d,-.024,.059],[.134*d,-.031,.04],[.05*d,0,.106]])
  }
  fin([[0,.058,.17],[0,.157,.021],[0,.077,-.119],[0,.041,-.161]])
  const g=new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

// Each fish steers for itself: it keeps near a few neighbours of its shoal,
// leaves room around its body, turns back before the bank and, now and then,
// hangs still or darts away. The shoal drifts along the channel at its own pace.
export function shoals(root:T.Group){
  const rng=random(903761)
  const groups=[
    [5.95,4.9,3.15,17], [6.16,-6.65,3.34,13], [-5.9,3.18,3.23,22],
    [-6.08,15,5,15], [6.19,23,4.33,9], [5.96,-32,5.2,16], [-5.96,34,3.69,16]
  ]
  const shoal=groups.map(([x,z,r,count],id)=>({x,z,r,phase:id*2.3+rng()*6,fish:Array.from({length:count},(_,i)=>({
    x:x+(rng()-.5)*1.7,z:z+(rng()-.5)*r*1.6,yaw:rng()*6.28,turn:0,speed:.2,cruise:.15+.2*rng(),
    depth:.136+.316*rng(),y:0,mood:0,until:rng()*6,stray:rng()*6.28,
    size:i===0?.398:.129+.16*rng(),tint:i===0?0xee7226:rng()<.18?0x53847a:0x142e2e
  }))}))
  const all=shoal.flatMap(s=>s.fish)
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.35})
  m.userData={organic:true,swim:true}
  const school=new T.InstancedMesh(body(),m,all.length)
  school.userData.underwater=true
  school.instanceMatrix.setUsage(T.DynamicDrawUsage)
  school.receiveShadow=true
  school.frustumCulled=false
  all.forEach((f,i)=>school.setColorAt(i,new T.Color(f.tint)))
  root.add(school)
  const pose=new T.Object3D()
  let last=0
  return (t:number)=>{
    const dt=Math.min(.05,Math.max(0,t-last))
    last=t
    let index=0
    for(const s of shoal){
      // Two unrelated periods, so the drift never closes into a loop.
      const cx=s.x+.5*Math.sin(t*.061+s.phase*1.7)
      const cz=s.z+s.r*(.55*Math.sin(t*.043+s.phase)+.35*Math.sin(t*.0271+s.phase*2.1))
      for(const f of s.fish){
        if(t>f.until){
          const r=rng()
          f.mood=r<.2?.18:r>.94?3.4:.7+rng()*.8
          f.until=t+(f.mood>2?.35+rng()*.4:1.4+rng()*4.5)
          f.stray+=(rng()-.5)*(f.mood>2?2.6:1.7)
        }
        let dx=(cx-f.x)*.5+Math.sin(f.stray)*.55,dz=(cz-f.z)*.34+Math.cos(f.stray)*.75
        for(const o of s.fish){
          if(o===f)continue
          const ax=f.x-o.x,az=f.z-o.z,d2=ax*ax+az*az
          if(d2>1.1)continue
          const room=(f.size+o.size)*.85,near=Math.max(0,room*room-d2)/(d2+.004)
          dx+=ax*near*2.4+Math.sin(o.yaw)*.09
          dz+=az*near*2.4+Math.cos(o.yaw)*.09
        }
        // The banks stand about 1.3 m to either side of the channel.
        const side=f.x-s.x
        if(Math.abs(side)>.95)dx-=Math.sign(side)*(Math.abs(side)-.95)*7
        let error=Math.atan2(dx,dz)-f.yaw
        error-=Math.round(error/6.28318)*6.28318
        const rate=Math.max(-3.2,Math.min(3.2,error*(f.mood>2?4:1.5)))
        f.turn+=(rate-f.turn)*Math.min(1,dt*3.6)
        f.yaw+=f.turn*dt
        f.speed+=(f.cruise*f.mood-f.speed)*Math.min(1,dt*(f.mood>2?7:1.3))
        f.x=Math.max(s.x-1.3,Math.min(s.x+1.3,f.x+Math.sin(f.yaw)*f.speed*dt))
        f.z+=Math.cos(f.yaw)*f.speed*dt
        const deep=trackLevel-f.depth+.05*Math.sin(t*.37+f.stray*3+f.size*90)
        const climb=(deep-(f.y||deep))
        f.y=(f.y||deep)+climb*Math.min(1,dt*1.2)
        pose.position.set(f.x,f.y,f.z)
        // Lean into the turn and let the head swing a little with the tail.
        pose.rotation.set(-climb*2,f.yaw+.05*Math.sin((5+f.speed*9)*t+index),-f.turn*.16,'YXZ')
        pose.scale.setScalar(f.size)
        pose.updateMatrix()
        school.setMatrixAt(index++,pose.matrix)
      }
    }
    school.instanceMatrix.needsUpdate=true
  }
}
