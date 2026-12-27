import * as T from 'three'
import {
  abs, clamp, diffuseColor, dot, float, floor, fract, fwidth, length, max, min, mix, normalWorldGeometry,
  positionWorld, sin, smoothstep, step, texture, vec2, vec3
} from 'three/tsl'
import { nose } from './daylight'
import { random } from './parts'

// Surfaces of the 2006 station: limewash coming off the soffit, tar and drip
// water along the platform edge, dented sheet steel and brown brake dust.
// Everything is sampled from one small texture in metres, so neighbouring
// parts share the same stains and a close-up never shows a stretched photo.
export const legacyFinishes=new Set(['oldFloor','soffit','fascia','coachPaint','brakeDust','vinyl','cabinPaint','lino','dirtyGlass','cabGlass','glaze','curtain','render','prop','slat',
  // 2126: used every day, kept clean, worn only where hands and boots go.
  'moulded','coated','brushed','deck','seatFabric'])

let field:T.DataTexture|undefined
// R broad stains, G finer mottling, B distance to a crack, A grain.
// R, G and A are histogram-equalised: a threshold of .4 covers 40% of the area.
export function grunge(){
  if(field)return field
  const n=512,data=new Uint8Array(n*n*4),rng=random(77123)
  const table=new Uint8Array(512)
  for(let i=0;i<256;i++)table[i]=i
  for(let i=255;i>0;i--){const j=Math.floor(rng()*(i+1)),t=table[i];table[i]=table[j];table[j]=t}
  for(let i=0;i<256;i++)table[i+256]=table[i]
  const gx=new Float32Array(256),gy=new Float32Array(256)
  for(let i=0;i<256;i++){const a=rng()*Math.PI*2;gx[i]=Math.cos(a);gy[i]=Math.sin(a)}
  const ease=(t:number)=>t*t*t*(t*(t*6-15)+10)
  const noise=(x:number,y:number,period:number,seed:number)=>{
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy
    const at=(a:number,b:number)=>{
      const h=table[table[((ix+a)%period+seed)&255]+((iy+b)%period&255)]
      return gx[h]*(fx-a)+gy[h]*(fy-b)
    }
    const u=ease(fx),v=ease(fy)
    const p=at(0,0),q=at(1,0),r=at(0,1),s=at(1,1)
    return p+(q-p)*u+(r-p)*v+(p-q-r+s)*u*v
  }
  const equalise=(channel:number,period:number,octaves:number,seed:number,gain=.5)=>{
    const value=new Float32Array(n*n)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      let sum=0,amp=1,f=period
      for(let o=0;o<octaves;o++){sum+=amp*noise(x/n*f,y/n*f,f,seed+o*17);amp*=gain;f*=2}
      value[y*n+x]=sum
    }
    const order=Float32Array.from(value).sort()
    for(let i=0;i<value.length;i++){
      let lo=0,hi=order.length-1
      while(lo<hi){const m=(lo+hi)>>1;if(order[m]<value[i])lo=m+1;else hi=m}
      data[i*4+channel]=Math.round(255*lo/order.length)
    }
    return value
  }
  const broad=equalise(0,4,6,3,.56)
  equalise(1,11,5,59,.6)
  equalise(3,96,2,101,.7)
  // Cracks run along cell borders bent by the broad noise.
  const cells=6,site=Array.from({length:cells*cells},()=>[rng(),rng()])
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const w=broad[y*n+x]
    const px=x/n*cells+w*.62,py=y/n*cells-w*.55
    const cx=Math.floor(px),cy=Math.floor(py)
    let a=9,b=9
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const s=site[((cy+j+cells*2)%cells)*cells+(cx+i+cells*2)%cells]
      const d=Math.hypot(cx+i+s[0]-px,cy+j+s[1]-py)
      if(d<a){b=a;a=d}else if(d<b)b=d
    }
    data[(y*n+x)*4+2]=Math.round(255*Math.min(1,(b-a)*3.4))
  }
  field=new T.DataTexture(data,n,n,T.RGBAFormat,T.UnsignedByteType)
  field.wrapS=field.wrapT=T.RepeatWrapping
  field.minFilter=T.LinearMipmapLinearFilter
  field.magFilter=T.LinearFilter
  field.generateMipmaps=true
  field.anisotropy=8
  field.needsUpdate=true
  return field
}
const at=(p:any)=>texture(grunge(),p).toVar()
const hash=(p:any)=>fract(sin(p.mul(12.9898).add(4.1)).mul(43758.5453))
const rgb=(hex:number)=>{const c=new T.Color(hex);return vec3(c.r,c.g,c.b)}
// Sand, pinholes and stone chips a few millimetres across. The channels are
// equalised, so with distance the mips settle on the mean and nothing sparkles.
// One plain trilinear lookup: this runs on most pixels of the picture.
let sandTexture:T.Texture|undefined
export const grit=(p:any)=>{
  if(!sandTexture){sandTexture=grunge().clone();sandTexture.anisotropy=1;sandTexture.needsUpdate=true}
  const a=texture(sandTexture,p.mul(4.7)).toVar()
  return {
    sand:a.a.sub(.5),
    pit:smoothstep(.93,.985,a.g),
    chip:smoothstep(.07,.015,a.g)
  }
}
// Shade a value band between two edges, both given in metres.
const band=(v:any,lo:number,hi:number,soft:number)=>smoothstep(lo-soft,lo+soft,v).mul(smoothstep(hi-soft,hi+soft,v).oneMinus())

/** Colour and gloss of a worn 2006 surface. Returns a height in metres for the normal, or null. */
export function weatherLegacy(finish:string,roughVar:any,metalVar:any,moving:boolean):any{
  const w=positionWorld
  const up=normalWorldGeometry
  const detail=smoothstep(.002,.021,max(fwidth(w.x),max(fwidth(w.y),fwidth(w.z)))).oneMinus()

  if(finish==='oldFloor'){
    // One continuous cast surface: stains, two irregular joints, cut repairs.
    const local=w.x.sub(floor(w.x.div(17.04).add(.5)).mul(17.04)).toVar()
    const edge=float(4.25).sub(abs(local)).toVar()
    const broad=at(w.xz.mul(vec2(.047,.031)))
    const mid=at(w.xz.mul(.173).add(.37))
    const fine=at(w.xz.mul(1.27))
    const wobble=mid.r.sub(.5).mul(.05)
    const scan=clamp(diffuseColor.g.mul(2.6),.45,1.25)
    const tone=mix(float(.9),float(1.05),broad.r).mul(mix(float(.94),float(1.04),mid.g)).mul(mix(float(.9),float(1.06),fine.g)).mul(mix(float(1),scan,.42))
    const base=mix(rgb(0x7f7d78),rgb(0x918d84),broad.g).mul(tone).toVar()
    // Trowelled repairs: a few darker rectangles, never in line with each other.
    const cell=floor(w.z.div(7.3)).add(floor(w.x.div(17.04).add(.5)).mul(31))
    const h=hash(cell),h2=hash(cell.add(17.3)),h3=hash(cell.add(41.7))
    const pz=w.z.sub(floor(w.z.div(7.3)).add(.5).mul(7.3)).sub(h2.sub(.5).mul(3.1)).add(local.mul(.017))
    const px=local.sub(h.sub(.5).mul(5))
    const outside=max(abs(px).sub(h3.mul(.7).add(.35)),abs(pz).sub(h2.mul(.9).add(.4))).add(wobble.mul(.35))
    const patch=smoothstep(-.012,.012,outside).oneMinus().mul(step(.44,h3))
    base.assign(mix(base,rgb(0x676662).mul(mix(.82,1.08,fine.g)),patch.mul(.74)))
    const cut=smoothstep(.005,.018,abs(outside)).oneMinus().mul(step(.44,h3))
    // Wandering expansion joints, filled with tar and grit.
    const run=w.z.add(wobble.mul(1.4)).div(6.13)
    const joint=smoothstep(.0045,.0125,abs(fract(run).sub(.5)).mul(6.13)).oneMinus()
    const spine=smoothstep(.004,.012,abs(local.sub(.86).add(wobble))).oneMinus()
    const grain=grit(w.xz)
    // Hairlines, wider where the edges have crumbled.
    const crack=smoothstep(.003,fine.r.mul(fine.r).mul(.03).add(.008),at(w.xz.mul(.127).add(wobble.mul(.2)).add(fine.g.sub(.5).mul(.0016))).b).oneMinus().mul(smoothstep(.42,.6,broad.g))
    const seams=max(max(joint,spine.mul(.8)),max(cut.mul(.7),crack.mul(.85))).mul(detail.mul(.5).add(.5))
    base.mulAssign(float(1).sub(seams.mul(.68)))
    // Bare aggregate where the laitance has been walked off.
    const worn=smoothstep(.3,.75,mid.r.mul(.6).add(broad.g.mul(.4)))
    base.mulAssign(grain.sand.mul(mix(float(.62),float(1.05),worn)).add(1))
    base.mulAssign(float(1).sub(grain.pit.mul(mid.g).mul(broad.g).mul(.7)))
    // Daylight reaches in from the track side only.
    base.mulAssign(mix(float(.7),float(1.12),smoothstep(.2,4.1,abs(local))))
    // Trodden lanes and grey dirt that the broom never lifts.
    base.mulAssign(mix(float(1.03),float(.93),smoothstep(.3,.9,at(vec2(w.x.mul(.2),w.z.mul(.083)).add(.13)).g.mul(.45).add(mid.r.mul(.55)))))
    base.assign(mix(base,rgb(0xa9a397),grain.chip.mul(worn).mul(.34)))
    // Trodden-in gum and dropped tea.
    const spots=at(w.xz.mul(1.91).add(.19))
    base.mulAssign(float(1).sub(smoothstep(.955,1,spots.g).mul(.17)))
    // Spills dry from the middle outwards and leave a hard dark rim.
    const pool=at(w.xz.mul(.29).add(vec2(.71,.23))).g.add(fine.r.sub(.5).mul(.035)).toVar()
    const inside=smoothstep(.8,.806,pool),rim=inside.mul(smoothstep(.806,.83,pool).oneMinus())
    base.mulAssign(float(1).sub(inside.mul(.09)).sub(rim.mul(.13)))
    // Gum, trodden flat and black: one here, three there.
    const gc=floor(w.xz.div(.34)),gh=hash(gc.x.add(gc.y.mul(57.3))),gk=hash(gc.x.mul(3.7).add(gc.y))
    const gd=length(fract(w.xz.div(.34)).sub(.5).add(vec2(gh.sub(.5),gk.sub(.5)).mul(.6)).mul(vec2(1,gk.mul(.5).add(.75)))).mul(.34)
    base.mulAssign(float(1).sub(smoothstep(gh.mul(.006).add(.0105),gh.mul(.006).add(.0075),gd).mul(step(.72,gh.mul(.6).add(mid.r.mul(.4)))).mul(.45).mul(detail)))
    // White edge blocks, laid by hand and half walked away.
    const block=w.z.div(.62)
    const id=floor(block)
    const slip=hash(id).sub(.5)
    const bz=fract(block).sub(.5).mul(.62).add(slip.mul(.05))
    const bx=edge.sub(1.02).add(slip.mul(.018)).add(bz.mul(slip).mul(.12))
    const inBlock=smoothstep(.052,.058,abs(bx)).oneMinus().mul(smoothstep(.172,.18,abs(bz)).oneMinus())
    const left=smoothstep(.2,.52,fine.r.mul(.55).add(mid.g.mul(.45)).add(hash(id.add(7.7)).mul(.5)).sub(.06))
    const paint=inBlock.mul(left).mul(step(.07,hash(id.add(3.1))))
    base.assign(mix(base,rgb(0xcac7bb).mul(mix(.8,1.03,fine.g)),paint.mul(.88)))
    // Decades of lavatory water, oil and brake dust under the standing coaches.
    const tongue=at(vec2(local.mul(.06),w.z.mul(.39)))
    const reach=float(.41).add(tongue.r.sub(.5).mul(.37)).add(mid.r.sub(.5).mul(.25)).add(broad.r.sub(.5).mul(.26))
    const drop=smoothstep(.972,.99,at(w.xz.mul(vec2(.93,.83)).add(.7)).g).mul(smoothstep(1.7,.9,edge))
    const runoff=smoothstep(.28,.74,tongue.g.mul(.71).add(broad.g.mul(.29)))
    const oil=max(smoothstep(reach.add(.105),reach.sub(.15),edge).mul(fine.r.mul(.22).add(.59)).mul(runoff),drop.mul(.53)).toVar()
    const damp=smoothstep(reach.add(.42),reach.sub(.05),edge).mul(.2)
    const wet=smoothstep(.36,.8,tongue.g.mul(.6).add(mid.g.mul(.5))).mul(oil)
    base.mulAssign(float(1).sub(damp))
    base.assign(mix(base,rgb(0x2b2824).mul(mix(.8,1.4,fine.g)),oil.mul(.84)))
    // Heels polish the middle; grit gathers at the column line.
    const tread=band(abs(local),.95,2.75,.4)
    const drag=smoothstep(.83,.97,at(vec2(w.x.mul(.9).add(w.z.mul(.021)),w.z.mul(.017))).g).mul(tread)
    base.mulAssign(float(1).sub(drag.mul(smoothstep(.35,.8,mid.g)).mul(.1)))
    // Cast kerb face: soot, lime runs and knocked arrises.
    const wall=step(abs(up.y),.5)
    const face=at(vec2(w.z.add(w.x).mul(.31),w.y.mul(.7))),streak=at(vec2(w.z.add(w.x).mul(.9),w.y.mul(.08)))
    base.assign(mix(base,mix(rgb(0x3f3a33),rgb(0x6c665b),face.g).mul(mix(float(.8),float(1.05),streak.g)),wall))
    diffuseColor.rgb.assign(base)
    const rough=mix(float(.86),float(.6),tread.mul(mid.r)).add(fine.g.sub(.5).mul(.12)).sub(patch.mul(.08))
    roughVar.assign(clamp(mix(mix(rough,float(.72),oil),float(.47),wet.mul(.65)),.28,.95))
    metalVar.assign(0)
    return seams.mul(-.0034).add(grain.sand.mul(.0011)).sub(grain.pit.mul(.0014)).add(fine.g.mul(.0009)).add(patch.mul(.0022)).add(paint.mul(.0006)).mul(wet.oneMinus()).mul(detail)
  }

  if(finish==='soffit'){
    const flat=abs(up.y)
    const p=mix(vec2(w.y.mul(.21).add(.13),w.z.add(w.x).mul(.103)),vec2(w.x.mul(.151),w.z.mul(.073)),step(.6,flat))
    const local=abs(w.x.sub(floor(w.x.div(17.04).add(.5)).mul(17.04)))
    const big=at(p),mid=at(p.mul(3.7).add(.41)),fine=at(p.mul(17))
    const field=big.r.mul(.62).add(mid.g.mul(.29)).add(fine.g.mul(.09)).toVar()
    // Damp enters at the outer edge; beams keep more of their coat.
    const loss=mix(float(.228),float(.354),smoothstep(2.1,4,local)).mul(mix(float(.72),float(1),flat))
    const d=loss.sub(field).toVar()
    const bare=smoothstep(-.004,.006,d).toVar()
    const deep=smoothstep(.105,.122,d.add(mid.r.sub(.5).mul(.09))).toVar()
    const lime=mix(rgb(0xb9b3a8),rgb(0xcbc7bd),mid.r).mul(mix(.9,1.03,fine.g))
    const tan=mix(rgb(0xa39786),rgb(0xb5a996),mid.g).mul(mix(.86,1.05,fine.r))
    const raw=mix(rgb(0x7d7669),rgb(0x958c7f),fine.g)
    const water=smoothstep(.72,.93,at(p.mul(1.6).add(.77)).r)
    const colour=mix(mix(lime,tan,bare),raw,deep).toVar()
    colour.mulAssign(mix(vec3(1),vec3(.72,.62,.47),water.mul(.62)))
    // Flakes hang away from the ceiling and shade the coat behind them.
    const lip=band(d,-.028,-.001,.006)
    const shadow=band(d,.002,.026,.009)
    colour.mulAssign(float(1).add(lip.mul(.03)).sub(shadow.mul(.4)))
    const hair=smoothstep(.02,.075,mid.b).oneMinus().mul(bare.oneMinus())
    colour.mulAssign(float(1).sub(hair.mul(.33)))
    diffuseColor.rgb.assign(colour)
    roughVar.assign(.94);metalVar.assign(0)
    return fine.a.mul(.0007).add(bare.mul(.0026)).add(deep.mul(.0035)).sub(lip.mul(.0052)).add(fine.g.mul(.0006)).mul(detail)
  }

  if(finish==='prop'){
    // Painted things that live outdoors and get kicked, leaned on and dragged.
    const p=mix(vec2(w.x.add(w.z),w.y),w.xz,step(.7,abs(up.y)))
    const broad=at(p.mul(.21)),mid=at(p.mul(.67)),fine=at(p.mul(4.3)),run=at(vec2(w.x.add(w.z).mul(1.7),w.y.mul(.11)))
    const foot=smoothstep(.3,.0,w.y).mul(mid.r.mul(.4).add(.12)).mul(step(w.y,.8))
    const micro=grit(p.mul(1.4))
    const film=mid.g.mul(.16).add(smoothstep(.66,.95,run.g).mul(.24)).add(smoothstep(.75,1,up.y).mul(.2))
    diffuseColor.rgb.mulAssign(mix(float(.84),float(1.08),mid.r).mul(micro.sand.mul(.28).add(1)))
    // Sun-bleached skin with pale scrapes.
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.4,.2))).add(.06),broad.g.mul(.2).add(smoothstep(.2,1,up.y).mul(.26))))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.12,.1,.075),clamp(foot.add(film),0,.8)))
    const chip=smoothstep(.93,.96,fine.g.mul(.55).add(mid.r.mul(.45))).mul(detail)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.13,.075,.045),chip.mul(.85)))
    roughVar.assign(clamp(float(.53).add(micro.sand.mul(.2)).sub(smoothstep(.5,1,up.y).mul(.14)).add(foot.mul(.5)).add(film.mul(.7)).add(chip.mul(.3)),.35,.95));metalVar.assign(.03)
    return mid.r.mul(.0009).add(micro.sand.mul(.00025)).mul(detail)
  }

  if(finish==='slat'){
    // Varnished bench boards: grain along the length, bare grey wood where people sit.
    const id=floor(w.x.mul(9.8)).add(floor(w.y.mul(9.6)).mul(7)).toVar()
    const tint=hash(id)
    const grain=at(vec2(w.z.mul(.21).add(tint),w.x.add(w.y).mul(5.3))),mid=at(vec2(w.z.mul(.47),w.x.add(w.y).mul(.7)))
    const wear=smoothstep(.42,.86,mid.r.mul(.7).add(smoothstep(.6,1,up.y).mul(.3))).mul(.8)
    const wood=mix(rgb(0x4b3425),rgb(0x745239),grain.g.mul(.65).add(tint.mul(.35)))
    const bare=mix(rgb(0x6d6255),rgb(0x978a78),grain.g)
    diffuseColor.rgb.assign(mix(wood,bare,wear).mul(mix(float(.78),float(1.1),grain.r)))
    const split=smoothstep(.93,.985,grain.a.mul(.4).add(grain.g.mul(.6))).mul(detail)
    diffuseColor.rgb.mulAssign(float(1).sub(split.mul(.55)))
    roughVar.assign(clamp(float(.44).add(wear.mul(.4)).add(grain.g.mul(.1)),.35,.95));metalVar.assign(0)
    return grain.g.mul(.0007).sub(split.mul(.0012)).mul(detail)
  }

  if(finish==='render'){
    // Cement render on walls and flats: rain runs from the coping, moss at the foot.
    const p=vec2(w.x.add(w.z).mul(.077),w.y.mul(.19))
    const big=at(p),mid=at(p.mul(4.3).add(.2)),run=at(vec2(w.x.add(w.z).mul(.41),w.y.mul(.031)))
    diffuseColor.rgb.mulAssign(mix(float(.66),float(1.13),big.r).mul(mix(float(.86),float(1.07),mid.g)))
    const streak=smoothstep(.5,.93,run.g).mul(mid.r.mul(.5).add(.5))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.1,.094,.082),streak.mul(.5)))
    const moss=smoothstep(1.4,-.8,w.y.add(mid.r.mul(.9))).mul(.55)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.105,.112,.07),moss))
    const grain=grit(vec2(w.x.add(w.z),w.y))
    diffuseColor.rgb.mulAssign(grain.sand.mul(.5).add(1).mul(float(1).sub(grain.pit.mul(.3))))
    const patch=smoothstep(.02,-.01,big.g.mul(.7).add(mid.g.mul(.3)).sub(.3))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.3,.275,.24),patch.mul(.4)))
    roughVar.assign(.95);metalVar.assign(0)
    return null
  }

  if(finish==='fascia'){
    const run=at(vec2(w.z.mul(.83),w.y.mul(.06)))
    const mid=at(vec2(w.z.mul(.11),w.y.mul(.31)))
    const drip=smoothstep(.63,.95,run.g).mul(mid.r.mul(.7).add(.3))
    diffuseColor.rgb.mulAssign(mix(float(.86),float(1.1),mid.g))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.44,.52,.57),mid.r.mul(.34)))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.17,.13,.095),drip.mul(.48)))
    roughVar.assign(float(.5).add(drip.mul(.3)));metalVar.assign(.06)
    return null
  }

  if(finish==='glaze'){
    // Fired tiles differ slightly; hands and trolleys leave a dull lower half.
    // Match Old_Shelter's six tiles on each long face, five on each end.
    // The first course is centred at 205 mm, not on the grout line.
    const bay=floor(w.z.div(12).add(.5)),platform=floor(w.x.div(17.04).add(.5))
    const x=w.x.sub(platform.mul(17.04)),z=w.z.sub(bay.mul(12))
    const across=mix(x.div(.106).add(.5),z.div(.106),step(.5,abs(up.x)))
    const uv=vec2(across,w.y.sub(.205).div(.203).add(.5)).toVar()
    const cell=floor(uv)
    const tint=hash(cell.x.add(cell.y.mul(57)).add(bay.mul(17)).add(platform.mul(139)))
    const mid=at(vec2(w.x.add(w.z).mul(.31),w.y.mul(.27)))
    const dirt=smoothstep(.55,.0,w.y).mul(.5).add(mid.r.mul(.24))
    diffuseColor.rgb.mulAssign(mix(float(.72),float(1.2),tint))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.115,.09,.07),dirt))
    roughVar.assign(clamp(float(.13).add(dirt.mul(.75)).add(mid.g.mul(.12)),.16,.85));metalVar.assign(.02)
    // Each tile was pressed into the mortar at its own small angle.
    const inside=fract(uv).sub(.5)
    const bevel=smoothstep(.39,.49,max(abs(inside.x),abs(inside.y)))
    diffuseColor.rgb.mulAssign(float(1).sub(bevel.mul(.14)))
    return at(vec2(w.x.add(w.z).mul(1.9),w.y.mul(1.9))).r.mul(.00038)
      .add(inside.x.mul(tint.sub(.5)).mul(.005)).add(inside.y.mul(hash(tint.mul(9)).sub(.5)).mul(.007))
      .sub(bevel.mul(.00082)).mul(detail)
  }

  const along=(moving?w.z.sub(nose):w.z).toVar()
  if(finish==='moulded'||finish==='coated'||finish==='brushed'||finish==='deck'||finish==='seatFabric'){
    const flat=step(.7,abs(up.y))
    const p=mix(vec2(along.add(w.x.mul(.37)),w.y),vec2(along,w.x),flat).toVar()
    // Height above whichever deck carries the part.
    const h=w.y.sub(step(2.6,w.y).mul(2.62)).toVar()
    const broad=at(p.mul(.19)),mid=at(p.mul(1.13).add(.31)),fine=at(p.mul(6.1))
    if(finish==='moulded'){
      // Satin polymer covers: hand grease at waist height, boot scuffs below.
      const touch=band(h,.62,1.24,.2).mul(smoothstep(.45,.9,mid.r)).mul(.17)
      const low=smoothstep(.5,.05,h).mul(float(.13).add(mid.g.mul(.24)))
      const scratch=smoothstep(.9,.985,at(vec2(p.x.mul(.31).add(p.y.mul(.12)),p.y.mul(3.7))).g).mul(smoothstep(.35,.8,mid.g)).mul(detail)
      const skin=grit(p)
      // Black dashes from boot soles, and thumb grease around every latch height.
      const boot=smoothstep(.95,.985,at(vec2(p.x.mul(.9).add(p.y.mul(.3)),p.y.mul(2.3)).add(.4)).g).mul(smoothstep(.62,.1,h)).mul(detail)
      const old=smoothstep(.55,.95,broad.g)
      diffuseColor.rgb.mulAssign(mix(float(.975),float(1.015),broad.r))
      diffuseColor.rgb.mulAssign(vec3(1).sub(vec3(.75,.85,1).mul(touch.add(low))).sub(scratch.mul(.06)))
      diffuseColor.rgb.mulAssign(mix(vec3(1),vec3(.95,.915,.845),old.mul(.5)).mul(skin.sand.mul(.04).add(1)))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.07,.068,.066),boot.mul(.6)))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.24,.23,.21),smoothstep(.93,.97,mid.g.mul(.5).add(fine.r.mul(.5))).mul(detail).mul(smoothstep(.3,.06,h)).mul(.7)))
      roughVar.assign(clamp(float(.34).add(mid.r.sub(.5).mul(.06)).sub(touch.mul(.7)).add(low.mul(.6)),.3,.9));metalVar.assign(.03)
      return null
    }
    if(finish==='coated'){
      const worn=smoothstep(.9,.95,mid.g.mul(.6).add(fine.r.mul(.4))).mul(detail).mul(smoothstep(2.05,1.5,h))
      const skin=grit(p)
      const dust=smoothstep(.6,1,up.y).mul(mid.r.mul(.14).add(.05))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb.mul(skin.sand.mul(.22).add(1)),vec3(.34,.31,.27),dust))
      diffuseColor.rgb.mulAssign(mix(float(.92),float(1.08),mid.r))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.3,.31,.31),worn.mul(.6)))
      roughVar.assign(clamp(float(.54).sub(worn.mul(.12)),.3,.9));metalVar.assign(mix(float(.35),float(.8),worn))
      return null
    }
    if(finish==='brushed'){
      const lineN=at(vec2(p.x.mul(.23),p.y.mul(13))).g
      diffuseColor.rgb.mulAssign(mix(float(.86),float(1.07),lineN).mul(mix(float(.9),float(1.05),broad.g)))
      roughVar.assign(clamp(float(.27).add(lineN.mul(.12)).add(mid.r.mul(.1)),.2,.6));metalVar.assign(.86)
      return null
    }
    if(finish==='deck'){
      // Pressed studs in offset rows, polished along the line people walk.
      const q=vec2(along,w.x).mul(38).toVar()
      const row=floor(q.y)
      const c=vec2(fract(q.x.add(fract(row.mul(.5)))),fract(q.y)).sub(.5)
      const stud=smoothstep(.31,.19,length(c.mul(vec2(.75,1.25)))).mul(detail)
      const walk=smoothstep(.34,.06,abs(w.x.add(5.945)))
      const grime=mid.r.mul(.22).add(broad.g.mul(.14)).mul(walk.mul(.5).oneMinus())
      diffuseColor.rgb.mulAssign(float(1).sub(grime).mul(mix(float(.86),float(1.18),stud.mul(walk.mul(.6).add(.4)))))
      roughVar.assign(clamp(float(.64).sub(walk.mul(.13)).sub(stud.mul(walk).mul(.12)).add(mid.g.sub(.5).mul(.2)),.24,.9));metalVar.assign(.55)
      return stud.mul(.0011).add(mid.g.mul(.0002))
    }
    // Seat cloth: two-tone technical weave, pressed smoother where people lean.
    const t=vec2(along.add(w.y.mul(.9)),w.x.add(w.y.mul(.13))).mul(1650)
    const close=smoothstep(.0004,.0017,max(fwidth(w.x),max(fwidth(w.y),fwidth(w.z)))).oneMinus()
    const knit=sin(t.x).mul(sin(t.y)).mul(close)
    const press=smoothstep(.5,.95,mid.r)
    diffuseColor.rgb.mulAssign(mix(float(.82),float(1.2),broad.r).mul(knit.mul(.24).add(1)).mul(mix(float(.92),float(1.08),fine.g)))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.075,.083,.095),press.mul(.22)))
    roughVar.assign(clamp(float(.86).sub(press.mul(.14)),.6,.95));metalVar.assign(0)
    return knit.mul(.00005).add(mid.r.mul(.0004).mul(detail))
  }
  const side=abs(w.x.add(5.99))
  if(finish==='cabGlass'){
    const pane=vec2(w.x.add(along),w.y)
    const film=at(pane.mul(vec2(.86,.22))).g
    const spots=at(pane.mul(3.8)).a
    roughVar.assign(film.mul(.07).add(.069))
    metalVar.assign(.035)
    diffuseColor.rgb.mulAssign(film.mul(.35).add(.86))
    return spots.mul(.000018).mul(detail)
  }
  if(finish==='coachPaint'){
    // Sheet steel welded to a frame: the panels between the ribs have sunk.
    const roof=smoothstep(3.17,3.27,w.y)
    const p=mix(vec2(along,w.y),vec2(along,w.x),roof).toVar()
    const broad=at(p.mul(vec2(.029,.083))),mid=at(p.mul(vec2(.31,.27))),fine=at(p.mul(1.9))
    const bay=along.add(32.75)
    const segment=bay.sub(floor(bay.div(25.5).add(.5)).mul(25.5))
    const pane=segment.sub(floor(segment.div(1.642).add(.5)).mul(1.642))
    const run=at(vec2(along.mul(1.37),w.y.mul(.041)))
    diffuseColor.rgb.mulAssign(mix(float(.83),float(1.15),broad.r).mul(mix(float(.94),float(1.05),mid.g)))
    // Chalked pigment on the sunny shoulder.
    const chalk=smoothstep(2.1,3.25,w.y).mul(.16).add(mid.r.mul(.07))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.3,.36,.3),chalk.mul(roof.oneMinus())))
    const streak=smoothstep(.7,.97,run.g).mul(smoothstep(.25,.75,mid.r))
    const dust=smoothstep(1.62,.62,w.y).mul(float(.3).add(mid.g.mul(.3)).add(run.r.mul(.2))).toVar()
    // Rust water escapes from the lower corners of each sash.
    const corner=smoothstep(.052,.012,abs(abs(pane).sub(.5).add(run.r.sub(.5).mul(.05))))
    const bleed=corner.mul(band(w.y,1.27,1.61,.09)).mul(smoothstep(.4,.8,run.r.mul(.5).add(broad.g.mul(.6)))).mul(step(abs(segment),10.9))
    const gutter=smoothstep(3.12,3.24,w.y).mul(smoothstep(3.62,3.24,w.y)).mul(smoothstep(.34,.86,mid.r.mul(.5).add(run.g.mul(.5))))
    diffuseColor.rgb.mulAssign(float(1).sub(streak.mul(.26)))
    const rust=max(bleed.mul(.72),gutter.mul(.66))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.18,.083,.036),rust))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.235,.195,.14),max(dust,roof.mul(.2))))
    // Dirt lies on the upper side of every moulding.
    const ledge=smoothstep(.3,.8,up.y).mul(roof.oneMinus())
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.12,.09,.06),ledge.mul(.62)))
    const chip=smoothstep(.985,.996,fine.g).mul(step(.6,mid.g)).mul(detail)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.3,.2,.13),chip.mul(.8)))
    roughVar.assign(clamp(float(.3).add(dust.mul(.62)).add(streak.mul(.12)).add(rust.mul(.4)).add(roof.mul(.3)).add(fine.g.sub(.5).mul(.05)),.24,.95))
    metalVar.assign(.03)
    const nearPane=smoothstep(.45,.62,abs(pane)).mul(smoothstep(1.2,1.6,w.y))
    return at(p.mul(vec2(.47,.19))).r.mul(float(.0042).add(nearPane.mul(.0022))).add(at(p.mul(vec2(1.13,.61)).add(.3)).r.mul(.0011))
  }
  if(finish==='brakeDust'){
    const p=mix(vec2(along,w.y),vec2(along,w.x),step(.6,abs(up.y)))
    const mid=at(p.mul(.43)),fine=at(p.mul(2.7))
    const top=smoothstep(.2,.9,up.y)
    const colour=mix(rgb(0x6b543d),rgb(0x967b5d),mid.r.mul(.5).add(top.mul(.6))).mul(mix(.76,1.16,fine.g))
    // Keep a trace of the part's own paint below the film.
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,colour,float(.72).add(top.mul(.2))))
    const grease=smoothstep(.78,.94,mid.g).mul(top.oneMinus())
    diffuseColor.rgb.mulAssign(float(1).sub(grease.mul(.62)))
    roughVar.assign(float(.93).sub(grease.mul(.42)));metalVar.assign(.07)
    return fine.g.mul(.0011).mul(detail)
  }
  if(finish==='vinyl'){
    // Leatherette: pulled tight at the welts, slack and polished in between.
    const p=vec2(along.add(w.y.mul(.8)),w.x.add(w.y.mul(.22)))
    const mid=at(p.mul(.71)),fine=at(p.mul(9.3))
    const skin=grit(p.mul(1.7))
    const fold=at(vec2(w.x.mul(.63).add(w.y.mul(.31)),along.add(w.y).mul(1.7)))
    diffuseColor.rgb.mulAssign(mix(float(.8),float(1.18),mid.r).mul(mix(float(.94),float(1.05),fine.g)))
    const polish=smoothstep(.3,.95,at(p.mul(.33)).r)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.23,.27,.22),polish.mul(.13)))
    const tear=smoothstep(.986,.995,at(p.mul(.37).add(.6)).g).mul(step(.62,at(p.mul(.09)).r))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.33,.27,.19),tear.mul(.8)))
    roughVar.assign(clamp(float(.5).sub(polish.mul(.1)).add(skin.sand.mul(.12)).add(fine.g.sub(.5).mul(.04)).add(tear.mul(.3)),.4,.9));metalVar.assign(0)
    return fold.r.mul(.0011).add(at(p.mul(.9)).r.mul(.0016)).add(skin.sand.mul(.00016)).add(fine.g.mul(.00012).mul(detail)).mul(detail)
  }
  if(finish==='cabinPaint'){
    const ceiling=smoothstep(2.74,2.98,w.y)
    const p=mix(vec2(along,w.y),vec2(along,w.x),ceiling)
    const broad=at(p.mul(.11)),mid=at(p.mul(.62)),fine=at(p.mul(3.1))
    const run=at(vec2(along.mul(1.9),w.y.mul(.09)))
    // Tobacco and heat turn the upper coats yellow.
    diffuseColor.rgb.mulAssign(mix(vec3(1),vec3(.96,.88,.7),ceiling.mul(.5).add(broad.r.mul(mix(float(.38),float(.12),ceiling)))))
    diffuseColor.rgb.mulAssign(mix(float(.92),float(1.03),mix(mid.g,float(.6),ceiling.mul(.7))))
    const low=smoothstep(1.7,.82,w.y)
    const grime=low.mul(.24).add(smoothstep(.74,.98,run.g).mul(.17)).mul(ceiling.oneMinus()).add(smoothstep(.8,.97,mid.r).mul(ceiling).mul(.05))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.18,.14,.095),grime))
    const skin=grit(p)
    diffuseColor.rgb.mulAssign(skin.sand.mul(.12).add(1))
    const chip=smoothstep(.955,.965,fine.r.mul(.4).add(mid.g.mul(.6))).mul(low)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.16,.2,.18),chip.mul(.75)))
    roughVar.assign(clamp(mix(float(.44),float(.38),ceiling).add(grime.mul(.6)).add(fine.g.sub(.5).mul(.06)),.2,.9));metalVar.assign(0)
    return broad.r.mul(.0012).add(mid.r.mul(.0003)).mul(ceiling.mul(.85).oneMinus())
  }
  if(finish==='lino'){
    const sx=w.x.add(5.99)
    const broad=at(vec2(along.mul(.09),sx.mul(.23))),mid=at(vec2(along,sx).mul(.83)),fine=at(vec2(along,sx).mul(4.1))
    const aisle=smoothstep(.46,.12,abs(sx.sub(.12)))
    diffuseColor.rgb.mulAssign(mix(float(.78),float(1.12),broad.r).mul(mix(float(.9),float(1.07),mid.g)))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.115,.098,.082),aisle.mul(float(.36).add(mid.r.mul(.2)))))
    const seam=smoothstep(.002,.007,abs(fract(along.div(1.8)).sub(.5)).mul(1.8)).oneMinus()
    const under=smoothstep(.36,.9,abs(sx.sub(.12)))
    diffuseColor.rgb.mulAssign(float(1).sub(seam.mul(.5)).sub(under.mul(.36)))
    const skin=grit(vec2(along,sx))
    diffuseColor.rgb.mulAssign(skin.sand.mul(.4).add(1).mul(float(1).sub(skin.pit.mul(.35))))
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.2,.17,.14),skin.chip.mul(.3)))
    const spill=smoothstep(.9,.975,at(vec2(along,sx).mul(.47).add(.3)).g)
    diffuseColor.rgb.mulAssign(float(1).sub(spill.mul(.4)))
    roughVar.assign(clamp(float(.58).sub(aisle.mul(.2)).add(mid.g.sub(.5).mul(.16)).add(fine.g.sub(.5).mul(.08)).sub(spill.mul(.12)),.26,.9));metalVar.assign(0)
    return mid.r.mul(.0011).sub(seam.mul(.0012)).add(fine.g.mul(.0002)).mul(detail)
  }
  if(finish==='curtain'){
    const p=vec2(along,w.y)
    diffuseColor.rgb.mulAssign(mix(float(.82),float(1.1),at(p.mul(.37)).r).mul(mix(float(.93),float(1.05),at(p.mul(11)).g)))
    roughVar.assign(.96);metalVar.assign(0)
    return null
  }
  if(finish==='dirtyGlass'){
    // A film of dust, thicker where rain dries along the frame.
    const p=vec2(along,w.y)
    const mid=at(p.mul(.55)),run=at(vec2(along.mul(1.6),w.y.mul(.13))),fine=at(p.mul(3.3))
    const bay=along.add(32.75)
    const segment=bay.sub(floor(bay.div(25.5).add(.5)).mul(25.5))
    const pane=abs(segment.sub(floor(segment.div(1.642).add(.5)).mul(1.642)))
    const rim=max(smoothstep(.33,.53,pane),smoothstep(1.98,1.68,w.y))
    // No two panes were wiped alike.
    const each=hash(floor(segment.div(1.642).add(.5)).add(3.3)).mul(.5).add(.75)
    const film=clamp(float(.1).add(mid.r.mul(.12)).add(smoothstep(.55,.95,run.g).mul(each).mul(.13)).add(rim.mul(float(.1).add(mid.g.mul(.22)))),.08,.55)
    diffuseColor.rgb.assign(mix(vec3(.2,.18,.15),vec3(.3,.27,.22),fine.g))
    diffuseColor.a.assign(film)
    roughVar.assign(film.mul(.6).add(.05));metalVar.assign(0)
    return at(p.mul(.8)).r.mul(.0007)
  }
  return null
}
