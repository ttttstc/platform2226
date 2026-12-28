import { coachLettering, locoLettering, rearEnd, roundRoof, trainNumbers } from './platform2006'
import * as T from 'three'
import {SpriteNodeMaterial} from 'three/webgpu'
import {attribute} from 'three/tsl'
import {bays,displays,face,lakeAdvert,place,screen,seatScale} from './hangzhou'
import {box,paint,rod,ledText,label as stencil} from './parts'
import { belongings } from './belongings'
import {batchScene} from './batch'
import {addPart,member,type Member} from './fleet'
import {lightMaterials} from './materials'
import {craftAt,craftStep} from './daylight'
import {oldDoors,doorOffsets,doorPositions,schedule,stopZ,transit} from './transit'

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
// One seat to the left of the aisle, two to the right.
const singleAndPair=[-.86,.646,1.155]
let seatScreen:T.Material|undefined
// Seats are instanced per coach; only their displays are baked into the shell.
function seat(g:T.Object3D,spots:T.Vector3[],x:number,y:number,z:number){
  spots.push(new T.Vector3(x,y,z))
  seatScreen??=seatScreens()
  const panel=face(g,seatScreen,x,y+.9,z-.4415,.228,.128,Math.PI)
  // Four pages share one atlas; neighbours rarely show the same one.
  const page=Math.abs(Math.round(x*7+z*5+y))%4
  const uv=(panel.geometry=panel.geometry.clone()).attributes.uv
  for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+page%2)/2,(uv.getY(k)+1-(page>>1))/2)
}
async function rollingStock(scene:T.Scene,field:T.Data3DTexture,orbital:boolean){
  const train=new T.Group(),raw=new T.Group(),end=new T.Group()
  const spots:T.Vector3[]=[],near=new T.Group(),far=new T.Group()
  const prefix=orbital?'HZ_':''
  place(raw,prefix+'Coach',0,0,0)
  place(end,orbital?'HZ_Nose':'Nose',0,0,0)
  if(!orbital)place(end,'CabEnd',0,0,0)
  else{
    for(const name of ['HZ_Upper','HZ_Cabin']){place(near,name,0,0,0);place(far,name+'Far',0,0,0)}
    // Right-hand pairs continue past the stair well on the lower deck.
    for(const z of [-2.83,-1.88,-.93,.02,.97,1.92,2.87])for(const x of [.646,1.155])seat(raw,spots,x,0,z)
    for(let i=1;i<9;i++)for(const q of [-.481,.481])for(const x of [-.86,.64,1.149]){
      const z=(i-4.5)*1.931+q
      if(x<0&&Math.abs(z)<3.1)continue
      seat(raw,spots,x,2.62,z)
    }
    // Schematic displays in the equipment racks beside the stair.
    for(const z of [-2.98,2.98]){
      const panel=face(raw,seatScreen!,-1.188,1.11,z,.4,.2,Math.PI/2)
      const uv=(panel.geometry=panel.geometry.clone()).attributes.uv
      for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)/2,(uv.getY(k)+1)/2)
    }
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
  if(orbital){
    for(const z of rowLayout(true))for(const x of singleAndPair)seat(raw,spots,x,0,z)
    place(rowRaw,'HZ_Console',-.505,0,-.1)
  }else{
    place(rowRaw,'CoachRow',0,0,0).scale.y=seatScale
    // Folded tables carry the same campaign as the head cloths.
    const poster=stencil(600,300,c=>lakeAdvert(c,600,300));poster.roughness=.45
    for(const x of [-1.221,-.726,-.231,.703,1.196])face(rowRaw,poster,x,.823*seatScale,-.3975,.3,.15,Math.PI)
  }
  if(orbital)belongings(near,spots)
  const door=await batchScene(doorRaw),row=await batchScene(rowRaw)
  lightMaterials(door,field,true)
  lightMaterials(row,field,true)
  // The 48 panels share just three rigid motions relative to the consist.
  const fixed=new T.Group(),forward=new T.Group(),aft=new T.Group()
  const panels=new Map([[fixed,[] as T.Matrix4[]],[forward,[] as T.Matrix4[]],[aft,[] as T.Matrix4[]]])
  const service=!orbital?stencil(1536,238,c=>{
    c.fillStyle='#0b0d0f';c.fillRect(0,0,1536,238)
    ledText(c,'C2399 杭州东—温州南',768,119,9.4,'#ff5a2c')
  },1.5):stencil(1024,158,c=>{
    c.fillStyle='#10171b';c.fillRect(0,0,1024,158)
    c.fillStyle=orbital?'#ffd18a':'#ed5947';c.font='bold 94px "Microsoft YaHei"'
    c.fillText(orbital?'07   杭州东   ▸   轨道港':'C2399    杭州东 — 温州南',31,114,962)
  },.84)
  const route=!orbital?stencil(1024,144,c=>{
    c.fillStyle='#0b0d0f';c.fillRect(0,0,1024,144)
    ledText(c,'本站 杭州东',512,72,7.4,'#ff3b30')
  },1.4):stencil(1024,144,c=>{
    c.fillStyle='#131a1f';c.fillRect(0,0,1024,144)
    c.fillStyle='#fac066';c.font='bold 76px "Microsoft YaHei"'
    c.fillText('本站   杭州东     HANGZHOU EAST',19,101,984)
  },.8)
  for(const sign of [-1,1]){
    face(raw,service,sign*(orbital?1.702:1.6475),orbital?2.171:1.93,5.85,1.422,.184,sign*Math.PI/2)
    face(raw,route,0,orbital?2.27:2.045,sign*9.672,orbital?.828:.5,orbital?.117:.07,sign>0?Math.PI:0)
  }
  const names=orbital?undefined:await trainNames(field)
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
        c.fillStyle='#39424c';c.beginPath();c.moveTo(318,6);c.lineTo(484,6);c.lineTo(443,142);c.lineTo(277,142);c.fill();c.fillStyle=tone
      }
      for(const [k,word] of (j?['过道','车窗']:['车窗','过道']).entries()){
        c.font='36px SimHei,"Microsoft YaHei","Noto Sans CJK SC",sans-serif';c.fillText(word,k?696:72,74)
        c.font='24px Arial';c.fillText(word==='过道'?'Aisle':'Window',k?696:72,106)
      }
      const codes=j?['D','F']:orbital?['A']:['A','B','C']
      codes.forEach((letter,k)=>{
        c.font=(letter==='B'?'bold ':'')+'84px "Arial Narrow",Arial,sans-serif'
        c.fillStyle=letter==='B'?'#ffffff':tone
        c.fillText(num+letter,codes.length===1?378:codes.length===2?258+k*238:206+k*171,104,151)
      })
      c.restore()
    }
  })
  for(const [i,z] of rows.entries())for(const a of [-1,1]){
    const plate=face(raw,id,a*(orbital?.878:1.42),orbital?2.002:1.592,z,.292,.056,-a*Math.PI/2)
    const geo=plate.geometry=plate.geometry.clone(),uv=geo.attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+(a>0?1:0))/2,(uv.getY(k)+count-1-i)/count)
  }
  const destination=!orbital?stencil(1536,264,c=>{
    c.fillStyle='#0b0d0f';c.fillRect(0,0,1536,264)
    ledText(c,'本站 杭州东  07车',768,132,10.6,'#ff3b30')
  },1.5):stencil(2304,270,c=>{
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
  const displayY=orbital?2.219:2.02
  for(const z of [-7.72,7.72]){
    // Beside the screen over the door in 2026, across it in 2126.
    const aside=orbital?0:-.515*Math.sign(z),wide=orbital?1.05:.64,high=orbital?.135:.11
    face(raw,destination,aside,displayY,z+.068,wide,high)
    face(raw,destination,aside,displayY,z-.068,wide,high,Math.PI)
    for(const a of [-1,1])face(raw,placard,a*1.044,1.246,z+.074,.499,.596)
  }
  if(!orbital){
    // The screen over each gangway door and the lake pictures under the shelves.
    const film=stencil(768,440,c=>lakeAdvert(c,768,440),.8)
    const shelf=stencil(1536,240,c=>{
      const sky=c.createLinearGradient(0,0,0,240);sky.addColorStop(0,'#8fbccb');sky.addColorStop(.6,'#d8e6e0');sky.addColorStop(1,'#a9cfc9')
      c.fillStyle=sky;c.fillRect(0,0,1536,240)
      for(const [y,h,k,color] of [[142,46,.0042,'#b3cfd0'],[158,38,.0069,'#8bb3b6'],[172,24,.0108,'#5f9296'],[184,11,.021,'#437a7c']] as [number,number,number,string][]){
        const mist=c.createLinearGradient(0,y-h*1.6,0,192);mist.addColorStop(0,color);mist.addColorStop(1,'#cfe2dd')
        c.fillStyle=mist;c.beginPath();c.moveTo(0,192);for(let x=0;x<=1536;x+=8)c.lineTo(x,y-h*(Math.sin(x*k+y)+.45*Math.sin(x*k*2.7+1)+.16*Math.sin(x*k*7.1)));c.lineTo(1536,192);c.fill()
      }
      const lake=c.createLinearGradient(0,190,0,240);lake.addColorStop(0,'#c3ddd8');lake.addColorStop(1,'#7fb3b2');c.fillStyle=lake;c.fillRect(0,191,1536,49)
      c.fillStyle='#ffffff55';for(let i=0;i<40;i++)c.fillRect((i*211)%1500,197+(i*17)%40,34+(i*13)%60,1.4)
    });shelf.roughness=.32
    for(const z of [-7.72,7.72])for(const s of [-1,1])face(raw,film,0,2.034,z+s*.067,.31,.175,s>0?0:Math.PI)
    for(const a of [-1,1])for(let k=-3;k<4;k++){
      const m=face(raw,shelf,a*1.071,1.8455,k*2.18+(k<0?.02:-.02),2.06,.322)
      // Flat against the slope of the shelf, read from the aisle.
      m.rotation.set(0,0,0);m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,0,a),new T.Vector3(a*-.97,.243,0).normalize(),new T.Vector3(a*-.243,-.97,0).normalize()))
    }
  }
  if(orbital)cabinMarkings(near)
  const fittings=orbital?await cabinDetail(scene,train,near,far,spots,field):undefined
  const lamps=orbital?undefined:headLamps(end)
  const car=await batchScene(raw),cab=await batchScene(end)
  lightMaterials(car,field,true)
  lightMaterials(cab,field,true)
  const ranges=carriageRanges(car),rowRanges=carriageRanges(row)
  const interiors:{seats:Member,z:number}[]=[]
  const slices:{part:Member,z:number,counts:Window,span?:number}[]=[]
  const panes:{seats:T.InstancedMesh,z:number}[]=[]
  // Glass stays with its coach: it has to be drawn from the far end to the near one.
  const solidParts=new Map<T.Mesh,Member[]>(),shared=(o:T.Object3D):o is T.Mesh=>o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&!(o.material as T.Material).transparent
  car.updateMatrixWorld(true)
  const add=(src:T.Mesh,matrices:T.Matrix4[])=>{
    const m=member(src,matrices)
    solidParts.set(src,[...solidParts.get(src)??[],m])
    return m
  }
  for(let j=0;j<12;j++){
    const copy=car.clone()
    copy.position.z=-17.25-20*j
    const z=copy.position.z,along=new T.Matrix4().makeTranslation(0,0,z)
    const extra:T.Object3D[]=[]
    copy.traverse(o=>{if(shared(o))extra.push(o)})
    for(const o of extra)o.removeFromParent()
    car.traverse(o=>{
      if(!shared(o))return
      const part=add(o,[along.clone().multiply(o.matrixWorld)]),counts=ranges.get(o.geometry)
      if(counts)slices.push({part,z,counts})
    })
    for(const local of doorOffsets){
      const at=copy.position.z+local
      const slides=doorPositions.some(d=>Math.abs(d-stopZ-at)<.01)
      panels.get(slides?(local>0?forward:aft):fixed)!.push(new T.Matrix4().makeTranslation(1.568,0,at))
      panels.get(fixed)!.push(new T.Matrix4().makeRotationY(Math.PI).setPosition(-1.568,0,at))
    }
    for(const src of row.children){
      if(!(src instanceof T.Mesh))continue
      if((src.material as T.Material).transparent){
        const seats=new T.InstancedMesh(src.geometry,src.material,count)
        rows.forEach((z,i)=>seats.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z)))
        seats.computeBoundingSphere()
        copy.add(seats)
        panes.push({seats,z})
        continue
      }
      src.userData.inside=true
      const seats=add(src,rows.map(r=>new T.Matrix4().makeTranslation(0,0,z+r))),counts=rowRanges.get(src.geometry)
      if(counts)slices.push({part:seats,z,counts,span:7.04})
      interiors.push({seats,z})
    }
    if(names&&(j===0||j===11)){
      const mark=names.clone();mark.rotation.y=j?Math.PI:0;copy.add(mark)
    }
    train.add(copy)
  }
  for(const [group,all] of panels){
    // In runs of two coaches, so that the far ones can be simplified.
    const runs=new Map<number,T.Matrix4[]>()
    for(const m of all){const k=group===fixed?Math.floor(m.elements[14]/40):0;runs.set(k,[...runs.get(k)??[],m])}
    for(const src of door.children)if(group===fixed&&shared(src))addPart(scene,group,src,[...runs.values()].map(m=>member(src,m)))
    for(const matrices of runs.values())for(const src of door.children){
      if(!(src instanceof T.Mesh)||group===fixed&&shared(src))continue
      const instances=new T.InstancedMesh(src.geometry,src.material,matrices.length)
      matrices.forEach((mat,i)=>instances.setMatrixAt(i,mat))
      instances.computeBoundingSphere()
      instances.castShadow=src.castShadow;instances.receiveShadow=true
      group.add(instances)
    }
    train.add(group)
  }
  for(const [src,members] of solidParts)addPart(scene,train,src,members)
  const tail=cab.clone()
  cab.position.z=-7.39
  tail.position.z=-247.11
  tail.rotation.y=Math.PI
  if(lamps)for(const [side,to] of [[lamps.front,cab],[lamps.back,tail]] as const){
    const part=await batchScene(side)
    lightMaterials(part,field,true)
    to.add(part)
  }
  train.add(cab,tail)
  // Prepare the same sight lines used by the destination's first frame.
  train.position.set(-5.99,0,schedule(0).z)
  scene.add(train)
  // From a seat the coach hides most of the station: draw it first, so that what
  // is behind its walls is never shaded.
  train.userData.consist=true
  const solid:T.Mesh[]=[]
  train.traverse(o=>{if(o instanceof T.Mesh&&!(o.material as T.Material).transparent)solid.push(o)})
  const arm=orbital?await serviceArm(scene,field):undefined
  let aboard=false
  return (z:number,eye:T.Vector3)=>{
    train.position.z=z
    if(aboard!==transit.occupied){
      aboard=transit.occupied
      for(const o of solid)o.renderOrder=aboard?(o.userData.near?-3:o instanceof T.InstancedMesh?-2:-1):0
    }
    arm?.(z,eye);fittings?.(z,eye)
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
      item.seats.hidden=!(!safe||Math.abs(eye.z-z-item.z)<=threshold||open>0)
    }
    for(const item of panes)item.seats.visible=!safe||Math.abs(eye.z-z-item.z)<=threshold||open>0
    for(const item of slices){
      const d=eye.z-z-item.z
      if(!safe||Math.abs(d)>1024){item.part.start=0;item.part.count=Infinity;continue}
      const span=item.span??0
      let lo=0,hi=0
      while(lo<cuts.length&&d-span>cuts[lo])lo++
      hi=lo
      while(hi<cuts.length&&d+span>cuts[hi])hi++
      item.part.start=item.counts.first[hi]
      item.part.count=item.counts.last[lo]-item.part.start
    }
  }
}

// Only the two end cars are lettered: 和谐号 over the windows behind the first
// door, the CRH mark on the plain panel at the other end of the same car.
async function trainNames(field:T.Data3DTexture){
  const g=new T.Group()
  const name=stencil(1024,256,c=>{
    c.fillStyle='#20262c';c.textAlign='center';c.textBaseline='middle'
    c.font='bold 214px STXingkai,KaiTi,"Kaiti SC",serif';c.transform(1,0,-.1,1,14,0)
    ;[...'和谐号'].forEach((q,i)=>c.fillText(q,196+i*300,134))
  })
  const crh=stencil(512,256,c=>{
    c.fillStyle='#1c3f86';c.strokeStyle='#1c3f86'
    c.font='italic 900 150px Arial,sans-serif';c.textBaseline='middle';c.fillText('CRH',168,136,330)
    for(let i=0;i<4;i++){c.lineWidth=17-i*2;c.beginPath();c.arc(176+i*4,128,150-i*34,Math.PI*.78,Math.PI*1.3);c.stroke()}
  })
  for(const m of [name,crh]){m.transparent=true;m.depthWrite=false}
  for(const s of [-1,1]){
    face(g,name,s*1.6475,1.917,3.3,.96,.24,s*Math.PI/2)
    face(g,crh,s*1.645,1.32,-9.53,.52,.26,s*Math.PI/2)
  }
  const part=await batchScene(g)
  lightMaterials(part,field,true)
  return part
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
  roundRoof(coach)
  place(loco,'Old_Diesel',0,0,-10)
  place(door,'Old_Door',0,0,.507)
  coachLettering(coach,face,stencil)
  trainNumbers(loco,face,stencil,count,j=>-32.75-25.5*j)
  locoLettering(loco,face,stencil,-10)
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
// The lamp units of the 2026 train: white ahead, and red in the upper lens of the end that leaves.
function headLamps(end:T.Group){
  const front=new T.Group(),back=new T.Group(),found:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[]
  const at=new T.Vector3(),red=paint(0xff1608,.3,.05,3),off=paint(0x8f9698,.16,.5)
  end.updateMatrixWorld(true)
  end.traverse(o=>{if(o instanceof T.Mesh&&o.parent?.name==='CabEnd'&&o.material.emissiveIntensity>3)found.push(o)})
  for(const o of found){
    const index=o.geometry.index!,p=o.geometry.attributes.position,parts:[number[],number[]]=[[],[]]
    for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++)parts[at.fromBufferAttribute(p,index.getX(i)).applyMatrix4(o.matrixWorld).z>5.57?1:0].push(index.getX(i+k))
    const world=o.matrixWorld.clone()
    o.removeFromParent();front.add(o)
    world.decompose(o.position,o.quaternion,o.scale)
    parts.forEach((list,i)=>{
      const own=new T.BufferGeometry();own.attributes=o.geometry.attributes;own.setIndex(list)
      const lens=new T.Mesh(own,i?off:red);world.decompose(lens.position,lens.quaternion,lens.scale);back.add(lens)
    })
  }
  return {front,back}
}
async function heritageTraffic(scene:T.Scene,field:T.Data3DTexture){
  const {coach,loco,door,assemble,hinges}=heritageConsist()
  const parts=await Promise.all([coach,loco,door].map(x=>batchScene(x)))
  for(const part of parts)lightMaterials(part,field,true)
  const train=assemble(parts[0],parts[1],parts[2])
  const rear=await batchScene(rearEnd())
  lightMaterials(rear,field,true)
  rear.position.z=-32.75-25.5*9
  train.add(rear)
  train.position.set(-5.99,0,-160)
  scene.add(train)
  return (_t:number,_eye:T.Vector3,front=transit.position)=>{
    train.position.z=front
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
  if(era===0)return (_t:number,eye:T.Vector3,front=transit.position)=>train(front,eye)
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
  return function traffic(t:number,eye:T.Vector3,front=transit.position){
    train(front,eye)
    patrol.forEach((unit,i)=>{
      const p=flightPose(t,i)
      const at=craftAt[i].value,step=craftStep[i].value
      step.set(p.x,p.y,p.z).sub(at)
      // The first frame, or a jump of the clock, is not a movement.
      if(step.lengthSq()>4)step.set(0,0,0)
      unit.position.copy(at.set(p.x,p.y,p.z))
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

// Route, body, standby and maintenance pages of the seat-back displays.
function seatScreens(){
  const m=stencil(1536,864,c=>{
    const line='#7fc4e0',text='#d6e6ea',warm='#e0823c',dim='#2c4a59'
    const put=(s:string,x:number,y:number,size:number,color=text,weight=600)=>{
      c.font=weight+' '+size+'px "Microsoft YaHei",sans-serif';c.fillStyle=color;c.fillText(s,x,y)
    }
    const page=(i:number,draw:()=>void)=>{
      c.save();c.translate(i%2*768,(i>>1)*432);c.fillStyle='#0b151b';c.fillRect(0,0,768,432)
      c.strokeStyle=dim;c.lineWidth=2;c.strokeRect(16,16,736,400);draw();c.restore()
    }
    page(0,()=>{
      put('杭州东',40,72,40);put('轨道港',606,72,40);put('HANGZHOU EAST',40,102,17,line);put('ORBITAL PORT',606,102,17,line)
      c.strokeStyle=dim;c.lineWidth=4;c.beginPath();c.arc(384,860,640,-2.12,-1.02);c.stroke()
      c.strokeStyle=line;c.lineWidth=6;c.beginPath();c.arc(384,860,640,-2.12,-1.78);c.stroke()
      const x=384+640*Math.cos(-1.78),y=860+640*Math.sin(-1.78)
      c.fillStyle=warm;c.beginPath();c.arc(x,y,11,0,7);c.fill()
      for(let k=0;k<5;k++){const a=-2.12+k*.275;c.fillStyle=k<2?line:dim;c.beginPath();c.arc(384+640*Math.cos(a),860+640*Math.sin(a),7,0,7);c.fill()}
      put('下一站  天梯基座',40,330,34);put('00:14:20',560,330,38,line)
      for(let k=0;k<26;k++){c.fillStyle=k<9?line:dim;c.fillRect(40+k*26.6,362,21,14)}
    })
    page(1,()=>{
      put('束缚带  已锁定',40,76,38,line);put('过载',40,150,28);put('1.0 g',150,152,42)
      for(let k=0;k<20;k++){c.fillStyle=k<5?line:k>15?warm:dim;c.fillRect(300+k*21,122,15,34)}
      put('舱压',40,232,28);put('101.3 kPa',150,234,42);put('氧浓度',430,232,28);put('20.9 %',560,234,42)
      c.strokeStyle=line;c.lineWidth=3;c.beginPath()
      for(let x=0;x<690;x+=3){const p=(x%138)/138;c.lineTo(40+x,320-(p>.4&&p<.44?46:p>=.44&&p<.48?-22:p>.6&&p<.72?9:0)+3*Math.sin(x*.21))}
      c.stroke();put('72 bpm',40,392,26,line);put('面罩  待命',560,392,26,warm)
    })
    page(2,()=>{put('07',318,236,120,'#355768');put('轻触唤醒',318,300,30,'#355768')})
    page(3,()=>{
      put('座椅自检',40,76,38,warm);put('S-7 / HZ-07',520,76,30,line)
      ;['倾角电机','减振支柱','束缚收卷','面罩供气'].forEach((s,k)=>{
        put(s,40,148+k*66,30);put(k===1?'校准中':'正常',610,148+k*66,30,k===1?warm:line)
        c.strokeStyle=dim;c.lineWidth=2;c.beginPath();c.moveTo(210,140+k*66);c.lineTo(580,140+k*66);c.stroke()
        c.fillStyle=k===1?warm:line;c.fillRect(210,137+k*66,k===1?170:370,6)
      })
    })
  },.8)
  return m
}

// One numbering system for bays, doors and valves, printed from a single sheet.
function cabinMarkings(g:T.Object3D){
  const sheet=stencil(2048,1024,c=>{
    const put=(s:string,x:number,y:number,size:number,color:string,weight=700,font='"Arial Narrow","Microsoft YaHei",sans-serif')=>{
      c.font=weight+' '+size+'px '+font;c.fillStyle=color;c.fillText(s,x,y)
    }
    c.fillStyle='#8f2f27';c.fillRect(0,0,1024,256)
    put('气密隔门',48,128,104,'#efe6d6');put('PRESSURE DOOR',512,120,48,'#efe6d6')
    put('通行前确认两侧压力一致    101.3 / 101.3 kPa',50,212,40,'#efe6d6',600)
    // Bay numbers 01 to 11, black plates.
    for(let k=0;k<11;k++){
      const x=k*170,y=256
      c.fillStyle='#3f484f';c.fillRect(x,y,170,204)
      put(String(k+1).padStart(2,'0'),x+22,y+122,126,'#e9eef0')
      c.fillStyle='#8fd0e0';c.fillRect(x+22,y+148,126,10)
      put('HZ-07',x+42,y+188,30,'#aab4ba')
    }
    // Instruction card.
    c.fillStyle='#d7d3c5';c.fillRect(0,460,620,564);c.strokeStyle='#8f2f27';c.lineWidth=8;c.strokeRect(14,474,592,536)
    put('紧急释放',44,552,64,'#8f2f27');put('EMERGENCY RELEASE',44,596,34,'#8f2f27')
    ;['1  确认列车停稳','2  打开护盖，下压手柄','3  等待绿灯，向内拉门','4  沿地面灯带撤离'].forEach((t,k)=>put(t,44,672+k*66,40,'#2b2f31',600))
    c.fillStyle='#d5672a'
    for(let k=0;k<12;k++){c.beginPath();c.moveTo(36+k*46,990);c.lineTo(60+k*46,990);c.lineTo(48+k*46,946);c.lineTo(24+k*46,946);c.fill()}
    // Status panel.
    c.fillStyle='#0b151b';c.fillRect(620,460,700,564)
    put('前厅  /  VESTIBULE',650,524,44,'#d6e6ea');c.fillStyle='#2c4a59';c.fillRect(650,544,640,3)
    ;[['舱压','101.3 kPa'],['氧浓度','20.9 %'],['二氧化碳','612 ppm'],['水回路','1.8 bar'],['外侧门','已锁闭']].forEach(([a,b],k)=>{
      put(a,650,616+k*78,40,'#7fc4e0',600);put(b,1010,618+k*78,46,k===4?'#e0823c':'#d6e6ea')
    })
    // Loose stencils on a transparent ground.
    const pale='#d9d6c8'
    put('对接舱口',1360,560,88,'#2b2f31');put('DOCKING HATCH  D-02',1364,610,42,'#2b2f31',600)
    put('▸▸▸  出口  EXIT',1360,730,84,pale)
    put('严禁踩踏  NO STEP',1360,840,70,'#8f2f27');put('最大载荷  40 kg',1360,950,70,'#2b2f31',600)
    // The print has worn off in places.
    c.globalCompositeOperation='destination-out'
    for(let k=0;k<900;k++){
      const h=Math.abs(Math.sin(k*91.7)*43758.5)%1,q=Math.abs(Math.sin(k*47.3)*24634.6)%1
      c.fillStyle='rgba(0,0,0,'+(.2+.6*((k*37%100)/100))+')';c.fillRect(1330+h*718,470+q*554,2+k%17,1+k%4)
    }
    c.globalCompositeOperation='source-over'
  },.12)
  const loose=sheet.clone();loose.transparent=true;loose.depthWrite=false
  const print=(mat:T.Material,[u,v,w,h]:number[],x:number,y:number,z:number,wide:number,ry=0,rx=0)=>{
    const o=face(g,mat,x,y,z,wide,wide*h/w,ry,rx)
    const uv=(o.geometry=o.geometry.clone()).attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,(u+uv.getX(k)*w)/2048,1-(v+(1-uv.getY(k))*h)/1024)
  }
  const half=Math.PI/2
  for(const d of [-1,1]){
    const z=d*7.74
    for(const a of [-1,1])for(const s of [-1,1])print(sheet,[0,0,1024,256],a*1.03,1.86,z+s*.0735,.52,s>0?0:Math.PI)
    // Vestibule side of each partition: release card and live status.
    print(sheet,[0,460,620,564],1.18,1.3,z+d*.0665,.36,d>0?0:Math.PI)
    print(sheet,[620,460,700,564],-1.18,1.3,z+d*.0665,.4,d>0?0:Math.PI)
    print(loose,[1350,480,690,150],0,2.255,z+d*.42,.44,d>0?Math.PI:0,half)
    print(loose,[1350,650,690,110],.045,.0245,z-d*1.2,.4,d>0?0:Math.PI,-half)
  }
  for(let j=1;j<12;j++)for(const a of [-1,1]){
    const z=-7.8+1.3*j
    if(a<0&&Math.abs(z)<2.45)continue
    print(sheet,[(j-1)*170,256,170,204],a*1.3845,1.53,z,.092,-a*half)
    if(j%4===2)print(loose,[1350,880,690,90],a*1.18,1.983,z+.65,.3,a>0?half:-half,half)
  }
  print(loose,[1350,770,690,90],-1.285,.631,3.25,.17,half,-half)
}

// Full joinery only where it can be read. A coach further off gets the coarse
// kit, and so does every seat more than a few metres from the visitor.
async function cabinDetail(scene:T.Scene,train:T.Group,nearRaw:T.Group,farRaw:T.Group,spots:T.Vector3[],field:T.Data3DTexture){
  const cars=12,reach=7.5,close=64
  const make=async(raw:T.Group)=>{const b=await batchScene(raw);lightMaterials(b,field,true);return b}
  const one=(name:string)=>{const g=new T.Group();place(g,name,0,0,0);return make(g)}
  const [near,far,fine,coarse]=await Promise.all([make(nearRaw),make(farRaw),one('HZ_Seat'),one('HZ_SeatFar')])
  // The 26 m detail window can intersect at most two coach centres, 20 m
  // apart. Reuse the even and odd interiors instead of creating 12 sets of
  // draw bindings on the first passage of the train.
  const cabins=[near,near.clone()]
  // Submit the close interiors outside the far plane so the corresponding
  // distant shells are also warmed, with no coincident surfaces in the fade.
  for(const cabin of cabins)cabin.position.z=-640
  train.add(...cabins)
  far.updateMatrixWorld(true)
  const solid=far.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&!o.material.transparent)
  const rest=coarse.children.filter((o):o is T.Mesh=>o instanceof T.Mesh)
  const places=(z:number)=>spots.map(p=>new T.Matrix4().makeTranslation(p.x,p.y,p.z+z))
  for(const o of rest){o.receiveShadow=true;o.userData.inside=true}
  const shells=Array.from({length:cars},(_,j)=>{
    const z=-17.25-20*j,b=far.clone(),along=new T.Matrix4().makeTranslation(0,0,z)
    for(const o of [...b.children])if(o instanceof T.Mesh&&!o.material.transparent)o.removeFromParent()
    b.position.z=z
    train.add(b)
    const walls=solid.map(o=>member(o,[along.clone().multiply(o.matrixWorld)]))
    const seats=rest.map(o=>member(o,places(z)))
    return {z,cabin:cabins[j%2],b,walls,seats,key:''}
  })
  solid.forEach((o,i)=>addPart(scene,train,o,shells.map(s=>s.walls[i])))
  rest.forEach((o,i)=>addPart(scene,train,o,shells.map(s=>s.seats[i])))
  const hero=fine.children.filter((o):o is T.Mesh=>o instanceof T.Mesh).map(src=>{
    const m=new T.InstancedMesh(src.geometry,src.material,close)
    m.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-640))
    // Its instances follow the visitor, so it is always close.
    m.userData.near=true
    m.frustumCulled=false;m.count=1;m.receiveShadow=true;train.add(m);return m
  })
  // Include both interiors and a seat in both preflight views. Otherwise
  // seven pipelines compile synchronously when the first coach draws level.
  // Restore culling before the first visible frame, regardless of view angle.
  const warm=cabins.flatMap(c=>c.children).filter(o=>o.frustumCulled)
  for(const o of warm)o.frustumCulled=false
  const at=new T.Matrix4(),last=new T.Vector3(1e9,0,0),local=new T.Vector3()
  return (trainZ:number,eye:T.Vector3)=>{
    if(warm.length){
      for(const o of warm)o.frustumCulled=true
      warm.length=0
    }
    local.set(eye.x+5.99,eye.y,eye.z-trainZ)
    if(local.distanceToSquared(last)<.04)return
    last.copy(local)
    let used=0
    for(const cabin of cabins)cabin.visible=false
    for(const car of shells){
      const dz=Math.abs(local.z-car.z)
      // Along the train the posts between its windows close up: these seats are out of sight.
      const lost=dz>42&&Math.abs(local.x)>1.6
      for(const m of car.seats)m.hidden=lost
      car.b.visible=dz>=13
      for(const m of car.walls)m.hidden=!car.b.visible
      if(!car.b.visible){
        car.cabin.position.z=car.z
        car.cabin.visible=true
      }
      const chosen:number[]=[]
      if(dz<10+reach)spots.forEach((p,i)=>{
        // The other deck is only glimpsed through the stair opening.
        if(used+chosen.length<close&&Math.abs(local.y-1.4-p.y)<1.6&&Math.hypot(local.x-p.x,local.z-car.z-p.z)<reach)chosen.push(i)
      })
      for(const i of chosen){
        const p=spots[i];at.makeTranslation(p.x,p.y,p.z+car.z)
        for(const m of hero)m.setMatrixAt(used,at)
        used++
      }
      const key=chosen.join()
      if(key===car.key)continue
      car.key=key
      const skip=new Set(chosen),left=places(car.z).filter((_,i)=>!skip.has(i))
      for(const m of car.seats){m.matrices=left;m.version++}
    }
    for(const m of hero){m.count=used;m.visible=used>0;m.instanceMatrix.needsUpdate=true}
  }
}

// Inspection arm on the ceiling rails of whichever carriage the visitor is in.
async function serviceArm(scene:T.Scene,field:T.Data3DTexture){
  const part=async(name:string)=>{
    const g=new T.Group();place(g,name,0,0,0)
    const b=await batchScene(g);lightMaterials(b,field,true);return b
  }
  const [base,upper,fore,tool]=await Promise.all(['HZ_ArmBase','HZ_ArmUpper','HZ_ArmFore','HZ_ArmTool'].map(part))
  const root=new T.Group();root.add(base)
  const turret=new T.Group();turret.position.y=-.1;base.add(turret);turret.add(upper)
  upper.position.y=-.035;fore.position.z=.36;upper.add(fore);tool.position.z=.34;fore.add(tool)
  // Out of sight, but compiled with the station, until the visitor first steps aboard.
  root.position.y=-60
  root.traverse(o=>{o.frustumCulled=false})
  scene.add(root)
  const stops=[-6.2,-3.4,-1.1,1.6,4.3,6.3]
  let at=stops[0],goal=1,reach=0,wait=0,last=performance.now(),yaw=1,inside=-1
  const ease=(v:number)=>v*v*(3-2*v)
  return (train:number,eye:T.Vector3)=>{
    const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now
    if(transit.mode!==1)return
    root.visible=transit.occupied&&transit.level<1.3
    if(!root.visible){inside=-1;return}
    const car=Math.round((-17.25-(eye.z-train))/20),centre=train-17.25-20*car
    if(car!==inside){
      // At work a few steps ahead of whoever comes in from the end of the carriage.
      inside=car
      const from=eye.z-centre,ahead=from-Math.sign(from||1)*3.6
      at=stops.reduce((a,b)=>Math.abs(b-ahead)<Math.abs(a-ahead)?b:a)
      goal=stops.indexOf(at);reach=0;wait=0
    }
    const near=Math.abs(eye.z-centre-at)<1.25
    // It never opens above a passenger, and never sweeps across one.
    if(reach<.02&&Math.abs(stops[goal]-at)>.01){
      const step=stops[goal]-at
      at+=Math.sign(step)*Math.min(Math.abs(step),.28*dt*Math.min(1,Math.abs(step)*3+.15))
    }else if(wait<7&&!near){wait+=dt;reach=Math.min(1,reach+dt/1.7)}
    else{
      reach=Math.max(0,reach-dt/1.5)
      if(reach===0){goal=(goal+1+(near?1:0))%stops.length;wait=0;yaw=-yaw}
    }
    const r=ease(reach),scan=Math.sin(now*.0011)*r
    root.position.set(-5.99,2.19,centre+at)
    turret.rotation.y=yaw*r*(1.35+.16*scan)
    upper.rotation.x=.05+r*.22
    fore.rotation.x=(Math.PI-.06)*(1-r)-r*.62
    tool.rotation.x=r*(.35+.2*scan)
    tool.rotation.z=r*now*.0004
  }
}
