import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { encodeChain } from './compress'
import { forceNoBC, isMobile } from './device'
import { cellSize, gainRange, gainSize, grains, sampleSize } from './grains'
import { unpackField } from './pack'
import { grab, nextFrame, unzip } from './startup'

// Surfaces travel as WebP, decoded off the main thread, and become native BC blocks
// on the GPU. scripts/webp.mjs lays them out: colour above alpha, X above Y in a normal map.
let device:any=null,native=true
let ready:()=>void
const adapter=new Promise<void>(resolve=>{ready=resolve})
export function checkTextureSupport(renderer:WebGPURenderer){
  native=!forceNoBC&&renderer.hasFeature('texture-compression-bc')
  device=(renderer.backend as unknown as {device?:unknown}).device??null
  ready()
}

const WGSL=/* wgsl */`
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var dst:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(2) var soft:sampler;
override planes=1u;
override isNormal=false;
override flip=false;
override isLinear=false;
fn plane(at:vec2u,size:vec2u,k:u32)->vec4f{
  let whole=textureDimensions(src);
  let part=vec2u(whole.x,whole.y/planes);
  if(all(part==size)){return textureLoad(src,at+vec2u(0,k*part.y),0);}
  // A small picture stands in for the large one: stay half a texel inside its plane.
  let p=clamp((vec2f(at)+.5)/vec2f(size)*vec2f(part),vec2f(.5),vec2f(part)-.5);
  return textureSampleLevel(src,soft,(p+vec2f(0,f32(k*part.y)))/vec2f(whole),0);
}
@compute @workgroup_size(8,8) fn compose(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(dst);
  if(any(id.xy>=size)){return;}
  var at=id.xy;
  if(flip){at.y=size.y-1u-at.y;}
  var c=plane(at,size,0u);
  if(planes==2u){
    let below=plane(at,size,1u).g;
    if(isNormal){c=vec4f(c.g,below,0,1);}else{c.a=below;}
  }else{c.a=1;}
  textureStore(dst,id.xy,c);
}
@group(0) @binding(3) var grain:texture_2d<f32>;
override amp0=0.;
override amp1=0.;
override full=1024u;
const side=${sampleSize};
const cell=${cellSize};
const gains=${gainSize};
// The small picture, repeated without a seam.
fn wide(at:vec2f,k:i32)->vec4f{
  let n=i32(textureDimensions(src).x);
  let p=at*f32(n)-.5;let i=vec2i(floor(p));let f=p-floor(p);
  let o=array(vec2i(0),vec2i(1,0),vec2i(0,1),vec2i(1));
  var c:array<vec4f,4>;
  for(var q=0;q<4;q++){let t=(i+o[q]+n)%n;c[q]=textureLoad(src,vec2i(t.x,t.y+k*n),0);}
  return mix(mix(c[0],c[1],f.x),mix(c[2],c[3],f.x),f.y);
}
fn strength(at:vec2f,k:i32)->f32{
  let p=at*gains-.5;let i=vec2i(floor(p));let f=p-floor(p);
  let o=array(vec2i(0),vec2i(1,0),vec2i(0,1),vec2i(1));
  var c:array<f32,4>;
  for(var q=0;q<4;q++){let t=(i+o[q]+gains)%gains;c[q]=textureLoad(grain,vec2i(t.x+k*gains,t.y+i32(planes)*side),0).g;}
  return mix(mix(c[0],c[1],f.x),mix(c[2],c[3],f.x),f.y)*${gainRange};
}
fn chance(c:vec2i)->vec2f{
  var v=vec2u(c)*1664525u+1013904223u;
  v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>vec2u(16);
  v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>vec2u(16);
  return vec2f(v>>vec2u(16))/65535.;
}
// Pieces of one sample from random places, cross-faded so that their strength stays the same.
fn piece(at:vec2f,k:i32)->f32{
  let n=i32(full)/cell;
  let p=at/cell;let i=vec2i(floor(p));let f=smoothstep(vec2f(.24),vec2f(.76),p-floor(p));
  var sum=0.;var power=0.;
  for(var q=0;q<4;q++){
    let o=vec2i(q&1,q>>1);
    let w=select(1.-f.x,f.x,o.x==1)*select(1.-f.y,f.y,o.y==1);
    if(w<=0.){continue;}
    let start=round(chance((i+o)%n)*(side-2*cell))+cell+at-vec2f(i+o)*cell;
    let t=clamp(start,vec2f(.5),vec2f(side-.5))+vec2f(0,f32(k*side));
    sum+=w*(textureSampleLevel(grain,soft,t/vec2f(textureDimensions(grain)),0).g*255.-128.)/127.;
    power+=w*w;
  }
  return sum/sqrt(power)*strength(at/f32(full),k);
}
@compute @workgroup_size(8,8) fn regrow(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(dst);
  if(any(id.xy>=size)){return;}
  // At half the width the filter averages four texels of the sample.
  let part=(vec2f(id.xy)+.5)/vec2f(size);let at=part*f32(full);
  var c=wide(part,0)+piece(at,0)*amp0/255.;
  let below=wide(part,1).g+piece(at,1)*amp1/255.;
  if(isNormal){c=vec4f(c.g,below,0,1);}else{c.a=below;}
  textureStore(dst,id.xy,clamp(c,vec4f(0),vec4f(1)));
}
fn light(c:vec3f)->vec3f{return select(pow((c+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));}
fn code(c:vec3f)->vec3f{return select(1.055*pow(c,vec3f(1/2.4))-.055,c*12.92,c<=vec3f(.0031308));}
@compute @workgroup_size(8,8) fn halve(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(dst))){return;}
  let last=textureDimensions(src)-1u;
  var sum=vec4f(0);
  for(var i=0u;i<4u;i++){
    let c=textureLoad(src,min(id.xy*2u+vec2u(i&1u,i>>1u),last),0);
    sum+=vec4f(select(light(c.rgb),c.rgb,isLinear),c.a);
  }
  sum*=.25;
  textureStore(dst,id.xy,vec4f(select(code(sum.rgb),sum.rgb,isLinear),sum.a));
}`

type Kind={normal?:boolean,flip?:boolean,linear?:boolean,flat?:boolean}
const pipelines=new Map<string,Promise<any>>()
let shader:any,sampler:any
function pipeline(entryPoint:string,constants:Record<string,number>){
  const key=entryPoint+JSON.stringify(constants)
  if(!pipelines.has(key)){
    shader??=device.createShaderModule({code:WGSL})
    pipelines.set(key,device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint,constants}}))
  }
  return pipelines.get(key)!
}

// Unfold the planes at the wanted size and average every smaller level in linear light.
async function chain(picture:ImageBitmap,width:number,height:number,planes:number,kind:Kind,grain?:{sample:ImageBitmap,amp:number[],full:number}){
  const {normal,flip,linear,flat}=kind
  sampler??=device.createSampler({magFilter:'linear',minFilter:'linear'})
  const [compose,halve]=await Promise.all([
    grain?pipeline('regrow',{planes,isNormal:+!!normal,full:grain.full,amp0:grain.amp[0],amp1:grain.amp[1]}):pipeline('compose',{planes,isNormal:+!!normal,flip:+!!flip}),flat?undefined:pipeline('halve',{isLinear:+!!(normal||linear)})
  ])
  const upload=(image:ImageBitmap)=>{
    const texture=device.createTexture({size:[image.width,image.height],format:'rgba8unorm',usage:0x16})
    device.queue.copyExternalImageToTexture({source:image},{texture},[image.width,image.height])
    return texture
  }
  const source=upload(picture),sample=grain&&upload(grain.sample)
  const mipLevelCount=flat?1:Math.log2(Math.max(width,height))+1
  const out=device.createTexture({label:'picture',size:[width,height],format:'rgba8unorm',mipLevelCount,usage:0x0d})
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass()
  for(let i=0;i<mipLevelCount;i++){
    const run=i?halve:compose
    pass.setPipeline(run)
    pass.setBindGroup(0,device.createBindGroup({layout:run.getBindGroupLayout(0),entries:[
      {binding:0,resource:i?out.createView({baseMipLevel:i-1,mipLevelCount:1}):source.createView()},
      {binding:1,resource:out.createView({baseMipLevel:i,mipLevelCount:1})},
      ...i?[]:[{binding:2,resource:sampler}],
      ...i||!sample?[]:[{binding:3,resource:sample.createView()}]
    ]}))
    pass.dispatchWorkgroups(Math.ceil((width>>i||1)/8),Math.ceil((height>>i||1)/8))
  }
  pass.end()
  device.queue.submit([encoder.finish()])
  source.destroy()
  sample?.destroy()
  return out
}

async function finish(out:any,kind:Kind,planes:number,into?:any,calm=false){
  if(native)return encodeChain(device,out,kind.normal?'normal':planes>1?'colorWithAlpha':'color',!(kind.normal||kind.linear),into,calm)
  // Without native blocks the levels are used as they are.
  if(kind.normal||kind.linear)return out
  const {width,height,mipLevelCount}=out
  const target=into??device.createTexture({size:[width,height],format:'rgba8unorm-srgb',mipLevelCount,usage:0x06})
  const encoder=device.createCommandEncoder()
  for(let i=0;i<mipLevelCount;i++)encoder.copyTextureToTexture({texture:out,mipLevel:i},{texture:target,mipLevel:i},[width>>i||1,height>>i||1])
  device.queue.submit([encoder.finish()])
  out.destroy()
  return target
}

const base=import.meta.env.BASE_URL+'textures/'
async function bitmap(path:string,priority:RequestPriority='high'){
  const r=await grab(base+path+'.webp',priority)
  if(!r.ok)throw Error('Missing picture '+path)
  return createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
}

// Pictures with more than 1024 texels across.
const large=new Set(['concrete_floor_worn_001','concrete_floor_worn_001-normal','granite','upholstery','leaves','leaves-form'])
const kindOf=(name:string):Kind=>({normal:name.endsWith('-normal'),flip:name.startsWith('leaves'),linear:name==='leaves-form'})
type Upgrade={texture:any,width:number}
const upgrades=new Map<string,Upgrade>()

// The first picture is 512 texels wide, inside a texture of the full size.
export async function readTexture(name:string):Promise<T.Texture>{
  if(name==='sunrise'||name==='summer')return readSky(name)
  const kind=kindOf(name),full=large.has(name)?2048:1024
  const [small]=await Promise.all([bitmap('start/'+name),adapter])
  // Memory is short on a machine without native blocks: it keeps half the width.
  const width=native?full:full/2,planes=small.height/small.width
  const texture=await finish(await chain(small,width,width,planes,kind),kind,planes)
  small.close()
  if(width>512)upgrades.set(name,{texture,width})
  const map=external(name,texture,width,width)
  if(kind.normal)map.format=T.RED_GREEN_RGTC2_Format as unknown as T.PixelFormat
  else if(!kind.linear)map.colorSpace=T.SRGBColorSpace
  if(!kind.flip)map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=isMobile||name.startsWith('leaves')?4:8
  return map
}

function external(name:string,texture:any,width:number,height:number){
  const map=new T.ExternalTexture(texture)
  ;(map as unknown as {image:{width:number,height:number}}).image={width,height}
  map.name=name
  map.magFilter=map.minFilter=T.LinearFilter
  map.generateMipmaps=false
  map.flipY=false
  const dispose=map.dispose.bind(map)
  map.dispose=()=>{texture.destroy();dispose()}
  return map
}

// A sky is its light in half floats, 512 across, times fine detail in stops (skyTexel in daylight.ts).
async function readSky(name:string){
  const [detail,light]=await Promise.all([bitmap(name),grab(base+name+'.sky').then(r=>{
    if(!r.ok)throw Error('Missing sky '+name)
    return r.arrayBuffer()
  }).then(unzip),adapter])
  const kind={linear:true,flat:true},{width,height}=detail
  const texture=await finish(await chain(detail,width,height,1,kind),kind,1)
  detail.close()
  const map=external(name,texture,width,height)
  map.wrapS=T.RepeatWrapping
  const glow=new T.DataTexture(unpackField(light,512,3),512,256,T.RGBAFormat,T.HalfFloatType)
  glow.wrapS=T.RepeatWrapping
  glow.minFilter=glow.magFilter=T.LinearFilter
  glow.needsUpdate=true
  map.userData.glow=glow
  return map
}

// Bring in the full pictures, those of the era on screen first. They replace the blocks
// in place, so materials and compiled passes keep the texture they have.
let refining:Promise<void>|undefined
export function refineTextures(wanted:()=>string[]){
  return refining??=(async()=>{
    const coming:{name:string,upgrade:Upgrade,picture:Promise<ImageBitmap|undefined>,sample?:Promise<ImageBitmap|undefined>}[]=[]
    while(upgrades.size||coming.length){
      while(coming.length<4&&upgrades.size){
        const name=wanted().find(n=>upgrades.has(n))??upgrades.keys().next().value!
        const upgrade=upgrades.get(name)!
        upgrades.delete(name)
        const get=(path:string)=>bitmap(path,'low').catch(error=>{console.warn('Detail unavailable',name,error);return undefined})
        coming.push(name in grains?{name,upgrade,picture:get('start/'+name),sample:get('grain/'+name)}:{name,upgrade,picture:get(name)})
      }
      const {name,upgrade:{texture,width},picture,sample}=coming.shift()!,[full,grain]=await Promise.all([picture,sample])
      if(!full||sample&&!grain)continue
      const kind=kindOf(name),planes=full.height/full.width
      await nextFrame()
      await finish(await chain(full,width,width,planes,kind,grain&&{sample:grain,amp:grains[name],full:large.has(name)?2048:1024}),kind,planes,texture,true)
      full.close()
      grain?.close()
      performance.mark('station-detail-'+name)
    }
  })().finally(()=>{refining=undefined})
}
