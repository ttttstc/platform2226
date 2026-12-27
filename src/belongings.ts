import * as T from 'three'
import { random, rod } from './parts'

// Things passengers have left on seats, lockers and the deck of a 2126 coach.
const cloth=(color:number,finish='seatFabric')=>{
  const m=new T.MeshStandardMaterial({color,roughness:.9,metalness:0})
  m.userData.finish=finish
  return m
}

/** A stuffed fabric volume: bulging sides, a slumped top and pulled folds. */
function stuffed(w:number,h:number,d:number,seed:number,slump=.12,fold=.008){
  const g=new T.BoxGeometry(2,2,2,18,12,12)
  const p=g.attributes.position,v=new T.Vector3(),r=random(seed)
  const a=r()*6,b=r()*6,c=r()*6
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    // Superellipsoid: flat enough to stand, round enough to look filled.
    const k=(v.x**4+v.y**4+v.z**4)**-.25
    v.multiplyScalar(k)
    const crease=Math.sin(v.x*9+a+2.2*Math.sin(v.y*4+b))*Math.sin(v.z*5+c+v.y*3)
    const top=Math.max(0,v.y)
    const sag=slump*top*(1-v.x*v.x*.6)*(.7+.3*Math.sin(v.x*3+a))
    v.x*=1+.05*(1-top)
    p.setXYZ(i,v.x*w/2+crease*fold,(v.y-sag+1)*h/2+crease*fold*.5,v.z*d/2+crease*fold)
  }
  g.computeVertexNormals()
  return g
}

export function belongings(root:T.Group,seats:T.Vector3[]){
  const r=random(2126)
  const olive=cloth(0x5c5f4a),rust=cloth(0x8a4a2c),navy=cloth(0x33445a),sand=cloth(0x9a8f79),slate=cloth(0x50565b)
  const dark=cloth(0x1f2326),steel=cloth(0xa9adab,'brushed')
  steel.metalness=.8;steel.roughness=.35
  const put=(geometry:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,ry=0,rx=0,rz=0)=>{
    const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);root.add(m);return m
  }
  const duffel=(x:number,y:number,z:number,mat:T.Material,ry:number,s=1)=>{
    const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;g.scale.setScalar(s);root.add(g)
    g.add(new T.Mesh(stuffed(.5,.25,.25,Math.floor(r()*1e6)),mat))
    for(const a of [-.12,.12]){
      for(let i=0;i<8;i++){
        const p=(t:number)=>[a+Math.sin(t*Math.PI)*.012,.16+Math.sin(t*Math.PI)*.16,-.125+t*.25] as const
        const [x0,y0,z0]=p(i/8),[x1,y1,z1]=p((i+1)/8)
        rod(g,dark,x0,y0,z0*1.05,x1,y1,z1*1.05,.009,5)
      }
    }
    rod(g,steel,-.19,.226,0,.19,.226,0,.0035,5)
  }
  const pack=(x:number,y:number,z:number,mat:T.Material,ry:number,rx=0)=>{
    const g=new T.Group();g.position.set(x,y,z);g.rotation.set(rx,ry,0);root.add(g)
    g.add(new T.Mesh(stuffed(.29,.43,.17,Math.floor(r()*1e6),.05),mat))
    const pocket=new T.Mesh(stuffed(.23,.2,.08,Math.floor(r()*1e6),.08,.005),mat);pocket.position.set(0,.045,.085);g.add(pocket)
    for(const a of [-.08,.08])for(let i=0;i<6;i++){
      const p=(t:number)=>[a,.07+t*.31,-.085-Math.sin(t*Math.PI)*.035] as const
      const [x0,y0,z0]=p(i/6),[x1,y1,z1]=p((i+1)/6);rod(g,dark,x0,y0,z0,x1,y1,z1,.012,5)
    }
    rod(g,dark,-.04,.425,-.05,.04,.425,-.05,.008,5)
  }
  const jacket=(x:number,y:number,z:number,mat:T.Material,ry:number)=>{
    for(let i=0;i<3;i++)put(stuffed(.36-i*.03,.045,.27-i*.02,Math.floor(r()*1e6),.35,.009),mat,x+(r()-.5)*.02,y+i*.03,z+(r()-.5)*.02,ry+(r()-.5)*.14)
  }
  const flask=(x:number,y:number,z:number,mat:T.Material)=>{
    put(new T.CylinderGeometry(.034,.034,.19,18),mat,x,y+.095,z);put(new T.CylinderGeometry(.026,.03,.035,16),dark,x,y+.207,z)
  }
  const free=seats
  const mats=[olive,rust,navy,sand,slate]
  for(let i=0,k=1;k<free.length;i++,k+=3+Math.floor(r()*3)){
    const p=free[k],mat=mats[i%mats.length]
    if(i%3===0)pack(p.x,p.y+.5,p.z+.1,mat,(r()-.5)*.4,-.2)
    else if(i%3===1)jacket(p.x,p.y+.5,p.z+.16,mat,r()*.5)
    else duffel(p.x+(r()-.5)*.04,p.y+.5,p.z+.16,mat,(r()-.5)*.3,.8)
  }
  for(const [k,mat] of [[4,steel],[11,rust],[19,steel]] as const){
    const p=free[k];if(p)flask(p.x-.02,p.y+.5,p.z+.12,mat)
  }
}
