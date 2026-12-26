import * as T from 'three'
import {SpriteNodeMaterial} from 'three/webgpu'
import {attribute} from 'three/tsl'
import {bays,displays,face,place,screen} from './hangzhou'
import {box,paint,rod,label as stencil} from './parts'
import {batchScene} from './batch'
import {lightMaterials} from './materials'
import {oldDoors,doorOffsets,doorPositions,stopZ,transit} from './transit'

// Bound train-local eyes including the mirrored eye. The sign of n.(eye-p)
// changes at most once as a car moves along Z. Bucket those thresholds so
// visible triangles always form one contiguous interval of shared indices.
export const rowLayout=(orbital:boolean)=>orbital?[-6.95,-5.96,-4.97,-3.98,3.98,4.97,5.96,6.95]:Array.from({length:12},(_,i)=>(i-5.5)*1.241)
const cuts=[-512,-256,-128,-64,-32,-16,-8,0,8,16,32,64,128,256,512]
type Window={first:number[],last:number[]}
function carriageRanges(car:T.Group){
 const ranges=new Map<T.BufferGeometry,Window>()
 car.traverse(o=>{
  if(!(o instanceof T.Mesh)||o.material.side!==T.FrontSide||o.material.transparent)return
  const g=o.geometry as T.BufferGeometry
  const idx=g.index!,p=g.attributes.position
  const count=cuts.length
  const buckets=Array.from({length:2*count+2},()=>[] as number[])
  const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<idx.count;i+=3){
   const x=idx.getX(i),y=idx.getX(i+1),z=idx.getX(i+2)
   a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y).sub(a)
   n.fromBufferAttribute(p,z).sub(a).cross(b).negate()
   const side=n.x*(n.x>0?10:2.3)+n.y*(n.y>0?3:-4)-n.dot(a)
   let slot=count
   if(side+1024*Math.abs(n.z)<-1e-6)slot=2*count+1
   else if(n.z>0){
    for(let k=count-1;k>=0;k--)if(side+n.z*cuts[k]<-1e-6){slot=count-1-k;break}
   }else if(n.z<0){
    for(let k=0;k<count;k++)if(side+n.z*cuts[k]<-1e-6){slot=count*2-k;break}
   }
   buckets[slot].push(x,y,z)
  }
  const offsets=[0]
  for(const bucket of buckets){
   const offset=offsets[offsets.length-1]
   idx.array.set(bucket,offset);offsets.push(offset+bucket.length)
  }
  const first=offsets.slice(0,count+1).reverse()
  const last=offsets.slice(count+1,2*count+2).reverse()
  ranges.set(g,{first,last})
 })
 return ranges
}
async function rollingStock(scene:T.Scene,field:T.Data3DTexture,orbital:boolean){
  const train=new T.Group(),raw=new T.Group(),end=new T.Group()
  const prefix=orbital?'HZ_':''
  place(raw,prefix+'Coach',0,0,0)
  place(end,orbital?'HZ_Nose':'Nose',0,0,0)
  if(!orbital)place(end,'CabEnd',0,0,0)
  else{
    place(raw,'HZ_Upper',0,0,0)
    place(end,'HZ_Bridge',0,0,0)
    // A single atlas for the four stations keeps the whole deck in one batch.
    const instruments=stencil(2304,1296,c=>{
      c.scale(1.5,1.5)
      const ice='#d9e3e2',amber='#efb666',dim='#495155'
      const line=(x:number,y:number,X:number,Y:number,color=dim,w=2)=>{
        c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
      }
      const text=(str:string,x:number,y:number,size=24,color=ice)=>{
        c.font='bold '+size+'px monospace, "Microsoft YaHei"';c.fillStyle=color;c.fillText(str,x,y)
      }
      for(let i=0;i<4;i++){
        c.save();c.translate((i%2)*768,(i>>1)*432)
        c.fillStyle='#13171a';c.fillRect(0,0,768,432)
        text(['空域监视    LOCAL RADAR','牵引供电    TRACTION','气密监测    PRESSURE','垂直运输    ASCENT'][i],30,51,30,amber)
        text('HZD   /   0'+(i+1),570,48,22)
        line(30,70,738,70)
        if(i===0){
          for(let r=38;r<=152;r+=38){
            c.strokeStyle=dim;c.beginPath();c.arc(229,246,r,0,2*Math.PI);c.stroke()
          }
          for(let k=0;k<72;k++){
            const angle=k*Math.PI/36,dx=Math.sin(angle),dy=-Math.cos(angle)
            const inner=k%6===0?139:147
            line(229+inner*dx,246+inner*dy,229+152*dx,246+152*dy,k%6===0?ice:dim)
          }
          text('TRK   /   ALT',435,108,18)
          for(let a=0;a<6;a++)line(229,246,229+152*Math.cos(a*1.047),246+152*Math.sin(a*1.047))
          line(229,246,338,139,ice,3)
          for(const [j,[x,y]] of [[173,134],[282,207],[190,314]].entries()){
            c.fillStyle=j===1?amber:ice;c.fillRect(x-6,y-6,12,12);text('S'+(j+1),x+10,y+5,18)
            text('SK / 0'+(j+1),435,161+j*81,25)
            text([84,46,126][j]+' m',615,161+j*81,29,j===1?amber:ice)
            line(434,178+j*81,726,178+j*81)
          }
        }else if(i===1){
          for(let k=0;k<19;k++)line(33+k*39,104,33+k*39,386)
          for(let k=0;k<8;k++)line(33,104+k*40,735,104+k*40)
          for(let j=0;j<3;j++){
            text(['BUS A   1.50 kV','BUS B   1.48 kV','AUX     0.40 kV'][j],43,119+j*88,18,j===1?amber:ice)
            c.strokeStyle=j===1?amber:ice;c.lineWidth=4;c.beginPath()
            for(let k=0;k<700;k++)c.lineTo(33+k,153+j*88+Math.cos(k*.04+j)*12+22*Math.sin(k*.073+j)*Math.sin(k*.011))
            c.stroke()
          }
        }else if(i===2){
          text('101.3',36,196,79);text('kPa',308,194,38)
          text('O₂    20.9 %',41,264,31);text('CO₂    443 ppm',41,322,31)
          for(let k=0;k<4;k++){
            const x=429+k*80
            for(let r=0;r<15;r++){
              c.fillStyle=r>11-k%3?dim:k===2?amber:ice
              c.fillRect(x,331-16*r,55,11)
            }
            text('P'+(k+1),x+10,380,23)
          }
        }else{
          for(let k=0;k<6;k++){
            const y=116+49*k
            text('L0'+(1+k),33,y+7,25);line(114,y,572,y,dim,5)
            for(let j=0;j<13;j++)line(114+38*j,y-8,114+38*j,y+8)
            const x=114+[0,8,0,12,3,6][k]*38
            c.fillStyle=k%2?amber:ice;c.fillRect(x-9,y-13,18,26)
            text(['锁闭','上行','待命','对接','下行','上行'][k],624,y+8,24,k%2?amber:ice)
          }
        }
        c.fillStyle='#01050924'
        for(let y=0;y<432;y+=4)c.fillRect(0,y,768,1)
        c.restore()
      }
    },.86)
    for(const a of [-1,1]){
      for(let i=-1;i<10;i++){
        const z=(i-4.5)*1.931
        if(i>0&&i<9)continue
        const panel=i<0?face(raw,instruments,0,3.923,a*9.692,2.16,1.086,a>0?Math.PI:0):
          face(raw,instruments,a*1.108,3.684,z,.68,.379,-a*Math.PI/2)
        const slot=i<0?(a>0?0:3):(i+(a<0?2:0))%4
        const uv=(panel.geometry=panel.geometry.clone()).attributes.uv
        for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+(slot%2))/2,(uv.getY(k)+1-(slot>>1))/2)
      }
    }
  }
  if(orbital)end.traverse(o=>{
    if(o instanceof T.Mesh&&o.material.name==='blue')o.material=paint(0xd79128,.33,.31)
  })
  const doorRaw=new T.Group(),rowRaw=new T.Group()
  place(doorRaw,prefix+'PlugDoor',0,0,0)
  place(rowRaw,prefix+'CoachRow',0,0,0)
  const door=await batchScene(doorRaw),row=await batchScene(rowRaw)
  lightMaterials(door,field,true)
  lightMaterials(row,field,true)
  // The 48 panels share just three rigid motions relative to the consist.
  const fixed=new T.Group(),forward=new T.Group(),aft=new T.Group()
  const panels=new Map([[fixed,[] as T.Matrix4[]],[forward,[] as T.Matrix4[]],[aft,[] as T.Matrix4[]]])
  const service=stencil(1024,158,c=>{
    c.fillStyle='#10171b';c.fillRect(0,0,1024,158)
    c.fillStyle=orbital?'#ffd18a':'#ed5947';c.font='bold 94px "Microsoft YaHei"'
    c.fillText(orbital?'07   杭州东   ▸   轨道港':'杭州东     HANGZHOU EAST',31,114,962)
  },.84)
  const coachName=stencil(1536,178,c=>{
    c.fillStyle=orbital?'#272d2e':'#f5f6f3';c.fillRect(0,0,1536,178)
    c.fillStyle=orbital?'#f9b552':'#242928'
    c.font='italic bold 123px "Microsoft YaHei"';c.fillText(orbital?'HZ   /   ORBITAL    07':'和  谐  号       CRH',56,134,1410)
  })
  const route=stencil(1024,144,c=>{
    c.fillStyle='#131a1f';c.fillRect(0,0,1024,144)
    c.fillStyle='#fac066';c.font='bold 76px "Microsoft YaHei"'
    c.fillText('本站   杭州东     HANGZHOU EAST',19,101,984)
  },.8)
  for(const sign of [-1,1]){
    face(raw,service,sign*(orbital?1.702:1.657),2.171,5.85,1.422,.184,sign*Math.PI/2)
    if(!orbital)face(raw,coachName,sign*1.649,2.239,-1.232,2.223,.174,sign*Math.PI/2)
    face(raw,route,0,2.27,sign*9.672,.828,.117,sign>0?Math.PI:0)
  }
  const bridge=new T.Group(),gates:T.Group[]=[]
  const plate=paint(0x818b90,.34,.73),rubber=paint(0x292e34)
  for(const d of doorPositions){
    box(bridge,plate,-4.299,.008,d,.342,.016,1.238)
    for(const dx of [-.086,0,.086])box(bridge,rubber,-4.299+dx,.018,d,.018,.006,1.2)
  }
  const steps=await batchScene(bridge)
  scene.add(steps)
  if(orbital)for(const direction of [-1,1]){
    const set=new T.Group()
    doorPositions.forEach((d,i)=>{
      if((i%2===0?-1:1)===direction)place(set,'Gate',-3.819,0,d,Math.PI/2)
    })
    const gate=await batchScene(set)
    gate.userData.direction=direction
    gates.push(gate);scene.add(gate)
    lightMaterials(gate,field)
  }
  const rows=rowLayout(orbital),count=rows.length
  const id=stencil(1536,148*count,c=>{
    c.fillStyle=orbital?'#202829':'#ebe6d7';c.fillRect(0,0,1536,148*count)
    for(let i=0;i<count;i++)for(let j=0;j<2;j++){
      c.save();c.translate(j*768,i*148)
      const num=String(count-i).padStart(2,'0')
      const tone=orbital?'#ffbc59':'#403e3d'
      c.textAlign='center';c.fillStyle=tone
      if(!j&&!orbital){
        // CRH380B seat placard. The middle seat uses a sloped, reversed field.
        c.fillStyle='#72686a';c.beginPath();c.moveTo(318,6);c.lineTo(484,6);c.lineTo(443,142);c.lineTo(277,142);c.fill();c.fillStyle=tone
      }
      for(const [k,word] of (j?['过道','车窗']:['车窗','过道']).entries()){
        c.font='36px SimHei,"Microsoft YaHei","Noto Sans CJK SC",sans-serif';c.fillText(word,k?696:72,74)
        c.font='24px Arial';c.fillText(word==='过道'?'Aisle':'Window',k?696:72,106)
      }
      const codes=j?['D','F']:orbital?['A','C']:['A','B','C']
      codes.forEach((letter,k)=>{
        c.font=(letter==='B'?'bold ':'')+'84px "Arial Narrow",Arial,sans-serif'
        c.fillStyle=letter==='B'?'#f4eedf':tone
        c.fillText(num+letter,codes.length===2?258+k*238:206+k*171,104,151)
      })
      c.restore()
    }
  })
  for(const [i,z] of rows.entries())for(const a of [-1,1]){
    const plate=face(raw,id,a*.878,orbital?2.002:1.736,z,.292,.056,-a*Math.PI/2)
    const geo=plate.geometry=plate.geometry.clone(),uv=geo.attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+(a>0?1:0))/2,(uv.getY(k)+count-1-i)/count)
  }
  const destination=stencil(2304,270,c=>{
    c.scale(1.5,1.5)
    c.fillStyle='#111419';c.fillRect(0,0,1536,180)
    c.font='bold 106px "Microsoft YaHei"';c.fillStyle=orbital?'#8fdada':'#ef6945'
    c.fillText(orbital?'轨道港    /    07    舱压正常':'07 车      本站    杭州东',77,129,1376)
    c.fillStyle='#00000066'
    for(let k=0;k<180;k+=6)c.fillRect(0,k,1536,2)
  },.81)
  const placard=stencil(640,760,c=>{
    c.fillStyle=orbital?'#26363e':'#e3ddd0';c.fillRect(0,0,640,760)
    c.fillStyle=orbital?'#ee8f33':'#904133';c.fillRect(0,0,640,128)
    c.font='bold 64px "Microsoft YaHei"';c.fillStyle='#f6f4df'
    c.fillText(orbital?'加压程序   07':'安全乘车须知',42,88)
    for(let i=0;i<4;i++){
      c.fillStyle=orbital?'#93cace':'#4a5258';c.font='bold 46px Arial'
      c.fillText('0'+(i+1),34,220+i*143)
      c.strokeStyle=c.fillStyle;c.lineWidth=5;c.strokeRect(104,162+i*143,159,103)
      c.beginPath();c.arc(177,194+i*143,15,0,6.29);c.stroke()
      c.beginPath();c.moveTo(137,255+i*143);c.lineTo(174,216+i*143);c.lineTo(215,243+i*143);c.stroke()
      for(let j=0;j<6;j++)c.fillRect(297,172+i*143+15*j,278-(i+j)%3*31,5)
    }
  })
  const displayY=orbital?2.219:1.953
  for(const z of [-7.72,7.72]){
    face(raw,destination,0,displayY,z+.068,1.05,.135)
    face(raw,destination,0,displayY,z-.068,1.05,.135,Math.PI)
    for(const a of [-1,1])face(raw,placard,a*1.044,1.246,z+.074,.499,.596)
  }
  if(orbital){
    const seatTag=stencil(1024,256,c=>{
      c.fillStyle='#203438';c.fillRect(0,0,1024,256)
      c.fillStyle='#b8dad5';c.font='bold 86px monospace';c.fillText('OBS / 02',41,108)
      c.font='58px "Microsoft YaHei"';c.fillText('上层观测舱',44,201)
      for(let j=0;j<12;j++)c.fillRect(672+23*j,52,5+j%3*4,148)
    },.24)
    for(let i=1;i<9;i++)for(const a of [-1,1]){
      if(a<0&&i>=3&&i<=6)continue
      for(const step of [-.481,.481])for(const x of [.691,1.173]){
        face(raw,seatTag,a*x,3.584,(i-4.5)*1.931+step-.325,.231,.056,Math.PI)
      }
    }
    const display=stencil(1280,452,c=>{
      c.scale(2,2)
      c.fillStyle='#111c23';c.fillRect(0,0,640,226)
      c.fillStyle='#d7b371';c.font='bold 53px monospace';c.fillText('07   /   ORBITAL',22,62)
      c.fillStyle='#96e0dc';c.font='bold 68px "Microsoft YaHei"';c.fillText('锁定    101 kPa',26,149)
      for(let j=0;j<18;j++)c.fillRect(23+j*33,179,28,19)
    },.75)
    for(const z of rows)for(const x of [-1.155,-.646,.646,1.155])
      face(raw,display,x,.89,z-.476,.239,.112,Math.PI)
  }
  const car=await batchScene(raw),cab=await batchScene(end)
  lightMaterials(car,field,true)
  lightMaterials(cab,field,true)
  const ranges=carriageRanges(car),rowRanges=carriageRanges(row)
  const interiors:{seats:T.InstancedMesh,z:number}[]=[]
  const slices:{g:T.BufferGeometry,z:number,counts:Window,span?:number}[]=[]
  for(let j=0;j<12;j++){
    const copy=car.clone()
    copy.position.z=-17.25-20*j
    copy.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const src=o.geometry,counts=ranges.get(src)
      if(!counts)return
      const g=new T.BufferGeometry()
      g.attributes=src.attributes;g.setIndex(src.index)
      if(!src.boundingSphere)src.computeBoundingSphere()
      g.boundingSphere=src.boundingSphere
      if(!src.boundingBox)src.computeBoundingBox()
      g.boundingBox=src.boundingBox
      o.geometry=g
      slices.push({g,z:copy.position.z,counts})
    })
    for(const local of doorOffsets){
      const at=copy.position.z+local
      const slides=doorPositions.some(d=>Math.abs(d-stopZ-at)<.01)
      panels.get(slides?(local>0?forward:aft):fixed)!.push(new T.Matrix4().makeTranslation(1.568,0,at))
      panels.get(fixed)!.push(new T.Matrix4().makeRotationY(Math.PI).setPosition(-1.568,0,at))
    }
    for(const src of row.children){
      if(!(src instanceof T.Mesh))continue
      const seats=new T.InstancedMesh(src.geometry,src.material,count)
      rows.forEach((z,i)=>seats.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z)))
      const counts=rowRanges.get(src.geometry)
      if(counts){
        const g=seats.geometry=new T.BufferGeometry()
        g.attributes=src.geometry.attributes;g.setIndex(src.geometry.index)
        slices.push({g,z:copy.position.z,counts,span:7.04})
      }
      seats.computeBoundingSphere()
      interiors.push({seats,z:copy.position.z})
      copy.add(seats)
    }
    train.add(copy)
  }
  for(const [group,matrices] of panels){
    for(const src of door.children){
      if(!(src instanceof T.Mesh))continue
      const instances=new T.InstancedMesh(src.geometry,src.material,matrices.length)
      matrices.forEach((mat,i)=>instances.setMatrixAt(i,mat))
      instances.computeBoundingSphere()
      instances.castShadow=src.castShadow;instances.receiveShadow=true
      group.add(instances)
    }
    train.add(group)
  }
  const tail=cab.clone()
  cab.position.z=-7.39
  tail.position.z=-247.11
  tail.rotation.y=Math.PI
  train.add(cab,tail)
  train.position.set(-5.99,0,-140)
  scene.add(train)
  return (z:number,eye:T.Vector3)=>{
    train.position.z=z
    const open=transit.open
    for(const gate of gates)gate.position.set(-.195*Math.min(1,open*8),0,gate.userData.direction*1.541*open)
    steps.visible=open>.85
    const travel=1.334*Math.max(0,(open-.25)/.75),out=.214*Math.min(1,open*4)
    forward.position.set(out,0,-travel)
    aft.position.set(out,0,travel)
    const safe=eye.x>=-3.6&&eye.x<=3.6&&eye.y>=0&&eye.y<=2.85
    // Between x=1.53 and 1.65 the window jambs repeat at 1.30 m.
    // If a sight line moves more than one pitch through the jamb depth,
    // it hits a solid post. Use the farthest seat and include mirrored eyes.
    const threshold=10+12*(eye.x+7.55)
    for(const item of interiors){
      item.seats.visible=!safe||Math.abs(eye.z-z-item.z)<=threshold||open>0
    }
    for(const item of slices){
      const d=eye.z-z-item.z
      if(!safe||Math.abs(d)>1024){item.g.setDrawRange(0,Infinity);continue}
      const span=item.span??0
      let lo=0,hi=0
      while(lo<cuts.length&&d-span>cuts[lo])lo++
      hi=lo
      while(hi<cuts.length&&d+span>cuts[hi])hi++
      const start=item.counts.first[hi]
      item.g.setDrawRange(start,item.counts.last[lo]-start)
    }
  }
}

function steam(){
  const img=document.createElement('canvas')
  img.height=img.width=128
  const c=img.getContext('2d')!,grad=c.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(236,251,255,1)')
  grad.addColorStop(.32,'rgba(216,240,254,.62)')
  grad.addColorStop(1,'rgba(197,212,230,0)')
  c.fillStyle=grad
  c.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(img)
  const material=new SpriteNodeMaterial({map,transparent:true,depthWrite:false})
  material.positionNode=attribute('jetPosition','vec3')
  material.scaleNode=attribute('jetScale','vec2')
  material.opacityNode=attribute('jetOpacity','float')
  return ()=>{
    const g=new T.InstancedBufferGeometry()
    const quad=new T.PlaneGeometry()
    g.setIndex(quad.index);g.attributes=quad.attributes
    const attr=(name:string,size:number)=>{
      const a=new T.InstancedBufferAttribute(new Float32Array(72*size),size).setUsage(T.DynamicDrawUsage)
      g.setAttribute(name,a);return a
    }
    const pos=attr('jetPosition',3),scale=attr('jetScale',2),alpha=attr('jetOpacity',1)
    g.instanceCount=72
    g.boundingSphere=new T.Sphere(new T.Vector3(0,6,0),8)
    const mesh=new T.Mesh(g,material)
    return {pos,scale,alpha,mesh}
  }
}

export function heritageConsist(count=10){
  const coach=new T.Group(),loco=new T.Group(),door=new T.Group()
  place(coach,'Old_Coach',0,0,0)
  place(loco,'Old_Diesel',0,0,-10)
  place(door,'Old_Door',0,0,.507)
  const plate=stencil(856,152,c=>{
    c.fillStyle='#143759';c.fillRect(0,0,856,152)
    c.fillStyle='#efece1';c.fillRect(6,6,844,140)
    c.fillStyle='#163454';c.textAlign='center';c.font='bold 89px SimSun,serif'
    c.fillText('硬　座',428,107)
  })
  const stock=stencil(896,192,c=>{
    c.fillStyle='#d7c898';c.font='bold 72px SimHei,sans-serif'
    c.fillText('硬座车   YZ 25B',12,83);c.font='49px SimHei,sans-serif';c.fillText('中国铁路　　硬座',14,161)
  })
  for(const a of [-1,1])for(const end of [-1,1]){
   face(coach,stock,a*1.59,1.13,end*9.53,1.36,.296,a*Math.PI/2)
   face(coach,plate,a*1.59,1.728,end*10.676,.347,.138,a*Math.PI/2)
  }
  const engine=stencil(768,154,c=>{
    c.fillStyle='#932720';c.fillRect(0,0,768,154)
    c.fillStyle='#fff1cd';c.font='bold 124px Arial';c.textAlign='center';c.fillText('DF11',384,126)
  })
  for(const a of [-1,1]){
    face(coach,plate,a*1.586,1.201,.004,.826,.164,a*Math.PI/2)
    face(loco,engine,0,1.551,-10+a*9.839,1.116,.258,a<0?Math.PI:0)
  }
  const train=new T.Group()
  const hinges:T.Group[]=[]
  function assemble(car:T.Group,head:T.Group,leaf:T.Group){
    train.add(head)
    for(let j=0;j<count;j++){
      const z=-32.75-25.5*j
      const copy=car.clone()
      copy.position.z=z
      train.add(copy)
      for(const a of [-1,1])for(const d of [-1,1]){
        const pivot=leaf.clone(),center=z+d*11.407
        pivot.position.set(a*1.532,0,center-a*.507)
        if(a<0)pivot.rotation.y=Math.PI
        train.add(pivot)
        if(a>0&&oldDoors.some(x=>Math.abs(x-center-stopZ)<.01))hinges.push(pivot)
      }
    }
    return train
  }
  return {coach,loco,door,assemble,hinges}
}
async function heritageTraffic(scene:T.Scene,field:T.Data3DTexture){
  const {coach,loco,door,assemble,hinges}=heritageConsist()
  const parts=await Promise.all([coach,loco,door].map(x=>batchScene(x)))
  for(const part of parts)lightMaterials(part,field,true)
  const train=assemble(parts[0],parts[1],parts[2])
  train.position.set(-5.99,0,-160)
  scene.add(train)
  return ()=>{
    train.position.z=transit.position
    for(const panel of hinges)panel.rotation.y=-1.535*transit.open
  }
}
// One continuous, vertical racetrack over the clear lane. Opposing
// traffic stays on different levels. Turn only near the two empty ends.
export function flightPose(t:number,i:number){
  const q=t*.206+2*Math.PI*i/3, c=Math.cos(q)
  const yaw=Math.atan2(.15*Math.sin(q),c)
  return {x:6.236,y:3.195+1.087*c,z:51*Math.sin(q),yaw,pitch:.042*Math.sin(q),bank:.043*Math.sin(2*q)}
}
export async function operations(tech:T.Scene,techField:T.Data3DTexture,era:number){
  if(era===3)return heritageTraffic(tech,techField)
  const train=await rollingStock(tech,techField,era===1)
  if(era===0)return (_t:number,eye:T.Vector3)=>train(transit.position,eye)
  const hull=new T.Group(),rotor=new T.Group()
  place(hull,'HZ_Skiff',0,0,0)
  place(rotor,'HZ_Rotor',0,0,0)
  const craft=await batchScene(hull),prop=await batchScene(rotor)
  lightMaterials(craft,techField)
  lightMaterials(prop,techField)
  const patrol=[craft,craft.clone(),craft.clone()]
  const fans:T.Group[]=[]
  for(const unit of patrol){
    for(const a of [-1,1])for(const b of [-1,1]){
      const wheel=prop.clone()
      wheel.position.set(a*.881,0,b*.691)
      unit.add(wheel);fans.push(wheel)
    }
    tech.add(unit)
  }
  const cab=new T.Group()
  place(cab,'HZ_Lift',0,0,0)
  const label=paint(0xd98122,.44,.51)
  for(const s of [-1,1]){
    box(cab,label,0,1.734,s*.957,1.95,.093,.044)
    for(const d of [-1,1]){
      box(cab,label,d*.971,.637,s*.974,.118,.656,.04)
      for(const h of [.485,.69,.833])rod(cab,paint(0xb5b8bc,.28,.72),d*.972,h,s*.997,d*.972,h,s*1.011,.018,6)
    }
    for(let k=0;k<9;k++)box(cab,paint(0xb6daef,.28,.16,1.88),-.847+k*.213,.371,s*.977,.167,.032,.044)
  }
  const frame=paint(0xc7ccc9,.42,.34),seam=paint(0x181917,.62,.21),nickel=paint(0xafb2b0,.35,.75)
  const plate=document.createElement('canvas')
  plate.width=2048;plate.height=128
  const ctx=plate.getContext('2d')!
  ctx.fillStyle='#d4d0bf';ctx.fillRect(0,0,2048,128)
  ctx.fillStyle='#1c2225';ctx.font='900 83px monospace'
  ctx.fillText('HZ–07',92,94)
  ctx.font='bold 50px "Microsoft YaHei", sans-serif'
  ctx.fillText('加压舱    /    PRESSURIZED    ·    04 PAX',452,83)
  ctx.fillRect(391,15,6,98)
  ctx.fillStyle='#d58a24';ctx.fillRect(1550,0,498,128)
  ctx.fillStyle='#22252a'
  for(let j=0;j<6;j++){
    const u=1550+j*77
    ctx.beginPath();ctx.moveTo(u,128);ctx.lineTo(u+51,0);ctx.lineTo(u+89,0);ctx.lineTo(u+38,128);ctx.fill()
  }
  const markings=new T.CanvasTexture(plate)
  markings.anisotropy=8;markings.colorSpace=T.SRGBColorSpace
  const badge=new T.MeshStandardMaterial({map:markings,roughness:.54,metalness:.23})
  for(const s of [-1,1]){
    box(cab,frame,0,1.725,s*.981,2.036,.161,.039)
    face(cab,badge,0,1.725,s*1.002,1.985,.124,s>0?0:Math.PI)
    for(const y of [.493,.865,1.616,1.826]){
      box(cab,frame,0,y,s*.958,2.032,.021,.025)
      for(const a of [-.957,-.498,0,.498,.957])rod(cab,nickel,a,y,s*.969,a,y,s*.984,.012,8)
    }
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.49
      for(const a of [-1,1]){
        box(cab,frame,x+a*.217,1.28,s*.974,.021,.501,.027)
        box(cab,nickel,x,1.28+a*.265,s*.976,.393,.018,.023)
        for(const y of [1.04,1.52])rod(cab,nickel,x+a*.211,y,s*.984,x+a*.211,y,s*.997,.012,8)
        box(cab,seam,x+a*.221,.687,s*.976,.008,.241,.008)
      }
      box(cab,frame,x,.929,s*.961,.383,.058,.027)
      for(let j=0;j<5;j++)box(cab,j===0?label:nickel,x-.137+j*.069,.929,s*.979,.046,.016,.009)
    }
    for(const a of [-1,1]){
      const x=a*1.046
      rod(cab,nickel,x,.914,s*1.063,x,1.53,s*1.063,.021,12)
      for(const y of [.914,1.53])rod(cab,frame,x,y,s*.947,x,y,s*1.063,.034,10)
      box(cab,seam,a*.623,.206,s*.764,.455,.186,.134)
      for(let j=0;j<7;j++)box(cab,nickel,a*.623-.173+j*.058,.206,s*.836,.017,.146,.015)
    }
  }
  const cabin=await batchScene(cab)
  lightMaterials(cabin,techField)
  const vapor=steam()
  const lifts=bays.map((z,i)=>{
    const panel=document.createElement('canvas')
    panel.width=512;panel.height=248
    const display=new T.CanvasTexture(panel)
    display.colorSpace=T.SRGBColorSpace
    display.anisotropy=8
    const base=new T.Group()
    base.position.set(1.14,0,z+1.72)
    base.rotation.y=.51
    tech.add(base)
    face(base,new T.MeshBasicMaterial({map:display}),0,1.23,.302,.479,.228)
    const c=panel.getContext('2d')!
    let previous=-1
    function status(phase:number){
      const second=Math.floor(phase)
      if(second===previous)return
      previous=second
      const orange='#ffb645',cyan='#94dddc'
      c.fillStyle='#0a1117';c.fillRect(0,0,512,248)
      c.fillStyle='#25343f';c.fillRect(0,0,512,53)
      c.font='bold 31px monospace';c.fillStyle='#dfedf2'
      c.fillText('HZE / L0'+(i+1),18,37)
      c.fillText('T−'+String((48-second+2)%48).padStart(2,'0')+' s',356,37)
      c.fillStyle=phase<23?orange:cyan
      c.font='bold 65px "Microsoft YaHei",sans-serif'
      c.fillText(phase<2?'准备发射':phase<6?'正在上行':phase<18?'舱体离站':phase<23?'正在回落':'停靠锁定',18,144)
      c.font='bold 21px monospace'
      c.fillText('GUIDE  /  04     PRESSURE  /  MPa',19,185)
      const thrust=Math.max(0,1-Math.abs(phase-4)/3,1-Math.abs(phase-21)/3)
      for(let j=0;j<31;j++){
        c.fillStyle=j<9+Math.floor(19*thrust)?orange:'#28404b'
        c.fillRect(18+j*15.5,203,11,23)
      }
      display.needsUpdate=true
    }
    status((56-i*8)%48)
    const car=cabin.clone(),jet=vapor(),exhaust=jet.mesh
    tech.add(car,exhaust)
    car.position.set(0,.56,z)
    exhaust.position.z=z
    return {car,exhaust,status,jet}
  })
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=384
  const c=canvas.getContext('2d')!
  screen(c,0)
  const matrix=new T.CanvasTexture(canvas)
  matrix.colorSpace=T.SRGBColorSpace
  matrix.anisotropy=8
  const live=new T.MeshBasicMaterial({map:matrix,color:0xe0ded4})
  for(const z of displays)for(const s of [-1,1])face(tech,live,0,4.085,z+s*.083,4.16,1.04,s===1?0:Math.PI)
  let second=-1
  return function traffic(t:number,eye:T.Vector3){
    train(transit.position,eye)
    patrol.forEach((unit,i)=>{
      const p=flightPose(t,i)
      unit.position.set(p.x,p.y,p.z)
      unit.rotation.set(p.pitch,p.yaw,p.bank,'YXZ')
    })
    fans.forEach((wheel,i)=>wheel.rotation.y=t*(i%2?-48:48))
    if(second!==Math.floor(t)){
      second=Math.floor(t)
      screen(c,second)
      matrix.needsUpdate=true
    }
    lifts.forEach(({car,exhaust,status,jet},j)=>{
      const phase=(t+56-j*8)%48
      status(phase)
      const rise=T.MathUtils.clamp((phase-2)/4,0,1)
      const fall=T.MathUtils.clamp((23-phase)/5,0,1)
      const y=.56+11.4*Math.min(rise,fall)**2
      car.position.y=y
      car.visible=y<10.6
      exhaust.visible=(phase>1.2&&phase<6.3)||(phase>18.3&&phase<23.5)
      if(!exhaust.visible)return
      const power=T.MathUtils.smoothstep(phase,1.2,2)*(1-T.MathUtils.smoothstep(phase,22.8,23.5))
      for(let k=0;k<72;k++){
        const f=((k%18)/18+t*1.6)%1
        const a=k*47.17+Math.floor(t*1.6+(k%18)/18)*4.42
        const distance=f*2.8
        const plume=distance*.112+Math.max(distance-y,0)*.74
        const d=(.128+f*.92)*power
        jet.scale.setXY(k,d,d*(1.5-f*.36))
        jet.alpha.setX(k,.44*(1-Math.floor(f*18)/18)**1.3)
        jet.pos.setXYZ(k,(k<36?-1:1)*1.25+Math.cos(a)*plume,Math.max(.14,y-distance-.083),(Math.floor(k/18)%2?1:-1)*.745+Math.sin(a)*plume)
      }
      jet.pos.needsUpdate=jet.scale.needsUpdate=jet.alpha.needsUpdate=true
    })
  }
}
