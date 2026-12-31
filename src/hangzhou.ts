import * as T from 'three'
import { stationBytes } from './startup'
import { kitsByEra } from './assets'
import {doorOffsets,doorPositions} from './transit'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {box,rod,paint,label,glazing,block,random,slab,obstacles} from './parts'
import {concrete,paving} from './surface'
import {oldPlatform,oldPillars,oldCarts,oldBins,oldBags,oldBenchEvery,weatheredMaterial} from './platform2006'
import {buildTrack,adjacentTrack} from './railsTrack'
import {tactile} from './deck'

import {afterCity} from './afterCity'
import {reclaim} from './overgrowth'
import {batchScene} from './batch'

const white=paint(0xececeb,.41,.09), silver=paint(0xa7adb2,.31,.64),steel=paint(0x535e69,.41,.55),
dark=paint(0x252b31,.59,.43),gold=paint(0xe0a21a,.43,.27),rust=paint(0x885236,.82,.35),
black=paint(0x12191c), lamp=paint(0xfff5db,.3,.05,3.2), signal=paint(0xffad3b,.32,.12,1.58),
// Work lamp behind a ribbed amber diffuser: brighter over the tube, dark at the bezel.
lens=label(128,128,c=>{
 c.fillStyle='#2a2724';c.fillRect(0,0,128,128)
 const d=c.createRadialGradient(64,64,6,64,64,74);d.addColorStop(0,'#fff0cf');d.addColorStop(.45,'#f3c684');d.addColorStop(1,'#8d5a26')
 c.fillStyle=d;c.fillRect(11,11,106,106)
 for(let i=0;i<9;i++){c.fillStyle='rgba(60,36,14,.38)';c.fillRect(11,17+i*12,106,3)}
},1.05)
const glass=paint(0x14232a,.07,0)
const library=new T.Group()
const benchZ=(z:number)=>z+4.66+(z===-16?2.16:0)
const caseZ=(z:number)=>z+(z===32?-1.28:z===-32||z===-48?-4.38:-2.82)
const gantryZ=(j:number)=>j*8-([1,-4].includes(j)?.32:0)
// The kit's second-class seat is a touch tall; a real one ends 1.17 m above the floor.
export const seatScale=.87
export const bays=[32,16,0,-16,-32,-48]
export function place(g:T.Object3D,name:string,x:number,y:number,z:number,ry=0,rz=0){
 const original=library.getObjectByName(name)
 if(!original)throw Error('Missing assembly '+name)
 if(skins[name]&&!original.userData.coated){
  original.traverse(o=>{if(o instanceof T.Mesh)skinPart(o,name,o.material)})
  original.userData.coated=true
 }
 const item=original.clone()
 item.position.set(x,y,z);item.rotation.set(0,ry,rz);g.add(item);return item
}
const kits=new Map<number,Promise<T.Group>>()
let photos:Promise<void>|undefined
let ledPhoto:HTMLImageElement,clothPhoto:HTMLImageElement,reversePhoto:HTMLImageElement,platformPhoto:HTMLImageElement
export function preloadKit(era=0){
 if(!kits.has(era)){
  const base=import.meta.env.BASE_URL
  const file=kitsByEra[era]
  if(era===0)photos??=Promise.all(['depart.webp','cloth.webp','return.webp','platform.webp'].map(key=>new T.ImageLoader().loadAsync(base+'textures/'+key)))
   .then(([led,cloth,reverse,floor])=>{ledPhoto=led;clothPhoto=cloth;reversePhoto=reverse;platformPhoto=floor})
  kits.set(era,Promise.all([stationBytes(file+'.glb').then(bytes=>new GLTFLoader().parseAsync(bytes,base)),era===0?photos:undefined]).then(([g])=>g.scene))
 }
 return kits.get(era)!
}
// A separate skin for each high-contact assembly, in local metre coordinates.
const skins:Record<string,[string,string,number,number]>={
 DoorLiner:['porcelain','linen',1.48,.045], CoachLiner:['porcelain','ceiling',2.74,.036],
 Veneer:['veneer','walnut',1.6,.012], Coach:['porcelain','chalk',3.51,.089], HZ_Coach:['traction','ivory',3.29,.38],
 Nose:['porcelain','chalk',3.51,.089], PlugDoor:['porcelain','chalk',3.51,.089],
 HZ_PlugDoor:['traction','ivory',3.29,.38], CoachRow:['upholstery','fabric',.38,.03],
 HZ_CoachRow:['upholstery','seatweave',.59,.04],
 HZ_Lift:['pressure','ivory',1.94,.31], HZ_Railcar:['traction','chalk',3.29,.37],
 HZ_Nose:['fairing','chalk',3.09,.38], HZ_Terminal:['console','shell',1.22,.37],
 HZ_DisplayArmor:['armature','coal',1.17,.73], HZ_GateMotor:['coupler','ivory',.88,.42],
 HZ_Switchgear:['switchgear','ivory',1.72,.32], HZ_ControlRoom:['cabinet','shade',2.55,.27],
 HZ_Impeller:['intake','coal',1.52,.61], HZ_Cargo:['vessel','ivory',2.25,.44],
  HZ_Skiff:['vessel','ivory',.933,.51], HZ_Bridge:['fairing','ivory',2.37,.45],
 HZ_Textile:['upholstery','twilled',.419,.013], HZ_Mechanic:['armature','ivory',.69,.27],
 HZ_Upper:['traction','ivory',1.418,.38], HZ_Panel:['console','porcelaincoat',.86,.22], HZ_Joint:['armature','shade',.69,.3], HZ_Cover:['armature','alloy',.69,.2],
 HZ_Structure:['traction','shade',1.64,.23], HZ_Frame:['armature','coal',1.02,.34],
 HZ_SeatShell:['fairing','graphite',1.36,.16],
 HZ_Dock:['dock','shade',1.58,.27]
}
const coated=new Map<string,T.MeshStandardMaterial>()
const plain=(name:string,color:number,roughness:number,finish:string)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness:0});m.name=name;m.userData.finish=finish;return m}
const rep=plain('rep',0x27375a,.93,'ribbed'),flooring=plain('flooring',0x4a4744,.5,'rubberFloor'),liner=plain('liner',0xd5d7d6,.4,'plastic'),greyTrim=plain('greytrim',0xa9adae,.42,'plastic')
// The bodywork of the 2026 train: one smooth coat of white, lacquered.
const blackLacquer=plain('blackLacquer',0x0c0f12,.12,'carbody'),blueLacquer=plain('blueLacquer',0x123f86,.16,'carbody')
const lacquer=plain('lacquer',0xc6c9c8,.15,'carbody')
// Glass with a dark room behind it.
const darkGlass=plain('darkGlass',0x0a1014,.045,'darkGlass')
function skinPart(o:T.Mesh,key:string,source:T.MeshStandardMaterial){
 const [name,finish,span,metalness]=skins[key]
 if(source.name!==finish)return false
 if(key==='Coach'||key==='Nose'||key==='PlugDoor'){o.material=lacquer;return true}
 if(key==='CoachRow'){o.material=rep;return true}
 if(key==='DoorLiner'||key==='CoachLiner'){o.material=liner;return true}
 if(!coated.has(key)){
  const skin=concrete(name,0xffffff,1,.73,name==='upholstery'?'cloth':'')
  if(key==='HZ_Panel'){
   skin.color.multiplyScalar(1.44)
   skin.roughness=.81
   skin.normalScale.setScalar(.28)
  }
  if(key==='HZ_Textile'||key==='HZ_CoachRow'){
   // Compensate for the blue dye in the shared weave without losing the fibre pattern.
   skin.color.setRGB(5.94,3.13,1.64)
   skin.roughness=1.07
   skin.normalScale.setScalar(.39)
  }
  if(key==='HZ_SeatShell'||key==='HZ_Structure'||key==='HZ_Frame'){
   skin.color.multiplyScalar(key==='HZ_Frame'?1.46:1.09)
   skin.normalScale.setScalar(.31)
  }
  if(key==='HZ_Mechanic'||key==='HZ_ControlRoom'||key==='HZ_Dock'){
   skin.color.multiplyScalar(key==='HZ_Mechanic'?1.1:1.78)
  }
  if(key==='HZ_Joint'){
   // Graphite castings between the white arm covers.
   skin.color.multiplyScalar(.42);skin.normalScale.setScalar(.3)
  }
  if(key==='HZ_Cover')skin.color.multiplyScalar(.5)
  if(key.startsWith('HZ_')&&finish==='ivory')skin.color.multiplyScalar(1.39)
  skin.metalness=metalness
  coated.set(key,skin)
 }
 o.material=coated.get(key)!
 const geo=o.geometry,p=geo.attributes.position,n=geo.attributes.normal
 const st=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i))
  st[2*i]=.25+(ax>az&&ax>ay?z:x)/span
  st[2*i+1]=.25+(ay>ax&&ay>az?z:y)/span
 }
 geo.setAttribute('uv',new T.BufferAttribute(st,2))
 return true
}
const cladding:Record<string,[number,string]>={
 ivory:[0xd6d5cd,'moulded'],shade:[0x7f8788,'coated'],coal:[0x34393c,'coated'],chalk:[0xc9c8c0,'moulded'],charcoal:[0x2d3337,'coated']
}
const clads=new Map<string,T.MeshStandardMaterial>()
function trainFinish(kit:string,name:string){
 if(!['HZ_Coach','HZ_Upper','HZ_UpperFar','HZ_PlugDoor','HZ_Nose','HZ_Bridge'].includes(kit)||!cladding[name])return null
 if(!clads.has(name)){
  const [color,finish]=cladding[name]
  const m=new T.MeshStandardMaterial({color,roughness:.5,metalness:.1})
  m.name='train-'+name;m.userData.finish=finish
  clads.set(name,m)
 }
 return clads.get(name)!
}
// Tourism board print carried on the head cloths and the folded tables.
export function lakeAdvert(c:CanvasRenderingContext2D,w:number,h:number){
 c.save();c.beginPath();c.rect(0,0,w,h);c.clip();c.scale(w/600,h/300)
 const sky=c.createLinearGradient(0,0,0,300);sky.addColorStop(0,'#3f9cb4');sky.addColorStop(.62,'#c9e4dc');sky.addColorStop(1,'#5fb1a6')
 c.fillStyle=sky;c.fillRect(0,0,600,300)
 for(const [y,a,k,color] of [[176,26,.011,'#8fc3bd'],[190,20,.017,'#5b9f98'],[203,11,.026,'#37807a']] as [number,number,number,string][]){
  c.fillStyle=color;c.beginPath();c.moveTo(0,216);for(let x=0;x<=600;x+=12)c.lineTo(x,y-a*Math.sin(x*k+y)-a*.5*Math.sin(x*k*2.3));c.lineTo(600,216);c.fill()
 }
 // Leifeng Pagoda above the lake.
 c.fillStyle='#8a4a2a'
 for(let i=0;i<5;i++){const y=196-i*17,r=27-i*3.4;c.fillRect(498-r*.72,y-13,r*1.44,14);c.beginPath();c.moveTo(498-r-5,y-11);c.lineTo(498+r+5,y-11);c.lineTo(498+r*.6,y-18);c.lineTo(498-r*.6,y-18);c.fill()}
 c.fillRect(496,86,4,24)
 c.fillStyle='rgba(255,255,255,.35)';for(let i=0;i<16;i++)c.fillRect((i*137)%560,218+(i*31)%46,60,1.5)
 text(c,'诗画江南  活力浙江',262,84,58,'#ffffff',700)
 c.fillStyle='#f3f1ea';c.fillRect(0,262,600,38);text(c,'浙 江 欢 迎 您',300,282,24,'#23656d',600)
 c.restore()
}
async function loadKit(era:number){
 const group=await preloadKit(era)
 if(group.userData.prepared)return
 const mineral=concrete('concrete_floor_worn_001',0xd1cfc9,.96,.091,'pier')
 mineral.color.multiplyScalar(4.22)
 if(era===0){mineral.normalScale.setScalar(.02);mineral.roughness=.74;mineral.color.multiplyScalar(1.22)}
 mineral.metalness=.024
 const metal=concrete('metal032',0xe1e4e7,.82,.32)
 metal.metalness=era===1?.9:.71
 // Bare machined steel is darker than white paint, and must not clip in the sun.
 if(era===1){metal.color.multiplyScalar(.62);metal.roughness=.7}
 const linen=era!==0?white:label(736,992,c=>{
  c.drawImage(clothPhoto,0,400)
  // Neutral fabric under the scene lights, running over the top of the seat.
  c.fillStyle='#d5d4ce';c.fillRect(0,0,736,400)
  const hem=c.createLinearGradient(0,400,0,499)
  hem.addColorStop(0,'#d5d4ce');hem.addColorStop(1,'#d5d4ce00')
  c.fillStyle=hem;c.fillRect(0,400,736,99)
  // The strip hangs down behind, so this end of the print is upside down.
  c.translate(736,400);c.rotate(Math.PI);c.translate(74,118);lakeAdvert(c,588,226)
 })
 if(era===0){linen.userData.finish='cloth';linen.roughness=.98;linen.color.setHex(0xf4fbff)}
 group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const mat=o.material as T.MeshStandardMaterial
  const old=weatheredMaterial(mat)
  if(old){o.material=old;return}
  // The train itself is moulded panels and coated frame, not cast station structure.
  const clad=era===1?trainFinish(o.parent?.name??'',mat.name):null
  if(clad){o.material=clad;return}
  if(mat.name==='shadowjoint')mat.userData.core=true
  if(mat.name==='mineral'||mat.name==='agedcast')o.material=mineral
  if(mat.name==='twilled'||mat.name==='seatweave'&&o.parent?.name==='HZ_Upper')skinPart(o,mat.name==='twilled'?'HZ_Textile':'HZ_CoachRow',mat)
  if(era===1&&o.parent?.name.startsWith('HZ_')){
   const kit=o.parent.name
   // Keep black seals and recessed controls distinct from painted structural panels.
   if(mat.name==='porcelaincoat')skinPart(o,'HZ_Panel',mat)
   if(mat.name==='shade'&&skins[kit]?.[1]!=='shade')skinPart(o,kit==='HZ_Mechanic'?'HZ_Joint':'HZ_Structure',mat)
   if(mat.name==='coal'&&skins[kit]?.[1]!=='coal')skinPart(o,'HZ_Frame',mat)
   // Upper seat backs share a mesh with the lower rows. Desk keys sit entirely above the upper floor.
   const seatBank=kit==='HZ_CoachRow'||(kit==='HZ_Upper'&&(o.geometry.boundingBox?.min.y??Infinity)<1)
   if(mat.name==='graphite'&&seatBank){
    skinPart(o,'HZ_SeatShell',mat)
   }
  }
  if(mat.name==='linen'&&o.parent?.name.endsWith('PlugDoor'))skinPart(o,'DoorLiner',mat)
  if(mat.name==='ceiling'&&o.parent?.name==='Coach')skinPart(o,'CoachLiner',mat)
  if(mat.name==='walnut')skinPart(o,'Veneer',mat)
  if(mat.name==='linen'&&o.parent?.name==='CoachRow'){
   const g=o.geometry,p=g.attributes.position
   const uv=new Float32Array(p.count*2)
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),h=p.getY(i)
    const centre=[-1.221,-.726,-.231,.703,1.196].reduce((a,b)=>Math.abs(x-b)<Math.abs(x-a)?b:a)
    uv[2*i]=.5+(x-centre)/.268
    uv[2*i+1]=p.getZ(i)<-.274?(592+T.MathUtils.clamp((1.357-h)/.247,0,1)*400)/992:T.MathUtils.clamp((h-1.085)/.218,0,1)*592/992
   }
   g.setAttribute('uv',new T.BufferAttribute(uv,2))
   // The shoulders of the seat are fuller than the cloth was cut for: lay its sides over them.
   const n=g.attributes.normal
   if(!g.userData.laid)for(let i=0;i<p.count;i++){
    const x=p.getX(i),centre=[-1.221,-.726,-.231,.703,1.196].reduce((a,b)=>Math.abs(x-b)<Math.abs(x-a)?b:a)
    const side=((x-centre)/.134)**4,out=.002+.013*side
    p.setXYZ(i,x+n.getX(i)*out,p.getY(i)+n.getY(i)*out,p.getZ(i)+n.getZ(i)*out)
   }
   g.userData.laid=p.needsUpdate=true
   o.material=linen
  }
  if(mat.name==='signplate'||mat.name==='signface'){
   const g=o.geometry,p=g.attributes.position,uv=new Float32Array(p.count*2)
   // One picture over the whole name plate, read from either side of the board.
   for(let i=0;i<p.count;i++){uv[i*2]=((p.getZ(i)<0?-1:1)*p.getX(i)+2.02)/2.64;uv[i*2+1]=(p.getY(i)+.51)/1.02}
   g.setAttribute('uv',new T.BufferAttribute(uv,2))
   signArt??=stationName();o.material=mat.name==='signplate'?signArt.plate:signArt.face
  }
  if(mat.name==='warmled')o.material=paint(0xfff6e6,.45,.02,1.43)
  if(mat.name==='softled')o.material=paint(0xf6f4ee,.4,.02,1.3)
  if(mat.name==='dimled')o.material=paint(0xf0efe9,.4,.02,.9)
  if(mat.name==='warmsoft')o.material=paint(0xffd9a6,.4,.02,.95)
  if(mat.name==='coldled')o.material=paint(0xbedde7,.29,.09,1.94)
  if(mat.name==='carpane')glazing(mat,era===1?.88:.7,.012)
  if(mat.name==='glass'&&era!==3)o.material=darkGlass
  if(era===0&&['Coach','Nose','CabEnd','PlugDoor'].includes(o.parent?.name??'')){
   if(mat.name==='ink')o.material=blackLacquer
   if(mat.name==='blue')o.material=blueLacquer
  }
  if(mat.name==='liner')o.material=liner
  if(mat.name==='greytrim')o.material=greyTrim
  if(mat.name==='rubber')o.material=flooring
  if(mat.name==='laminate'){
   mat.color.setHex(0x94c1c8);glazing(mat,.86,.05)
  }
  if(mat.name==='lamp'){
   const group=o.parent?.name
   if(era===3){
    const lens=new T.MeshStandardMaterial({color:0x565c5d,roughness:.19,metalness:.27,emissive:0xffe6bc,emissiveIntensity:1.72})
    lens.userData.finish='dieselLens'
    o.material=lens
   }else o.material=group==='HZ_Coach'||group==='CabEnd'||group==='Coach'||group==='HZ_Railcar'||group==='HZ_Lift'||group==='HZ_ControlRoom'?lamp:signal
  }
  if(mat.name==='alloy'&&o.parent?.name==='HZ_Mechanic')skinPart(o,'HZ_Cover',mat)
  else if(mat.name==='alloy'){
   const geom=o.geometry,p=geom.attributes.position,n=geom.attributes.normal
   const uv=new Float32Array(p.count*2)
   for(let i=0;i<p.count;i++){
    uv[i*2]=Math.abs(n.getX(i))>.6?p.getZ(i):p.getX(i)
    uv[i*2+1]=Math.abs(n.getY(i))>.6?p.getZ(i):p.getY(i)
   }
   geom.setAttribute('uv',new T.BufferAttribute(uv,2))
   o.material=metal
  }
 })
 for(const child of [...group.children])if(!library.getObjectByName(child.name))library.add(child)
 group.userData.prepared=true
}
// The painted plate behind the station name of 2126 and the opal faces of its letters.
let signArt:{plate:T.Material,face:T.Material}|undefined
function stationName(){
 const w=1848,h=714,at=(x:number)=>(x+2.02)/2.64*w,names=Array.from('杭州东站')
 const letters=(c:CanvasRenderingContext2D,alpha:number[],color:string)=>names.forEach((ch,i)=>{c.globalAlpha=alpha[i];text(c,ch,at(-1.612+i*.614),h*(.5-.105/1.02),.6/1.02*h,color,700);c.globalAlpha=1})
 // The third can has older modules, the fourth lost one string of them.
 const gain=[1,.96,.78,.9]
 const plate=label(w,h,c=>{
  const r=random(2126)
  c.fillStyle='#343b40';c.fillRect(0,0,w,h)
  for(let i=0;i<4;i++){c.fillStyle=['#383f44','#31383d','#363d41','#333a3f'][i];c.fillRect(at(-2+i*.65),0,w/4,h)}
  for(let i=0;i<9000;i++){c.fillStyle=r()<.5?'rgba(18,20,22,.12)':'rgba(120,128,130,.07)';c.fillRect(r()*w,r()*h,1+r()*3,1+r()*2)}
  // Light escaping round the back of each can.
  // Rings of constant width follow the outline, so dense strokes do not glow more.
  c.lineJoin='round'
  names.forEach((ch,i)=>{
   text(c,ch,at(-1.612+i*.614),h*(.5-.105/1.02),.6/1.02*h,'transparent',700)
   for(const [width,a] of [[104,.035],[78,.04],[54,.055],[34,.08],[18,.12]]){c.filter='blur('+width/2.6+'px)';c.lineWidth=width;c.strokeStyle='rgba(214,205,182,'+a*gain[i]+')';c.strokeText(ch,at(-1.612+i*.614),h*(.5-.105/1.02))}
  });c.filter='none'
  for(let i=1;i<4;i++){c.fillStyle='#15191b';c.fillRect(at(-2+i*.65),0,3,h);c.fillStyle='#5d6568';c.fillRect(at(-2+i*.65)+3,0,1,h)}
  // Rain washes grey dust from the top flange and rust from the screws.
  for(let i=0;i<150;i++){const x=r()*w,l=60+r()*r()*h,g=c.createLinearGradient(0,0,0,l),k=.05+r()*.13;g.addColorStop(0,'rgba(136,130,116,'+k+')');g.addColorStop(1,'rgba(136,130,116,0)');c.fillStyle=g;c.fillRect(x,0,2+r()*11,l)}
  for(const y of [-.452,.452])for(let k=0;k<5;k++){const x=at(-.7+(k-2)*.6),t=h*(.5-y/1.02),l=50+r()*120,g=c.createLinearGradient(0,t,0,t+l);g.addColorStop(0,'rgba(112,62,30,.5)');g.addColorStop(1,'rgba(112,62,30,0)');c.fillStyle=g;c.fillRect(x-4,t,8,l)}
  for(let i=0;i<34;i++){c.strokeStyle='rgba(150,156,156,'+(.1+r()*.3)+')';c.lineWidth=1;const x=r()*w,y=r()*h;c.beginPath();c.moveTo(x,y);c.lineTo(x+(r()-.5)*90,y+(r()-.5)*24);c.stroke()}
 },.3)
 plate.roughness=.66;plate.metalness=.12
 const face=label(w,h,c=>{
  const r=random(77)
  // Acrylic falls off towards the rim; the middle of a stroke sits over the modules.
  c.fillStyle='#8f8470';c.fillRect(0,0,w,h)
  // One evenly lit sheet, with dust left along every upper edge.
  c.filter='blur(2.5px)';c.save();c.translate(0,9);letters(c,gain.map(g=>.35+g*.65),'#e9e1cb');c.restore();c.filter='blur(22px)';letters(c,gain.map(g=>g*.3),'#fff6e2');c.filter='none'
  c.fillStyle='#b9b2a0';c.fillRect(0,h*.8,w,h*.2)
  for(let i=0;i<210;i++){const x=r()*w,y=r()*h*.6,l=30+r()*150,g=c.createLinearGradient(0,y,0,y+l),k=r()*.17;g.addColorStop(0,'rgba(92,78,54,0)');g.addColorStop(.2,'rgba(92,78,54,'+k+')');g.addColorStop(1,'rgba(92,78,54,0)');c.fillStyle=g;c.fillRect(x,y,2+r()*9,l)}
  for(let i=0;i<5200;i++){c.fillStyle='rgba(70,60,44,'+r()*.2+')';c.fillRect(r()*w,r()*h,1+r()*2,1+r()*2)}
 },.4)
 face.roughness=.34;face.metalness=0
 return {plate,face}
}
const plane=new T.PlaneGeometry()
// Also consumed directly by live displays. Later eras must still be able to batch it.
plane.userData.keepSource=true
export function face(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,ry=0,rx=0){
 const o=new T.Mesh(plane,m);o.position.set(x,y,z);o.scale.set(w,h,1);o.rotation.set(rx,ry,0);g.add(o);return o
}
const fonts='"Microsoft YaHei","Noto Sans CJK SC",sans-serif'
function text(c:CanvasRenderingContext2D,s:string,x:number,y:number,size:number,color='#ffffff',weight=600){
 c.font=weight+' '+size+'px '+fonts;c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y)
}
export function screen(c:CanvasRenderingContext2D,t:number,dead=false){
 c.fillStyle=dead?'#35392e':'#081019';c.fillRect(0,0,1536,384)
 const color=dead?'#bbb696':'#f2faff'
 if(dead)text(c,'杭 州 东 站',507,146,169,color)
 if(dead)text(c,'H A N G Z H O U   E A S T',507,305,48,color)
 if(!dead){
  const time=new Date(52020*1000+Math.floor(t)*1000).toISOString().slice(11,19)
  text(c,time,1240,64,62,'#ffb446')
  c.fillStyle='#53626b';c.fillRect(998,39,2,306);c.fillRect(1055,104,401,2)
  for(let i=0;i<6;i++){
   const a=(t+56-i*8)%48
   text(c,'L0'+(i+1)+' '+(a<2?'预备':a<6?'上行':a<18?'离站':a<23?'下行':'停靠'),1136+236*Math.floor(i/3),155+i%3*79,45,a<23?'#ffc067':'#83dfbc')
  }
 }
 const glass=c.createLinearGradient(0,0,92,384)
 glass.addColorStop(0,'#b5c7d024');glass.addColorStop(.38,'#a3bbcb0a');glass.addColorStop(1,'#06080719')
 c.fillStyle=glass;c.fillRect(0,0,1536,384)
 c.fillStyle='#00000042'
 for(let x=128;x<1536;x+=128)c.fillRect(x,0,2,384)
 for(let y=96;y<384;y+=96)c.fillRect(0,y,1536,2)
 c.fillStyle='rgba(3,6,8,.4)'
 for(let i=0;i<1536;i+=4)c.fillRect(i,0,1,384)
 for(let i=0;i<384;i+=4)c.fillRect(0,i,1536,1)
 if(dead){
  const rng=random(281)
  for(let j=0;j<112;j++){
   const x=1536*rng(),y=rng()*94
   const grad=c.createLinearGradient(x,y,x,y+60+295*rng())
   grad.addColorStop(0,'#17171191');grad.addColorStop(1,'#58473200')
   c.fillStyle=grad;c.fillRect(x,y,2+rng()**4*41,384)
  }
  for(let j=0;j<17;j++){
   let x=1190,y=254
   const a=j*2.4
   c.beginPath();c.moveTo(x,y)
   for(let k=0;k<4+j%10;k++){x+=Math.cos(a)*19+rng()*17-8;y+=Math.sin(a)*16+rng()*15-7;c.lineTo(x,y)}
   c.strokeStyle=j%3?'#151610':'#999980';c.lineWidth=1+rng()*2;c.stroke()
  }
  for(let j=0;j<1250;j++){c.fillStyle=rng()>.5?'#1b211e':'#555440';c.fillRect(1536*rng(),384*rng(),rng()*24,rng()*9)}
  for(let j=0;j<11;j++){c.fillStyle='#101913';c.fillRect(Math.floor(rng()*15)*96,Math.floor(rng()*4)*96,96,96)}
 }
}
function board(g:T.Group,mat:T.Material,x:number,y:number,z:number,w:number,h:number,top:number,tilt=0,reverse=mat){
 const part=new T.Group();part.position.set(x,y,z);part.rotation.z=tilt;g.add(part)
 slab(part,dark,0,0,0,w+.082,h+.083,.147,.03)
 for(const s of [-1,1]){
  face(part,s===1?mat:reverse,0,0,s*.075,w,h,s===1?0:Math.PI)
  if(mat!==reverse){
   box(part,silver,0,s*(h/2+.029),0,w+.052,.023,.158)
   box(part,silver,s*(w/2+.029),0,0,.022,h+.047,.158)
   for(const side of [-1,1])for(let i=0;i<4;i++)
    box(part,steel,side*(w/2-.043),s*(h/2-.027),i*.019-.03,.018,.017,.009)
  }
  if(!top)continue
  if(!tilt)box(g,steel,x+s*w*(mat===reverse?.359:.275),top+.036,z,.183,.177,.207)
  const u=s*w*(mat===reverse?.359:.275)
  const xx=x+u*Math.cos(tilt),yy=y+u*Math.sin(tilt)
  if(s<0&&tilt){
   rod(g,rust,x+u,top,z,x+u-.17,top-.74,z+.082,.049,12)
   rod(g,rust,xx,yy+h*.49,z,xx-.225,yy+1.19,z,.045,12)
  }else rod(g,silver,xx,yy+h*.49,z,x+u,top,z,.032,12)
  box(part,steel,u,h*.5+.054,0,.137,.12,.122)
  if(mat!==reverse){
   rod(g,silver,xx,yy+h*.5,z,x+u,top,z,.046,24)
   rod(g,steel,x+u,top-.055,z,x+u,top,z,.148,32)
   rod(g,dark,xx,yy+h*.5,z,xx,yy+h*.5+.152,z,.077,24)
  }
 }
 return part
}
// Ballastless track: precast slabs with open joints, a rolled rail on clips.
const cast=paint(0x9a978e,.9,0),joint=paint(0x3b3935,.95,0),web=paint(0x5b4436,.85,.15),running=paint(0xd6d4cd,.24,.9),clip=paint(0x3c3a37,.7,.3)
function slabTrack(g:T.Group,x:number,top:number,length:number,near:boolean){
 box(g,cast,x,top-.12,0,4.46,.24,length)
 box(g,cast,x,top+.02,0,2.5,.04,length)
 for(const a of [-1,1]){
  const c=x+a*.754
  box(g,web,c,top+.05,0,.14,.022,length)
  box(g,web,c,top+.085,0,.02,.07,length)
  box(g,web,c,top+.129,0,.07,.03,length)
  box(g,running,c,top+.146,0,.062,.005,length)
 }
 const reach=near?62:36
 for(let z=-reach;z<=reach;z+=6.4)box(g,joint,x,top+.0405,z,2.5,.003,.06)
 if(near)for(let z=-48;z<=48;z+=.64)for(const a of [-1,1])box(g,clip,x+a*.754,top+.052,z,.34,.028,.15)
}
// The platform screens of Hangzhou East keep the layout of the photograph and
// show the 16:04 to Wenzhou South.
function departure(c:CanvasRenderingContext2D,x:number){
 const put=(s:string,at:number,y:number,size:number,color:string,wide:number,glow='#8f6cff')=>{
  c.save();c.font='bold '+size+'px SimHei,"Heiti SC","PingFang SC","Noto Sans SC",sans-serif';c.textBaseline='middle';c.textAlign='center'
  c.shadowColor=glow;c.shadowBlur=11;c.fillStyle=color;c.fillText(s,x+at,y,wide);c.restore()
 }
 c.fillStyle='#0b4eb0'
 c.beginPath();c.roundRect(x+376,44,382,104,52);c.fill()
 c.beginPath();c.roundRect(x+374,184,1124,106,53);c.fill()
 c.fillStyle='#14163c';c.fillRect(x+1080,46,380,102)
 put('C2399',566,98,72,'#f4f6ff',300);put('16:04开',1268,98,78,'#ffd3ea',330)
 put('杭州东',590,239,78,'#f4f6ff',260);put('温州南',1282,239,78,'#f4f6ff',260)
 c.strokeStyle='#f4f6ff';c.lineWidth=7;c.beginPath();c.moveTo(x+850,252);c.lineTo(x+1028,252);c.lineTo(x+998,240);c.stroke()
}
function dial(c:CanvasRenderingContext2D){
 const x=1812,y=215,r=160
 c.fillStyle='#e6e5dc';c.beginPath();c.arc(x,y,r,0,7);c.fill()
 c.strokeStyle=c.fillStyle='#23262a'
 c.textAlign='center';c.textBaseline='middle';c.font='30px Arial'
 for(let i=0;i<60;i++){
  const a=i*Math.PI/30,s=Math.sin(a),q=-Math.cos(a),l=i%5?9:18
  c.lineWidth=i%5?2:4;c.beginPath();c.moveTo(x+s*(r-6),y+q*(r-6));c.lineTo(x+s*(r-6-l),y+q*(r-6-l));c.stroke()
  if(i%5===0)c.fillText(String(i/5||12),x+s*119,y+q*119)
 }
 for(const [turn,length,width] of [[15+52/60,82,13],[52/5,128,8]]){
  const a=turn*Math.PI/6;c.lineWidth=width
  c.beginPath();c.moveTo(x-Math.sin(a)*20,y+Math.cos(a)*20);c.lineTo(x+Math.sin(a)*length,y-Math.cos(a)*length);c.stroke()
 }
}
function signMaterials(){
 const panel=(image:HTMLImageElement,glow:number,tint:number,rough:number)=>{
  const mat=label(image.width,image.height,c=>c.drawImage(image,0,0),glow)
  mat.roughness=rough;mat.color.setScalar(tint)
  return mat
 }
 const navy='#0c2740',pale='#eaf4f8',sans='"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif'
 const word=(c:CanvasRenderingContext2D,s:string,x:number,y:number,size:number,color:string,wide:number,spacing='0px',weight=600)=>{
  c.font=weight+' '+size+'px '+sans;c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
  c.letterSpacing=spacing;c.fillText(s,x,y,wide);c.letterSpacing='0px'
 }
 const board=(w:number,h:number,glow:number,tint:number,rough:number,draw:(c:CanvasRenderingContext2D)=>void)=>{
  const mat=label(w,h,draw,glow);mat.roughness=rough;mat.color.setScalar(tint);return mat
 }
 const name=board(1536,252,.32,.38,.61,c=>{
  c.fillStyle='#132c49';c.fillRect(0,0,1536,252)
  word(c,'杭州东站',794,80,118,pale,900,'44px');word(c,'Hangzhoudong Railway Station',780,182,60,pale,980)
 })
 const exit=board(1700,308,.42,.4,.58,c=>{
  c.fillStyle='#e6e9e7';c.fillRect(0,0,1700,308)
  c.fillStyle=navy;c.beginPath();c.roundRect(0,-60,1700,266,44);c.fill()
  word(c,'杭州东站',470,62,88,pale,430,'22px');word(c,'Hangzhoudong Railway Station',456,138,42,pale,640)
  c.strokeStyle=pale;c.fillStyle=pale;c.lineWidth=5
  c.beginPath();c.moveTo(815,17);c.lineTo(815,161);c.stroke()
  const arrow=(x:number,y:number,s:number)=>{c.beginPath();for(const [a,b] of [[-.16,-1],[.16,-1],[.16,.1],[.62,-.3],[.62,.12],[0,.8],[-.62,.12],[-.62,-.3],[-.16,.1]])c.lineTo(x+a*s,y+b*s);c.fill()}
  arrow(896,92,64);c.strokeRect(971,17,138,143)
  c.lineWidth=13;c.beginPath();c.moveTo(1010,104);c.lineTo(988,104);c.lineTo(988,36);c.lineTo(1092,36);c.lineTo(1092,104);c.lineTo(1070,104);c.stroke()
  arrow(1040,112,40)
  word(c,'出站口',1262,62,80,pale,270,'8px');word(c,'Exit',1178,138,42,pale,120);word(c,'(南3)',1480,128,62,pale,180)
  const ink='#1c2226'
  c.fillStyle=ink;c.beginPath();for(const [a,b] of [[588,228],[604,248],[592,248],[592,276],[584,276],[584,248],[572,248]])c.lineTo(a,b);c.fill()
  c.fillRect(622,228,50,48);c.fillStyle='#e6e9e7';for(const x of [635,647,659]){c.beginPath();c.arc(x,240,4,0,7);c.fill();c.fillRect(x-4,246,8,22)}
  word(c,'便捷换乘向前20m',900,253,42,ink,430,'5px',500)
 })
 name.userData.finish=exit.userData.finish='matteSign'
 const lit=(draw:(c:CanvasRenderingContext2D)=>void)=>{const m=label(3584,440,draw,.437);m.roughness=.38;m.color.setScalar(.051);return m}
 const led=lit(c=>{c.drawImage(ledPhoto,0,0);departure(c,0);dial(c)})
 // Seen from the other side the same track is on the right.
 const back=lit(c=>{
  c.drawImage(reversePhoto,0,0)
  c.drawImage(reversePhoto,2090,20,1100,392,385,20,1100,392)
  c.drawImage(reversePhoto,0,1,3584,14,0,1,3584,14)
  c.drawImage(ledPhoto,366,20,1144,392,2062,20,1144,392)
  departure(c,1696);dial(c)
 })
 led.metalness=back.metalness=.08
 const strip=panel(platformPhoto,0,1,.63)
 const marker=label(640,148,c=>{
  c.fillStyle='#edac49';c.fillRect(0,0,640,148)
  text(c,'⚠  小心站台间隙',320,53,70,'#1b2227')
  text(c,'Caution, Gap',320,114,38,'#1b2227')
 })
 return {name,exit,led,back,marker,strip}
}
function roof(g:T.Group,era:number){
 const wreck=era===2,future=era>0,shade=paint(future?0x697884:0xb2b5b4,.5,.32)
 const mat=label(256,256,c=>{
  c.fillStyle=future?'#9da9b0':'#f5f4ef';c.fillRect(0,0,256,256)
  for(let x=0;x<256;x+=32){
   c.fillStyle=future?'#303d48':'#565d60';c.fillRect(x,0,6,256)
   c.fillStyle='#848a8d';c.fillRect(x+6,0,3,256);c.fillStyle='#ffffff';c.fillRect(x+29,0,3,256)
  }
 })
 mat.map!.wrapS=mat.map!.wrapT=T.RepeatWrapping;mat.map!.anisotropy=12
 mat.emissive.setHex(wreck?0:future?0x485967:0xaea99d);mat.emissiveIntensity=future?.47:.156
 function panel(x:number,z:number,w:number,d:number,h=7.18){
  if(w<=0||d<=0)return
  const a=face(g,mat,x,h,z,w,d,0,Math.PI/2)
  const geo=a.geometry=new T.PlaneGeometry()
  const uv=geo.attributes.uv
  for(let i=0;i<4;i++)uv.setXY(i,(x+(uv.getX(i)-.5)*w)/1.03,(z+(uv.getY(i)-.5)*d)/1.03)
  box(g,shade,x,h+.139,z,w,.27,d)
 }
 for(let j=future?-3:-6;j<=3;j++){
  const z=j*16
  if(!future&&z>0)continue
  if(wreck){
   box(g,rust,0,7.18,z,30,.25,.16)
   for(const s of [-1,1]){
    box(g,steel,s*3.92,7.21,z,.13,.24,16)
    if(j%2===0)panel(s*7,z-2,5.2,5.8)
    for(let k=0;k<10;k++)box(g,k%2?rust:shade,s*(3.5+.133*k),7.07-k*.038,z-.69,.087,.064,1.7+k*.09,.08*k)
   }
  }else{
   if(future){

    for(const s of [-1,1]){
     panel(0,z+s*4.79,4.82,6.42)
     box(g,steel,0,7.095,z+s*1.58,4.82,.32,.16)
     box(g,steel,s*2.02,7.09,z, .2,.33,16)
    }
   }else panel(0,z,4.82,16)
   for(const s of [-1,1]){
    if(future&&s===1){
     panel(4.35,z,1,16)
     panel(11.55,z,3.2,16)
     panel(7.4,z-6.6,5.1,2.8)
     panel(7.4,z+6.6,5.1,2.8)
     for(const x of [4.86,9.94]){
      box(g,steel,x,7.43,z,.118,.72,10.41)
      box(g,silver,x,7.071,z,.23,.048,10.41)
     }
     for(let k=-2;k<=2;k++){
      const t=z+2.57*k
      box(g,steel,7.4,7.72,t,5.12,.214,.082)
      box(g,silver,7.4,7.12,t,5.12,.094,.13)
      for(let n=0;n<6;n++)rod(g,steel,4.86+n*.847,n%2?7.12:7.72,t,4.86+(n+1)*.847,n%2?7.72:7.12,t,.032,8)
     }
    }else panel(s*8.5,z,9.3,16)
    panel(s*18.65,z,8.4,16)
    if(!future)panel(s*25.175,z,4.65,16)
    for(const x of [2.41,3.85,13.15,14.45]){
     box(g,white,x*s,7.49,z,.082,.69,16)
     box(g,silver,x*s,7.182,z,.124,.063,16)
    }
    for(const dz of [-6,-2,2,6]){
     box(g,white,s*3.13,7.763,z+dz,1.39,.065,.086)
     box(g,white,s*13.8,7.763,z+dz,1.32,.065,.086)
    }
    for(const x of [.92,2.106,4.36,6.68,9.25,11.85,15.76,18.7]){
     if(future&&(x<2.4||(s===1&&x>4.85&&x<9.95)))continue
     box(g,white,x*s,7.145,z,.208,.073,16)
     for(let l=-7;l<8;l+=2){
      rod(g,silver,x*s,7.138,z+l,x*s,7.083,z+l,.112,12)
      rod(g,lamp,x*s,7.083,z+l,x*s,7.063,z+l,.094,12)
     }
    }
   }
  }
  for(const x of [-13.8,-3.13,3.13,13.8]){
   if(!wreck||j%2===0)place(g,future?'Pillar':'DayMast',x,0,z)
   if(!future&&j===0){
    const trim=new T.Mesh(new T.RingGeometry(.72,1.01,48,1,0,Math.PI),white)
    trim.rotation.x=Math.PI/2;trim.position.set(x,7.155,5.78);g.add(trim)
    const ring=new T.Mesh(new T.CylinderGeometry(.72,.72,.566,48,1,true,-Math.PI/2,Math.PI),white)
    ring.material=white.clone();ring.material.side=T.DoubleSide
    ring.position.set(x,7.449,5.78);g.add(ring)
    panel(x,7.25,1.44,1.5)
   }
   if(!wreck&&j===(future?-3:-6)){
    const cap=new T.Mesh(new T.RingGeometry(.72,.96,40,1,Math.PI,Math.PI),white)
    cap.rotation.x=Math.PI/2;cap.position.set(x,7.159,z-5.6);g.add(cap)
    panel(x,z-7.16,1.44,1.68)
   }
  }
 }
}
function exitBay(g:T.Group,sign:ReturnType<typeof signMaterials>){
 const wall=paint(0x918f89,.61,.11),tile=paint(0x151920,.68,.08),fin=paint(0xafa998,.49,.25)
 const pane=glazing(new T.MeshStandardMaterial({color:0x9ec5bc}),.9,.035)
 // Soffit of the cross-platform structure, alternating grilles and service strips
 box(g,wall,0,7.44,49,57,1.22,82)
 for(let i=0;i<10;i++){
  const z=12+i*8
  box(g,wall,0,6.61,z-3.71,56,.66,.58)
  for(const x of [-17.04,0,17.04]){
   const y=6.515,d=z-2.62
   rod(g,silver,x,y+.16,d,x,y-.19,d,.021,16)
   rod(g,white,x,y-.18,d,x,y-.279,d,.083,24)
   const dome=new T.Mesh(new T.SphereGeometry(.075,24,14),glass)
   dome.position.set(x,y-.264,d);g.add(dome)
  }
  box(g,tile,0,6.796,z,56,.082,7.36)
  for(const x of [-17.04,0,17.04]){
   for(let k=0;k<42;k++){
     // Far off a blade is thinner than a pixel. Its flanks take nearly the light of its
     // lower edge, or the two would flicker against each other. Its size scales them back.
     const blade=box(g,fin,x,6.627,z-3.534+k*.172,6.5,.224,.053)
     blade.geometry=blade.geometry.clone()
     const n=blade.geometry.attributes.normal
     for(let v=0;v<n.count;v++)if(Math.abs(n.getZ(v))>.5)n.setXYZ(v,0,-.9*.224,Math.sign(n.getZ(v))*.436*.053)
    }
   for(const a of [-1,1]){
    box(g,wall,x+a*3.35,6.608,z,.2,.259,7.4)
    for(const b of [-1,1]){
     rod(g,silver,x+a*2.31,6.65,z+b*1.89,x+a*2.31,6.483,z+b*1.89,.106,24)
     rod(g,lamp,x+a*2.31,6.483,z+b*1.89,x+a*2.31,6.461,z+b*1.89,.077,20)
    }
   }
  }
  for(let k=-27;k<28;k++)box(g,steel,k,6.74,z,.018,.029,7.35)
  for(let k=0;k<8;k++)box(g,steel,0,6.742,z-3.59+k*.94,55.2,.026,.016)
  if(i%2===0)for(const x of [-25.42,-20.05,-13.92,-8.49,8.49,13.92,20.05,25.42]){
   // Bell heads are below the transfer slab along the track pairs.
   const track=Math.abs(x)===8.49||Math.abs(x)===25.42
   place(g,track?'PierWide':'PierPost',x,0,z)
  }
 }
 // The exit: one glazed well, wide stair on the left, narrow escalator on the right.
 const rail=1.95,split=.6
 for(const s of [-1,1]){
  place(g,'PierRake',s*16.38,0,5.14)
  place(g,'PierEdge',s*3.53,0,8.5)
  for(let i=0;i<9;i++){
   const z=6.35+i*1.136
   for(const y of [.13,1.012])box(g,silver,rail*s,y,z,.068,.069,1.15)
   box(g,pane,rail*s,.593,z,.026,.855,1.11)
   box(g,steel,rail*s,.554,z-.56,.066,1.055,.061)
   box(g,dark,rail*s,1.067,z,.094,.054,1.15)
  }
  box(g,wall,s*(rail-.012),-2,10.9,.12,4,10.3)
 }
 const panel=label(1024,512,c=>{
  const grad=c.createLinearGradient(0,0,1024,512);grad.addColorStop(0,'#eefaff');grad.addColorStop(1,'#acdafa');c.fillStyle=grad;c.fillRect(0,0,1024,512)
  text(c,'中国电信   5G',173,58,42,'#183f83')
  text(c,'电信万兆美好家',265,134,59,'#bd3340',900)
  text(c,'刷新 AI 生活新标杆',738,134,51,'#1a4781')
  for(let i=0;i<5;i++){
   const x=136+i*182
   c.fillStyle='#ffffff';c.beginPath();c.roundRect(x-78,182,161,228,68);c.fill()
   c.fillStyle=['#5361a7','#518cb4','#847878','#2f4269','#53809c'][i]
   c.beginPath();c.roundRect(x-68,192,141,208,61);c.fill()
   c.save()
   c.beginPath();c.roundRect(x-68,192,141,208,61);c.clip()
   for(let k=0;k<12;k++){
    c.fillStyle=k%3===0?'#a9d5e8':k%3===1?'#6595c1':'#c3c7d1'
    c.fillRect(x-68+k*12,193,8,35+((k+3*i)*23)%49)
   }
   c.fillStyle='#232e45';c.fillRect(x-53,247,107,69)
   c.fillStyle='#c6e5f6';c.fillRect(x-49,251,99,61)
   c.fillStyle='#4a78bd';c.fillRect(x-45,257,91,49)
   text(c,['云','家','AI','5G','网'][i],x,282,35,'#ffffff')
   c.fillStyle='#e0e8ea';c.fillRect(x-7,315,14,14);c.fillRect(x-31,327,62,4)
   c.restore()
   c.fillStyle='#b8eafa';c.fillRect(x-53,336,106,11);c.fillRect(x-34,355,68,6)
  }
 },.67)
 slab(g,silver,0,1.05,16,rail*2+.07,2.09,.24,.097)
 face(g,panel,0,1.135,16.123,rail*2-.067,1.65)
 box(g,steel,0,.134,16,rail*2+.1,.268,.348)
 for(const sign of [-1,1]){
  const x=sign*(rail-.025)
  box(g,dark,x,1.136,16.124,.016,1.68,.013)
  box(g,dark,0,1.135+sign*.836,16.124,rail*2-.04,.021,.013)
  box(g,silver,x,1.06,16.129,.027,1.877,.019)
  for(let k=0;k<8;k++)rod(g,steel,x,.314+k*.225,16.139,x,.314+k*.225,16.143,.008,8)
  for(let k=0;k<=8;k++){
   const z=5.79+1.136*k
   box(g,silver,rail*sign,.084,z,.126,.132,.137)
   for(const h of [.212,.924])for(const dz of [-.065,.065]){
    rod(g,silver,(rail-.032)*sign,h,z+dz,(rail+.034)*sign,h,z+dz,.029,16)
    rod(g,steel,(rail+.034)*sign,h,z+dz,(rail+.042)*sign,h,z+dz,.014,8)
   }
  }
 }
 board(g,sign.exit,0,2.943,17.2,3.89,.714,6.57)
 // One screen for each part of the train.
 for(const [z,top] of [[21.4,6.56],[-8.4,7.05],[-29.6,7.05]]){
 board(g,sign.led,0,3.803,z,6.65,.818,top,0,sign.back)
 for(const x of [-2.07,2.07]){
  box(g,steel,x,(top+4.41)/2,z,.079,top-4.236,.079)
  box(g,dark,x,4.292,z,.181,.146,.143)
  rod(g,silver,x,top-.04,z,x,top-.351,z,.035)
  rod(g,white,x,top-.354,z,x,top-.443,z,.122)
  rod(g,black,x,top-.447,z,x,top-.533,z,.085)
 }
 }
 // South 3. The photo fixes the lightbox and railing. The landings below
 // platform level and the spacing of the other shafts are reconstructed.
 const stone=paint(0xaaa9a0,.71,.04),inlay=paint(0x494947,.88,.02)
 const stainless=paint(0xb8bdbe,.34,.66),rubber=paint(0x242524,.79,.01)
 const rise=.16,run=.311
 const wide=rail-.07+split,centre=split-wide/2
 for(let i=0;i<24;i++){
  const z=5.8+run*i+(i>=12?1.21:0),y=-rise*(i+1)
  box(g,stone,centre,y-.099,z+run/2,wide,.198,run)
  for(const d of [.034,.057,.08])box(g,inlay,centre,y+.002,z+run-d,wide-.02,.004,.012)
  box(g,silver,centre,y-.009,z+run-.008,wide-.02,.017,.016)
  if(i%3===0)for(const side of [-1,1]){
   const x=centre+side*(wide/2-.115)
   rod(g,stainless,x,y+.81,z,x,y+.674,z,.016,12)
   rod(g,stainless,x,y+.674,z,x+side*.115,y+.674,z,.016,12)
  }
 }
 const mid=5.8+12*run
 box(g,stone,centre,-2.013,mid+.605,wide,.184,1.21)
 box(g,stone,0,-3.94,15.25,rail*2-.14,.2,1.5)
 for(const side of [-1,1]){
  const x=centre+side*(wide/2-.115)
  for(const [z,y] of [[5.8,.65],[mid+1.21,-1.27]]){
   rod(g,stainless,x,y,z,x,y-1.92,z+12*run,.037,18)
  }
  rod(g,stainless,x,-1.27,mid,x,-1.27,mid+1.21,.037,18)
  for(let i=0;i<7;i++){
   box(g,silver,side*(rail-.08),-1.95,6.18+1.45*i,.018,3.86,.015)
   box(g,lamp,side*(rail-.09),-.27,6.83+1.45*i,.023,.035,1.24)
  }
 }
 // Escalator with comb plates, ribbed steps and curved handrail returns.
 const escalator=new T.Group()
 escalator.position.set(1.262,0,5.8);escalator.rotation.y=Math.PI;escalator.scale.x=.8
 g.add(escalator)
 const yellow=paint(0xe6b731,.59,.12)
 for(let i=0;i<24;i++){
  const y=-Math.max(0,i-2)*.178,z=-.38*i-.19
  box(escalator,steel,0,y-.106,z,1.03,.21,.38)
  for(let k=-23;k<=23;k++)box(escalator,inlay,k*.0216,y+.002,z,.009,.004,.369)
  box(escalator,yellow,0,y+.005,z+.17,1.01,.01,.021)
  for(const s of [-1,1])box(escalator,yellow,s*.492,y+.005,z,.025,.009,.34)
  // The truss is closed towards the stair beside it.
  box(escalator,wall,.77,(y-4.02)/2,z,.05,y+4,.38)
 }
 box(escalator,stainless,0,.006,.362,1.58,.012,.724)
 for(let k=-38;k<=38;k++)box(escalator,steel,k*.019,.014,.362,.007,.005,.71)
 for(const s of [-1,1]){
  const x=.64*s
  for(const [z,h,d,dy] of [[.12,.94,1.26,0],[-1.14,.94,7.98,3.738]]){
   const len=Math.hypot(d,dy),angle=-Math.atan2(dy,d)
   box(escalator,pane,x,h-.426-dy/2,z-d/2,.035,.809,len,angle)
   box(escalator,stainless,x,h-.91-dy/2,z-d/2,.235,.446,len,angle)
   box(escalator,rubber,x,h-dy/2,z-d/2,.095,.068,len+.009,angle)
   box(escalator,silver,x,h-.057-dy/2,z-d/2,.067,.043,len,angle)
  }
  for(let i=0;i<18;i++){
   const a=i*Math.PI/18,b=(i+1)*Math.PI/18
   rod(escalator,rubber,x,.56+.38*Math.cos(a),.12+.38*Math.sin(a),x,.56+.38*Math.cos(b),.12+.38*Math.sin(b),.047,14)
  }
  box(escalator,pane,x,.546,.128,.037,.716,.184)
  box(escalator,steel,x,.147,.202,.23,.294,.577)
 }
 // Closed accessible lift. Leave the platform-side call station visible.
 const shaft=new T.Group()
 shaft.position.z=-21
 g.add(shaft)
 box(shaft,steel,0,1.38,0,2.18,2.76,2.46)
 for(const s of [-1,1]){
  box(shaft,pane,s*1.133,3.68,0,.035,6.98,2.49)
  for(const d of [-1,1])box(shaft,stainless,s*1.137,3.58,d*1.25,.13,7.16,.129)
  box(shaft,pane,0,3.69,s*1.248,2.15,6.97,.038)
  box(shaft,steel,s*.759,4.89,0,.072,4.44,.152)
  box(shaft,stainless,s*.318,1.083,1.288,.629,2.16,.053)
  box(shaft,silver,s*.707,1.16,1.312,.135,2.32,.149)
  box(shaft,wall,s*.946,1.34,1.28,.348,2.68,.102)
  for(let j=0;j<5;j++)box(shaft,steel,s*1.146,1.37+j*1.379,0,.084,.107,2.49)
 }
 box(shaft,stainless,0,2.43,1.313,1.542,.487,.152)
 box(shaft,black,0,2.415,1.399,.369,.159,.024)
 for(const h of [2.383,2.447])box(shaft,signal,.024,h,1.414,.016,.056,.008)
 box(shaft,steel,.956,1.062,1.341,.127,.371,.04)
 rod(shaft,lamp,.956,1.018,1.362,.956,1.018,1.375,.032,24)
 for(let j=0;j<4;j++)box(shaft,steel,0,2.723+j*1.379,0,2.27,.111,2.51)
 box(g,dark,0,-3.91,10.9,rail*2-.03,.145,10.28)
 box(g,wall,0,-1.99,5.78,rail*2-.02,3.945,.041)
 // The passage continues under the slab. Recess the far wall past the landing.
 for(const [z,d,w] of [[16,1,rail*2-.14]]){
  box(g,wall,0,-.89,z,w,1.78,.081)
  box(g,steel,0,-1.78,z,w,.093,.095)
  box(g,lamp,0,-1.844,z+d*.078,w*.78,.024,.081)
  box(g,stone,0,-3.94,z+d*2,w,.2,4.03)
  box(g,dark,0,-2.78,z+d*4,w,2.16,.08)
  for(const s of [-1,1])box(g,wall,s*w/2,-2.79,z+d*2,.082,2.18,4.02)
  for(let i=1;i<8;i++)box(g,silver,0,-.22*i,z-d*.042,w,.009,.008)
 }
 for(const x of [-17.04,0,17.04]){
  place(g,'ConcourseFlight',x,0,47.5,Math.PI)
  for(const s of [-1,1]){
   box(g,wall,x+s*1.82,1.21,42.85,.109,2.42,5.4)
   for(let j=0;j<5;j++)box(g,silver,x+s*1.88,1.22,40.33+j*1.04,.024,2.39,.018)
  }
  box(g,wall,x,2.56,40.103,3.744,5.116,.166)
  for(let j=0;j<5;j++)box(g,silver,x,1+j,40.011,3.744,.018,.02)
 }
}
const wallShade=paint(0x9d9d99,.66,.081)

function grounds(g:T.Group,era:number){
 const sign=era===0?signMaterials():null
 const stationName=sign?.name??label(1024,168,c=>{
  c.fillStyle='#182b35';c.fillRect(0,0,1024,168)
  text(c,'杭 州 东 站',512,59,85);text(c,'HANGZHOU EAST',512,136,39)
 },.38)
 const future=era!==0,wreck=era===2
 const base=concrete(future?'concrete_floor':'concrete_floor_worn_001',0xb7babd,.84,.61)
 if(!future)base.color.multiplyScalar(2.21)
 const deck=concrete(future?'metal032':'granite',future?0x999fa6:0xf7f5ed,future?.78:.89,future?.318:.275,'floor')
 if(!future)deck.color.multiplyScalar(1.37)
 else if(!wreck){deck.color.multiplyScalar(1.38);deck.userData.finish='machineDeck'}
 const edge=concrete('concrete_floor_worn_001',0xfcf9ec,.69,.44,'edge');edge.color.multiplyScalar(1.89)
 const part=(x:number,z:number,w:number,d:number)=>{
  box(g,base,x,-.921,z,w,1.8,d);paving(g,deck,x,z,w,d,future?2.07:1.12)
 }
 if(future)part(0,0,6,108)
 else{
  part(0,-24.1,6,59.8)
  part(0,35,6,38)
  for(const side of [-1,1])part(2.475*side,10.9,1.05,10.2)
  tactile(g)
 }
 const warning=label(1024,84,c=>{c.fillStyle='#f2b739';c.fillRect(0,0,1024,84);text(c,'禁止跨越股道   禁止将烟蒂丢入股道',512,44,51,'#181b22')})
 for(const s of [-1,1]){
  box(g,base,s*3.625,-.92,0,1.25,1.8,108)
  paving(g,edge,s*3.625,0,1.25,108,2.6)
  box(g,white,s*3.397,.005,0,.082,.008,108)
  if(sign){
   const strip=face(g,sign.strip,s*3.397,.0099,6.4,1.753,.084,0,-Math.PI/2)
   strip.rotateZ(s<0?Math.PI/2:-Math.PI/2)
  }
  for(const d of [0,1]){
   const x=(future?12.64+d*13.1:17.04+d*16.98)*s
   // Retaining wall: repeat in physical metres instead of stretching one
   // concrete tile across the full visible length of the opposite platform.
   const retaining=box(g,base,x,-.918,0,8.59,1.78,164)
   const wall=retaining.geometry=retaining.geometry.clone()
   const tex=wall.attributes.uv,normal=wall.attributes.normal
   for(let i=0;i<tex.count;i++){
    tex.setXY(i,tex.getX(i)*(Math.abs(normal.getX(i))>.5?164:8.59)/2.4,
      tex.getY(i)*(Math.abs(normal.getY(i))>.5?164:1.78)/2.4)
   }
   if(!future){
    const rim=x-4.295*s
    const cap=box(g,edge,rim+s*.243,-.075,0,.497,.142,164)
    cap.geometry=cap.geometry.clone()
    const uv=cap.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*78,uv.getY(i)*.12)
    box(g,steel,rim-s*.007,-.163,0,.034,.029,164)
    for(let k=-32;k<=32;k++)box(g,steel,rim-s*.005,-.69,k*2.5,.009,1.06,.011)
   }
   paving(g,deck,x,0,8.59,164,future?2.07:1.12)
   if(future&&!wreck&&d===0){
    const rim=x-s*4.295
    for(const h of [-.113,-.69,-1.25])box(g,steel,rim-s*.064,h,0,.13,.106,164)
    for(let i=-27;i<=27;i++){
     const t=i*3
     box(g,black,rim-s*.037,-.413,t,.087,.513,2.976)
     box(g,silver,rim-s*.092,-.404,t,.045,.396,2.892)
     box(g,steel,rim-s*.136,-.404,t,.054,.206,2.54)
     for(const h of [-.445,-.372])box(g,black,rim-s*.168,h,t,.03,.038,2.41)
     for(const k of [-1.342,1.342])box(g,gold,rim-s*.138,-.407,t+k,.052,.254,.062)
    }
   }
   box(g,gold,x-s*3.457,.004,0,.305,.006,164)
   box(g,white,x-s*3.652,.006,0,.091,.008,164)
   for(let j=-3;j<=3;j++){
    const z=j*22+1
    if(Math.abs(z)>54||d===1)continue
    if(!future&&z>9){
     if(z<30)board(g,stationName,x,3.6,z,3.42,.61,6.55)
     continue
    }
    // Neither roof nor name boards are left on the outer platforms of the ruin.
    if(!future||!wreck&&j%2){
     if(future)box(g,steel,x+s*.32,7.144,z,3.719,.168,.194)
     board(g,stationName,x,3.29,z,3.31,.553,7.15)
    }
    if(!future)face(g,warning,x-4.299*s,-.426,z,3.132,.281,-s*Math.PI/2)
   }
  }
  for(let i=-6;i<=6;i++){
   if(sign)face(g,sign.marker,s*3.747,.01,i*8+2,.91,.208,0,-Math.PI/2)
   if(!future){
    const x=5.99*s,z=i*18
    const top=z<8?7.19:6.73
    for(const dx of [-.66,.71]){
     rod(g,steel,x+dx,top,z,x+dx,5.79,z,.047)
     box(g,silver,x+dx,top-.046,z,.21,.096,.32)
    }
    rod(g,dark,x-.66,5.79,z,x+.71,5.79,z,.043)
    rod(g,steel,x-.66,5.79,z,x+.43,4.77,z,.031)
    for(let n=0;n<7;n++)rod(g,black,x-.66,5.809+n*.053,z,x-.66,5.84+n*.053,z,.071)
    for(const y of [4.79,5.42])rod(g,silver,x+.71,y,z,x+.71,y+.093,z,.068)
    rod(g,steel,x+.71,5.79,z,x-.474,4.77,z,.032)
    rod(g,dark,x+.86,4.766,z,x-.93,4.766,z,.023)
    for(let h=0;h<8;h++)rod(g,black,x+.71,5.341+.054*h,z,x+.71,5.373+.054*h,z,.084)
   }
  }
  for(const x of [5.99,10.99,23.04]){
   if(!future){
    for(const y of [4.498,4.771])rod(g,dark,x*s,y,-127,x*s,y,127,.014,6)
    for(let j=-23;j<=23;j++)rod(g,dark,x*s,4.498,j*5,x*s,4.765,j*5,.007,5)
   }
  }
  for(let i=-7;i<=7;i++){
   const z=i*8
   if(!future&&s<0&&z<5&&i%3===0&&z>-48)board(g,stationName,0,3.53,z-(era===0?13:6),3.153,.53,7.12)
   if(s===1)break
  }
 }
 if(sign)exitBay(g,sign)
 else if(!wreck){
  for(let z=-54;z<=54;z+=1.5){
   box(g,dark,0,.004,z,6,.005,.009)
   for(const s of [-1,1]){
    box(g,signal,s*2.85,.008,z,.042,.008,.69)
    for(const v of [.42,2.315])box(g,steel,s*v,.006,z+.104,.091,.008,.069)
   }
  }
 }
 if(!future){
  // Keep the continuous track bed out of the two openings to the arrivals hall.
  for(const s of [-1,1]){
   box(g,base,s*52.8,-1.87,0,102.4,.58,420)
   box(g,base,0,-1.87,s*114,3.2,.58,192)
  }
  for(const s of [-1,1]){
   // Continue the track field through the vanishing point.
   for(const x of [5.99,10.96,23.04,28.01,40.09,45.06,57.14,62.11,74.19]){
    slabTrack(g,x*s,-1.27,408,false)
   }
   for(const x of [34.05,51.1,68.15]){
    box(g,base,s*x,-.77,0,8.39,1.44,282)
    for(const a of [-1,1])box(g,white,s*x+4.09*a,-.048,0,.21,.11,282)
   }
   for(const x of [51.1,68.15]){
    box(g,wallShade,s*(x+8.52),6.94,10,17.05,.55,132)
    for(let j=-3;j<=4;j++){
     place(g,'PierPost',x*s,0,j*16)
     box(g,wallShade,x*s,6.49,j*16,16.94,.36,.48)
    }
   }
   {
    const x=s*23.04
    slabTrack(g,x,-1.141,280,Math.abs(x)<12)
    if(s>0)for(let k=0;k<4;k++){
     const z=-46+k*20
     place(g,'Coach',x,0,z)
     for(const t of doorOffsets)for(const a of [-1,1])place(g,'PlugDoor',x+a*1.568,0,z+t,a>0?0:Math.PI)
   }
   }
   if(s>0){
    const x=s*23.04
    place(g,'Nose',x,0,23.86)
    place(g,'CabEnd',x,0,23.86)
    const rows=place(new T.Group(),'CoachRow',0,0,0);rows.scale.y=seatScale
    rows.updateMatrixWorld(true)
    rows.traverse(o=>{
     if(!(o instanceof T.Mesh))return
     const seats=new T.InstancedMesh(o.geometry,o.material,48)
     for(let i=0;i<48;i++)seats.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,-46+Math.floor(i/12)*20+(i%12-5.5)*1.241).multiply(o.matrixWorld))
     seats.name='RemoteSeats'
     g.add(seats)
    })
   }
   for(let j=-3;j<=3;j++){
    for(const level of [.08,.49,1.02])box(g,steel,12.741*s,-level,j*20,.051,.04,20)
    for(let k=0;k<8;k++)box(g,dark,12.737*s,-.54,j*20+k*2.5,.012,.96,.017)
   }
  }
  for(const s of [-1,1]){
   box(g,base,0,-.921,s*97,8.5,1.8,86)
   paving(g,deck,0,s*97,8.5,86,3.1)
   box(g,wallShade,s*39.5,6.94,10,24,.55,132)
   for(let i=-3;i<=3;i++){
    const z=i*16
    for(const x of [30.1,35.73,40.41,46.8]){
     box(g,wallShade,x*s,6.575,z,.18,.203,16)
     for(let k=-3;k<=3;k++)rod(g,lamp,x*s,6.476,z+k*2,x*s,6.437,z+k*2,.116,12)
    }
   }
   for(let j=-3;j<=3;j++){
    place(g,'PierPost',s*33,0,16*j)
   }
  }
  return
 }
 if(wreck){
  // Continue the submerged formation beyond the playable ends.
  box(g,base,0,-2.29,0,292,1.39,410)
  const rand=random(22261)
  for(const side of [-1,1]){
   for(const x of [-12.64,0,12.64]){
    const edge=x===0?54:82
    for(let i=0;i<8;i++){
     const z=side*(edge+4+8*i)
     const drop=.26+i*.16+rand()*.48
     box(g,base,x,-.66-drop,z,8.38,1.36,7.94)
     for(const a of [-1,1]){
      box(g,rust,x+3.85*a,.08-drop,z,.115,.126,7.8)
      if(rand()<.35)rod(g,rust,x+a*2.91,-drop,z,x+a*3.57,1.37-drop,z+2.65,.046,7)
     }
    }
   }
   for(let j=-6;j<=6;j++){
    const x=side*(35.6+rand()*4),z=j*14
    box(g,base,x,-.74,z,14,1.54,13.97)
    const h=1.32+rand()*4.12
    rod(g,base,x,0,z,x+.18,h,z,.547,12)
    if(j%3!==0)rod(g,rust,x,h,z,x+side*4.26,h-.5,z+4,.172,9)
   }
  }
  return
 }
 // Housing and plant beyond the port: glazed storeys, shafts, set-back tops and roof gear.
 const roofing=paint(0x6f7a80,.8,.1),mast=paint(0x4d565b,.6,.4)
 const facades=[0,1,2].map(kind=>{
  const pick=random(311+kind)
  const m=label(512,1024,c=>{
   c.fillStyle=['#a9b4ba','#b9bab4','#8e9ba3'][kind];c.fillRect(0,0,512,1024)
   const rows=16,cols=[14,10,18][kind],w=512/cols
   for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
    const x=k*w,y=r*64,lum=30+pick()*16
    c.fillStyle=pick()<.07?'#c9c3a4':'hsl(204 '+(12+pick()*9)+'% '+lum+'%)'
    if(kind===0)c.fillRect(x+4,y+15,w-7,40)
    else if(kind===1){c.fillRect(x+3,y+13,w-6,35);c.fillStyle='#8f938f';c.fillRect(x,y+50,w,8);if(pick()<.4){c.fillStyle='#7b8285';c.fillRect(x+w*.6,y+40,w*.24,10)}}
    else c.fillRect(x+2,y+4,w-3,57)
    c.fillStyle='#ffffff30';c.fillRect(x+4,y+15,w-7,5)
   }
   c.fillStyle='#5d686e';for(let r=0;r<rows;r+=8)c.fillRect(0,r*64+58,512,6)
   for(let k=0;k<70;k++){c.fillStyle='rgba(66,62,54,'+pick()*.1+')';c.fillRect(pick()*512,pick()*900,3+pick()*9,60+pick()*160)}
  })
  m.roughness=.62;m.metalness=.12;m.color.setScalar(.8)
  return m
 })
 const rand=random(6120)
 function tower(x:number,z:number,h:number,w:number,i:number){
  const kind=Math.abs(i*7+3)%3,skin=facades[kind],d=w*(.8+rand()*.3),low=h*(.55+rand()*.25)
  box(g,skin,x,low/2-3,z,w,low,d)
  box(g,roofing,x,low-2.93,z,w+.3,.34,d+.3)
  const tw=w*(.5+rand()*.25),td=d*(.55+rand()*.3),tx=x+(rand()-.5)*(w-tw)*.8
  box(g,skin,tx,low+(h-low)/2-3,z,tw,h-low,td)
  box(g,roofing,tx,h-2.93,z,tw+.25,.34,td+.25)
  // The stair and duct shaft on one side.
  box(g,roofing,x+(rand()<.5?-1:1)*(w/2+.35),low*.52-3,z+(rand()-.5)*d*.5,1.1,low*1.04,1.5)
  for(let k=0;k<3;k++)box(g,roofing,x+(rand()-.5)*w*.7,low-2.3,z+(rand()-.5)*d*.7,1+rand()*1.8,1+rand(),1+rand()*1.8)
  box(g,mast,tx+(rand()-.5)*tw*.5,h-1.1+rand(),z,.12,4.2,.12)
  if(i%3===0)box(g,mast,tx,h-1.9,z,tw*.5,1.3,.2)
 }
 for(const s of [-1,1]){
  box(g,base,0,-2.32,s*142,300,1.22,180)
  for(let i=-14;i<=14;i++){
   const x=i*9+3,h=7+(1+Math.cos(i*73.1))*6
   const z=s*(123+11*Math.sin(i*17))
   tower(x,z,h+rand()*9,7.6+rand()*3,i)
  }
  for(let x=0;x<3;x++){
   box(g,base,s*(32+x*17),-.94,0,17,1.54,260)
   for(let j=-6;j<=6;j++){
    const h=(x===0?2:7)+4*(1+Math.sin(j*2.15+x))
    tower(s*(40+17*x),j*15,h+2,13,j+x*5)
   }
  }
 }
}
export const displays=[21.25,-10.75,-42.75]
function orbital(g:T.Group,wreck:boolean){
 const rng=random(1926)
 const panelID=(n:number)=>label(768,256,c=>{
  const rnd=random(200+n)
  c.fillStyle='#c0bcae';c.fillRect(0,0,768,256)
  c.fillStyle='#d68923';c.fillRect(0,0,66,256)
  text(c,'HZE    /    MAGLEV',308,62,48,'#242526',900)
  text(c,'轨道联锁',288,157,82,'#263039',800)
  text(c,String(n).padStart(2,'0'),604,134,144,'#242729',900)
  for(let i=0;i<2100;i++){c.fillStyle=rnd()>.4?'#56504959':'#eee5cfb0';c.fillRect(rnd()*768,rnd()*256,2+rnd()*6,rnd()*3)}
 })
 const stripe=label(1024,96,c=>{
  c.fillStyle='#23282b';c.fillRect(0,0,1024,96)
  c.fillStyle='#f6ab20'
  for(let k=-1;k<13;k++){
   c.beginPath();c.moveTo(k*91,0);c.lineTo(k*91+45,0);c.lineTo(k*91+117,96);c.lineTo(k*91+72,96);c.fill()
  }
 })
 for(const side of [-1,1])for(let j=-13;j<=13;j++){
  if(wreck&&(j%3||side>0))continue
  const z=j*4
  place(g,'CableRace',side*4.51,6.372,z,0,wreck?.18:0)
  for(const k of [-1,1])rod(g,steel,side*4.51+k*.243,6.29,z,side*4.51+k*.243,7.19,z,.022,10)
 }
 for(const [i,z] of bays.entries()){
  for(const side of [-1,1]){
   const x=side*1.82
   if(!wreck||i%3)place(g,wreck?'GateMotor':'HZ_GateMotor',x,5.251,z+1.384,0,wreck?.31:0)
   face(g,stripe,x,.029,z+1.415,.27,2.52,0,-Math.PI/2)
   for(let k=-2;k<=2;k++)box(g,wreck?rust:gold,side*2.733,.013,z+k*.58,.194,.013,.05,0,.55*side)
  }
  if(wreck){
   for(let j=0;j<8;j++){
    const x=(rng()-.5)*2.1
    const mat=j%2?rust:dark
    const pts=[new T.Vector3(x,.018,z+1.12),new T.Vector3(x+.72,.038,z+2.06),new T.Vector3(x+.4,.03,z+2.98),new T.Vector3(x+.46+rng()*.81,.033,z+3.53)]
    g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),20,.013,7,false),mat))
   }
   for(let j=0;j<40;j++)box(g,j%3?steel:rust,-1.65+rng()*3.3,.033,z+1.3+rng()*3,.024+rng()*.13,.021+rng()*.041,.035+rng()*.16,.094,rng()*6,.13)
  }
 }

 const mark=(n:number)=>label(512,256,c=>{c.fillStyle='#41515a';c.fillRect(0,0,512,256);text(c,'L 0'+n,230,93,146,'#ccd0c9',900);const r=random(407);for(let i=0;i<2200;i++){c.fillStyle='#3d424997';c.fillRect(r()*512,r()*256,1+r()*8,1+r()*3)};for(let j=0;j<12;j++){c.fillStyle=j<4?'#daa22f':'#dedace';c.fillRect(j*43,210,28,31)}})
 const casing=wreck?rust:silver
 for(const z of displays){
  const sign=board(g,label(1536,384,c=>screen(c,0,wreck),wreck?0:.48),0,wreck?3.43:4.085,z,4.16,1.04,7.16,wreck?.27:0)
  place(sign,wreck?'DisplayArmor':'HZ_DisplayArmor',0,0,0)
  // Cross-tie into both surviving longitudinal stringers.
  box(g,casing,0,7.002,z,wreck?8.01:4.8,.26,.35)
  if(wreck)for(const end of [-3.92,3.92])box(g,rust,end,7.114,z,.298,.324,.469)
  for(const side of [-1,1]){
   const x=side*1.5
   if(!wreck||side>0){
    const yy=wreck?4.57:4.83
    const xx=wreck?1.236:x
    for(const t of [-1,1])rod(g,casing,xx+t*.071,yy,z,x+t*.071,6.926,z,.048,16)
    for(let j=0;j<7;j++){
     box(g,j===2?gold:steel,xx+(x-xx)*j/7,yy+.09+j*.341,z,.268,.134,.184)
    }
   }
   box(g,dark,x,6.811,z,.647,.36,.653)
   box(g,silver,x,6.647,z,.527,.123,.723)
   box(g,black,x,6.534,z,.464,.229,.467)
   for(const t of [-1,1])rod(g,steel,x+t*.175,6.47,z+.097,x+t*.175,6.47,z+.279,.057,6)
  }
  if(!wreck)for(let k=0;k<6;k++){
   const x=-1.36+k*.041
   const path=[new T.Vector3(x,6.96,z),new T.Vector3(x+.18,6,z-.15),new T.Vector3(x+.34,5.03,z-.16),new T.Vector3(x+.62,4.461,z)]
   g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),24,.019,8,false),k===2?gold:dark))
  }
  for(const side of [-1,1]){
   box(sign,casing,side*2.13,0,0,.127,1.17,.266)
   for(const y of [-.42,-.16,.16,.42])rod(sign,silver,side*2.13,y,.13,side*2.13,y,.152,.027,6)
  }
  if(wreck)for(let k=0;k<8;k++){
   const line=[new T.Vector3(-1.477+k*.018,7,z),new T.Vector3(-1.65+Math.sin(k)*.13,5.11,z+.173*k/7),new T.Vector3(-1.54,3.65,z),new T.Vector3(-2.13,2.47+rng()*.55,z+.247)]
   g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(line),18,.015,6,false),k%3?dark:rust))
  }
  face(g,mark(bays.indexOf(z-5.25)+1),-.11,.012,z+2.39,2.24,1.12,0,-Math.PI/2)
 }
 const fallen=label(1024,206,c=>{c.fillStyle='#233655';c.fillRect(0,0,1024,206);text(c,'出 站 口   →',512,101,137,'#e4dbc7')})
 for(const [i,z] of bays.entries()){
  place(g,wreck?'Dock':'HZ_Dock',0,0,z)
  for(const s of [-1,1]){
   for(const t of [-1,1]){
    const x=s*1.25,d=z+t*.745
    const tall=wreck&&i===1?1.64+rng():14.36
    rod(g,dark,x,.4,d,x,tall,d,.061,14)
    rod(g,silver,x+.041,.4,d+.04,x+.041,tall,d+.04,.019)
    for(let k=0;k<4;k++)rod(g,casing,x,.47+k*.113,d,x,.525+k*.113,d,.101)
   }
   for(let j=0;j<4;j++)rod(g,gold,s*1.583,.14,z-1.1+.732*j,s*1.583,.951,z-1.1+.732*j,.022)
   for(const h of [.49,.956])rod(g,gold,s*1.583,h,z-1.1,s*1.583,h,z+1.1,.026)
   box(g,steel,s*1.59,.36,z+1.2,.108,.66,.142)
   box(g,wreck?rust:lens,s*1.59,.714,z+1.2,.102,.097,.13)
  }
  if(wreck&&i!==1)place(g,'Lift',0,i%3===2?3.93:3.21+i*.13,z,.064,i%3===2?.084:-.134)
  const terminal=place(g,wreck?'Terminal':'HZ_Terminal',1.14,0,z+1.72,.51,wreck?.19:0)
  place(g,'Seat',-3.038,0,benchZ(z),Math.PI/2,wreck?.15:0)
  if(!wreck&&i%2===1){
   const bot=place(g,'HZ_Mechanic',1.27,.008,z+4.699,-.53)
   const serial=label(384,96,c=>{c.fillStyle='#ede7d6';c.fillRect(0,0,384,96);text(c,'检修    M–0'+(i+1),192,48,53,'#17212b')})
   face(bot,serial,.274,.79,.377,.364,.093,Math.PI/2)
  }
  if(i%2===0){
   const trolley=new T.Group();g.add(trolley);trolley.position.set(1.2,.176,z+4.68);trolley.rotation.set(wreck?.079:0,.17,wreck?-.119:0)
   box(trolley,casing,0,0,0,.916,.139,1.782)
   for(const s of [-1,1]){
    place(trolley,'Trunk',0,.076,s*.45,wreck?s*.221:0)
    for(const t of [-1,1])rod(trolley,black,s*.348,-.065,t*.694,s*.468,-.065,t*.694,.112,18)
   }
   place(trolley,'Trunk',0,.464,-.29,.078)
   if(wreck){
    const plate=face(g,fallen,.92,.226,z+5.98,2.04,.407,0,-1.37);plate.rotateZ(-.178)
    box(g,rust,.92,.132,z+5.98,2.04,.123,.405,-1.37,0,-.178)
   }
  }
  if(wreck){
   box(terminal,rust,0,.703,.284,.53,.61,.079)
   for(let k=0;k<12;k++){
    const xx=rng()*.43-.214
    rod(terminal,k%3?black:rust,xx,.919,.332,xx+.091*Math.sin(k),.227,.45+rng()*.075,.009)
    box(g,k%2?silver:rust,rng()*1.15,.032,z+2.07+rng(),.038+rng()*.122,.056,.091,.08,rng()*3,.015)
   }
  }
 }
 for(let j=-6;j<=6;j++){
  const z=gantryZ(j)
  if(wreck&&j%3===1)continue
  for(const side of [-1,1]){
   const x=-5.99+side*2.081
   place(g,wreck?'GateMotor':'HZ_GateMotor',x,wreck?4.208:5.756,z+.441,0,wreck?.198:0)
   face(g,panelID(j+7),x,2.883,z+.507,.627,.209)
   box(g,casing,x,2.883,z+.457,.662,.254,.09)
   for(const u of [-1,1])rod(g,steel,x+u*.265,.482,z+.451,x+u*.265,2.708,z+.451,.024,10)
  }
  for(const s of [-1,1]){
   const x=-5.99+s*2.081
   box(g,casing,x,wreck?1.93:2.643,z,.51,wreck?5.33:6.756,.671)
   box(g,steel,x,.07,z,.657,1.45,.83)
   box(g,white,x,3.363,z,.578,2.15,.751)
   box(g,casing,x-s*.549,wreck?4.942:6.279,z,.5,1.669,.728,0,0,s*.7854)
   box(g,wreck?rust:lens,x-s*.441,wreck?4.698:6.035,z+.369,.057,1.083,.028,0,0,s*.7854)
   for(let k=0;k<4;k++)rod(g,k%2?black:silver,x+.082*k-.14,.9,z+.388,x+.082*k-.14,4.249,z+.388,.033)
   for(let k=0;k<4;k++)box(g,casing,x,1.185+k*.68,z,.608,.09,.815)
   box(g,gold,x,2.818,z+.419,.522,.087,.026)
  }
  box(g,steel,-5.99,wreck?5.5:6.814,z,2.29,.534,.75)
  box(g,wreck?rust:lamp,-5.99,wreck?5.201:6.515,z,1.24,.065,.365)
  if(j%2===0){
   for(const x of [8.87,13.14])box(g,casing,x,2.61,z,.59,6.01,.821)
   box(g,casing,11,5.68,z,5.1,.684,1.13)
  }
 }
 for(const x of [10.13,11.89]){
  box(g,casing,x,5.42,0,.372,.52,113)
  box(g,silver,x,5.136,0,.588,.103,113)
  box(g,gold,x,6.591,0,.051,.066,112)
  for(let j=-28;j<=28;j++)box(g,gold,x,6.236,j*2,.047,.731,.047)
 }
 if(!wreck){
  for(let j=-6;j<=6;j+=2){
   const z=j*8
   for(const x of [8.87,13.14]){
    const a=x<11?1:-1
    box(g,white,x,3.19,z,.656,3.87,.878)
    box(g,steel,x,.53,z,.84,1.86,1.03)
    for(const h of [1.49,1.69,4.39,5.03])box(g,h===1.69?gold:steel,x,h,z,.72,.106,.98)
    for(const t of [-.26,0,.26])rod(g,steel,x-.396,1.42,z+t,x-.396,5.38,z+t,.047,10)
    for(const t of [-.362,.362])rod(g,silver,x,4.03,z+t,x+a*1.28,5.47,z+t,.122,10)
   }
  }
  for(const z of [-38,-4,9,29])for(const a of [-1,1]){
   box(g,steel,11,5.01,z+a*1.04,2.16,.21,.48)
   for(const x of [10.13,11.89])box(g,gold,x,5.092,z+a*1.04,.734,.253,.31)
  }
 }
 for(const [i,z] of [-38,-4,9,29].entries()){
  place(g,wreck?'Cargo':'HZ_Cargo',11,3.986,z,0,wreck?.103:0)
  if(!wreck){
   for(const a of [-1,1]){
    const t=z+a*1.04
    for(const x of [10.48,11.52]){
     box(g,steel,x,4.79,t,.14,.51,.17)
     box(g,gold,x,4.602,t,.19,.095,.231)
     rod(g,black,x-.136,4.72,t,x+.136,4.72,t,.067,16)
    }
   }
   const tank=label(1536,256,c=>{
    c.fillStyle='#c8c7ba';c.fillRect(0,0,1536,256)
    c.fillStyle='#db8318';c.fillRect(0,0,109,256)
    text(c,'O₂–0'+(i+4),469,126,194,'#22292b',900)
    text(c,'低温贮运   /   LOX',1148,76,61,'#2e3738')
    for(let n=0;n<82;n++)c.fillRect(917+6*n,136,n%4?2:5,69)
   })
   face(g,tank,10.119,3.986,z,2.257,.398,-Math.PI/2)
  }
 }
 if(!wreck){
  for(const [s,k] of [[1,-19],[1,21],[-1,-8],[-1,36]]){
   const x=14.341*s
   place(g,'HZ_ControlRoom',x,0,k,-s*Math.PI/2)
   const plaque=label(1536,156,c=>{
    c.fillStyle='#1b2429';c.fillRect(0,0,1536,156)
    text(c,s===1?'货 运 调 度     /     CARGO CONTROL':'列 控 中 心     /     RAIL CONTROL',719,76,67,'#e2e8e7')
    c.fillStyle='#efa620';c.fillRect(1379,25,94,96)
   },.39)
   face(g,plaque,x-s*2.858,2.522,k,2.43,.242,-s*Math.PI/2)
  }
 }
 if(wreck)for(const k of [-19,21]){
  box(g,steel,15,2.868,k,5.731,.32,7.03)
  box(g,glass,15,1.793,k,5.43,1.938,6.859)
  box(g,white,15,.513,k,5.62,.778,6.942)
  for(let j=-4;j<=4;j++)box(g,silver,12.242,1.74,k+j*.823,.14,1.986,.061)
 }
 for(let i=-34;i<=34;i++){
  if(!wreck){
   const center=i*1.518
   const left=doorPositions.filter(d=>d<center).at(0)
   const right=doorPositions.filter(d=>d>=center).at(-1)
   const start=Math.max(center-.759,(left??-100)+.773)
   const end=Math.min(center+.759,(right??100)-.773)
   if(end-start>.06)place(g,'Gate',-3.819,0,(start+end)/2,Math.PI/2).scale.x=(end-start)/1.518
  }else if(rng()<.18)place(g,'Gate',-3.819,0,i*1.518,Math.PI/2,rng()*.7)
 }
}
export async function buildModel(era=0){
 await loadKit(era)
 const g=new T.Group()
 if(era===3){oldPlatform(g,place,face);return g}
 grounds(g,era)
 roof(g,era)
 buildTrack(g)
 if(era===0)adjacentTrack(g)
 if(era){orbital(g,era===2);machinery(g,era===2)}
 if(era===2){
  afterCity(g)
  await reclaim(g)
  const copies=new Map<T.Material,T.Material>()
  g.traverse(o=>{
   if(!(o instanceof T.Mesh)||!o.material.emissiveIntensity)return
   if(!copies.has(o.material)){const m=o.material.clone();m.emissiveIntensity=0;m.emissiveMap=null;copies.set(o.material,m)}
   o.material=copies.get(o.material)
  })
 }
 return g
}
export function boundaries(era:number){
 obstacles.length=0
 if(era===3){
  for(const [x,z] of oldCarts)block(x,z-.11,.985,1.601)
  for(const [x,z] of oldBins)block(x,z,.74,.74)
  for(const [x,z] of oldBags)block(x,z,1.36,1.36)
  for(const [i,z] of oldPillars.entries()){
   block(0,z,.68,.775)
   if(i%oldBenchEvery===0)block(0,z+2.077,1.02,2.51)
  }
  return
 }
 if(!era){
  block(0,-21,2.42,2.84)
  block(0,10.82,4.02,11.3)
  block(0,47.5,3.86,15.2)
  for(const x of [-3.13,3.13])for(let z=-48;z<=0;z+=16)block(x,z,.61,.61)
  for(const x of [-3.53,3.53])block(x,8.5,.76,.76)
 }else{
  for(const [i,z] of bays.entries()){
   if(era===2){
    // The cars hang in their shafts, so only the posts and handrails are in the way.
    for(const s of [-1,1]){
     block(s*1.59,z+.03,.1,2.42)
     for(const t of [-.745,.745])block(s*1.25,z+t,.4,.42)
    }
    block(1.14,z+1.72,.7,.6)
   }else{
    block(0,z,3.31,2.519)
    block(1.14,z+1.72,.919,.716)
   }
   block(-3.04,benchZ(z),.716,1.739)
   block(-2.79,caseZ(z),.989,1.798)
   if(era===1||i%2===0)block(1.21,z+4.68,1.26,2.051)
  }
  for(const x of [-3.13,3.13])for(let z=-48;z<=48;z+=16)if(era===1||z%32===0)block(x,z,.61,.61)
 }
}
export async function futureModel(_raw:T.Group){return batchScene(await buildModel(2))}
// Power distribution, service access and docking indicators share the same
// anchor points in both industrial eras so every ruin has a former purpose.
function machinery(g:T.Group,dead:boolean){
 const iron=dead?rust:paint(0xadb3b4,.43,.36)
 const line=dead?steel:paint(0x9fd5fa,.27,.17,1.52)
 const shell=dead?paint(0x837865,.86,.21):paint(0xe0e2dc,.38,.23)
 const active=dead?black:signal
 const r=random(401)
 const warning=label(512,88,c=>{
  c.fillStyle='#232a2c';c.fillRect(0,0,512,88)
  c.fillStyle=dead?'#a78e45':'#f1ac21'
  for(let j=0;j<10;j++){c.beginPath();c.moveTo(j*64-68,0);c.lineTo(j*64-34,0);c.lineTo(j*64+20,88);c.lineTo(j*64-14,88);c.fill()}
 })
 const screenMat=label(512,192,c=>{
  c.fillStyle='#101a23';c.fillRect(0,0,512,192)
  text(c,'动 力 母 线',178,45,44,'#f8bd53')
  for(let j=0;j<11;j++){c.fillStyle=j<9?'#86cfdb':'#e48439';c.fillRect(38+j*41,98,31,37)}
  text(c,'HZE   /   ORBITAL   SYSTEMS',256,166,19,'#bfd8d9')
 },dead?0:.6)
 const control=label(256,150,c=>{
  c.fillStyle='#c9cbc3';c.fillRect(0,0,256,150);c.fillStyle='#2b353b';c.fillRect(0,0,256,46)
  text(c,'升降控制',128,24,30,'#e6e4d8');text(c,'AC 380 V   LK–2',128,72,21,'#2b353b');text(c,'检修前断电上锁',128,112,25,'#8f2f22',700)
  const q=random(91);for(let i=0;i<260;i++){c.fillStyle='rgba(70,64,50,'+q()*.3+')';c.fillRect(q()*256,q()*150,1+q()*7,1+q()*3)}
 })
 const vents=label(1024,512,c=>{
  c.fillStyle='#43505a';c.fillRect(0,0,1024,512)
  for(let j=0;j<25;j++){
   c.fillStyle='#17232c';c.fillRect(3,j*20,1018,14)
   c.fillStyle='#9fa9ad';c.fillRect(3,j*20+14,1018,3)
  }
  for(let j=0;j<4;j++){c.fillStyle='#465766';c.fillRect(110+j*258,0,11,512)}
 })
 for(const [i,z] of bays.entries()){
  const id=label(512,208,c=>{
   c.fillStyle='#2a3844';c.fillRect(0,0,512,208)
   text(c,'L0'+(i+1),180,104,144,'#f0ede2',800)
   text(c,'天 梯',395,75,51,'#ffb634')
   text(c,'LIFT',393,139,43,'#ffb634')
   if(dead){
    const rng=random(674+i)
    c.fillStyle='#4e4939ac';c.fillRect(0,0,512,208)
    for(let k=0;k<570;k++){
     c.fillStyle=k%3?'#25271ede':'#837552b8'
     c.fillRect(rng()*512,rng()*208,rng()*28,rng()*9)
    }
    for(let k=0;k<42;k++){
     c.fillStyle='#342b1c95';c.fillRect(rng()*512,0,rng()*12,rng()*176)
    }
   }
  },dead?0:.35)
  for(const s of [-1,1]){
   const x=s*1.821
   box(g,iron,x,6.868,z,.357,.467,3.61)
   box(g,active,x,6.621,z,.109,.041,2.88)
   box(g,iron,0,6.892,z+s*1.66,3.48,.589,.238)
   box(g,shell,0,6.879,z+s*1.799,1.467,.564,.04)
   face(g,id,0,6.879,z+s*1.823,1.36,.495,s>0?0:Math.PI)
   for(const a of [-1,1]){
    box(g,iron,1.547*s,3.49,z+a*1.221,.12,6.84,.124)
    rod(g,silver,1.536*s,.09,z+a*1.327,1.536*s,6.7,z+a*1.327,.036,12)
    for(let k=0;k<9;k++)box(g,k%2?shell:gold,1.55*s,.57+k*.68,z+a*1.248,.167,.054,.283)
    if(dead)box(g,active,1.55*s,2.75,z+a*1.402,.04,2.178,.025)
    else{
     // Guide light recessed in an extruded channel.
     for(const t of [-1,1])box(g,steel,1.55*s+t*.031,2.75,z+a*1.402,.014,2.25,.056)
     for(const h of [1.64,2.75,3.86])box(g,dark,1.55*s,h,z+a*1.402,.082,.05,.062)
     box(g,lens,1.55*s,2.75,z+a*1.398,.038,2.178,.025)
    }
    box(g,iron,1.554*s,5.767,z+a*1.226,.282,1.168,.268)
    face(g,warning,1.554*s,5.742,z+a*1.366,.249,.893,a>0?0:Math.PI)
    if(!dead||i%3)rod(g,steel,1.552*s,5.517,z+a*1.221,2.019*s,6.929,z+a*1.249,.066,12)
   }
   box(g,shell,x*.894,4.412,z,.12,.863,2.469)
   face(g,vents,x*.932,4.412,z,2.279,.724,s*Math.PI/2)
   for(const dz of [-.743,.743]){
    box(g,iron,x*.855,1.429,z+dz,.172,.742,.339)
    if(dead){box(g,active,x*.911,1.485,z+dz,.041,.11,.272);continue}
    // Lift controller: a gasketed door with hinges, a latch, a hooded lamp and conduit.
    const out=x*.855+s*.086
    box(g,black,out+s*.002,1.429,z+dz,.006,.69,.294)
    box(g,shell,out+s*.011,1.429,z+dz,.02,.668,.272)
    for(const h of [1.2,1.66])rod(g,steel,out+s*.02,h-.035,z+dz-.146,out+s*.02,h+.035,z+dz-.146,.011,8)
    box(g,dark,out+s*.028,1.4,z+dz+.098,.02,.1,.03);rod(g,silver,out+s*.047,1.36,z+dz+.098,out+s*.047,1.44,z+dz+.098,.009,8)
    box(g,dark,out+s*.03,1.66,z+dz,.03,.062,.17);box(g,lens,out+s*.043,1.655,z+dz,.012,.036,.142);box(g,dark,out+s*.056,1.688,z+dz,.05,.008,.18)
    face(g,control,out+s*.0225,1.52,z+dz-.02,.17,.1,s*Math.PI/2);face(g,warning,out+s*.0225,1.135,z+dz,.24,.034,s*Math.PI/2)
    for(const t of [-.08,0,.08]){rod(g,t?dark:gold,x*.855,1.05,z+dz+t,x*.855,.03,z+dz+t,.016,8);rod(g,steel,x*.855,1.02,z+dz+t,x*.855,1.07,z+dz+t,.024,8)}
   }
  }
  for(const s of [-1,1]){
   if(s===1)box(g,iron,0,4.408,z+1.274,3.11,.826,.118)
   box(g,shell,s*1.042,4.4,z+1.354,.917,.679,.063)
   face(g,vents,s*1.04,4.401,z+1.39,.813,.544)
  }
  face(g,id,0,4.414,z+1.341,1.005,.432)
  for(let k=0;k<5;k++){
   const x=-1.484+k*.057
   const path=[new T.Vector3(x,6.82,z+1.341),new T.Vector3(x,5.325,z+1.546),new T.Vector3(x+.075,4.927,z+1.517),new T.Vector3(x+.466,4.717,z+1.453)]
   g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),16,.023,8,false),k===1?gold:dark))
  }
  for(const x of [-2.035,2.035]){
   box(g,steel,x,.009,z,.46,.016,3.74)
   for(let j=0;j<27;j++)box(g,iron,x,.02,z-1.77+j*.134,.423,.014,.075)
   for(const t of [-1,1])box(g,gold,x+t*.256,.017,z,.036,.017,3.89)
  }
  for(let j=0;j<3;j++){
   const obj=place(g,'Trunk',-2.79,(j===2?.411:.015),caseZ(z)-.404+(j===0?.82:0),Math.PI/2+(dead?r()*.824:0),dead?r()*.32:0)
   obj.scale.setScalar(.83)
  }
 }
 for(const s of [-1,1]){
  const x=3.695*s
  for(let k=0;k<5;k++)rod(g,[steel,gold,iron,silver,steel][k],x+(k-2)*.138,6.095,-55,x+(k-2)*.138,6.095,54,.058,12)
  for(let i=-12;i<=12;i++){
   const z=i*4
   if(dead&&r()<.34)continue
   box(g,iron,x,5.979,z,1.012,.14,.114)
   for(const dx of [-.421,.421])box(g,silver,x+dx,6.581,z,.037,1.201,.069)
   box(g,iron,x,5.756,z, .45,.282,2.75)
   box(g,line,x,5.605,z,.235,.019,2.364)
   for(let j=0;j<4;j++)box(g,shell,x,5.592,z-.991+.632*j,.32,.031,.054)
  }
  for(let j=-8;j<=8;j++){
   const z=j*7
   if(dead&&r()<.42)continue
   const xx=s*18.817
   box(g,iron,xx,3.038,z,.747,7.481,6.976)
   box(g,shell,xx-s*.395,3.172,z,.131,4.851,6.828)
   box(g,steel,xx-s*.49,2.582,z,.138,3.037,5.54)
   for(let k=0;k<6;k++){
    const bay=z-2.24+.896*k
    box(g,glass,xx-s*.604,2.641,bay,.146,2.39,.781)
    if(dead)continue
    box(g,silver,xx-s*.701,2.641,bay-.424,.11,2.458,.047)
    box(g,iron,xx-s*.716,3.282,bay,.073,.094,.827)
    if((j+9)%3===1){
     for(let i=0;i<8;i++)box(g,steel,xx-s*.698,1.598+.208*i,bay,.048,.057,.734)
    }else{
     box(g,k%3?steel:gold,xx-s*.724,1.566,bay,.079,.205,.72)
     box(g,line,xx-s*.731,3.612,bay,.056,.024,.668)
    }
   }
   if(!dead){
    for(const h of [.847,1.061,3.966])rod(g,h===1.061?silver:iron,xx-s*.892,h,z-3.5,xx-s*.892,h,z+3.5,.073,10)
    for(const a of [-1,1]){
     const t=z+2.943*a
     for(let i=0;i<3;i++)rod(g,i===1?gold:steel,xx-s*.787,1.122,t+.085*i,xx-s*.787,3.971,t+.085*i,.036,10)
     for(const h of [1.31,2.624,3.801])box(g,silver,xx-s*.84,h,t+.085,.091,.065,.331)
    }
    for(const dz of [-1.633,1.633]){
     box(g,iron,xx-s*.872,.161,z+dz,.781,.32,2.986)
     face(g,warning,xx-s*1.267,.226,z+dz,2.755,.096,-s*Math.PI/2)
    }
   }
   face(g,vents,xx-s*.508,4.881,z,5.47,.762,-s*Math.PI/2)
   box(g,active,xx-s*.619,.678,z,.127,.156,5.815)
   for(const a of [-1,1])box(g,iron,xx-s*.76,3.412,z+a*3.28,.991,6.861,.295)
   for(let k=0;k<5;k++)box(g,silver,xx-1.27*s,1.442+k*.207,z-3.284,.106,.112,.413)
   if(dead||j%3===0&&!(s>0&&Math.abs(j)===3))place(g,'Trunk',s*13.3,.021,z,.154)
   if(!dead){
    const u=s*16.41
    box(g,steel,u,4.14,z,1.65,.18,7)
    for(const h of [4.33,4.78,5.18])rod(g,h===5.18?gold:silver,u-s*.8,h,z-3.5,u-s*.8,h,z+3.5,.031,8)
    for(let n=-3;n<=3;n+=2){
     rod(g,iron,u-s*.8,4.17,z+n,u-s*.8,5.18,z+n,.038,8)
     rod(g,iron,u+s*1.21,3.12,z+n,u-s*.76,4.07,z+n,.084,8)
    }
    for(let n=0;n<3;n++){
     const h=5.56+n*.397
     rod(g,n===1?gold:silver,u,h,z-3.5,u,h,z+3.5,.146,14)
     for(const a of [-2.8,2.8])rod(g,iron,u,h,z+a-.084,u,h,z+a+.084,.188,14)
    }
    if(j%3===0&&!(s>0&&Math.abs(j)===3)&&!(s<0&&j===6)){
     box(g,iron,u,1.88,z,1.86,3.728,5.61)
     box(g,shell,u-s*.932,1.936,z,.116,3.195,5.478)
     for(const a of [-1.33,1.33])place(g,'HZ_Impeller',u-s*1.012,1.966,z+a,-s*Math.PI/2)
     for(const a of [-2.666,0,2.666]){
      box(g,iron,u-s*1.108,1.895,z+a,.208,3.623,.143)
      for(const h of [.483,1.211,2.784,3.289])box(g,gold,u-s*1.228,h,z+a,.046,.118,.096)
     }
     box(g,line,u-s*1.091,3.605,z,.094,.037,4.779)
    }
   }
  }
 }
 for(let j=-6;j<=6;j++){
  const z=gantryZ(j)
  if(dead&&j%3===1)continue
  face(g,screenMat,-3.907,2.174,z+.426,.502,.201)
  face(g,warning,-3.91,1.073,z+.424,.534,.132)
  for(const s of [-1,1]){
   const x=-5.99+2.081*s
   box(g,iron,x,3.61,z+.39,.541,.761,.048)
   for(let k=0;k<6;k++)box(g,shell,x,3.298+k*.12,z+.429,.439,.031,.041)
   for(const t of [-1,1])for(let k=0;k<5;k++)rod(g,silver,x+t*.209,.456+.519*k,z+.429,x+t*.209,.456+.519*k,z+.447,.031,6)
  }
  const base=11+(j%2===0?1.71:-1.98)
  if(!dead){
   const side=j%2===0?12.54:9.631
   place(g,'HZ_Switchgear',side,0,z,-Math.PI/2)
   face(g,screenMat,side-.463,1.423,z,1.171,.431,-Math.PI/2)
   if(j%2&&j!==-1&&j!==5){
    place(g,'HZ_Switchgear',-10.35,0,z,Math.PI/2)
    face(g,screenMat,-9.887,1.423,z,1.171,.431,Math.PI/2)
   }
   continue
  }
  box(g,iron,base,1.004,z,.812,1.98,1.466)
  face(g,screenMat,base-.411,1.428,z,1.206,.456,-Math.PI/2)
  face(g,vents,base-.411,.624,z,1.172,.481,-Math.PI/2)
  box(g,gold,base,1.958,z,.911,.116,1.509)
 }
}
