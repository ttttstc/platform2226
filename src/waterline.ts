import * as T from 'three'
import { abs as tslAbs, float, renderGroup, select, texture, uniform, vec2 } from 'three/tsl'

// The platform datum is the top of the paving. Surface runoff is separated
// from the flooded right of way by the concrete curb.
export const trackLevel=-.5
export const puddleLevel=.008
export const waterExtinction=new T.Vector3(.66,.28,.19)
export const reflectionFloor=uniform(-1000).setGroup(renderGroup)
export const waterSSR=uniform(false)
export { waterMargin } from './pools'

export function waterMarginTSL(bank:T.Texture, p:any) {
  const outside=tslAbs(p.x).greaterThan(4.25).or(tslAbs(p.y).greaterThan(54))
  const uv=p.div(vec2(8.5,108)).add(.5)
  return select(outside,float(-.62),texture(bank,uv).r.sub(.5).mul(1.244))
}

// World-space impulses persist when the camera turns away from a footprint.
export const ripples=Array.from({length:6},()=>new T.Vector3(0,0,-10))
let index=0
export function splash(x:number,z:number,t:number){
  ripples[index].set(x,z,t)
  index=(index+1)%ripples.length
}
