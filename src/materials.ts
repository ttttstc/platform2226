import * as T from 'three'
import { EnvironmentNode, MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import {
  Discard, Fn, If, abs, attribute, cameraViewMatrix, cameraWorldMatrix, clamp, cross, dFdx, dFdy, diffuseColor, dot,
  exp, float, floor, fract, fwidth, mat3, materialEmissive, materialEnvIntensity,
  materialMetalness, materialReference, materialRoughness, normalMap, max, min, mix, mod, normalView, normalWorld,
  normalWorldGeometry, normalize, pmremTexture, positionLocal, positionView, positionViewDirection, positionWorld,
  pow4, roughness, cos, select, sign, sin, smoothstep, sqrt, step, texture, texture3D, uv, vec2, vec3, vec4
} from 'three/tsl'
import { cells, origin, pitch, trainLength, nose, sunDir, summerSun } from './daylight'
import { reflectionFloor } from './waterline'
import { undulateTSL } from './fish'
import { currentTSL } from './rivergrass'
import { leafDirectScatterTSL, leafOpticalTSL, leafThicknessTSL } from './foliage'
import { scuffMap, surface } from './surface'
import { grit, grunge, legacyFinishes, weatherLegacy } from './weathering'
import { bubbles } from './detail'
import { transit, reveal, collapse } from './transit'
import { avatarVisibility, footVisibility } from './avatarShadow'
import { agedSurfaceTSL, applyReliefNormalTSL, flutterTSL, type AgeMaps } from './patina'

import { stationBytes } from './startup'
import { probesByEra } from './assets'

export async function loadProbes(future=false,orbital=false,legacy=false) {
  const data=new Uint16Array(await stationBytes(probesByEra[legacy?3:future?2:orbital?1:0]+'.bin'))
  if(data.length!==cells.x*cells.y*cells.z*24) throw Error('間接光マップを読み込めません')
  const light=new T.Data3DTexture(data,cells.x*6,cells.y,cells.z)
  light.format=T.RGBAFormat
  light.type=T.HalfFloatType
  light.minFilter=light.magFilter=T.LinearFilter
  light.needsUpdate=true
  return light
}

// Skip PMREM irradiance sampling because StationLightingModel replaces
// iblIrradiance with the 3D station probe field on every surface.
// Where a reflected ray meets the walls of the room, seen from where its picture was taken.
function roomRay(at:any,ray:any,eye:any,lo:any,hi:any){
  const d=ray.add(vec3(.00001))
  const far:any=max(lo.sub(at).div(d),hi.sub(at).div(d))
  return at.add(d.mul(max(0,min(far.x,min(far.y,far.z))))).sub(eye)
}
// Behind the locomotive of 2006, and ahead of the end wall of its last coach.
const greenCoaches=()=>step(positionWorld.z.sub(nose),-19.95).mul(step(-274.75,positionWorld.z.sub(nose)))
// Coordinates within the coach a point belongs to: across, above its floor, along.
const eyes={saloon:1.5,bench:1.45}
function coachPlace(field:T.Data3DTexture){
  const {legacy,orbital}=field.userData,length=legacy?25.5:20
  const local=positionWorld.z.sub(nose).add(legacy?32.75:17.25)
  const deck=legacy?float(.817):orbital?select(positionWorld.y.greaterThan(2.596),2.62,0):float(0)
  return vec3(positionWorld.x.add(5.99),positionWorld.y.sub(deck),local.sub(floor(local.div(length).add(.5)).mul(length)))
}
class RadianceOnlyEnvironmentNode extends EnvironmentNode {
  constructor(private opts:StationMaterialOptions){super()}
  setup(builder:any):any{
    const envTex=builder.scene?.environment
    if(!envTex)return null
    const refDir:any=positionViewDirection.negate().reflect(normalView)
    const mixed:any=mix(refDir,normalView,pow4(roughness)).normalize()
    const worldDir=mixed.transformDirection(cameraWorldMatrix)
    const {field,moving,finish}=this.opts,{ruin,legacy,orbital,cabin}=field.userData
    // The station was photographed from the platform. Shift the picture to this place.
    let seen=worldDir
    if(!ruin){
      const p=positionWorld,top=legacy?4.6:orbital?6.2:7
      const at=vec3(clamp(p.x,-13.5,13.5),clamp(p.y,.02,top-.1),clamp(p.z.sub(8.4),-22,22))
      seen=roomRay(at,worldDir,vec3(2,1.57,0),vec3(-14,-.02,-44),vec3(14,top,44))
    }
    let radiance:any=pmremTexture(envTex,seen,roughness).mul(materialEnvIntensity)
    const pane=finish==='glazing'||finish==='dirtyGlass'
    if(moving&&cabin&&(!legacy||pane)){
      const at=coachPlace(field).toVar()
      const eye=legacy?eyes.bench:eyes.saloon,ceiling=legacy?2.3:orbital?2.3:2.2
      const half=legacy?12.3:9.6
      const inside=pane?max(step(0,sign(at.x).mul(worldDir.x).negate() as any),smoothstep(1.42,1.4,abs(at.x)))
        :smoothstep(1.5,1.56,abs(at.x)).oneMinus().mul(smoothstep(ceiling+.03,ceiling+.09,at.y).oneMinus()).mul(smoothstep(-.06,-.03,at.y))
      const room=roomRay(clamp(at,vec3(-1.47,.02,-half),vec3(1.47,ceiling-.02,half)),worldDir,vec3(0,eye,0),vec3(-1.5,0,-half),vec3(1.5,ceiling,half))
      radiance=mix(radiance,pmremTexture(cabin,room,roughness),inside)
    }
    builder.context.radiance.addAssign(radiance)
    return null
  }
}

const lod0=float(0)
const fibrous=new Set(['cloth','ribbed','seatFabric','curtain'])
const matRef=(name:string,type:string):any=>materialReference(name,type)

function stationLightPairTSL(field:T.Data3DTexture, p:any, n:any, needBack:boolean){
  // Every platform repeats the same section, 17.04 m apart, under the same kind of
  // roof. Read the baked field at the matching place instead of falling back to
  // open sky, which left the neighbours and everything above 4 m far too bright.
  const {legacy,orbital,ruin}=field.userData
  // The slab over the exit bay fills the cells above 5.7 m with black.
  const clear=ruin||legacy||orbital?p.y:min(p.y,mix(float(9),float(5.2),smoothstep(5,9,p.z)))
  // The carts and bins stand on this platform only: leave their shade out of the others.
  const height=legacy?select(abs(p.x).greaterThan(8.52),max(p.y,1.45),p.y):clear
  const at=ruin?p:vec3(p.x.sub(floor(p.x.div(17.04).add(.5)).mul(17.04)),height,p.z).toVar()
  const outdoors=(ruin?smoothstep(6.4,8,abs(p.x)):legacy?smoothstep(24.6,25.4,abs(p.x)):orbital?smoothstep(23,27,abs(p.x)):smoothstep(42,60,abs(p.x)))
    .add(smoothstep(51,56,abs(p.z)).mul(legacy||ruin?1:.7))
    .add(ruin?smoothstep(3.9,5,p.y):legacy?smoothstep(4.72,5.1,p.y):smoothstep(7.6,8.6,p.y)).add(smoothstep(.3,1.8,p.y.negate()).mul(legacy||ruin?1:.25)).toVar()
  const ny=n.y.mul(.5).add(.5)
  const extFront=mix(vec3(.125,.098,.082),vec3(.48,.57,.73),ny).toVar()
  // The 2006 sky is an even winter overcast.
  if(field.userData.legacy)extFront.assign(mix(vec3(.17,.16,.15),vec3(.93,.96,1),ny))
  // Continue the same roof beyond the last baked probe on all three platforms.
  if(legacy){
    const across=abs(at.x)
    const roofed=smoothstep(2.4,5.4,across).oneMinus().mul(smoothstep(4.45,4.75,p.y).oneMinus())
      .mul(smoothstep(-.9,-.1,p.y)).mul(smoothstep(99,104,abs(p.z)).oneMinus())
    extFront.mulAssign(mix(float(1),mix(float(.27),float(.47),smoothstep(1.2,4,across)),roofed))
  }
  const front=extFront.toVar()
  const extBack=needBack?mix(vec3(.125,.098,.082),vec3(.48,.57,.73),ny.oneMinus()):null
  const back=needBack?extBack!.toVar():null
  If(outdoors.lessThan(1),()=>{
    const gridMin=vec3(origin.x,origin.y,origin.z)
    const gridSize=vec3(cells.x,cells.y,cells.z)
    const n2=n.mul(n)
    const fx=select(n.x.greaterThanEqual(0),float(0),float(1))
    const fy=select(n.y.greaterThanEqual(0),float(2),float(3))
    const fz=select(n.z.greaterThanEqual(0),float(4),float(5))
    const qF=at.add(n.mul(.185)).sub(gridMin).div(pitch)
    const uvF=clamp(qF,vec3(0),gridSize.sub(1)).add(.5).div(gridSize)
    const sampleF=(face:any)=>texture3D(field,vec3(face.add(uvF.x).div(6),uvF.y,uvF.z)).level(lod0).rgb
    const radF=sampleF(fx).mul(n2.x).add(sampleF(fy).mul(n2.y)).add(sampleF(fz).mul(n2.z)).toVar()
    if(legacy){
      // Half-metre cells flatten small things. Restore the difference between the
      // side of an object that looks out at the sky and the one that looks in.
      const lum=(c:any)=>dot(c,vec3(.3,.6,.1))
      const radO=sampleF(float(1).sub(fx)).mul(n2.x).add(sampleF(float(5).sub(fy)).mul(n2.y)).add(sampleF(float(9).sub(fz)).mul(n2.z))
      const ratio=lum(radF).div(lum(radO).max(.004))
      radF.mulAssign(clamp(ratio.sqrt(),.55,1.22))
    }
    front.assign(mix(radF,extFront,min(outdoors,1)))
    if(needBack){
      const qB=at.sub(n.mul(.185)).sub(gridMin).div(pitch)
      const uvB=clamp(qB,vec3(0),gridSize.sub(1)).add(.5).div(gridSize)
      const sampleB=(face:any)=>texture3D(field,vec3(face.add(uvB.x).div(6),uvB.y,uvB.z)).level(lod0).rgb
      const radB=sampleB(float(1).sub(fx)).mul(n2.x).add(sampleB(float(5).sub(fy)).mul(n2.y)).add(sampleB(float(9).sub(fz)).mul(n2.z))
      back!.assign(mix(radB,extBack!,outdoors))
    }
  })
  return {front:front.mul(Math.PI), back:needBack?back!.mul(Math.PI):null}
}

const eclipseElectricalTSL=Fn(([atStation]:[any])=>{
  const t=transit.field.x
  const out=vec3(1).toVar()
  If(t.greaterThanEqual(0),()=>{
    const delay=clamp(atStation.z.sub(transit.field.w).mul(.021),-.53,.61)
    const power=smoothstep(.52,.596,t.sub(delay)).mul(smoothstep(collapse+.28,collapse+.38,t.add(delay.mul(.78))).oneMinus())
    const corona=transit.field.z
    const id=mod(floor(atStation.z.mul(.25)),3)
    const alive=step(1.5,id)
    const bulb=step(3.14,atStation.y).mul(step(atStation.y,3.25))
    const electrical=mix(vec3(1),vec3(.061,.118,.18),power)
    out.assign(electrical.mul(mix(vec3(1),mix(vec3(.045),vec3(1.1,2.77,3.21),alive.mul(corona)),power.mul(bulb))))
  })
  return out
})

type StationMaterialOptions={
  field:T.Data3DTexture
  abrasions:T.Texture
  aggregate:T.Texture
  clear?:number
  sunVec:T.Vector3
  moving:boolean
  weather?:AgeMaps
  finish:string
  organic:boolean
  aged:boolean
  floor:boolean
  packedRoughness:boolean
  packedAO:boolean
  baseRoughness:number
  baseAOIntensity:number
  sourceMap:T.Texture|null
  hasEmissive:boolean
  clipFloor?:boolean
  reflection?:boolean
}

// Old_Shelter repeats every 12 m. Restore the shorter-range changes that the
// 50 cm probe grid misses, in the same space as the stationary platform meshes.
function shelterLight(ambient:any,finish:string){
  const p=positionWorld
  const repeat=(x:any,length:number)=>x.sub(floor(x.div(length).add(.5)).mul(length))
  const x=repeat(p.x,17.04).toVar(),side=abs(x)
  const ends=smoothstep(99,103,abs(p.z)).oneMinus()
  const roof=ends.mul(smoothstep(4.18,4.76,side).oneMinus()).mul(smoothstep(4.48,4.65,p.y).oneMinus())
  const edge=smoothstep(.38,4.39,side)
  // Cool lateral light reaches the two edges. A stopped coach closes off
  // the left opening and also shades the ballast as it arrives and departs.
  const behind=nose.sub(p.z)
  const train=smoothstep(-1.1,1.35,behind).mul(smoothstep(272,276,behind).oneMinus())
  const gap=abs(p.x.add(5.99))
  const blocked=train.mul(smoothstep(1.65,4.8,gap).oneMinus()).mul(smoothstep(.14,3.69,p.y).oneMinus())
  const facing=max(0,normalWorld.x.mul(sign(x)))
  const fill=edge.mul(.52).add(facing.mul(.17)).sub(.33)
  const daylight=ambient.mul(float(1).add(fill.mul(roof))).mul(vec3(.989,1.008,1.041))
  const bed=smoothstep(-.38,.02,p.y).oneMinus().mul(smoothstep(1.32,1.91,gap).oneMinus()).mul(train)
  const light=daylight.mul(float(1).sub(blocked.mul(.53))).mul(float(1).sub(bed.mul(.79))).toVar()
  if(finish==='oldFloor'||finish==='soffit'){
    // The two rows of green lamp housings are 4 m apart longitudinally.
    // A diffusing shade sends a wide, weak lobe down and a short halo up.
    const lamp=vec2(side.sub(2.45),repeat(p.z,4))
    const r2=dot(lamp,lamp)
    if(finish==='oldFloor'){
      const crossBeam=abs(repeat(p.z,12))
      const clearance=smoothstep(.15,2.06,crossBeam).mul(.38).add(.62)
      const pool=exp(r2.mul(-1.04)).mul(max(0,normalWorld.y)).mul(roof).mul(clearance)
      light.addAssign(vec3(.254,.185,.109).mul(pool))
      const post=max(vec2(0),vec2(side.sub(.3),crossBeam.sub(.355)))
      // First pair of benches starts 2.077 m past the post at z=-96.
      const bench=max(vec2(0),vec2(side.sub(.35),abs(repeat(p.z.add(96-2.077),36)).sub(1.06)))
      const contact=exp(dot(post,post).mul(-5.7)).mul(.39).add(exp(dot(bench,bench).mul(-5.1)).mul(.23))
      light.mulAssign(float(1).sub(contact.mul(ends)))
    }else{
      const height=abs(p.y.sub(4.41))
      const halo=float(.061).div(r2.add(height.mul(height).mul(1.9)).add(.117))
      light.addAssign(vec3(.86,.64,.37).mul(halo).mul(roof).mul(smoothstep(3.8,4.4,p.y)))
    }
  }
  return light
}

class StationLightingModel extends PhysicalLightingModel {
  private opts:StationMaterialOptions
  private sampledMap:any
  private leafOpt:{opticalDepth:any,transmission:any}|null=null

  constructor(opts:StationMaterialOptions, sampledMap:any=null){
    super()
    this.opts=opts
    this.sampledMap=sampledMap
  }

  start(builder:any){
    const {finish,sourceMap,reflection}=this.opts
    if(reflection){
      this.leafOpt=null
    }else{
      const sampled=this.sampledMap??(sourceMap?texture(sourceMap,uv()):null)
      const thickness=leafThicknessTSL(finish,sampled,!!this.opts.field.userData.legacy)
      this.leafOpt=thickness?leafOpticalTSL(diffuseColor.rgb,thickness):null
    }
    super.start(builder)
  }

  direct(lightData:any,builder:any){
    super.direct(lightData,builder)
    const {reflectedLight,lightDirection,lightColor}=lightData
    if(this.leafOpt){
      reflectedLight.directDiffuse.addAssign(
        leafDirectScatterTSL(normalView,positionViewDirection,lightDirection,lightColor,
          this.leafOpt.transmission,this.leafOpt.opticalDepth)
      )
    }
    if(!this.opts.field.userData.legacy){
      const avatarLight=avatarVisibility(positionWorld)
      reflectedLight.directDiffuse.mulAssign(avatarLight)
      reflectedLight.directSpecular.mulAssign(avatarLight)
    }
    if(this.opts.finish==='matteSign'||this.opts.finish==='cloth')reflectedLight.directSpecular.mulAssign(this.opts.finish==='cloth'?.08:0)
    if(this.opts.moving){
      // The car is excluded from the baked station shadow; test its own roof.
      const sun=this.opts.sunVec
      const {orbital,legacy}=this.opts.field.userData
      const top=legacy?float(3.19):orbital?select(positionWorld.y.greaterThan(2.596),4.81,2.342):float(2.25)
      const rayX=positionWorld.x.add(5.99).add(top.sub(positionWorld.y).mul(sun.x/sun.y))
      const roof=smoothstep(1.46,1.61,abs(rayX)).oneMinus().mul(smoothstep(-.04,.04,top.sub(positionWorld.y)))
      const cabin=smoothstep(1.43,1.57,abs(positionWorld.x.add(5.99))).oneMinus().mul(legacy?greenCoaches():float(1))
      const cover=roof.mul(.18).add(.82).mul(cabin).mul(smoothstep(-.01,.051,top.sub(positionWorld.y))).oneMinus()
      reflectedLight.directDiffuse.mulAssign(cover)
      reflectedLight.directSpecular.mulAssign(cover)
    }
    if(this.opts.field.userData.legacy&&!this.opts.moving){
      // The beams under a shelter never see the sky: the coarse shadow map would streak them.
      const across=abs(positionWorld.x.sub(floor(positionWorld.x.div(17.04).add(.5)).mul(17.04)))
      const under=smoothstep(3.7,4,positionWorld.y).mul(smoothstep(4.72,4.66,positionWorld.y)).mul(smoothstep(4.26,4.2,across)).oneMinus()
      reflectedLight.directDiffuse.mulAssign(under)
      reflectedLight.directSpecular.mulAssign(under)
    }
    if(!this.opts.weather&&!this.opts.moving&&!this.opts.field.userData.legacy){
      // Sun that reaches the trough grazes ballast and rail feet between the trains.
      const sunk=smoothstep(-.3,-.55,positionWorld.y).mul(step(4.2,abs(positionWorld.x))).mul(.72).oneMinus().mul(this.opts.field.userData.orbital?.62:1)
      reflectedLight.directDiffuse.mulAssign(sunk)
      reflectedLight.directSpecular.mulAssign(sunk)
    }
    if(!this.opts.moving && !this.opts.weather){
      // The fixed shadow map excludes the moving train. Intersect the key light
      // against the occupied span to shade the track and far platform as it passes.
      const sun=vec3(this.opts.sunVec.x,this.opts.sunVec.y,this.opts.sunVec.z)
      const a=vec3(-7.42,-.37,nose.sub(trainLength)).sub(positionWorld).div(sun)
      const b=vec3(-4.56,this.opts.field.userData.orbital?5.24:this.opts.field.userData.legacy?3.65:2.564,nose).sub(positionWorld).div(sun)
      const lo=min(a,b),hi=max(a,b)
      const enter=max(0,max(lo.x,max(lo.y,lo.z)))
      const leave=min(hi.x,min(hi.y,hi.z))
      const shadeTrain=smoothstep(0,this.opts.field.userData.legacy?1.5:.138,leave.sub(enter)).oneMinus()
      reflectedLight.directDiffuse.mulAssign(shadeTrain)
      reflectedLight.directSpecular.mulAssign(shadeTrain)
    }
  }

  indirectSpecular(builder:any){
    const {field,weather}=this.opts
    const {front:ibl,back:backside}=stationLightPairTSL(field,positionWorld,normalWorld,!!this.leafOpt)
    if(field.userData.legacy){
      const base=ibl.mul(1.06).add(.012)
      builder.context.iblIrradiance.assign(this.opts.moving?base.mul(1.3).add(vec3(.05,.053,.055)):shelterLight(base,this.opts.finish))
    }else builder.context.iblIrradiance.assign(weather?ibl.mul(1.21):ibl.mul(vec3(1.218,1.234,1.277)).add(vec3(.084,.086,.09)))
    if(!weather&&!field.userData.orbital&&!field.userData.legacy){
      // Cross-platform soffit starts at z=8. Daylight enters from the west
      // opening and the transverse gap, with separate pools below the downlights.
      const p=positionWorld
      const dx=p.x.sub(floor(p.x.div(17.04).add(.5)).mul(17.04))
      const dz=p.z.sub(12).sub(floor(p.z.sub(12).div(8).add(.5)).mul(8))
      const under=smoothstep(6,19,p.z)
      const aperture=smoothstep(5,27,abs(p.z.sub(8))).oneMinus()
      const facing=max(0,dot(normalWorld,vec3(.43,.28,-.858)))
      const lamp=vec3(sign(dx).mul(2.31).sub(dx),float(6.46).sub(p.y),sign(dz).mul(1.89).sub(dz))
      const incidence=max(0,dot(normalWorld,normalize(lamp.add(.001))))
      const falloff=float(1).div(float(1).add(dot(lamp,lamp).mul(.13)))
      const pool=incidence.mul(falloff).mul(under)
      const edge=smoothstep(1.17,4.45,abs(dx)).mul(under)
      const ambient=ibl.mul(vec3(1.214,1.236,1.275)).mul(float(1).sub(under.mul(.22)).add(edge.mul(.164)))
      const spill=vec3(.21,.235,.27).mul(facing.mul(.76).add(.29)).mul(aperture)
      const light=ambient.add(spill).add(vec3(1.19,1.067,.88).mul(pool)).add(vec3(.033,.037,.041)).toVar()
      if(!this.opts.moving){
        // Local contact at the actual cabinet feet, column bases and glass return.
        const base=smoothstep(.02,.69,p.y).oneMinus()
        const zCab=p.z.add(45.55).sub(floor(p.z.add(50.55).div(10)).mul(10))
        const cabinet=vec2(abs(p.x).sub(3.807),zCab)
        const column=vec2(abs(dx).sub(8.49),p.z.sub(12).sub(floor(p.z.sub(12).div(16).add(.5)).mul(16)))
        const foot=smoothstep(.04,.96,dot(cabinet,cabinet)).oneMinus().mul(.46)
          .add(smoothstep(.26,2.55,dot(column,column)).oneMinus().mul(under).mul(.46))
        const rail=smoothstep(.05,.69,abs(abs(p.x).sub(1.42))).oneMinus()
          .mul(smoothstep(5.1,5.9,p.z)).mul(smoothstep(15.8,16.65,p.z).oneMinus())
        light.mulAssign(float(1).sub(base.mul(foot.add(rail.mul(.41)))))
      }
      if(this.opts.finish==='pier'){
        const lateral=max(0,dot(normalWorld,normalize(vec3(-.62,.05,-.82))))
        const surround=abs(normalWorld.x).mul(.225)
        light.assign(mix(light,vec3(.43,.45,.475),.16).mul(float(.8).add(lateral.mul(.62)).add(surround.mul(.6))))
        // Bounce off the paving dies away in the gap at the foot.
        light.mulAssign(mix(float(.5),float(1),smoothstep(-1.15,.75,p.y)))
      }
      builder.context.iblIrradiance.assign(light)
    }
    if(field.userData.orbital){
      const p=positionWorld
      const recess=smoothstep(8,16,abs(p.x)).mul(.06).add(smoothstep(4.5,7.3,p.y).mul(.16))
      const light=ibl.mul(vec3(1.032,1.082,1.113)).mul(recess.oneMinus()).add(vec3(.058,.062,.071)).toVar()
      // Warm spill from the guide strips and the long cool work lights above the path.
      const dz=p.z.sub(floor(p.z.div(16).add(.5)).mul(16))
      const d=vec3(sign(p.x).mul(1.64).sub(p.x),clamp(p.y,.56,3.92).sub(p.y),dz.negate().add(.98))
      const beam=max(0,dot(normalWorld,normalize(d.add(.001))))
      light.addAssign(vec3(.46,.315,.19).mul(beam).div(float(1).add(dot(d,d).mul(5.2))))
      const lamp=vec3(sign(p.x).mul(3.695).sub(p.x),float(5.55).sub(p.y),floor(p.z.div(4).add(.5)).mul(4).sub(p.z))
      light.addAssign(vec3(1.52,1.79,2.06).mul(max(0,dot(normalWorld,normalize(lamp.add(.001))))).div(float(1).add(dot(lamp,lamp).mul(.57))))
      // Sun on the paving throws warm light back up at whatever stands on it.
      if(!this.opts.moving)light.addAssign(vec3(.115,.09,.062).mul(smoothstep(2.6,0,p.y)).mul(normalWorld.y.mul(-.45).add(.55)))
      // Diffuse spill from the carriage light strips inside the recessed glazing.
      if(this.opts.moving){
        const inside=smoothstep(1.39,1.64,abs(p.x.add(5.99))).oneMinus().mul(greenCoaches())
        const belt=smoothstep(-.18,.39,p.y).mul(smoothstep(1.95,2.22,p.y).oneMinus())
        const bay=sin(p.z.sub(nose).mul(5.24)).mul(.18).add(.92)
        const pool=normalWorld.y.mul(.4).add(.84).mul(bay)
        light.addAssign(vec3(1.24,1.59,1.77).mul(inside.mul(belt)).mul(pool))
      }
      builder.context.iblIrradiance.assign(light)
    }
    if(this.opts.moving&&!field.userData.orbital&&!field.userData.legacy){
      const lateral=abs(positionWorld.x.add(5.99))
      const inside=smoothstep(1.43,1.595,lateral).oneMinus()
      const spill=sin(positionWorld.z.sub(nose).mul(4.84)).mul(.085).add(.96)
      const fill=vec3(.34,.335,.32).mul(inside).mul(normalWorld.y.mul(.42).add(.86)).mul(spill)
      builder.context.iblIrradiance.addAssign(fill)
    }
    if(this.opts.moving){
      const deck=field.userData.legacy?float(.817):field.userData.orbital?select(positionWorld.y.greaterThan(2.596),2.62,0):float(0)
      const h=positionWorld.y.sub(deck)
      const cover=smoothstep(1.513,1.615,abs(positionWorld.x.add(5.99))).oneMinus().mul(smoothstep(field.userData.orbital||field.userData.legacy?2.34:2.25,field.userData.orbital||field.userData.legacy?2.47:2.31,h).oneMinus())
        // The locomotive ahead of the coaches is solid; its nose stands in the open.
        .mul(field.userData.legacy?greenCoaches():float(1))
      // Local metres relative to a moving 20 m coach. Both vestibules have
      // a ceiling strip, recessed seals and a bright threshold when opened.
      const sx=positionWorld.x.add(5.99)
      const legacy=field.userData.legacy
      const pitch=legacy?25.5:20
      const local=positionWorld.z.sub(nose).add(legacy?32.75:17.25)
      const z=local.sub(floor(local.div(pitch).add(.5)).mul(pitch))
      const end=abs(z.sub(.1)).mul(legacy?.758:1)
      const vestibule=smoothstep(7.34,8.02,end)
      const lamp=vec3(sign(sx).mul(mix(.853,1.225,vestibule)).sub(sx),float(legacy?2.319:field.userData.orbital?2.306:2.04).sub(h),
        end.sub(8.65).mul(vestibule).mul(sign(z)).negate())
      const top=max(0,dot(normalWorld,normalize(lamp.add(.001)))).mul(float(1).div(float(1).add(dot(lamp,lamp).mul(.74))))
      const daylight=vec3(sign(sx).mul(1.58).sub(sx),float(1.39).sub(h),clamp(z,-7.26,7.26).sub(z))
      const side=max(0,dot(normalWorld,normalize(daylight.add(.001))))
        .mul(float(1).div(float(1).add(dot(daylight,daylight).mul(.9))))
      const rim=smoothstep(.01,.168,abs(end.sub(8.65).sub(.647))).oneMinus()
        .mul(smoothstep(1.16,1.43,abs(sx)))
      const doorZ=z.sub(.1).sub(sign(z).mul(8.65))
      const grabShadow=smoothstep(.023,.14,abs(abs(doorZ).sub(.697))).oneMinus()
        .mul(smoothstep(.49,.74,h)).mul(smoothstep(1.71,1.85,h).oneMinus())
      const key=vec2(doorZ.add(.434),h.sub(.996))
      const latch=vec2(doorZ.sub(.435),max(0,abs(h.sub(.754)).sub(.13)))
      const trim=smoothstep(.004,.015,dot(key,key)).oneMinus().mul(.49)
        .add(smoothstep(.002,.012,dot(latch,latch)).oneMinus().mul(.54))
      const panel=smoothstep(1.452,1.496,abs(sx)).mul(vestibule)
      const shade=grabShadow.mul(.47).add(trim.mul(smoothstep(-1.5,-1.42,sx).oneMinus())).mul(panel)
      const occlusion=float(1).sub(smoothstep(.01,.31,h).oneMinus().mul(.29))
        .sub(smoothstep(9.24,9.77,end).mul(.28)).sub(rim.mul(.42)).mul(shade.oneMinus())
      const pool=vec3(.732,.713,.69).mul(normalWorld.y.mul(.32).add(.89))
        .add(vec3(2.98,2.74,2.37).mul(top)).add(vec3(1.63,1.88,2.01).mul(side).mul(sin(z.mul(4.833)).mul(.25).add(.94))).mul(occlusion)
      // Project a soft daylight footprint from each real glazing bay. All
      // coordinates move with the coach, including when it is braking.
      const soft=(field.userData.orbital?pool.mul(vec3(1.43,1.45,1.47)):legacy?pool:pool.mul(vec3(.86,.89,.92))).toVar()
      if(!legacy){
        const upstairs=field.userData.orbital?smoothstep(2.59,2.631,positionWorld.y):float(0)
        const period=mix(1.3,1.931,upstairs)
        const depth=float(1.52).sub(sx)
        const projected=z.add(depth.mul(.281)).sub(h.mul(.17))
        const trimShadow=abs(fract(projected.div(period)).sub(.5))
        const aperture=smoothstep(.235,.492,trimShadow).oneMinus()
        const band=smoothstep(.38,.861,h.add(depth.mul(.676))).mul(smoothstep(1.45,1.98,h.add(depth.mul(.676))).oneMinus())
        const tilt=max(.09,dot(normalWorld,vec3(.761,.606,-.235)))
        const shade=smoothstep(.51,1.34,abs(sx)).mul(smoothstep(.11,.44,h).oneMinus())
        const beneath=smoothstep(.81,1.48,abs(sx)).mul(smoothstep(1.52,1.948,h))
        soft.mulAssign(float(.891).sub(shade.mul(.38)).sub(beneath.mul(.22)))
        soft.addAssign(vec3(1.68,1.746,1.792).mul(field.userData.orbital?1:.3).mul(tilt).mul(aperture).mul(band).mul(vestibule.oneMinus()))
      }
      if(field.userData.orbital){
        const upper=smoothstep(2.58,2.69,positionWorld.y)
        const bay=abs(fract(z.div(1.931)).sub(.5))
        const mullion=smoothstep(.28,.51,bay)
        const wall=smoothstep(.34,1.48,abs(sx))
        const under=smoothstep(.17,.81,h).oneMinus().mul(wall)
        const bounced=vec3(.55,.54,.52).mul(upper).mul(mullion.oneMinus()).mul(wall)
        soft.mulAssign(float(1).sub(upper.mul(mullion.mul(.29).add(under.mul(.55)))))
        soft.addAssign(bounced)
      }
      if(legacy){
        // The lamps are off. Two rows of windows light the coach: open sky over
        // the tracks on one side, the shaded platform on the other.
        const bay=cos(z.mul(3.8265)).mul(.5).add(.5)
        const row=(s:number,sky:any)=>{
          const to=vec3(float(s*1.5).sub(sx),float(1.42).sub(h),0)
          const near=smoothstep(1.5,.35,abs(to.x)).mul(.62)
          const opening=mix(float(.62),bay.mul(1.24),near)
          // Seat backs look along the coach and see the row of sashes edge-on.
          const along=abs(normalWorld.z).mul(.42).div(abs(to.x).mul(.9).add(1))
          const facing=max(0,dot(normalWorld,normalize(to.add(.0001))).mul(.88).add(.12)).add(along)
          // Racks and luggage stand between the sashes and the ceiling above them.
          const rise=float(1.98).sub(h).div(float(1.42).sub(h).min(-.01))
          const over=mix(sx,float(s*1.5),clamp(rise,0,1)).mul(s)
          const rack=smoothstep(.86,1.12,over).mul(smoothstep(1.98,2.03,h)).mul(.72)
          return sky.mul(facing).mul(opening).mul(rack.oneMinus()).div(float(1).add(to.x.mul(to.x).mul(2)).add(to.y.mul(to.y).mul(.8)))
        }
        const light=row(-1,vec3(1.42,1.48,1.54)).add(row(1,vec3(.5,.5,.49)))
        const distance=abs(sx.sub(.1))
        const underSeat=smoothstep(.26,.6,distance).mul(smoothstep(.1,.45,h).oneMinus())
        const underRack=smoothstep(.75,1.25,distance).mul(smoothstep(1.55,1.98,h)).mul(smoothstep(2.02,1.96,h))
        const bounce=vec3(.092,.086,.074).mul(normalWorld.y.mul(-.38).add(1)).mul(mix(float(1),float(.52),vestibule))
        // Two stops below the platform: exposing for the room burns out the windows.
        soft.assign(light.mul(mix(float(1),float(.62),vestibule)).add(bounce)
          .mul(float(1).sub(underSeat.mul(.74))).mul(float(1).sub(underRack.mul(.45))).mul(.42))
        // Open doors spill daylight into the vestibule.
        const door=vec3(sign(sx).mul(1.5).sub(sx),float(.95).sub(h),doorZ.negate())
        soft.addAssign(vec3(.42,.43,.43).mul(max(0,dot(normalWorld,normalize(door.add(.0001))))).mul(vestibule).div(float(1).add(dot(door,door))))
      }
      // Diffuse return from the platform facing the lower car body.
      const bounce=max(0,normalWorld.x).mul(smoothstep(1.51,1.64,abs(positionWorld.x.add(5.99))))
        .mul(smoothstep(-.54,.42,positionWorld.y)).mul(smoothstep(1.92,3.43,positionWorld.y).oneMinus())
      builder.context.iblIrradiance.assign(mix(builder.context.iblIrradiance,soft,cover.mul(field.userData.legacy?.97:.78)).add((field.userData.legacy?vec3(.3,.3,.29):field.userData.orbital?vec3(.31,.293,.268):vec3(.52,.493,.462)).mul(bounce)))
    }
    if(this.opts.finish==='brakeDust'){
      // Pale ballast throws light back up into the running gear.
      const low=smoothstep(.95,.25,positionWorld.y)
      const open=smoothstep(.55,1.15,abs(positionWorld.x.add(5.99))).mul(.7).add(.3)
      builder.context.iblIrradiance.addAssign(vec3(.23,.215,.195).mul(low).mul(open).mul(normalWorld.y.mul(-.22).add(abs(normalWorld.x).mul(.55)).add(.55)))
    }
    if(field.userData.legacy&&!this.opts.moving){
      // The bulbs under the shelters burn all day: a warm strip on the ground below each row,
      // stronger on whatever stands nearer to them. They hang every four metres.
      const x=abs(positionWorld.x.sub(floor(positionWorld.x.div(17.04).add(.5)).mul(17.04))),z=positionWorld.z
      const row=float(2.45).sub(x),drop=float(4.4).sub(positionWorld.y).toVar(),along=z.sub(floor(z.div(4).add(.5)).mul(4)).toVar()
      const lamp=(dz:any)=>{
        const to=vec3(row.mul(sign(positionWorld.x.sub(floor(positionWorld.x.div(17.04).add(.5)).mul(17.04)))),drop,dz)
        const d2=dot(to,to),l=to.div(sqrt(d2.max(.01)))
        return max(0,dot(normalWorld,l)).mul(max(0,l.y)).div(d2.add(.6))
      }
      const pools=lamp(along.negate()).add(lamp(float(4).sub(along))).add(lamp(float(-4).sub(along)))
      builder.context.iblIrradiance.addAssign(vec3(1,.7,.4).mul(pools).mul(smoothstep(0,.1,drop)).mul(smoothstep(4.6,4.2,x)).mul(smoothstep(102,98,abs(z))).mul(4.6))
    }
    // The canopy blocks most of the key. Retain the walking silhouette in the
    // softer directional skylight on horizontal paving, including covered bays.
    if(this.opts.floor||this.opts.finish==='oldFloor'){
      const stone=!field.userData.orbital&&!weather
      const visibility=field.userData.legacy?footVisibility(positionWorld)
        :mix(float(stone?.51:.68),float(1),avatarVisibility(positionWorld))
      builder.context.iblIrradiance.mulAssign(visibility)
    }
    super.indirectSpecular(builder)
    if(this.opts.finish==='matteSign'||this.opts.finish==='cloth'||this.opts.finish==='seatFabric'){
      builder.context.reflectedLight.indirectSpecular.mulAssign(this.opts.finish==='cloth'?.08:this.opts.finish==='seatFabric'?.3:0)
    }else if(this.opts.finish==='cabGlass'){
      // A pitched windscreen sees the bright slit between the roofs. Trace
      // a reflected ray up to the eaves, so each pane responds separately
      // as the locomotive passes. Keep the rubber and wipers dark.
      const view=positionViewDirection.transformDirection(cameraWorldMatrix)
      const ray=view.negate().reflect(normalWorld)
      const y=positionWorld.y
      const height=float(4.51).sub(y)
      const x=positionWorld.x.add(ray.x.mul(height).div(max(.05,ray.y)))
      const sky=smoothstep(-13.1,-12.32,x).mul(smoothstep(-4.7,-3.9,x).oneMinus())
      const open=sky.mul(smoothstep(.035,.48,ray.y))
      const grazing=pow4(float(1).sub(clamp(dot(view,normalWorld),0,1)))
      const pane=abs(positionWorld.x.add(5.99))
      const rim=smoothstep(.51,.598,abs(pane.sub(.69))).max(smoothstep(.31,.38,abs(y.sub(2.36))))
      const tint=smoothstep(-.68,-.32,ray.x).mul(.078).add(.012)
      const skyLight=tint.mul(smoothstep(-.05,.89,ray.y).mul(.68).add(.54))
      const fascia=abs(x.add(8.52)).sub(4.205)
      const eave=smoothstep(.04,.235,abs(fascia)).oneMinus().mul(smoothstep(.02,.11,ray.y))
      const sill=y.sub(2.06).add(ray.y.sub(.6).mul(.14)).add(ray.x.mul(.043))
      const lower=exp(abs(sill).mul(-38)).mul(.022)
      const visor=smoothstep(2.52,2.74,y.add(ray.x.mul(.048)))
      // Parallax behind the glass: the rear cab stays dark, with side light
      // from the narrow return windows, partly hidden by the inner frame.
      const forward=smoothstep(.63,.91,abs(normalWorldGeometry.z))
      const back=positionWorld.xy.sub(view.xy.mul(.86).div(max(.29,abs(view.z))))
      const jamb=abs(back.x.add(5.99))
      const side=smoothstep(.84,1.34,jamb).mul(smoothstep(1.86,2.18,back.y))
        .mul(smoothstep(2.41,2.75,back.y).oneMinus()).mul(forward)
      const shade=smoothstep(2.34,2.52,back.y).mul(forward)
      const inside=side.mul(.016).add(.002).mul(open.mul(.67).oneMinus())
      builder.context.reflectedLight.indirectSpecular.mulAssign(float(1).sub(shade.mul(.32)))
      const sheen=mix(float(.004),skyLight,open).add(inside).add(grazing.mul(.072))
        .mul(float(1).sub(rim.mul(.42)).sub(visor.mul(.41))).mul(eave.mul(.65).oneMinus())
      builder.context.reflectedLight.indirectSpecular.addAssign(vec3(.63,.855,.94).mul(sheen).add(vec3(.8,.84,.82).mul(lower)))
    }else if(this.opts.moving){
      // Local strip-light highlights inside the car; the station cube alone
      // reflects a canopy even from within an enclosed vestibule.
      const view=positionViewDirection.transformDirection(cameraWorldMatrix)
      const reflected=view.negate().reflect(normalWorld)
      const sx=positionWorld.x.add(5.99)
      if(this.opts.finish==='carbody'&&!field.userData.orbital&&!field.userData.legacy){
        // Clear lacquer over the paint. The picture of the station taken from its middle is
        // too vague for it: follow the ray to what hangs over the platform,
        // the glazed slots between the ceilings and the rows of lamps.
        const wave=sin(positionWorld.z.sub(nose).mul(2.9)).mul(.5).add(sin(positionWorld.z.sub(nose).mul(1.13).add(positionWorld.y.mul(2)))).mul(.0035)
        const ray=normalize(reflected.add(vec3(0,wave,wave.mul(.6)))).toVar()
        const far=float(7.35).sub(positionWorld.y).div(max(.04,ray.y)).toVar()
        const hit=positionWorld.add(ray.mul(far)).toVar(),soft=far.mul(.028).add(.05)
        const band=(x:number,half:number)=>smoothstep(float(half).sub(soft),float(half).add(soft),abs(hit.x.sub(x))).oneMinus()
        const open=smoothstep(6,9,hit.z).oneMinus().toVar()
        const slots=band(-3.13,.62).add(band(3.13,.62)).add(band(-13.8,.62)).min(1).mul(open)
        const lamps=band(-4.36,.05).add(band(-.92,.05)).add(band(.92,.05)).add(band(-6.68,.05)).add(band(-9.25,.05)).min(1)
          .mul(float(.1).div(soft.add(.05))).mul(open.mul(.6).add(.4))
        const above=vec3(1.75,1.95,2.15).mul(slots).add(vec3(1.9,1.8,1.6).mul(lamps)).mul(smoothstep(-.01,.06,ray.y))
        const glance=float(1).sub(clamp(dot(view,normalWorld),0,1))
        const lustre=pow4(glance).mul(glance).mul(.9).add(.05)
        const outside=smoothstep(1.6,1.68,abs(positionWorld.x.add(5.99))).max(smoothstep(3.1,3.3,positionWorld.y))
        const specular=builder.context.reflectedLight.indirectSpecular
        specular.addAssign(above.mul(lustre).mul(outside))
      }
      const upper=field.userData.orbital?smoothstep(2.59,2.63,positionWorld.y):float(0)
      const ceiling=field.userData.legacy?float(3.17):field.userData.orbital?mix(2.307,4.776,upper):float(2.2)
      const room=smoothstep(1.534,1.608,abs(sx)).oneMinus().mul(smoothstep(.012,.132,ceiling.sub(positionWorld.y)))
        .mul(field.userData.legacy?greenCoaches():float(1))
      const toLamp=ceiling.sub(positionWorld.y).div(max(.05,reflected.y))
      const strip=abs(abs(sx.add(toLamp.mul(reflected.x))).sub(mix(1.08,.827,upper)))
      const near=smoothstep(.02,roughness.mul(1.1).add(.12),strip).oneMinus()
      // Satin paint spreads the lamp into a soft pool, weakest on walls that face along the coach.
      const highlight=near.mul(near).mul(smoothstep(.45,.85,abs(normalWorld.z)).mul(.7).oneMinus())
        .mul(smoothstep(.05,.51,reflected.y)).mul(roughness.oneMinus()).mul(room)
      const tread=upper.mul(smoothstep(.88,.96,normalWorld.y)).mul(smoothstep(.019,.072,abs(positionWorld.y.sub(2.62))).oneMinus())
      if(field.userData.legacy){
        // Glossy paint, leatherette and the worn floor mirror the bright sashes.
        const segment=positionWorld.z.sub(nose).add(32.75)
        const wall=sign(reflected.x).mul(1.5).sub(sx).div(select(abs(reflected.x).lessThan(.02),float(.02),reflected.x)).toVar()
        const hitY=positionWorld.y.add(reflected.y.mul(wall))
        const hitZ=segment.add(reflected.z.mul(wall))
        const local=hitZ.sub(floor(hitZ.div(25.5).add(.5)).mul(25.5))
        const pane=abs(local.sub(floor(local.div(1.642).add(.5)).mul(1.642)))
        const blur=roughness.mul(roughness).mul(min(wall,2.4)).mul(.9).add(.035)
        const open=smoothstep(float(.52).add(blur),float(.52).sub(blur),pane)
          .mul(smoothstep(float(1.7).sub(blur),float(1.7).add(blur),hitY)).mul(smoothstep(float(2.68).add(blur),float(2.68).sub(blur),hitY))
          .mul(step(abs(local),10.4))
        const grazing=pow4(clamp(float(1).sub(max(0,dot(view,normalWorld))),0,1))
        // The ceiling is flat distemper: no mirror image of the sashes.
        const lustre=smoothstep(.15,.6,normalWorld.y.negate()).oneMinus().mul(grazing.mul(.85).add(.045)).mul(float(1).sub(roughness.mul(1.12)).max(.05))
        const sky=select(reflected.x.lessThan(0),vec3(1.05,1.1,1.16),vec3(.48,.48,.47))
        builder.context.reflectedLight.indirectSpecular.mulAssign(float(1).sub(room.mul(.86)))
        // Bulkheads and seat backs face along the coach and only catch a trace of it.
        const crosswise=smoothstep(.45,.85,abs(normalWorld.z)).mul(.86).oneMinus()
        builder.context.reflectedLight.indirectSpecular.addAssign(sky.mul(open).mul(lustre).mul(room).mul(crosswise).mul(.6).mul(step(wall,30)))
      }else if(!field.userData.cabin)builder.context.reflectedLight.indirectSpecular.addAssign(vec3(.835,.789,.714).mul(highlight).mul(float(1).sub(tread.mul(.753))))
    }
    if(fibrous.has(this.opts.finish)){
      // Loose fibres stand up from cloth and catch the light around every edge.
      const edge=clamp(abs(dot(normalView,positionViewDirection)),0,1).oneMinus()
      builder.context.reflectedLight.indirectDiffuse.addAssign(
        builder.context.iblIrradiance.mul(diffuseColor.rgb.mul(.6).add(.035)).mul(edge.mul(edge).mul(edge)).mul(.85/Math.PI))
    }
    if(this.leafOpt && backside){
      builder.context.reflectedLight.indirectDiffuse.addAssign(
        backside.mul(this.leafOpt.transmission).mul(.46/Math.PI)
      )
    }
  }

  finish(builder:any){
    super.finish(builder)
    if(this.opts.finish==='glazing'||this.opts.finish==='dirtyGlass'){
      // Two faces of clear glass: 8% straight on, nearly all of it at a grazing angle.
      const {reflectedLight,radiance,outgoingLight}=builder.context
      const facing=clamp(abs(dot(normalView,positionViewDirection)),0,1)
      const one=pow4(facing.oneMinus()).mul(facing.oneMinus()).mul(.957).add(.043)
      const mirror=one.mul(2).div(one.add(1)).toVar()
      const film=diffuseColor.a.add(0).toVar()
      const cover=film.oneMinus().mul(mirror.oneMinus()).mul(this.opts.clear??1).oneMinus().max(.001).toVar()
      const lit=reflectedLight.directDiffuse.add(reflectedLight.indirectDiffuse).mul(film)
      outgoingLight.assign(lit.add(radiance.mul(mirror).mul(film.mul(.6).oneMinus())).add(reflectedLight.directSpecular).div(cover))
      diffuseColor.a.assign(cover)
    }
    if(this.opts.weather)return
    const {reflectedLight,outgoingLight}=builder.context
    const t=transit.field.x
    If(t.greaterThanEqual(0),()=>{
      const atStation=positionWorld
      const delay=clamp(atStation.z.sub(transit.field.w).mul(.021),-.53,.61)
      const night=smoothstep(.46,1,t.sub(delay)).mul(smoothstep(collapse,collapse+.46,t.add(delay.mul(.46))).oneMinus())
      const corona=transit.field.z
      const surge=exp(abs(t.sub(reveal+.21).sub(delay.mul(.75))).mul(-9))
        .add(exp(abs(t.sub(collapse).sub(delay.mul(.39))).mul(-7)).mul(.84))
      const key=reflectedLight.directDiffuse.add(reflectedLight.directSpecular)
      const bounce=reflectedLight.indirectDiffuse.add(reflectedLight.indirectSpecular)
      const shade=bounce.mul(vec3(.036,.119,.211)).mul(float(.53).add(corona.mul(.62))).toVar()
      const phase=sin(t.mul(3.04).add(atStation.z.mul(.23)))
      shade.addAssign(key.mul(vec3(.26,.088,.028).mul(corona).mul(float(1).add(phase.mul(.071))).add(vec3(.012,.035,.058))))
      // A few emergency tubes retain power. Cool pools under the lights
      // contrast with the low amber light raking the platform.
      const lamp=vec3(sign(atStation.x).mul(2.97),3.2,floor(atStation.z.sub(4).div(12)).mul(12).add(10))
      const rawOffset=lamp.sub(atStation)
      const offset=vec3(rawOffset.x,rawOffset.y,sign(rawOffset.z).mul(max(0,abs(rawOffset.z).sub(1.28))))
      const lambert=max(0,dot(normalize(offset.add(.0001)),normalWorld))
      shade.addAssign(vec3(.057,.238,.385).mul(lambert).mul(diffuseColor.rgb).mul(corona).div(float(1).add(dot(offset,offset).mul(.15))))
      const lit=mix(bounce.add(key),shade,night)
      outgoingLight.assign(lit.add(surge.mul(key.mul(vec3(1.4,.96,.72)).add(diffuseColor.rgb.mul(vec3(.63,.45,.26))))))
    })
  }
}

export class StationNodeMaterial extends MeshStandardNodeMaterial {
  private source:T.MeshStandardMaterial
  private opts:StationMaterialOptions
  private cacheKey:string
  // Underscores: three makes the other fields part of the cache key.
  private _refl:StationNodeMaterial|null=null
  private _reflClipped:StationNodeMaterial|null=null
  private _sampledMap:any=null
  private _pavingSlope:any=null
  private _crownShade:any=null
  private _agedRelief:any=null

  constructor(source:T.MeshStandardMaterial, opts:StationMaterialOptions){
    super()
    this.source=source
    this.opts=opts
    this.cacheKey=[
      opts.moving,!!opts.weather,opts.organic,!!source.userData.sway,!!source.userData.swim,!!source.userData.blades,
      !!opts.field.userData.orbital,!!opts.field.userData.legacy,opts.aged,opts.finish,opts.clear,opts.packedRoughness,opts.packedAO,opts.hasEmissive,!!source.userData.atlasEmissive,!!source.userData.paintEmissive,!!opts.clipFloor,!!opts.reflection
    ].join('-')
    this.color.copy(source.color)
    this.roughness=source.roughness
    this.metalness=source.metalness
    this.map=source.map
    this.normalMap=source.normalMap
    this.normalScale.copy(source.normalScale)
    this.roughnessMap=opts.packedRoughness?null:source.roughnessMap
    this.aoMap=opts.packedAO?null:source.aoMap
    this.aoMapIntensity=source.aoMapIntensity
    this.emissive.copy(source.emissive)
    this.emissiveMap=source.userData.atlasEmissive?null:source.emissiveMap
    this.emissiveIntensity=source.emissiveIntensity
    this.alphaTest=source.alphaTest
    this.alphaMap=source.alphaMap
    if(source.userData.blades&&source.alphaMap){
      // A finer level than usual: small levels melt single leaves into one blunt outline.
      const form=texture(source.alphaMap,uv()).bias(float(-1))
      const nx=form.g.mul(2).sub(1),ny=form.b.mul(2).sub(1)
      const nz=max(.12,float(1).sub(nx.mul(nx)).sub(ny.mul(ny))).sqrt()
      this.normalNode=normalMap(vec3(nx,ny,nz).mul(.5).add(.5),vec2(.85,.85))
      // A spray seen along its own plane would smear into streaks. Thin it out.
      if(source.userData.finish==='crown')
      {
        // Thirty metres off, single leaves are smaller than a texel of the level in use, and
        // the spray turns into a cut-out. The same leaves, larger, give its edge and face back.
        const leaf=texture(source.alphaMap,fract(uv().mul(2)).mul(.23).add(vec2(.14,.58))).bias(float(-1))
        const lie=leaf.g.add(leaf.b).sub(1).toVar()
        this._crownShade=clamp(lie.mul(1.5).add(1),.45,1.7)
        this.opacityNode=form.r.add(lie.mul(.95).sub(.1)).mul(step(.08,form.r)).mul(smoothstep(.06,.3,abs(dot(normalize(cross(dFdx(positionView),dFdy(positionView))),normalize(positionView)))))
      }
    }
    this.alphaToCoverage=source.alphaToCoverage
    this.transparent=source.transparent
    this.opacity=source.opacity
    this.depthWrite=source.depthWrite
    this.depthTest=source.depthTest
    this.side=source.side
    this.vertexColors=source.vertexColors
    this.polygonOffset=source.polygonOffset
    this.polygonOffsetFactor=source.polygonOffsetFactor
    this.polygonOffsetUnits=source.polygonOffsetUnits
    this.userData={...source.userData}

    if(opts.packedAO && source.map){
      this.aoNode=mix(float(1),diffuseColor.a,matRef('aoMapIntensity','float'))
    }
    if(!opts.weather && opts.hasEmissive && !source.userData.atlasEmissive){
      const baseEm=source.userData.paintEmissive
        ? diffuseColor.rgb.mul(attribute('emissiveGain','float'))
        : materialEmissive
      let emission=baseEm.mul(eclipseElectricalTSL(positionWorld))
      if(opts.finish==='dieselLens'){
        // DF11 brow and marker lenses, including the rolled rim between the
        // bright centre and its black gasket. Radii match Old_Diesel.
        const y=positionWorld.y,high=step(2.4,y)
        const xy=vec2(abs(positionWorld.x.add(5.99)).sub(high.oneMinus().mul(1.2)),y.sub(mix(1.545,3.2,high)))
        const radius=mix(.074,.205,high)
        const d=dot(xy,xy).div(radius.mul(radius))
        const core=exp(d.mul(-5.6)),ring=exp(abs(d.sub(.61)).mul(-14))
        const flute=sin(xy.x.mul(386)).mul(.028).add(.145)
        const lens=core.mul(1.4).add(ring.mul(.22)).add(flute).mul(smoothstep(.67,.98,d).oneMinus())
        emission=emission.mul(lens)
      }
      this.emissiveNode=emission
    }
    if(opts.weather){
      const motion=source.userData.swim?undulateTSL():opts.finish==='riverGrass'?currentTSL():source.userData.sway?flutterTSL():null
      if(motion){
        this.positionNode=motion
        this.castShadowPositionNode=motion
      }
    }
    if(['groundcover','crown','riverGrass','pond','windfall'].includes(opts.finish)){
      // Sample visibility on the sunward side of the sheet without normalBias.
      const sun=vec3(opts.sunVec.x,opts.sunVec.y,opts.sunVec.z)
      this.receivedShadowPositionNode=positionWorld.add(sun.mul(.019)).sub(normalWorld.mul(.008))
    }
  }

  getReflection(clipFloor:boolean){
    if(clipFloor) return this._reflClipped??=new StationNodeMaterial(this.source,{...this.opts,clipFloor:true,reflection:true})
    return this._refl??=new StationNodeMaterial(this.source,{...this.opts,clipFloor:false,reflection:true})
  }

  customProgramCacheKey(){
    return super.customProgramCacheKey()+'|'+this.cacheKey
  }

  // The nodes made for one build must not stay behind: with them the material would get
  // another cache key, and its second mesh would have the whole shader written again.
  setup(builder:any){
    const {roughnessNode,metalnessNode,emissiveNode}=this
    super.setup(builder)
    Object.assign(this,{roughnessNode,metalnessNode,emissiveNode})
  }

  setupObserver(builder:any){
    const observer=super.setupObserver(builder)
    // Dynamic uniforms (breeze, nose, transit.field) live in renderGroup, so
    // static meshes only need shared-group refreshes instead of full per-object updates.
    observer.hasNode=false
    return observer
  }

  setupEnvironment(builder:any){
    if(this.opts.reflection && (this.opts.finish==='groundcover' || this.opts.finish==='crown')) return null
    return builder.scene?.environment ? new RadianceOnlyEnvironmentNode(this.opts) : null
  }

  setupLightingModel(){
    return new StationLightingModel(this.opts,this._sampledMap)
  }

  setupDiffuseColor(builder:any){
    if(this.opts.clipFloor){
      If(positionWorld.y.lessThan(reflectionFloor),()=>{Discard()})
    }
    this._sampledMap=null
    const prevColor=this.colorNode
    const reuseMap=!!this.opts.sourceMap && (
      this.opts.packedAO || this.opts.packedRoughness ||
      this.opts.finish==='groundcover' || this.opts.finish==='crown' ||
      !!this.userData.atlasEmissive
    )
    if(reuseMap){
      this._sampledMap=matRef('map','texture').toVar()
      this.colorNode=vec4(matRef('color','color').mul(this._sampledMap.rgb),this._sampledMap.a)
      if(!this.opts.weather && this.userData.atlasEmissive){
        this.emissiveNode=this._sampledMap.rgb.mul(attribute('emissiveGain','float')).mul(eclipseElectricalTSL(positionWorld))
      }
    }
    super.setupDiffuseColor(builder)
    if(this._crownShade)diffuseColor.rgb.mulAssign(this._crownShade)
    this.colorNode=prevColor
  }

  setupVariants(builder:any){
    const {finish,floor:isFloor,aged,moving,weather,organic,abrasions,aggregate,packedRoughness}=this.opts
    const roughVar=(finish==='paint'?uv().x:packedRoughness&&this._sampledMap?matRef('roughness','float').mul(this._sampledMap.a):materialRoughness).toVar()
    const metalVar=(finish==='paint'?uv().y:materialMetalness).toVar()
    this._pavingSlope=null
    this._agedRelief=null

    if(finish==='rubberFloor'||finish==='ribbed'){
      const at=vec3(positionWorld.x.add(5.99),positionWorld.y,positionWorld.z.sub(nose)).toVar()
      const grain=max(fwidth(at.x),max(fwidth(at.y),fwidth(at.z))).toVar()
      if(finish==='rubberFloor'){
        // Sheet rubber: dark grey with small pale and dark flakes, polished by feet along the aisle.
        const cell=floor(at.xz.mul(260)),near=smoothstep(.0012,.006,grain).oneMinus()
        const chance=fract(sin(dot(cell,vec2(12.9898,78.233))).mul(43758.5453))
        const flake=smoothstep(.955,.975,chance).mul(.75).sub(smoothstep(.06,.03,chance).mul(.3)).mul(near).add(near.oneMinus().mul(.012))
        const cloud=texture(grunge(),at.xz.mul(vec2(.9,.31))).toVar()
        const walked=smoothstep(.34,.12,abs(at.x.sub(.236)))
        diffuseColor.rgb.mulAssign(cloud.r.mul(.09).add(.95).add(flake))
        roughVar.assign(clamp(float(.5).add(cloud.g.mul(.16)).sub(walked.mul(.09)),.3,.8))
      }else{
        // Blue rep: fine cross ribs with a lighter thread on every ridge.
        const flat=smoothstep(.5,.8,abs(normalWorldGeometry.y))
        const across=mix(at.y,at.z,flat).mul(Math.PI*2/.0078)
        const near=smoothstep(.0013,.0046,grain).oneMinus()
        const rib=sin(across).mul(.5).add(.5)
        const thread=sin(at.x.mul(Math.PI*2/.0034)).mul(.5).add(.5).mul(near)
        diffuseColor.rgb.mulAssign(mix(float(1),rib.mul(rib).mul(thread.mul(.5).add(.75)).mul(1.5).add(.42),near))
        roughVar.assign(.93)
      }
      metalVar.assign(0)
    }
    if(finish==='cloth')roughVar.assign(clamp(roughVar.mul(.18).add(.81),.86,1))
    if(legacyFinishes.has(finish)){
      this._agedRelief=weatherLegacy(finish,roughVar,metalVar,moving)
    }else if(finish==='pier'){
      // The recess under the soffit, wash marks near the plinth and the
      // reflected strip of sky each have a different spatial scale.
      const y=positionWorld.y
      // New fair-faced concrete: nearly even, with only a trace of the scanned blemishes.
      if(!this.opts.field.userData.orbital)diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.56,.55,.525),.72))
      const lip=smoothstep(4.56,6.59,y)
      const foot=smoothstep(-.11,.64,y).oneMinus()
      const band=smoothstep(.04,1.18,y).oneMinus()
      const a=uv().x.add(positionWorld.z.mul(.0167))
      const streak=pow4(texture(grunge(),vec2(a.mul(1.13),y.mul(.041))).g).mul(.36)
      const mottling=texture(grunge(),vec2(a.mul(.23),y.mul(.19))).r.mul(.2)
      const stain=clamp(streak.sub(.06).mul(3.1),0,1).mul(foot.add(lip.mul(.43)).add(.085))
      const shade=float(.906).sub(lip.mul(.363)).sub(foot.mul(.08)).sub(stain.mul(.102))
      diffuseColor.rgb.mulAssign(vec3(1,.991,.973).mul(shade.add(mottling.sub(.1).mul(.21))))
      diffuseColor.rgb.mulAssign(mix(vec3(1),vec3(.986,.978,.952),band))
      roughVar.assign(clamp(roughVar.add(stain.mul(.22)).add(foot.mul(.1)),.48,.94))
      // Cast in smooth forms: cloudy where the paste settled, with a few open bubbles.
      const cloud=texture(grunge(),vec2(a.mul(.61),y.mul(.43)).add(.23)).toVar()
      const hole=bubbles().toVar()
      const sand=grit(vec2(positionWorld.x.add(positionWorld.z),y)).sand
      diffuseColor.rgb.mulAssign(cloud.r.sub(.5).mul(.1).add(cloud.g.sub(.5).mul(.05)).add(sand.mul(.07)).add(1).mul(hole.mul(.3).oneMinus()))
      roughVar.addAssign(cloud.g.sub(.5).mul(.1).add(hole.mul(.15)))
      this._agedRelief=hole.mul(-.0006)
    }else if(isFloor){
      const st=positionWorld.xz
      const tiles=st.div(finish==='edge'?vec2(.32,.45):finish==='machineDeck'?vec2(1,1.5):vec2(.8,.8))
      const square=floor(tiles)
      const g=fract(tiles).sub(.5)
      const dist=float(.5).sub(abs(g))
      const width=min(fwidth(tiles),vec2(.28))
      const t=fract(fract(dot(square,vec2(.06711,.5306))).mul(52.982))
      const grout=smoothstep(vec2(.003,.001).sub(width.mul(.5)),vec2(.009,.005).add(width.mul(.5)),dist).oneMinus()
      const bevel=smoothstep(vec2(.002),vec2(.019,.012).add(width.mul(.45)),dist).oneMinus()
        .mul(smoothstep(vec2(.024),vec2(.097),width).oneMinus())
      const groove=max(grout.x,grout.y)
      const plain=finish==='floor'&&!this.opts.field.userData.orbital
      const own=plain?st.add(square.mul(vec2(3.17,5.71))):st
      const scuffs=texture(abrasions,own.mul(.126)).r
      const pits=texture(aggregate,own.mul(.525)).g
      const dirt=texture(aggregate,own.mul(.089)).g
      const edgeDirt=smoothstep(0,.43,abs(abs(st.x).sub(3))).oneMinus()
      const grain=float(.97).add(clamp(pits.sub(.108).mul(1.12),-.13,.21))
      const abrasion=clamp(scuffs.mul(1.05).sub(.05),.28,1)
      diffuseColor.rgb.mulAssign(vec3(.96,.99,1).mul(float(plain?.84:.875).add(t.mul(plain?.27:.2))).mul(grain).mul(abrasion))
      diffuseColor.rgb.mulAssign(mix(.965,1.125,smoothstep(.06,.29,dirt)))
      diffuseColor.rgb.mulAssign(float(1).sub(edgeDirt.mul(.22)))
      diffuseColor.rgb.mulAssign(float(1).sub(groove.mul(.71)))
      roughVar.assign(clamp(
        roughVar.sub(.105).add(t.mul(.072)).add(groove.mul(.35)).add(abs(pits.sub(.09)).mul(.34)).add(scuffs.oneMinus().mul(.36)),
        .32,.94
      ))
      if(finish==='machineDeck'){
        // Worn fasteners, grit packed into joints and burnished wheel paths.
        const corner=abs(dist.mul(vec2(1,1.5)).sub(.061))
        const r=dot(corner,corner)
        const detail=smoothstep(.006,.028,max(width.x,width.y)).oneMinus()
        const recess=smoothstep(.00036,.00066,r).oneMinus().mul(detail)
        const bolt=smoothstep(.0001,.00023,r).oneMinus().mul(detail)
        const tracks=abs(abs(st.x).sub(2.22))
        const buff=smoothstep(.035,.146,abs(tracks.sub(.29))).oneMinus()
        const grit=texture(aggregate,st.mul(.156)).g
        const streak=texture(aggregate,st.mul(vec2(1.86,.037))).g
        const edgeWear=smoothstep(.012,.057,min(dist.x,dist.y)).oneMinus()
        diffuseColor.rgb.mulAssign(clamp(float(.86).add(grit.mul(1.72)).add(streak.mul(.42)).add(buff.mul(.22)).sub(edgeWear.mul(.29)).sub(recess.mul(.74)).add(bolt.mul(.76)),.18,1.78))
        roughVar.assign(clamp(roughVar.sub(buff.mul(.14)).add(edgeWear.mul(.11)).sub(bolt.mul(.23)),.24,.86))
        metalVar.assign(float(.27).add(bolt.mul(.46)))
      }
      if(plain){
        // Salt-and-pepper crystals of the granite.
        const grain=grit(own)
        diffuseColor.rgb.mulAssign(grain.sand.mul(.34).add(1))
      }
      this._pavingSlope=vec3(sign(g.x).mul(bevel.x),0,sign(g.y).mul(bevel.y)).add(plain?vec3(t.sub(.5),0,fract(t.mul(7.3)).sub(.5)).mul(.017):vec3(0)).toVar()
    }else if(aged){
      const clean=diffuseColor.rgb.add(0).toVar()
      const cleanRough=roughVar.add(0).toVar()
      const cleanMetal=metalVar.add(0).toVar()
      const absN=abs(normalWorldGeometry)
      const orbital=this.opts.field.userData.orbital
      const pt=orbital&&!moving?positionLocal:positionWorld
      const az=moving?positionWorld.z.sub(nose):pt.z
      const sideUV=select(absN.x.greaterThan(.7),vec2(az,pt.y),vec2(pt.x,pt.y))
      const uvPaint=select(absN.y.greaterThan(.62),vec2(pt.x,az),sideUV).toVar()
      const fine=texture(aggregate,uvPaint.mul(.78)).g
      const stains=orbital?texture(grunge(),uvPaint.mul(vec2(.17,.11))).r.mul(.3):texture(aggregate,uvPaint.mul(vec2(.21,.094))).g
      const cracks=texture(abrasions,uvPaint.mul(.4)).r
      const baseGrime=smoothstep(.018,.51,abs(positionWorld.y)).oneMinus()
      const patina=clamp(float(.86).add(min(.31,fine).mul(.84)).add(stains.sub(.11).mul(.66)),.54,1.23)
      const pitting=smoothstep(.19,.475,fine.mul(1.29).add(stains.mul(.41)))
      // Stretched gravel leaves a rash of short dashes; long soft runs need plain noise.
      const runOff=orbital?pow4(texture(grunge(),uvPaint.mul(vec2(.61,.043))).g).mul(.34).mul(smoothstep(.45,.9,texture(grunge(),uvPaint.mul(vec2(.137,.091)).add(.31)).g)):texture(aggregate,uvPaint.mul(vec2(1.39,.064))).g
      const drip=smoothstep(.129,.342,runOff).mul(smoothstep(.11,.23,stains))
      const fresh=orbital||this.opts.field.userData.legacy?1:.3
      diffuseColor.rgb.mulAssign(float(1).sub(drip.mul(.19*fresh)))
      roughVar.addAssign(drip.mul(.21))
      if(orbital){
        const scale=texture(surface('metal032'),uvPaint.mul(.68)).toVar()
        const dirt=texture(surface('concrete_floor_worn_001'),uvPaint.mul(vec2(.57,.29))).toVar()
        const oxide=texture(surface('rusty_metal_04'),uvPaint.mul(.46)).toVar()
        const wear=clamp(dirt.g.mul(2.8).add(scale.g.mul(1.52)),.24,1.35)
        const leak=smoothstep(.04,.24,runOff).mul(smoothstep(.06,.2,stains))
        diffuseColor.rgb.mulAssign(mix(vec3(.61,.55,.48),vec3(1.24,1.22,1.19),wear.mul(.8)))
        // Rain marks show on flat paint, hardly on bare metal and never on rubber.
        const paintOnly=cleanMetal.mul(.8).oneMinus().mul(smoothstep(.02,.12,dot(clean,vec3(.33))))
        diffuseColor.rgb.mulAssign(mix(vec3(1),vec3(.53,.42,.34),leak.mul(paintOnly).mul(.62)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb,oxide.rgb,clamp(cracks.oneMinus().mul(.2).mul(smoothstep(.09,.2,stains)).add(leak.mul(.112)).add(baseGrime.mul(.15)),0,.72)))
        roughVar.assign(clamp(roughVar.sub(.5).mul(1.35).add(.47).add(scale.a.sub(.5).mul(.16)).add(leak.mul(.12)),.14,.92))
        metalVar.mulAssign(float(.75).sub(leak.mul(.34)))
        this._agedRelief=scale.g.mul(.0019).add(dirt.g.mul(.0012))
        if(!moving){
          // Hands, trolleys and boots: grey rub marks up to shoulder height, and
          // paint knocked off down to the primer in small clusters.
          const h=positionWorld.y
          const rub=texture(grunge(),uvPaint.mul(vec2(.37,.52)).add(.17)).toVar()
          const reach=smoothstep(-.05,.35,h).mul(smoothstep(1.1,1.9,h).oneMinus())
          const marks=smoothstep(.52,.95,rub.g).mul(reach)
          diffuseColor.rgb.mulAssign(float(1).sub(marks.mul(.27)))
          const broad=texture(grunge(),uvPaint.mul(vec2(.083,.061)).add(.6)).r
          diffuseColor.rgb.mulAssign(mix(float(.84),float(1.07),broad))
          const small=texture(grunge(),uvPaint.mul(1.7)).g
          // Carts and boots reach knee height; above that the paint survives.
          const knock=small.mul(.55).add(rub.r.mul(.45)).sub(smoothstep(.15,.95,h).mul(.12)).toVar()
          const chips=smoothstep(.9,.93,knock)
          diffuseColor.rgb.assign(mix(diffuseColor.rgb,mix(vec3(.13,.115,.1),vec3(.42,.42,.41),smoothstep(.94,.965,knock)),chips.mul(.8)))
          roughVar.assign(clamp(roughVar.add(marks.mul(.14)).add(chips.mul(.2)),.18,.92))
        }
      }
      diffuseColor.rgb.mulAssign(mix(float(1),patina,orbital?.55:fresh<1?.4:1).mul(orbital?float(.93).add(cracks.mul(.07)):float(fresh<1?.92:.74).add(cracks.mul(fresh<1?.08:.26))))
      diffuseColor.rgb.mulAssign(float(1).sub(baseGrime.mul(fresh).mul(float(.14).add(stains.mul(.46)))))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.106,.056,.027),pitting.mul(.26*fresh).mul(float(1).sub(metalVar.mul(.6)))))
      roughVar.assign(clamp(roughVar.add(pitting.mul(.25)).add(cracks.oneMinus().mul(.22)),.08,.98))
      // Sand-sized relief on every bare paint and casting, and iron dust
      // from the wheels over everything that lies in the track bed.
      // The 2026 hall has only just been handed over: keep the grain, lose the dirt.
      const skin=grit(uvPaint)
      const age=orbital||this.opts.field.userData.legacy?1:.3
      diffuseColor.rgb.mulAssign(skin.sand.mul(mix(float(.3*Math.max(.45,age)),float(.1*age),metalVar)).add(1).mul(float(1).sub(skin.pit.mul(.12*age))))
      roughVar.addAssign(skin.sand.mul(.12))
      if(!moving){
        const px=positionWorld.x,bed=smoothstep(-.3,-.58,positionWorld.y).mul(step(4.2,abs(px)))
        const broad=texture(grunge(),positionWorld.xz.mul(vec2(.31,.043))).toVar()
        const railside=smoothstep(1.5,.2,min(abs(abs(px).sub(5.99)),abs(abs(px).sub(10.99))))
        const lying=smoothstep(.4,.9,normalWorldGeometry.y)
        const dust=bed.mul(lying.mul(.6).add(.25)).mul(railside.mul(.6).add(.35)).mul(broad.r.mul(.8).add(.75))
        const tie=fract(sin(floor(positionWorld.z.div(.625)).mul(12.9898)).mul(43758.5453))
        diffuseColor.rgb.mulAssign(mix(float(1),tie.mul(.42).add(.55).mul(texture(grunge(),positionWorld.xz.mul(vec2(1.7,2.3))).g.mul(.5).add(.75)),bed.mul(lying).mul(age)))
        diffuseColor.rgb.assign(mix(diffuseColor.rgb,mix(vec3(.105,.092,.077),vec3(.128,.092,.066),smoothstep(.2,.62,min(abs(abs(px).sub(5.99)),abs(abs(px).sub(10.99))))).mul(broad.g.mul(.6).add(.7)),clamp(dust.mul(age),0,.85)))
        roughVar.assign(mix(roughVar,float(.94),dust.mul(age)))
      }
      if(moving){
        // Keep the exterior oxide and rain streaks outside the upper control deck.
        const height=positionWorld.y
        const side=abs(positionWorld.x.add(5.99))
        const lower=smoothstep(1.44,1.57,side).oneMinus()
          .mul(smoothstep(-.09,.04,height)).mul(smoothstep(2.12,2.22,height).oneMinus())
        const cabin=orbital?max(lower,smoothstep(1.4,1.54,side).oneMinus()
          .mul(smoothstep(2.51,2.62,height)).mul(smoothstep(4.76,4.84,height).oneMinus())):lower
        diffuseColor.rgb.assign(mix(diffuseColor.rgb,clean.mul(fine.mul(.23).add(.944)),cabin))
        roughVar.assign(mix(roughVar,cleanRough.add(stains.mul(.09)),cabin))
        metalVar.assign(mix(metalVar,cleanMetal,cabin))
      }
    }
    if(this.opts.organic&&this.opts.field.userData.legacy){
      // Camphor trees in January: dull olive, never lime, even with the sun behind them.
      const grey=dot(diffuseColor.rgb,vec3(.213,.715,.072))
      diffuseColor.rgb.assign(mix(vec3(grey),diffuseColor.rgb,.36).mul(vec3(.56,.54,.5)))
    }
    if(this.opts.field.userData.orbital){
      const neutral=dot(diffuseColor.rgb,vec3(.213,.715,.072))
      const safety=smoothstep(.17,.49,diffuseColor.r.sub(diffuseColor.b))
      diffuseColor.rgb.assign(mix(vec3(neutral),diffuseColor.rgb,safety.mul(.56).add(.12)))
      // Used white paint returns about 60% of the light, never all of it.
      if(!moving&&!this.opts.hasEmissive){
        // Scale all three channels together, or orange safety paint turns to mustard.
        const peak=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)).toVar()
        const over=max(0,peak.sub(.36))
        diffuseColor.rgb.mulAssign(min(peak,.36).add(over.div(over.mul(3.6).add(1))).div(peak.max(.001)))
      }
    }
    if(moving){
      // Soft occlusion at the seat bases, rack undersides and floor returns.
      const sx=positionWorld.x.add(5.99)
      const legacy=this.opts.field.userData.legacy
      const y=legacy?positionWorld.y.sub(.817):positionWorld.y
      const foot=smoothstep(.16,.39,abs(sx.sub(.23))).mul(smoothstep(.01,.65,y).oneMinus())
      const rack=smoothstep(.86,1.4,abs(sx)).mul(smoothstep(.03,.4,abs(y.sub(legacy||this.opts.field.userData.orbital?1.97:1.704))).oneMinus())
      const coach=legacy?greenCoaches():float(1)
      diffuseColor.rgb.mulAssign(float(1).sub(foot.mul(.51).add(rack.mul(.36)).mul(coach)))
      if(legacy){
        const z=positionWorld.z.sub(nose).add(32.75)
        const segment=z.sub(floor(z.div(25.5).add(.5)).mul(25.5))
        const pitch=abs(segment.sub(floor(segment.div(1.642).add(.5)).mul(1.642)))
        const seam=smoothstep(.51,.784,pitch).mul(smoothstep(.291,.84,abs(sx)))
        const low=smoothstep(.52,.93,y).oneMinus()
        const interior=smoothstep(1.38,1.51,abs(sx)).oneMinus().mul(smoothstep(10.18,10.82,abs(segment)).oneMinus())
        const contact=seam.mul(.45).mul(low).mul(interior).mul(coach)
        const d=texture(aggregate,vec2(positionWorld.y.mul(.44),segment.mul(.49))).g
        const dirt=texture(aggregate,vec2(positionWorld.y.mul(.053),segment.mul(2.1))).g
        const rub=smoothstep(.021,.177,d).mul(.165).add(dirt.mul(.565)).add(.842)
        // Named finishes carry their own dirt; only add contact shade to those.
        const film=legacyFinishes.has(finish)?float(1):rub.mul(float(1).sub(smoothstep(-.19,.42,y).oneMinus().mul(.31)))
        diffuseColor.rgb.mulAssign(contact.oneMinus().mul(film))
        if(!legacyFinishes.has(finish))roughVar.assign(clamp(roughVar.add(dirt.mul(.38)),.14,.963))
      }
    }

    if(finish==='pond' && weather){
      const leaf=texture(weather.erosion,positionWorld.xz.mul(4.47)).rb
      const speck=smoothstep(.64,.88,leaf.x.add(leaf.y.mul(.09)))
      diffuseColor.rgb.mulAssign(vec3(float(.69).add(leaf.x.mul(.48)).add(leaf.y.mul(.12))).add(vec3(.37,-.45,-.26).mul(speck)))
      roughVar.assign(float(.37).add(leaf.x.mul(.26)))
    }

    if(weather && !organic){
      this._agedRelief=agedSurfaceTSL(
        positionWorld,diffuseColor.rgb,roughVar,metalVar,
        weather,aggregate,isFloor,finish==='enamel'
      ).toVar()
    }

    // Years of brake dust and soot drawn along behind the last coach.
    if(this.opts.moving&&this.opts.field.userData.legacy)diffuseColor.rgb.mulAssign(step(positionWorld.z.sub(nose),-274.75).mul(.66).oneMinus())

    this.roughnessNode=roughVar
    this.metalnessNode=metalVar
    super.setupVariants(builder)
  }

  setupNormal(){
    let n:any=super.setupNormal()
    if(this._pavingSlope){
      const viewRot:any=mat3(cameraViewMatrix)
      n=normalize(n.add(viewRot.mul(this._pavingSlope).mul(.184)))
    }
    if(this._agedRelief && !this.opts.reflection){
      n=applyReliefNormalTSL(n,this._agedRelief)
    }
    return n
  }
}

export function lightMaterials(model:T.Group, field:T.Data3DTexture,moving=false,weather?:AgeMaps) {
  const abrasions=scuffMap()
  const aggregate=surface('asphalt_02')
  const sunVec=weather?summerSun:sunDir
  const converted=new Map<T.MeshStandardMaterial,StationNodeMaterial>()
  model.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial))return
    const m=o.material
    let nodeMat=converted.get(m)
    if(!nodeMat){
      const finish=(m.userData.finish as string)||''
      const floor=finish==='floor'||finish==='edge'||finish==='machineDeck'
      const organic=!!m.userData.organic||(!!m.alphaTest&&m.side===T.DoubleSide)
      const hasEmissive=!!(m.emissiveIntensity && m.emissive.getHex())
      const plain=['glazing','darkGlass','carbody','plastic','rubberFloor','ribbed'].includes(finish)
      const aged=!weather && !plain && !m.map && !m.transparent && !hasEmissive
      const packedRoughness=!!m.map && m.roughnessMap===m.map
      const packedAO=!!m.map && m.aoMap===m.map
      nodeMat=new StationNodeMaterial(m,{
        field,abrasions,aggregate,sunVec,moving,weather,finish,organic,aged,floor,
        packedRoughness,packedAO,baseRoughness:m.roughness,baseAOIntensity:m.aoMapIntensity,
        sourceMap:m.map,hasEmissive,clear:m.userData.clear
      })
      converted.set(m,nodeMat)
    }
    o.material=nodeMat
  })
}
