import { Fn, If, dot, float, floor, fract, fwidth, length, max, min, positionWorld, smoothstep, sqrt, vec2, vec3 } from 'three/tsl'

// Relief too fine for any picture, worked out where the eye is close enough to see it.
// It fades out before it gets smaller than a pixel, so nothing sparkles further away.
const footprint=()=>max(fwidth(positionWorld.x),max(fwidth(positionWorld.y),fwidth(positionWorld.z)))
const within=(size:number)=>smoothstep(size*.28,size*.8,footprint()).oneMinus().toVar()

const scatter2=(c:any)=>{
  const p:any=fract(vec3(c.x,c.y,c.x).mul(vec3(.1031,.103,.0973))).toVar()
  p.addAssign(dot(p,p.yzx.add(33.33)))
  return fract(p.xx.add(p.yz).mul(p.zy))
}
const scatter4=(c:any)=>{
  const p:any=fract(c.mul(vec3(.1031,.103,.0973))).toVar()
  p.addAssign(dot(p,p.zyx.add(31.32)))
  return {at:fract(p.xxy.add(p.yzz).mul(p.zyx)),chance:fract(p.x.add(p.z).mul(p.y).mul(7.13))}
}

/** Pressed grain of leatherette: rounded pebbles between fine creases. 0 in a crease, 1 on top. */
export function pebbles(at:any,size:number){
  const near=within(size)
  const field=Fn(([p,near]:[any,any])=>{
    const out=float(.6).toVar()
    If(near.greaterThan(.01),()=>{
      const cell=floor(p),f=fract(p),first=float(9).toVar(),second=float(9).toVar()
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const o=vec2(x,y),d=o.add(scatter2(cell.add(o)).mul(.8).add(.1)).sub(f).toVar(),r=dot(d,d).toVar()
        second.assign(min(second,max(first,r)))
        first.assign(min(first,r))
      }
      out.assign(smoothstep(.02,.42,sqrt(second).sub(sqrt(first))))
    })
    return out
  })
  return {height:field(at.div(size),near).toVar(),near}
}

/** Bubbles left in fair-faced concrete: pinholes, a few to a hand's breadth. 1 inside. */
export function bubbles(){
  const pitch=.043,p=positionWorld.div(pitch),{at,chance}=scatter4(floor(p).add(97))
  // A ball somewhere in each cell. Where the surface cuts through it there is a hole.
  const radius=chance.mul(chance).mul(.0034).add(.0007)
  const away=length(fract(p).sub(at.mul(.7).add(.15))).mul(pitch)
  return smoothstep(radius,radius.mul(.55),away).mul(within(.0066))
}
