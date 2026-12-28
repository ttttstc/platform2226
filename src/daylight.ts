import * as T from 'three'
import { asin, atan, clamp, exp, exp2, float, max, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'

export const sunDir = new T.Vector3(.47,.59,-.81).normalize()
export const solarPower = new T.Color(9.78,9.24,8.32)
// 2006 is a pale January day: a little direct light comes through the cloud.
export const winterSun = .12
// The summer sun sits high behind the viewer's right shoulder. Keep its
// direction identical in the HDR sky, probe bake, shadows and water.
export const summerSun = new T.Vector3(.729,1,.534).normalize()
export const summerPower = new T.Color(9.6,9.26,8.12)
export const cells = new T.Vector3(32,12,224)
export const origin = new T.Vector3(-7.75,-.75,-55.75)
export const pitch = .5
export const trainLength = 254.5
export const trainSpeed = 14.85
// Centres of the patrol craft of 2126 and how far each moved since the last frame.
export const craftAt=Array.from({length:3},()=>uniform(new T.Vector3(0,-999,0)).setGroup(renderGroup))
export const craftStep=Array.from({length:3},()=>uniform(new T.Vector3()).setGroup(renderGroup))
export const nose = uniform(-180).setGroup(renderGroup)

// Align the solar disc with the key light, preserving the panorama's horizon.
export const skyGLSL=/*glsl*/`
  uniform sampler2D panorama;
  uniform vec3 sunDir;
  vec3 skyRadiance(vec3 ray) {
    float elev = asin(clamp(ray.y,-1.,1.));
    float azi = atan(ray.z,ray.x)-atan(sunDir.z,sunDir.x);
    #ifdef SUMMER
    return textureLod(panorama,vec2(.595+azi*.15915494,.5+elev*.31830989),0.).rgb;
    #else
    float sunHeight = asin(sunDir.y);
    float tilt = (sunHeight-.0399)*(1.-smoothstep(sunHeight,1.55,elev));
    vec2 uv = vec2(.60034+azi*.15915494,.5+(elev-tilt)*.31830989);
    return textureLod(panorama,uv,0.).rgb;
    #endif
  }
`

// The smooth light of the sky times its detail, in stops (scripts/webp.mjs, src/pictures.ts).
function skyTexel(panorama:T.Texture,uv:any,lod0:any){
  const t:any=texture(panorama,uv).level(lod0).rgb.mul(255).sub(128).div(127).mul(Math.asinh(10))
  const stops=exp(t).sub(exp(t.negate())).mul(.25)
  return max(texture(panorama.userData.glow,uv).level(lod0).rgb.add(.002).mul(exp2(stops)).sub(.002),vec3(0))
}
export function skyRadianceTSL(panorama:T.Texture, sun:T.Vector3, ray:any, summer:boolean, cumulus=false) {
  const elev=asin(clamp(ray.y,-1,1))
  const azi=atan(ray.z,ray.x).sub(Math.atan2(sun.z,sun.x))
  const lod0=float(0)
  if(summer) {
    const uv=vec2(azi.mul(.15915494).add(.595),elev.mul(.31830989).add(.5))
    return skyTexel(panorama,uv,lod0)
  }
  if(!cumulus){
    const sunHeight=Math.asin(sun.y)
    const tilt=float(sunHeight-.0399).mul(smoothstep(sunHeight,1.55,elev).oneMinus())
    return skyTexel(panorama,vec2(azi.mul(.15915494).add(.60034),elev.sub(tilt).mul(.31830989).add(.5)),lod0)
  }
  // The summer clouds under a lower sun: raise the bright part to where it was photographed
  // and leave the horizon alone.
  const height=Math.asin(sun.y),rise=Math.asin(summerSun.y)-height
  const lift=smoothstep(0,height,elev).mul(smoothstep(height,1.5,elev).oneMinus()).mul(rise)
  return skyTexel(panorama,vec2(azi.mul(.15915494).add(.595),elev.add(lift).mul(.31830989).add(.5)),lod0)
}
