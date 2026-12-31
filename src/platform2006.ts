import * as T from 'three'
import { box, label, paint, random, rod, slab } from './parts'
import { concrete, paving } from './surface'
import { lowTracks } from './railsTrack'
import { streetTrees } from './streetTrees'

type Place=(g:T.Object3D,name:string,x:number,y:number,z:number,ry?:number,rz?:number)=>T.Object3D
type Face=(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,ry?:number,rx?:number)=>T.Mesh

export const oldPillars=Array.from({length:17},(_,j)=>12*(j-8))
// [x,z] on the walkable platform; carts wait beside a coach window, off the walking line.
export const oldCarts=[[-2.86,13.9],[-2.82,-17.6]] as const
export const oldBins=[[.62,.55],[.62,-35.45],[-.62,24.55]] as const
export const oldBags=[[1.02,2.9],[-1.02,-21.4],[1.05,38.4]] as const
export const oldBenchEvery=3

// Imported material name -> weathered finish.
const finishes:Record<string,string>={
  oldgreen:'coachPaint',oldstripe:'coachPaint',oldroof:'coachPaint',locoblue:'coachPaint',locoglass:'cabGlass',lococream:'coachPaint',locoroof:'coachPaint',
  dustiron:'brakeDust',wornrail:'coated',seatvinyl:'vinyl',cabinwall:'cabinPaint',cabinceil:'cabinPaint',lino:'lino',
  dirtyglass:'dirtyGlass',curtain:'curtain',soffit:'soffit',skyblue:'fascia',redtile:'glaze',binred:'prop',whiteenamel:'prop',lamphouse:'prop',
  // Interior of 2126, see scripts/orbital.py.
  palepanel:'moulded',spinegrey:'coated',framedark:'coated',barealloy:'brushed',deckplate:'coated',panelgrey:'coated',cushion:'seatFabric',cushaccent:'seatFabric',seatdark:'seatFabric',carpet:'seatFabric'
}
const weathered=new Map<string,T.MeshStandardMaterial>()
export function weatheredMaterial(source:T.MeshStandardMaterial){
  const finish=finishes[source.name]
  if(!finish)return null
  let m=weathered.get(source.name)
  if(!m){
    m=new T.MeshStandardMaterial({color:source.color,roughness:source.roughness,metalness:source.metalness})
    m.name=source.name
    m.userData.finish=finish
    // DF11-0302 has a medium blue waist and a cream band above it.
    if(source.name==='locoblue')m.color.setHex(0x175490)
    // Colour-coated sheet, chalky after years of sun.
    if(source.name==='skyblue')m.color.setHex(0x4b7ea6)
    // Grab handles of the benches: plain steel tube.
    if(source.name==='wornrail')m.color.setHex(0x9b9d9a)
    if(finish==='dirtyGlass'){m.transparent=true;m.depthWrite=false;m.userData.clear=.94}
    if(finish==='curtain')m.side=T.DoubleSide
    weathered.set(source.name,m)
  }
  return m
}

const sans='"Microsoft YaHei","Noto Sans CJK SC",sans-serif'
const song='SimSun,"Songti SC",serif'
const hei='SimHei,"Heiti SC","Microsoft YaHei",sans-serif'
function text(c:CanvasRenderingContext2D,s:string,x:number,y:number,size:number,color:string,weight:string|number=600,font=sans,align:CanvasTextAlign='center'){
  c.font=weight+' '+size+'px '+font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)
}
// Yellowing, fly specks and scratches over a printed sheet.
function age(c:CanvasRenderingContext2D,w:number,h:number,seed:number,amount=1){
  amount*=.45
  const r=random(seed)
  c.fillStyle='rgba(150,122,72,'+(.13*amount)+')';c.fillRect(0,0,w,h)
  for(let i=0;i<90*amount;i++){
    c.fillStyle='rgba(60,45,28,'+r()*.2+')'
    c.fillRect(r()*w,r()*h,1+r()**4*w*.05,1+r()*3)
  }
  for(let i=0;i<9*amount;i++){
    const x=r()*w,g=c.createLinearGradient(x,0,x,h)
    g.addColorStop(0,'rgba(70,52,34,'+.34*r()+')');g.addColorStop(1,'rgba(70,52,34,0)')
    c.fillStyle=g;c.fillRect(x,0,2+r()*w*.03,h)
  }
}
function exitIcon(c:CanvasRenderingContext2D,x:number,y:number,s:number,color:string){
  c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=c.fillStyle=color;c.lineWidth=.09;c.lineCap='round'
  c.strokeRect(-.46,-.5,.52,1);c.beginPath();c.arc(.15,-.33,.085,0,7);c.fill()
  c.beginPath();c.moveTo(.13,-.2);c.lineTo(.09,.1);c.lineTo(.25,.42);c.moveTo(.09,.1);c.lineTo(-.08,.4);c.moveTo(-.1,-.04);c.lineTo(.13,-.17);c.lineTo(.36,-.03);c.stroke()
  c.restore()
}

function skyline(g:T.Group,r:()=>number){
  // Six-storey walk-ups of the 1990s, close enough to read through the haze.
  const walls=[['#b9b3a6','#8b8a84'],['#a9adab','#74817f'],['#b8a797','#8d7466']].map(([wall,trim],k)=>label(1024,512,c=>{
    const p=random(500+k)
    c.fillStyle=wall;c.fillRect(0,0,1024,512)
    for(let i=0;i<150;i++){c.fillStyle='rgba(50,46,40,'+p()*.09+')';c.fillRect(p()*1024,0,2+p()*16,512)}
    for(let row=0;row<6;row++)for(let col=0;col<12;col++){
      const x=16+col*84,y=20+row*84
      c.fillStyle=trim;c.fillRect(x-5,y+44,66,5)
      c.fillStyle=p()<.12?'#8a8c7c':['#2d363a','#39444a','#434b4c'][Math.floor(p()*3)];c.fillRect(x,y,56,44)
      c.fillStyle='rgba(200,214,220,.23)';c.fillRect(x+3,y+3,22,38)
      c.fillStyle='#a9aba7';c.fillRect(x+27,y,3,44)
      if(p()<.45){c.fillStyle='rgba(150,153,150,.85)';for(let i=0;i<8;i++)c.fillRect(x+i*8,y-5,1.6,52);c.fillRect(x-3,y+18,62,1.6)}
      if(p()<.4){c.fillStyle='#c4c5bf';c.fillRect(x+60,y+24,17,15);c.fillStyle='#6c6f6d';c.fillRect(x+63,y+27,10,9)}
      if(p()<.22)for(let i=0;i<4;i++){c.fillStyle=['#7c4a48','#50688a','#c2beb2','#5d6b52'][Math.floor(p()*4)];c.fillRect(x+4+i*12,y+47,9,15+p()*8)}
    }
  }))
  const cap=new T.MeshStandardMaterial({color:0x8d877b,roughness:.95});cap.userData.finish='render'
  const tank=paint(0x9ba0a0,.5,.3)
  for(const s of [-1,1])for(let j=-4;j<=4;j++){
    const x=s*(49+r()*17),z=j*33+r()*9,h=16.5+r()*3,w=22+r()*6,d=11
    box(g,cap,x,h/2-1,z,d,h,w)
    for(const m of [walls[Math.floor(r()*3)]]){
      const face=new T.Mesh(new T.PlaneGeometry(w,h),m);face.position.set(x-s*(d/2+.03),h/2-1,z);face.rotation.y=-s*Math.PI/2;g.add(face)
    }
    box(g,cap,x,h-.8,z,d+.7,.35,w+.7)
    for(let k=0;k<3;k++)rod(g,tank,x+(r()-.5)*5,h-.4,z+(r()-.5)*w*.8,x+(r()-.5)*5,h+.9,z+(r()-.5)*w*.8,.42,10)
  }
}

let plaid:T.MeshStandardMaterial|undefined
// The red, white and blue bag every migrant worker carried home for new year.
function wovenBag(g:T.Object3D,x:number,z:number,r:()=>number){
  plaid??=(()=>{
    const m=label(512,512,c=>{
      c.fillStyle='#cfccc4';c.fillRect(0,0,512,512)
      const lines:[number,number,string][]=[[0,58,'#2f4f8f'],[74,14,'#a8352f'],[104,58,'#2f4f8f'],[184,26,'#a8352f'],[232,8,'#2f4f8f'],[256,58,'#2f4f8f'],[330,14,'#a8352f'],[360,58,'#2f4f8f'],[440,26,'#a8352f'],[488,8,'#2f4f8f']]
      c.globalAlpha=.62
      for(const [at,w,color] of lines){c.fillStyle=color;c.fillRect(at,0,w,512);c.fillRect(0,at,512,w)}
      // Flat polypropylene tapes, over and under.
      c.globalAlpha=.1
      for(let i=0;i<128;i++)for(let j=0;j<128;j++){c.fillStyle=(i+j)%2?'#ffffff':'#101820';c.fillRect(i*4,j*4,4,4)}
      c.globalAlpha=1;age(c,512,512,40)
    })
    m.roughness=.62
    m.map!.wrapS=m.map!.wrapT=T.RepeatWrapping
    return m
  })()
  const w=.62,h=.42,d=.32,geo=new T.BoxGeometry(w,h,d,14,10,8),p=geo.attributes.position,uv=geo.attributes.uv,n=geo.attributes.normal
  const s=r()*9
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getY(i),c=p.getZ(i),t=b/h+.5
    uv.setXY(i,(Math.abs(n.getX(i))>.5?c:a)/.27,(Math.abs(n.getY(i))>.5?c:b)/.27)
    // Slumped top, bulging flanks, and creases that follow the load.
    const u=2*a/w,v=2*c/d
    const crease=.011*Math.sin(17*a+s+9*b)+.008*Math.sin(23*b-14*c+s*2)+.006*Math.sin(41*a+19*b+s)
    p.setXYZ(i,a*(1+.05*Math.sin(Math.PI*t)-.05*t)+Math.sign(a)*crease*(1-Math.abs(v)*.3),
      b-t*(.035*u*u+.03*v*v)+t*crease*1.2+.018*t*Math.sin(5*a+s),
      c*(1+.16*Math.sin(Math.PI*t)-.12*t*t)+Math.sign(c)*crease)
  }
  geo.computeVertexNormals()
  const bag=new T.Group();bag.position.set(x,h/2+.004,z);bag.rotation.y=r()*6
  const mesh=new T.Mesh(geo,plaid);bag.add(mesh)
  const strap=paint(0x27324f,.8,0),zip=paint(0x2a2c30,.6,.1)
  rod(bag,zip,-w*.43,h*.5-.018,0,w*.43,h*.5-.012,0,.007,6)
  for(const q of [-1,1]){
    const loop=new T.CatmullRomCurve3([[-.15,-.02,.176],[-.15,h*.42,.165],[-.12,h*.6,.09],[0,h*.64,.06],[.12,h*.6,.09],[.15,h*.42,.165],[.15,-.02,.176]].map(([a,b,c])=>new T.Vector3(a,b,c*q)))
    const band=new T.Mesh(new T.TubeGeometry(loop,24,.011,5),strap);band.scale.z=1;bag.add(band)
  }
  g.add(bag)
}

export function oldPlatform(g:T.Group,place:Place,face:Face){
  lowTracks(g)
  const cement=concrete('concrete_floor_worn_001',0xc8c5bd,.91,.34,'oldFloor')
  const direction=label(226,1120,c=>{
    c.fillStyle='#d5d3c6';c.fillRect(0,0,226,1120)
    c.fillStyle='#244a86';c.fillRect(9,156,208,804)
    text(c,'↑',113,64,142,'#23282b',900)
    Array.from('出站请往前走').forEach((ch,i)=>text(c,ch,113,225+132*i,115,'#dedccf'))
    exitIcon(c,113,1040,112,'#23282b')
    age(c,226,1120,91)
  })
  const goods=label(1280,420,c=>{
    const sky=c.createLinearGradient(0,0,0,420)
    sky.addColorStop(0,'#9cc4da');sky.addColorStop(1,'#d9dfd6')
    c.fillStyle=sky;c.fillRect(0,0,1280,420)
    c.fillStyle='#b23527';c.fillRect(0,268,1280,152)
    text(c,'金　湖　饮　用　水',482,130,94,'#23508a',900,hei)
    text(c,'茶叶蛋　方便面　卤味　瓜子',640,346,88,'#efe3c2',700,hei)
    c.fillStyle='#e9eee9';c.beginPath();c.ellipse(1096,138,104,104,0,0,7);c.fill()
    c.fillStyle='#4584ac';c.fillRect(1064,64,64,150);c.fillStyle='#a33226';c.fillRect(1078,42,36,24)
    age(c,1280,420,17,1.4)
  })
  const iron=paint(0x3b352e,.8,.12),tan=new T.MeshStandardMaterial({color:0x70543c,roughness:.72}),grey=paint(0x7e7c74,.85,.02)
  const render=(hex:number)=>{const m=new T.MeshStandardMaterial({color:hex,roughness:.95});m.userData.finish='render';return m}
  tan.userData.finish='slat'
  const plaster=render(0x8f8b82),footing=render(0x5d574d)
  const capstone=paint(0x5e5f59,.9,.02),fire=paint(0x9c2a1f,.5,.04),pale=paint(0xc3c1b7,.6,.03)
  const r=random(657)

  // Boundary wall with a fading slogan, trees and housing beyond it.
  const grove=streetTrees(g,0xc6bfb4)
  box(g,paint(0x4f4a42,.96,.01),0,-1.36,0,236,.86,423)
  const wall=concrete('concrete_floor_worn_001',0x9a968b,.94,.3,'')
  for(const side of [-1,1]){
    paving(g,wall,side*200,0,.01,.01,1)
    for(let j=-12;j<=12;j++){
      grove.tree(side*(28+r()*5),-.7,9*j+r()*5,6.4+r()*8,true)
      if(j%3===0)grove.tree(9*j,-.69,side*(121+r()*12),7+r()*9,true)
      box(g,plaster,side*26,1.096,j*9,.29,3.42,9.02)
      box(g,capstone,side*26,2.846,j*9,.42,.12,9.02)
      box(g,plaster,side*25.87,1.111,j*9,.33,3.51,.39)
    }
  }
  const slogan=label(2048,150,c=>{
    text(c,'安 全 第 一　　正 点 运 行　　服 务 旅 客',1024,80,90,'#a34638',900,hei)
    const p=random(8)
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<1500;i++){c.fillStyle='rgba(0,0,0,'+(.2+p()*.7)+')';c.fillRect(p()*2048,p()*150,p()*20,p()*7)}
    c.globalCompositeOperation='source-over'
  })
  slogan.transparent=true;slogan.depthWrite=false
  for(const [s,z] of [[-1,4],[-1,-41],[1,-9],[1,31]])face(g,slogan,s*25.68,1.35,z,17,1.24,-s*Math.PI/2)
  skyline(g,r)

  for(const x of [-17.04,0,17.04]){
    box(g,footing,x,-.421,0,8.44,.811,224)
    paving(g,cement,x,0,8.24,224,1.9)
    for(const a of [-1,1]){
      // Kerb stones, none quite level with the next.
      for(let k=-112;k<112;k++){
        const near=x===0&&Math.abs(k)<62
        if(!near&&k%4)continue
        const w=near?.988:3.98
        box(g,cement,x+a*(4.178+(r()-.5)*.012),-.09+r()*.007,k+(near?.5:2),.155,.2,w,0,(r()-.5)*.006,(r()-.5)*.012)
      }
    }
    const number=x===0?'5':x<0?'3':'7'
    const enamel=label(1360,612,c=>{
      c.fillStyle='#c4c7c2';c.fillRect(0,0,1360,612)
      c.fillStyle='#2a4f94';c.fillRect(10,10,836,592)
      text(c,'杭 州',428,236,260,'#e3e6e2',700)
      text(c,'HANGZHOU',428,470,96,'#dde1dd',600,'Arial,sans-serif')
      text(c,number,1100,214,300,'#2a4f94',700,'Arial,sans-serif')
      text(c,'站  台',1100,418,92,'#2a4f94')
      text(c,'PLATFORM',1100,520,62,'#2a4f94',600,'Arial,sans-serif')
      age(c,1360,612,44+x,1.2)
    },.05)
    enamel.roughness=.72;enamel.metalness=.02;enamel.userData.finish='matteSign'
    for(const [j,z] of oldPillars.entries()){
      place(g,'Old_Shelter',x,0,z,0)
      if(j%2===1){
        const s=z+4.6,b=new T.Group();b.position.set(x+(x?0:-.06),3.3,s);b.rotation.z=(r()-.5)*.016;g.add(b)
        box(b,iron,0,0,0,1.65,.77,.17)
        for(const a of [-1,1]){
          face(b,enamel,0,0,a*.0875,1.6,.72,a===1?0:Math.PI)
          rod(b,iron,a*.62,.38,0,a*.62,1.2,0,.013,8)
          rod(b,iron,a*.62,.38,.05,a*.62,.44,.0,.02,8)
        }
      }
      if(j%2===0){
        for(const side of [-1,1]){
          box(g,iron,x+.05,2.2,z+side*.318,.35,1.62,.03)
          face(g,direction,x+.05,2.2,z+side*.336,.327,1.58,side===1?0:Math.PI)
        }
        for(const a of [-1,1])place(g,'Old_Horn',x+a*3.42,4.13,z+5.9,a*.12)
      }
      if(j%oldBenchEvery===0){
        for(const a of [-1,1]){
          for(let i=0;i<4;i++)box(g,tan,x+a*(.117+i*.102),.462+(r()-.5)*.006,z+2.077,.086,.038,2.453)
          for(let i=0;i<3;i++)box(g,tan,x+a*.072,.609+i*.104,z+2.077,.041,.086,2.453)
          for(const k of [-.934,.934]){
            rod(g,iron,x+a*.42,0,z+2.077+k,x+a*.40,.44,z+2.077+k,.021,10)
            rod(g,iron,x+a*.033,0,z+2.077+k,x+a*.033,.94,z+2.077+k,.021,10)
            rod(g,iron,x+a*.02,.43,z+2.077+k,x+a*.47,.43,z+2.077+k,.018,10)
          }
        }
      }
    }
  }

  for(const [x,z] of [...oldCarts,[17.9,20],[-14.1,-6]]){
    const cart=place(g,'Old_Trolley',x,.002,z,(r()-.5)*.12)
    for(const a of [-1,1])face(cart,goods,a*.36,.66,0,1.06,.348,a*Math.PI/2)
  }
  for(const [x,z] of [...oldBags,[-16,3],[16.2,-20]])wovenBag(g,x,z,r)
  // Soft occlusion where things stand on the paving, under an even grey sky.
  const pool=label(128,128,c=>{
    const d=c.createRadialGradient(64,64,8,64,64,63)
    d.addColorStop(0,'rgba(18,16,14,.62)');d.addColorStop(.5,'rgba(18,16,14,.4)');d.addColorStop(1,'rgba(18,16,14,0)')
    c.fillStyle=d;c.fillRect(0,0,128,128)
  })
  pool.transparent=true;pool.depthWrite=false
  for(const [x,z] of oldCarts)face(g,pool,x,.0125,z,1.25,1.9,0,-Math.PI/2)
  for(const [x,z] of oldBins)face(g,pool,x,.0125,z,1.05,1.05,0,-Math.PI/2)
  for(const [x,z] of oldBags)face(g,pool,x,.0125,z,1.15,.95,0,-Math.PI/2)
  for(const [j,z] of oldPillars.entries())if(Math.abs(z)<60){
    face(g,pool,0,.0118,z,1.5,1.5,0,-Math.PI/2)
    if(j%oldBenchEvery===0)for(const a of [-1,1])face(g,pool,a*.27,.0122,z+2.077,1.05,3.5,0,-Math.PI/2)
  }
  // Under the soft pool, an almost black line where each foot meets the ground.
  const touch=label(64,64,c=>{
    const d=c.createRadialGradient(32,32,3,32,32,31)
    d.addColorStop(0,'rgba(9,8,7,.93)');d.addColorStop(.42,'rgba(9,8,7,.66)');d.addColorStop(1,'rgba(9,8,7,0)')
    c.fillStyle=d;c.fillRect(0,0,64,64)
  })
  touch.transparent=true;touch.depthWrite=false
  for(const [x,z] of oldBins)face(g,touch,x,.0132,z,.8,.8,0,-Math.PI/2)
  for(const [x,z] of oldBags)face(g,touch,x,.0132,z,.8,.62,0,-Math.PI/2)
  for(const [x,z] of oldCarts)for(const i of [-1,1])for(const k of [-1,1])face(g,touch,x+i*.285,.0134,z+k*.47,.16,.3,0,-Math.PI/2)
  for(const [j,z] of oldPillars.entries())if(Math.abs(z)<60&&j%oldBenchEvery===0)
    for(const i of [-1,1])for(const k of [-.934,.934])for(const d of [.033,.42])face(g,touch,i*d,.0134,z+2.077+k,.15,.15,0,-Math.PI/2)
  const extinguisher=label(256,320,c=>{
    c.fillStyle='#9e2b20';c.fillRect(0,0,256,320)
    text(c,'消火栓',128,110,72,'#e6dcc6',700,hei);text(c,'火警 119',128,218,50,'#e6dcc6',700,hei)
    age(c,256,320,31)
    // Rolled lip catches the skylight above the recessed enamel door.
    c.lineWidth=2;c.strokeStyle='#481815';c.strokeRect(5,5,246,310)
    c.strokeStyle='#bb5741';c.strokeRect(7,7,242,306)
  })
  for(const [x,z] of [...oldBins,[-16.4,12.55],[17.7,-11.45]])place(g,'Old_Bin',x,.002,z,(r()-.5)*.5)
  for(const z of [0,-36,24]){
    const centre=z-.02
    box(g,iron,.262,1.74,centre,.026,.47,.36)
    slab(g,fire,.35,1.74,centre,.17,.52,.42,.006)
    face(g,extinguisher,.437,1.74,centre,.4,.5,Math.PI/2)
    for(const y of [1.58,1.9])rod(g,fire,.434,y-.028,centre+.2,.434,y+.028,centre+.2,.008)
    rod(g,iron,.437,1.74,centre-.152,.449,1.74,centre-.152,.018,12)
    rod(g,pale,.449,1.74,centre-.152,.451,1.74,centre-.152,.012,12)
    box(g,iron,.452,1.74,centre-.152,.002,.013,.003)
  }
  for(const [x,z] of [...oldBags,[-16,3],[16.2,-20]])place(g,'Old_Luggage',x,.002,z,r()*6)

  // Notices pasted over older notices on the tiled columns.
  const sheets=[0,1,2].map(k=>label(300,420,c=>{
    c.fillStyle=['#d9d3bd','#cfd3cf','#dcc7a4'][k];c.fillRect(0,0,300,420)
    text(c,['旅客须知','列车时刻','寻　人'][k],150,52,50,k===1?'#2a4676':'#9b2f24',700,hei)
    const p=random(60+k)
    for(let i=0;i<13;i++){c.fillStyle='#4b4a45';for(let x=26;x<270;x+=9+p()*13)c.fillRect(x,100+i*23,5+p()*7,k===1?6:9)}
    age(c,300,420,70+k,1.6)
  }))
  for(const [j,z] of oldPillars.entries())if(j%2===1&&Math.abs(z)<70)for(let k=0;k<2;k++)
    face(g,sheets[(j+k)%3],(k-.5)*.2,1.62+k*.09,z+.3+.004*(k+1),.2,.28,0).rotateZ((r()-.5)*.09)

  // Litter gathers between the rails and against the platform wall.
  const papers=[paint(0xcdcabd,.95,0),paint(0xb5a88d,.95,0),paint(0xa8493d,.8,0),paint(0x7d9cae,.8,0),paint(0xd6d6d0,.5,0)]
  for(let i=0;i<80;i++){
    const s=r()<.5?-1:1
    const x=s*(4.45+r()**1.6*2.9),z=(r()-.5)*112
    const w=.03+r()*.09
    box(g,papers[Math.floor(r()*5)],x,-.552+r()*.025,z,w,.004+r()*.012,w*(.5+r()),(r()-.5)*.7,r()*6,(r()-.5)*.7)
  }
  const butt=paint(0xc9b48c,.95,0)
  for(let i=0;i<40;i++){
    const home=[...oldBins,...oldCarts,[.7,2.1],[-.7,-33.9],[.6,-10]][Math.floor(r()*8)]??[0,0]
    const t=r()*6.3,d=.35+r()**2*2.4
    const x=home[0]+Math.cos(t)*d,z=home[1]+Math.sin(t)*d
    if(Math.abs(x)>4.05||Math.abs(x)<.32)continue
    if(i%5)rod(g,i%2?butt:pale,x,.005,z,x+Math.cos(t*3)*.026,.005,z+Math.sin(t*3)*.026,.004,5)
    else box(g,papers[i%4],x,.004,z,.03+r()*.05,.003,.03+r()*.06,0,t)
  }
}

/** Lettering, plates and bulkhead notices of one green coach. */
// Car numbers and stock numbers differ along the train, so they are not part
// of the repeated coach. One atlas row per coach, in train coordinates.
export function trainNumbers(g:T.Group,face:Face,stencil:(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>T.Material,count:number,centre:(j:number)=>number){
  const atlas=stencil(1540,200*count,c=>{
    const p=random(12)
    for(let j=0;j<count;j++){
      const y=200*j
      const put=(s:string,x:number,dy:number,size:number,font=hei)=>{
        c.strokeStyle='rgba(18,28,22,.75)';c.lineWidth=5;c.font='700 '+size+'px '+font;c.textAlign='left';c.textBaseline='middle'
        c.strokeText(s,x,y+dy);c.fillStyle='#d8c896';c.fillText(s,x,y+dy)
        return c.measureText(s).width
      }
      const narrow='"Arial Narrow",Arial'
      put('硬座车',20,68,96);put('YINGZUOCHE',26,154,47,narrow)
      let x=400
      x+=put('YZ',x,86,140,narrow)+6
      x+=put('22B',x,130,66,narrow)+34
      put(String(990126+[0,7,-3,12,19,4,-9,31,23,15][j%10]),x,86,140,narrow)
      c.globalCompositeOperation='destination-out'
      for(let i=0;i<800;i++){c.fillStyle='rgba(0,0,0,'+p()*.75+')';c.fillRect(p()*1340,y+p()*195,p()*9,p()*4)}
      c.globalCompositeOperation='source-over'
      c.fillStyle='#dedbd0';c.fillRect(1370,y+4,150,192);text(c,String(count+2-j),1445,y+106,count+2-j>9?118:165,'#9d2a20',700,'Arial')
      for(let i=0;i<40;i++){c.fillStyle='rgba(80,60,35,'+p()*.3+')';c.fillRect(1370+p()*150,y+4+p()*180,2+p()*5,2+p()*14)}
    }
  })
  atlas.transparent=true;atlas.depthWrite=false
  const print=(j:number,u:number,w:number,x:number,y:number,z:number,wide:number,high:number,ry:number)=>{
    const o=face(g,atlas,x,y,z,wide,high,ry),uv=(o.geometry=o.geometry.clone()).attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,(u+uv.getX(k)*w)/1540,1-(j+1-uv.getY(k))/count)
  }
  for(let j=0;j<count;j++)for(const a of [-1,1])for(const end of [-1,1]){
    print(j,0,1340,a*1.5745,1.215,centre(j)+end*9.55,1.3,.194,a*Math.PI/2)
    print(j,1366,158,a*1.579,2.42,centre(j)+end*10.63,.13,.165,a*Math.PI/2)
  }
}

// The railway emblem in its wreath, small enough here to be drawn with a few strokes.
function emblem(c:CanvasRenderingContext2D,x:number,y:number,r:number){
  c.save();c.translate(x,y)
  c.fillStyle='#25306b';c.beginPath();c.arc(0,0,r,0,7);c.fill()
  c.fillStyle='#c9b04a'
  for(const s of [-1,1])for(let i=0;i<11;i++)for(const k of [0,1]){
    const t=Math.PI*.5+s*(.22+i*.225)
    c.save();c.translate(Math.cos(t)*r*(.75+k*.13),Math.sin(t)*r*(.75+k*.13));c.rotate(t+s*(.95-k*.5));c.beginPath();c.ellipse(0,0,r*.115,r*.043,0,0,7);c.fill();c.restore()
  }
  c.fillStyle='#b9262a';c.beginPath();c.arc(0,0,r*.6,0,7);c.fill()
  c.strokeStyle='#f1eee4';c.lineWidth=r*.12;c.beginPath();c.arc(0,-r*.02,r*.37,Math.PI*.72,Math.PI*2.28);c.stroke()
  c.fillStyle='#f1eee4';c.beginPath()
  c.moveTo(-r*.17,-r*.2);c.lineTo(r*.17,-r*.2);c.lineTo(r*.17,-r*.07);c.lineTo(r*.07,-r*.02);c.lineTo(r*.07,r*.24);c.lineTo(r*.27,r*.33);c.lineTo(r*.27,r*.42)
  c.lineTo(-r*.27,r*.42);c.lineTo(-r*.27,r*.33);c.lineTo(-r*.07,r*.24);c.lineTo(-r*.07,-r*.02);c.lineTo(-r*.17,-r*.07);c.closePath();c.fill()
  c.restore()
}

// Number plates and markings of DF11 0302, as photographed at Hangzhou in 2009.
export function locoLettering(loco:T.Group,face:Face,stencil:(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>T.Material,centre:number){
  const number=stencil(768,176,c=>{
    c.fillStyle='#b3231f';c.fillRect(0,0,768,176);c.strokeStyle='#e8ded0';c.lineWidth=7;c.strokeRect(8,8,752,160)
    c.fillStyle='#f4efe4';c.textBaseline='alphabetic';c.textAlign='left'
    let x=44
    for(const [q,size] of [['DF',138],['11',80],['0302',138]] as [string,number][]){c.font='700 '+size+'px Arial';c.fillText(q,x,137);x+=c.measureText(q).width+8}
    age(c,768,176,8,.6)
  })
  const mark=stencil(256,160,c=>{
    // High-voltage arrows either side of the cocks.
    c.strokeStyle='#ece7da';c.lineWidth=11
    for(const x of [70,186]){c.beginPath();c.moveTo(x+18,14);c.lineTo(x-16,84);c.lineTo(x+16,76);c.lineTo(x-14,142);c.stroke()}
  })
  mark.transparent=true;mark.depthWrite=false
  const depot=stencil(256,300,c=>{
    c.strokeStyle='#e9e1bf';c.lineWidth=17;c.beginPath();c.arc(128,96,66,Math.PI*.72,Math.PI*2.28);c.stroke()
    c.fillStyle='#e9e1bf';c.fillRect(98,62,60,22);c.fillRect(116,62,24,90);c.beginPath();c.moveTo(82,188);c.lineTo(174,188);c.lineTo(140,146);c.lineTo(116,146);c.fill()
    text(c,'上局杭段',128,244,56,'#e9e1bf',700,hei)
  })
  depot.transparent=true;depot.depthWrite=false
  for(const d of [-1,1]){
    face(loco,number,0,1.545,centre+d*9.872,.98,.224,d<0?Math.PI:0)
    for(const a of [-1,1]){
      face(loco,mark,a*1.05,1.29,centre+d*9.775,.27,.17,d<0?Math.PI:0).rotateY(a*d*.13)
      face(loco,number,a*1.612,1.63,centre+d*8.72,.52,.119,a*Math.PI/2)
    }
  }
  for(const a of [-1,1])face(loco,depot,a*1.61,1.48,centre+.6,.38,.445,a*Math.PI/2)
}

export function coachLettering(coach:T.Group,face:Face,stencil:(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>T.Material){
  // The enamel board of the period: names in Song type, the emblem between them,
  // the class of train above and pinyin on two green bars.
  const plate=stencil(1280,256,c=>{
    c.fillStyle='#e9e8e2';c.fillRect(0,0,1280,256)
    c.fillStyle='#1f5a41';c.fillRect(0,165,504,68);c.fillRect(756,165,524,68)
    const name=(s:string,x:number,w:number)=>{
      c.fillStyle='#17191b';c.font='900 118px '+song;c.textAlign='center';c.textBaseline='middle'
      const step=s.length>1?(w-118)/(s.length-1):0
      ;[...s].forEach((q,k)=>{const at=x-w/2+59+step*k;c.fillText(q,at,88);c.strokeStyle='#17191b';c.lineWidth=3;c.strokeText(q,at,88)})
    }
    name('杭州',252,350);name('温州',1018,350)
    const latin=(s:string,x:number,space:number)=>{c.font='700 52px "Times New Roman",serif';c.fillStyle='#eceae2';c.textAlign='left';let w=0;for(const q of s)w+=c.measureText(q).width+space;let at=x-(w-space)/2;for(const q of s){c.fillText(q,at,201);at+=c.measureText(q).width+space}}
    latin('HANGZHOU',252,11);latin('WENZHOU',1018,11)
    c.fillStyle='#17191b';c.font='700 38px '+hei;c.textAlign='center';c.fillText('普',532,40);c.fillText('快',730,40)
    emblem(c,631,112,88)
    c.fillStyle='#17191b';c.font='700 32px Arial';c.fillText('5142/5143',631,226)
    age(c,1280,256,5,.75)
  })
  for(const a of [-1,1])face(coach,plate,a*1.592,1.545,a*1.7,1.15,.23,a*Math.PI/2).rotateZ(-.006)
  const notice=stencil(420,560,c=>{
    c.fillStyle='#dfdccb';c.fillRect(0,0,420,560);c.strokeStyle='#a8332a';c.lineWidth=16;c.strokeRect(14,14,392,532)
    text(c,'旅 客 须 知',210,72,54,'#a8332a',700,hei)
    const p=random(23)
    for(let i=0;i<17;i++)for(let x=44;x<372;x+=11+p()*12){c.fillStyle='#4a4942';c.fillRect(x,122+i*24,5+p()*7,9)}
    age(c,420,560,3,1.4)
  })
  const smoking=stencil(420,170,c=>{
    c.fillStyle='#a63026';c.fillRect(0,0,420,170);text(c,'禁止吸烟',210,64,72,'#e9e0cc',700,hei);text(c,'NO SMOKING',210,132,38,'#e9e0cc',700,'Arial');age(c,420,170,4)
  })
  const capacity=stencil(460,200,c=>{
    c.fillStyle='#8f938f';c.fillRect(0,0,460,200);text(c,'YZ22B  990126',230,62,50,'#23292c',700,'Arial');text(c,'定员 CAPACITY 118',230,140,42,'#23292c',700,hei);age(c,460,200,6)
  })
  const mirror=stencil(260,400,c=>{
    const v=c.createLinearGradient(0,0,260,400);v.addColorStop(0,'#a8b1b0');v.addColorStop(.5,'#6e7774');v.addColorStop(1,'#8f9694')
    c.fillStyle=v;c.beginPath();c.ellipse(130,200,122,192,0,0,7);c.fill()
    c.strokeStyle='#5c5a50';c.lineWidth=9;c.stroke()
  })
  mirror.transparent=true;mirror.depthWrite=false
  for(const d of [-1,1]){
    const z=d*10.578,ry=d>0?Math.PI:0
    face(coach,notice,d*.98,2.22,z,.3,.4,ry);face(coach,mirror,-d*.99,2.17,z,.27,.42,ry)
    face(coach,capacity,-d*.98,2.62,z,.36,.156,ry);face(coach,smoking,d*.97,2.62,z,.36,.146,ry)
    face(coach,smoking,0,2.97,z-d*.002,.3,.12,ry)
  }
}

// The roof of a green coach is round to its very ends: take back the corners of the
// end sheets that stood out of the arch, and close the arch with a plate.
const archTop=(x:number)=>3.205+.594*Math.sqrt(Math.max(0,1-(x/1.588)**2))
export function roundRoof(coach:T.Group){
  let green:T.Material|undefined
  coach.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    if(o.material.name==='oldgreen')green=o.material
    if(o.material.name!=='oldroof'||o.geometry.userData.round)return
    const p=o.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),top=archTop(x)-.02
      if(Math.abs(z)>12.42&&Math.abs(z)<12.5561&&p.getY(i)>top)p.setY(i,top)
    }
    p.needsUpdate=true
    o.geometry.userData.round=true
  })
  const arch=new T.Shape([[-1.57,3.19],[1.57,3.19],...Array.from({length:33},(_,i)=>{const x=1.587*Math.cos(i*Math.PI/32);return [x,archTop(x)]})].map(([x,y])=>new T.Vector2(x,y)))
  const plate=new T.ShapeGeometry(arch)
  for(const d of [-1,1]){
    const m=new T.Mesh(plate,green??paint(0x24533a,.6,.1))
    m.position.z=d*12.558;if(d<0)m.rotation.y=Math.PI
    coach.add(m)
  }
}

/** What only the last coach shows: folded gangway, locked end door, lamps, ladder and coupler. */
export function rearEnd(){
  const g=new T.Group()
  const green=paint(0x2c5a40,.58,.1),leaf=paint(0x3f6a50,.55,.1),rubber=paint(0x17191a,.86,.02),fold=paint(0x26292a,.8,.02),iron=paint(0x3a3532,.72,.45),rail=paint(0xb9bab4,.5,.3)
  const pane=paint(0x11181a,.14,.1),red=paint(0xff1a10,.3,.05,2.6),white=paint(0xd9d6c8,.6,.05)
  // Concertina of the gangway: a rounded frame in folds, pressed out by its springs.
  for(let k=0;k<7;k++){
    const m=k%2?fold:rubber,w=k%2?.745:.79,t=k%2?.1:.15,z=-12.775-k*.043
    for(const a of [-1,1])box(g,m,a*(w-t/2),1.9,z,t,2.2,.042)
    box(g,m,0,3.0+(k%2?-.02:0),z,2*w-.16,t,.042)
    for(const a of [-1,1])box(g,m,a*(w-.115),2.985-(k%2?.02:0),z,.2,t*.8,.04,0,0,-a*.75)
  }
  for(const a of [-1,1])box(g,iron,a*.7,1.9,-13.07,.07,2.16,.03)
  box(g,iron,0,2.97,-13.07,1.36,.07,.03)
  box(g,iron,0,.83,-12.95,1.4,.05,.34)
  // The end door behind it, shut, with a bar across.
  box(g,leaf,0,1.88,-12.775,1.2,2.08,.03)
  for(const a of [-1,1])box(g,rubber,a*.006,1.88,-12.792,.006,2.06,.006)
  box(g,rubber,0,2.24,-12.793,.6,.84,.012);box(g,pane,0,2.24,-12.801,.52,.76,.01)
  box(g,rail,.46,1.7,-12.81,.04,.17,.03)
  rod(g,rail,-.62,1.52,-12.9,.62,1.52,-12.9,.014)
  // Ribs of the end wall, rain strip over the gangway.
  for(const a of [-1,1])for(const x of [.95,1.45])box(g,green,a*x,1.93,-12.57,.035,2.4,.03)
  box(g,green,0,3.17,-12.6,1.9,.03,.09)
  // Red tail lamps high on both sides, in their housings.
  for(const a of [-1,1]){
    rod(g,iron,a*1.2,2.93,-12.55,a*1.2,2.93,-12.655,.092,24)
    rod(g,red,a*1.2,2.93,-12.655,a*1.2,2.93,-12.668,.072,24)
    box(g,iron,a*1.2,3.03,-12.63,.19,.018,.13)
  }
  // Ladder to the roof on one side, handrails on the other.
  for(const x of [1.03,1.37])rod(g,rail,x,.95,-12.65,x,2.72,-12.65,.013)
  for(let k=0;k<6;k++)rod(g,rail,1.03,1.1+k*.3,-12.65,1.37,1.1+k*.3,-12.65,.011)
  for(const x of [1.03,1.37])for(const y of [1,2.68])rod(g,rail,x,y,-12.55,x,y,-12.65,.011)
  rod(g,rail,-1.2,1.05,-12.64,-1.2,2.1,-12.64,.014)
  for(const y of [1.07,2.08])rod(g,rail,-1.2,y,-12.55,-1.2,y,-12.64,.012)
  // Automatic coupler, its lifting rod, and the brake hose hung up.
  box(g,iron,0,.3,-12.75,.17,.2,.5);box(g,iron,.03,.3,-13.05,.3,.3,.2)
  box(g,iron,-.12,.3,-13.19,.1,.27,.16);box(g,iron,.14,.3,-13.2,.09,.24,.14,0,.45)
  rod(g,iron,.05,.52,-13.0,1.3,.52,-12.66,.016);rod(g,iron,1.3,.52,-12.66,1.3,.28,-12.7,.016)
  box(g,iron,0,.56,-12.58,2.9,.16,.08)
  for(const [x0,y0,x1,y1] of [[.36,.45,.4,.1],[.4,.1,.52,-.02],[.52,-.02,.62,.12]])rod(g,rubber,x0,y0,-12.8,x1,y1,-12.86,.026)
  rod(g,white,.62,.1,-12.86,.62,.17,-12.86,.034)
  return g
}
