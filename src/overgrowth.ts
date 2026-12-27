import * as T from 'three'
import { random, rod } from './parts'
import { plantMaterial } from './leafAtlas'
import { detritus } from './rubble'
import { trackLevel, waterMargin } from './waterline'
import { yieldPage } from './startup'

const V=T.Vector3
const tau=2*Math.PI
const {sin,cos}=Math

// One indexed mesh for curled ivy, shrubs, ferns and grasses. Use independent
// colour, rake, curvature and roll on each leaf, including the trailing tips.
function leaves(root:T.Group,rng:()=>number){
  const p:number[]=[], colours:number[]=[],uv:number[]=[],ix:number[]=[]
  // Tints over the baked leaf colour: shade, sun and drought.
  const palette=[[.86,.9,.8],[.58,.7,.62],[.9,.88,.66],[1,.96,.72],[.7,.82,.66],[.74,.8,.8],[.5,.64,.66],[1,.86,.62],[.68,.76,.6]]
    .map(([r,g,b])=>new T.Color(r,g,b))
  const side=new V(),dir=new V()
  const colour=new T.Color()
  function blade(at:T.Vector3,type:number,angle:number,length:number,width:number,
                 elevation:number,bend:number,tint:number,roll=0,straw=false){
    const base=p.length/3
    dir.set(cos(angle)*cos(elevation),sin(elevation),sin(angle)*cos(elevation))
    side.set(-sin(angle),0,cos(angle)).applyAxisAngle(dir,roll)
    if(straw)colour.setRGB(1,.74,.6)
    else colour.copy(palette[Math.floor(tint*palette.length)%palette.length])
    colour.multiplyScalar(.59+rng()*.72)
    const segments=type===3?2:3
    for(let i=0;i<=segments;i++){
      const t=i/segments
      const arc=length*bend*t*t
      for(const s of [-1,1]){
        const lateral=s*width*.5
        p.push(at.x+dir.x*length*t+side.x*lateral,at.y+dir.y*length*t+side.y*lateral-arc,
          at.z+dir.z*length*t+side.z*lateral)
        const q=.69+t*.45
        colours.push(colour.r*q,colour.g*q,colour.b*q)
        uv.push((type%2+.5+.49*s)*.5,1-(Math.floor(type/2)+.994-t*.988)*.5)
      }
      if(i){
        const a=base+(i-1)*2
        ix.push(a,a+1,a+2,a+1,a+3,a+2)
      }
    }
  }
  return {blade,finish(){
    const geometry=new T.BufferGeometry()
    geometry.setIndex(ix)
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.computeVertexNormals()
    root.add(new T.Mesh(geometry,plantMaterial('undergrowth','groundcover')))
  }}
}

export async function reclaim(root:T.Group){
  const rng=random(832177)
  const range=(a:number,b:number)=>a+(b-a)*rng()
  const {blade,finish}=leaves(root,rng)
  const stem=new T.MeshStandardMaterial({color:0x494125,roughness:.95})
  stem.userData.organic=true
  const leaf=(at:T.Vector3,s:number,theta:number,c:number)=>{
    const h=s*range(.72,1.38)
    blade(at,0,theta,h,h*range(.79,1.04),range(-1.1,.12),.27,c,range(-.86,.86))
  }
  function strand(x:number,y:number,z:number,len:number,size=.124,spread=.07){
    const n=Math.ceil(len/.066)
    let at=new V(x,y,z)
    const phase=rng()*tau,lean=range(-.19,.19),tint=rng()
    for(let j=1;j<=n;j++){
      const t=j/n
      const next=new V(x+lean*len*t+spread*sin(t*8+phase),y-len*t,z+spread*cos(t*9+phase))
      if(j%3===0||j===n){
        rod(root,stem,at.x,at.y,at.z,next.x,next.y,next.z,.0045*(1.18-t*.81),4)
        at=next
      }
      if(rng()<.08)continue
      const a=phase+j*2.32
      const h=size*(1.25-t*.63)
      leaf(next,h,a,tint+.28*rng())
      if(rng()<.43) leaf(next,h*.86,a+2.7,tint+.33*rng())
    }
  }
  function curtain(x:number,y:number,z:number,w:number,len:number,count:number){
    for(let i=0;i<count;i++){
      strand(x+range(-.12,.12),y+range(-.04,.06),z+range(-w,w),len*range(.22,1.14),range(.088,.18))
    }
  }
  function crown(x:number,y:number,z:number,h:number,fern=false){
    const tint=rng(),n=fern?10:13
    const c=new V(x,y,z)
    for(let k=0;k<n;k++){
      const angle=k*2.399+z
      const l=h*range(.77,1.45)
      blade(c,fern?2:1,angle,l,l*.5,.59+.94*k/n,range(.18,.38),tint+rng()*.19,range(-.65,.65))
    }
  }
  function spray(x:number,y:number,z:number,h:number){
    const angle=rng()*tau
    const tint=rng(),dry=rng()<.042
    for(let i=0;i<3;i++){
      const at=new V(x+range(-.06,.06),y-.034,z+range(-.06,.06))
      blade(at,3,angle+i*2.08,h*range(.7,1.31),Math.min(.56,h)*range(.74,1.24),range(.94,1.54),.02,tint+i*.04,0,dry)
    }
  }
  // Airborne roots descend through the missing skylights. Keep clear space
  // over the walking line; long curtains cling to the two edges instead.
  for(const side of [-1,1]){
    for(let z=-48;z<=48;z+=16){
      curtain(side*3.91,7.2,z,4.2,3.9,15)
      curtain(side*1.26,7.23,z,.72,2.35,8)
      for(let k=0;k<25;k++)crown(side*1.52+range(-.17,.17),0,z+range(-1.72,1.72),range(.2,.66),k%3===1)
    }
    for(const gate of root.children.filter(g=>g instanceof T.Group&&g.position.x===3.9*side)){
      gate.traverseVisible(part=>{
        if(!(part instanceof T.Mesh)||part.position.y!==1.246||rng()<.2)return
        const p=part.getWorldPosition(new V())
        if(p.y<.6)return
        curtain(p.x-.09*side,p.y,p.z,.24,range(.45,1.18),5)
        for(let k=0;k<5;k++)crown(p.x,p.y-.03,p.z+range(-.22,.22),range(.12,.38))
      })
    }
    await yieldPage()
    for(let i=0;i<1620;i++){
      const z=range(-54,54),x=side*range(3.51,4.21)
      const pond=waterMargin(x,z)
      if(pond>.23)continue
      const opening=z> -2&&z<13
      const h=Math.max(.084,.3+.21*sin(z*1.37)+.17*sin(z*3.6)+.1*sin(z*5.8))*
        (opening?.39:pond>-.1?.52:.84)
      spray(x,0,z,h*range(.55,1.4))
      if(i%4===0)crown(x,0,z,h*range(.6,1.45),i%12===0)
    }
    // Tall sedges occupy the outside bank. Leave the rails visible below.
    for(let i=0;i<1300;i++){
      const z=range(-77,77),x=side*range(7.57,8.31)
      const h=range(.13,.85)+Math.max(0,sin(z*.91))*.48
      spray(x,trackLevel-.1,z,h+.12)
      if(i%6===0)crown(x,trackLevel-.082,z,Math.min(.91,h*.94))
    }
    await yieldPage()
    for(let i=0;i<390;i++){
      const x=range(-15.4,-8.55),z=range(-53,53)
      const patch=.45+.29*sin(z*1.14+cos(x*1.89))+.21*cos(x*2.62-z*.42)
      spray(x,0,z,range(.12,1.2)*patch)
    }
    for(let i=0;i<170;i++){
      const z=range(-52,52)
      const x=side*(rng()<.5?range(.22,.94):range(2.64,3.63))
      if(waterMargin(x,z)>.06)continue
      if(Math.abs(x)<1.1&&z> -20&&z< -11.7)continue
      const h=range(.08,.65)
      for(let j=0;j<7;j++)spray(x+range(-.2,.2),0,z+range(-.56,.56),h*range(.31,1.13))
      if(i%2===0)crown(x,0,z,h*range(.51,1.22),i%4===0)
    }
    for(let i=0;i<66;i++){
      const x=side*range(1.01,2.8),z=range(-52.7,52.7)
      if(waterMargin(x,z)>0)continue
      for(let k=0;k<6;k++)spray(x+.07*k,0,z+range(-.031,.031),range(.06,.21))
    }
  }
  await yieldPage()
  // A low, continuous fringe, with large leaf clusters in the deeper pockets.
  for(let i=0;i<5400;i++){
    const x=range(-4.2,4.2),z=range(-53.9,53.9),d=waterMargin(x,z)
    if(d>.028||d<-.39||(Math.abs(x)<1 && z< -11.8 && z> -19.7))continue
    const h=range(.088,.226)*(.84+.33*sin(z*4.52))
    spray(x,0,z,h)
    if(i%5===0)crown(x,0,z,h*1.12,i%4===0)
  }
  // Column-climbing stems and roots erupting from the joints of the paving.
  await yieldPage()
  for(let z=-48;z<=48;z+=16){
    if(z===16||z===48)continue
    for(let j=0;j<6;j++){
      const phase=rng()*tau
      const axis=(j%2?1:-1)*1.54
      let at=new V(axis,0,z+1.21)
      for(let k=0;k<50;k++){
        const t=k/50,theta=phase+t*5.2+.3*sin(10*t+j)
        const r=.242+.074*sin(t*17+j)**2
        const next=new V(axis+r*cos(theta),t*4.38,z+1.21+r*sin(theta))
        rod(root,stem,at.x,at.y,at.z,next.x,next.y,next.z,.012*(1.7-t),5)
        if(rng()<.87)leaf(next,range(.07,.186),theta+range(-1.25,1.25),j*.2+.35*rng())
        at=next
      }
      const theta=phase
      const len=range(.48,1.92)
      at.set(axis+.21*cos(theta),.082,z+1.21+.21*sin(theta))
      for(let k=1;k<=15;k++){
        const t=k/15,ang=theta+.12*sin(k*.85)
        const next=new V(axis+(.21+len*t)*cos(ang),.012+.06*(1-t)**4,z+1.21+(.21+len*t)*sin(ang))
        rod(root,stem,at.x,at.y,at.z,next.x,next.y,next.z,.036*(1-t)+.005,6)
        if(rng()<.58)spray(next.x,0,next.z,range(.12,.32))
        at=next
      }
      crown(range(-.36,.36),0,z+range(-.52,.52),range(.32,.91),j%2===0)
    }
  }
  for(const z of [21.25,-10.75,-42.75]){
    for(let k=0;k<49;k++){
      const x=range(-2.18,2.18)
      const top=4.128+x*.276
      const edge=Math.abs(x)>1.7
      strand(x,top,z+.168,edge?range(.65,1.96):range(.083,.36),range(.078,.153),.054)
      if(k%3===1)crown(x,top-.04,z+.06,range(.12,.31),true)
    }
    for(const side of [-1,1]){
      curtain(side*1.51,6.99,z,.185,side===1?2.49:1.84,12)
      for(let j=0;j<18;j++)crown(3.33*side+range(-.45,.368),0,z+range(-2.8,2.8),range(.26,.88),j%3===0)
    }
  }
  // Seed banks run along the far platform curb, with smaller tufts around
  // their edges. Leave some stretches of old paving completely exposed.
  for(let i=0;i<92;i++){
    const x=range(-14.97,-8.83),z=range(-51,51),h=range(.29,1.14)
    for(let j=0;j<21;j++){
      const s=j/21,angle=rng()*tau
      spray(x+cos(angle)*s*.58,0,z+sin(angle)*s*1.85,(1-s*.73)*h*range(.42,1.12))
    }
    crown(x,0,z,h,i%2===0)
  }
  await yieldPage()
  finish()
  await yieldPage()
  detritus(root)
}
