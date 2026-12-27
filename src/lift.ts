import * as T from 'three'
import { NodeMaterial, type WebGPURenderer } from 'three/webgpu'
import {
  Discard, Fn, If, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix,
  clamp, cos, distance, dot, exp, float, frontFacing, instanceIndex, mat2,
  max, mix, normalize, positionGeometry, pow, screenUV, select, sin, smoothstep, texture, uniform, uv,
  varyingProperty, vec2, vec3, vec4
} from 'three/tsl'
import { random } from './parts'
import { transit, years } from './transit'

// The tickets of the original crossing, printed as the red soft-paper ticket that was
// in use in 2006. They leave the old platform and come down on the new one.
function print() {
  const w=1020,h=700
  const sheet=document.createElement('canvas')
  sheet.width=w;sheet.height=h
  const c=sheet.getContext('2d')!,ink='#1d181a',hei='SimHei,"Heiti SC","PingFang SC",sans-serif',song='"Times New Roman",SimSun,"Songti SC",serif'
  const put=(s:string,x:number,y:number,font:string,align:CanvasTextAlign='left',color=ink)=>{c.font=font;c.fillStyle=color;c.textAlign=align;c.fillText(s,x,y)}
  c.fillStyle='#efe6df';c.fillRect(0,0,w,h)
  c.fillStyle='#eb9b96';c.fillRect(32,36,w-64,h-74)
  c.save();c.beginPath();c.rect(32,36,w-64,h-74);c.clip()
  c.strokeStyle='#c9545c55';c.lineWidth=2
  for(let i=0;i<40;i++){
    c.beginPath()
    for(let x=0;x<=w;x+=20)c.lineTo(x,i*20+Math.sin(x*.021+i*.4)*8+Math.sin(x*.047)*4)
    c.stroke()
  }
  for(const [x,y] of [[150,210],[690,150],[400,390],[900,430],[60,560]])put('中国铁路 CR',x,y,'54px '+hei,'left','#c4505a4d')
  c.restore()
  c.textBaseline='middle'
  put('R002006',66,88,'40px Arial','left','#cf2b38')
  put('杭州',858,84,'38px '+hei,'right');put('售',912,85,'32px '+hei,'center')
  c.strokeStyle=ink;c.lineWidth=4;c.beginPath();c.arc(912,83,25,0,Math.PI*2);c.stroke()
  put('杭　州',198,142,'bold 62px '+hei,'center');put('北　京',786,142,'bold 62px '+hei,'center')
  put('Hangzhou',198,204,'bold 33px '+song,'center');put('Beijing',786,204,'bold 33px '+song,'center')
  put('T32次',482,142,'54px '+song,'center')
  c.beginPath();c.moveTo(386,205);c.lineTo(570,205);c.lineTo(500,188);c.lineTo(510,199);c.lineTo(386,199);c.fill()
  put('2006年10月01日22:00 开',44,264,'42px '+hei);put('05车012号',976,264,'42px '+hei,'right')
  put('￥200.00元',60,340,'50px '+song);put('新空调硬座特快',976,340,'bold 39px '+hei,'right')
  put('限乘当日当次车',44,404,'42px '+hei);put('在3日内到有效',44,468,'42px '+hei)
  const r=random(2006)
  c.fillStyle=ink
  for(let x=54;x<962;){const bar=2+Math.floor(r()**1.6*4)*2;c.fillRect(x,514,bar,96);x+=bar+2+Math.floor(r()**1.8*4)*2}
  const texture=new T.CanvasTexture(sheet)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=8
  return texture
}

// x: seconds since the tickets woke, y: seconds since they were let go, z: 1 once in 2026.
const flight=uniform(new T.Vector3(-1,0,0))
const hero=uniform(new T.Vector3()),heroYaw=uniform(0),viewDir=uniform(-1)

function tickets(depth:any) {
  const plane=new T.PlaneGeometry(1,.686,10,3)
  const geometry=new T.InstancedBufferGeometry()
  geometry.index=plane.index
  geometry.attributes=plane.attributes
  const rng=random(172446)
  const count=150
  const a=new Float32Array(count*4)
  for(let i=0;i<count;i++){
    // Two loose files along the platform, about two tickets a metre, as in the original.
    const x=(i%2?1:-1)*(1.39+1.83*rng())
    const z=i*.5-9+rng()
    a.set([x,z,rng(),rng()],i*4)
  }
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(a,4))
  geometry.instanceCount=count
  const pass=print()
  const vTicketUV=varyingProperty('vec2','vTicketUV')
  const vLighting=varyingProperty('float','vTicketLighting')
  const vDepth=varyingProperty('float','vTicketDepth')
  const rot=(a:any)=>{
    const s=sin(a),c=cos(a)
    return mat2(c,s,s.negate(),c)
  }
  const mat=new NodeMaterial()
  mat.side=T.DoubleSide
  mat.fog=false
  mat.vertexNode=Fn(()=>{
    const seed=attribute('seed','vec4')
    const lag=clamp(seed.y.abs().mul(.021),0,.64)
    const t=flight.x.sub(lag).sub(seed.w.mul(1.1))
    const rise=smoothstep(0,float(1.3).add(seed.z.mul(1.3)),t)
    const fall=max(0,flight.y.sub(lag.mul(.37)).sub(seed.z.mul(.55)))
    const phase=seed.z.mul(161).add(t.mul(float(.45).add(seed.w.mul(.8))))
    const height=rise.mul(float(.36).add(seed.z.mul(2.29)).add(sin(phase).mul(.175)))
    const lift=max(0,height.sub(fall.mul(fall).mul(.62)).sub(fall.mul(.35))).toVar()
    const free=rise.mul(smoothstep(.4,2.6,fall).oneMinus())
    const center=vec3(
      seed.x.add(free.mul(sin(phase).mul(.22).add(cos(phase.mul(1.87)).mul(.13)))),
      lift.add(.013),
      hero.z.add(seed.y.mul(viewDir)).add(free.mul(cos(phase).mul(.54).sub(t.mul(.275))))
    ).toVar()
    // One ticket rises just ahead of the visitor, slowly enough to be read.
    const drift=flight.x.sub(2.1)
    If(instanceIndex.equal(0),()=>{
      center.x.assign(hero.x.add(sin(drift.mul(1.08)).mul(.1)))
      center.y.assign(float(.014).add(max(0,float(1.5).add(sin(drift.mul(.9)).mul(.07)).mul(smoothstep(0,1.5,flight.x)).sub(fall.mul(fall).mul(.62)))))
      center.z.assign(hero.z)
      lift.assign(center.y.sub(.014))
    })
    const fade=smoothstep(0,.53,t).mul(smoothstep(2.6,3.6,fall).oneMinus())
      .mul(smoothstep(.3,.75,distance(cameraPosition,center)))
    // Cylindrical bending across the long edge, with a light torsion
    // through the paper as it turns. Flatten on contact with the deck.
    const loose=smoothstep(0,.15,lift)
    const curve=loose.mul(sin(phase.mul(3)).mul(.34).add(.21))
    const p=vec3(
      positionGeometry.x,
      positionGeometry.y,
      curve.mul(positionGeometry.x).mul(positionGeometry.x).add(positionGeometry.x.mul(positionGeometry.y).mul(loose).mul(.078))
    ).toVar()
    const n=vec3(
      curve.mul(positionGeometry.x).mul(-2),
      positionGeometry.x.mul(loose).mul(-.078),
      1
    ).toVar()
    const spin=rot(phase.mul(3).add(seed.w.mul(7))).toVar()
    const roll=rot(float(-1.57).add(loose.mul(float(1.37).add(sin(phase.mul(1.81)).mul(1.23))))).toVar()
    const yaw=rot(phase.add(seed.z.mul(32))).toVar()
    If(instanceIndex.equal(0),()=>{
      spin.assign(rot(sin(drift.mul(.8)).mul(.16)))
      roll.assign(rot(float(-1.57).add(loose.mul(float(1.5).add(sin(drift.mul(1.9)).mul(.2))))))
      yaw.assign(rot(heroYaw.add(sin(drift.mul(.7)).mul(.35)).add(fall.mul(1.6))))
    })
    p.xy.assign(spin.mul(p.xy)); n.xy.assign(spin.mul(n.xy))
    p.yz.assign(roll.mul(p.yz)); n.yz.assign(roll.mul(n.yz))
    p.xz.assign(yaw.mul(p.xz)); n.xz.assign(yaw.mul(n.xz))
    const world=center.add(p.mul(select(instanceIndex.equal(0),float(.15),float(.09).add(seed.w.mul(.075)))).mul(fade))
    // Overcast daylight in 2006, the lamps and daylight of the hall in 2026.
    const up=normalize(n).y.abs()
    vLighting.assign(mix(float(.62),float(1.02),up.mul(.7).add(pow(abs(dot(normalize(n),normalize(vec3(.45,.5,.74)))),2).mul(.4))).mul(mix(1,.9,flight.z)).mul(mix(1,.3,transit.field.y)))
    vDepth.assign(cameraViewMatrix.mul(vec4(world,1)).z.negate())
    vTicketUV.assign(uv())
    return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world,1)))
  })()
  mat.fragmentNode=Fn(()=>{
    // The station has already been developed to the screen; keep its columns in front.
    Discard(vDepth.greaterThan(depth(screenUV).add(.03)))
    const rawInk=texture(pass,vTicketUV).rgb
    const backInk=vec3(.78,.74,.71).mul(rawInk.r.mul(.12).add(.88))
    const ink=select(frontFacing,rawInk,backInk).mul(vLighting)
    const haze=exp(vDepth.mul(mix(float(-.03),float(-.008),flight.z)))
    return vec4(pow(mix(mix(vec3(.6),vec3(.42),flight.z),ink,haze),vec3(1/2.2)),1)
  })()
  return new T.Mesh(geometry,mat)
}

// Drawn straight onto the finished picture, so it costs nothing outside the crossing.
export function ticketFlight(renderer:WebGPURenderer,camera:T.PerspectiveCamera,depth:(u:any)=>any) {
  const scene=new T.Scene(),mesh=tickets(depth)
  mesh.frustumCulled=false
  scene.add(mesh)
  let released=false
  const begin=()=>{
    const ahead=camera.getWorldDirection(new T.Vector3()).setY(0).normalize()
    hero.value.copy(camera.position).addScaledVector(ahead,1.15)
    hero.value.x-=ahead.z*.16;hero.value.z+=ahead.x*.16
    viewDir.value=ahead.z>0?1:-1
    heroYaw.value=Math.atan2(-ahead.x,-ahead.z)
    flight.value.set(0,0,0)
    released=false
  }
  const render=()=>{
    const clear=renderer.autoClear
    renderer.autoClear=false
    renderer.render(scene,camera)
    renderer.autoClear=clear
  }
  return {
    // Compile with the station, not on the first frame of the crossing.
    prime:render,
    draw(dt:number){
      const leaving=years[transit.mode]===2006&&transit.seconds>=0
      if(flight.value.x<0){
        if(!leaving)return
        begin()
      }
      flight.value.x+=dt
      flight.value.z=transit.mode===3?transit.blend.value:1
      if(!leaving||transit.blend.value>.72)released=true
      if(released)flight.value.y+=dt
      if(flight.value.y>4.4){flight.value.set(-1,0,0);return}
      render()
    }
  }
}
