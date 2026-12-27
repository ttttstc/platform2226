import * as T from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js'
import {
  read, KHR_SUPERCOMPRESSION_ZSTD, VK_FORMAT_BC5_UNORM_BLOCK,
  VK_FORMAT_BC6H_UFLOAT_BLOCK, VK_FORMAT_BC7_SRGB_BLOCK
} from 'ktx-parse'
import { decodeBCToGpuTexture } from './bcDecode'
import { releaseUploadedCpuMemory } from './compress'
import { forceNoBC, isMobile } from './device'

// Native desktop blocks on BC-capable GPUs; automatic WGSL GPU decode fallback
// on mobile GPUs (iOS/Android) that lack `texture-compression-bc`.
const decoder=new ZSTDDecoder()
const formats=new Map<number,T.CompressedPixelFormat>([
  [VK_FORMAT_BC5_UNORM_BLOCK,T.RED_GREEN_RGTC2_Format],
  [VK_FORMAT_BC6H_UFLOAT_BLOCK,T.RGB_BPTC_UNSIGNED_Format],
  [VK_FORMAT_BC7_SRGB_BLOCK,T.RGBA_BPTC_Format]
])

let useNativeBC=true
let gpuDevice:any=null

export function checkTextureSupport(renderer:WebGPURenderer){
  useNativeBC=!forceNoBC && renderer.hasFeature('texture-compression-bc')
  gpuDevice=(renderer.backend as unknown as {device?:unknown}).device ?? null
}

// Fetch and unpack while the browser negotiates the GPU device. Choosing
// native BC or the mobile conversion path still requires the live adapter.
type Upgrade={
  target:T.CompressedTexture|T.ExternalTexture
  tail:{data:Uint8Array,width:number,height:number}[]
}
const upgrades=new Map<string,Upgrade>()
let refining=false
export async function refineTextures(renderer:WebGPURenderer){
  if(refining)return
  refining=true
  try{
    for(const [name,upgrade] of upgrades){
      const {target}=upgrade
      upgrades.delete(name)
      try{
        const full=await readTexture(name,undefined,false,upgrade)
        if(target instanceof T.ExternalTexture){
          performance.mark('station-detail-'+name)
          continue
        }
        if(!(full instanceof T.CompressedTexture))continue
        // Update in place. Compiled reflection passes also retain this GPU allocation.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
        if(full.image.width!==target.image.width)throw Error('Mismatched texture size')
        target.mipmaps=full.mipmaps
        target.needsUpdate=true
        renderer.initTexture(target)
        releaseUploadedCpuMemory(renderer,[],[target])
        performance.mark('station-detail-'+name)
      }catch(error){console.warn('Detail texture unavailable',name,error)}
    }
  }finally{refining=false}
}

export async function readTexture(name:string,adapterReady?:Promise<void>,preview=false,upgrade?:Upgrade):Promise<T.Texture>{
  const small=import.meta.env.PROD&&preview&&name!=='sunrise'&&name!=='summer'
  const url=import.meta.env.BASE_URL+'textures/'+(small?'start/':'')+name+'.ktx2'
  const [bytes]=await Promise.all([
    fetch(url).then(r=>{if(!r.ok)throw Error('読込エラー '+url);return r.arrayBuffer()}),
    decoder.init()
  ])
  const file=read(new Uint8Array(bytes))
  const {pixelWidth:w,pixelHeight:h,vkFormat}=file
  const format=formats.get(vkFormat)
  if(!format||file.supercompressionScheme!==KHR_SUPERCOMPRESSION_ZSTD)
    throw Error('未対応のKTX2形式 '+name)
  const hdr=vkFormat===VK_FORMAT_BC6H_UFLOAT_BLOCK
  const levels=file.levels.map(({levelData,uncompressedByteLength},i)=>{
    const width=Math.max(1,w>>i),height=Math.max(1,h>>i)
    const size=16*Math.ceil(width/4)*Math.ceil(height/4)
    if(uncompressedByteLength!==size)throw Error('KTX2ブロック数エラー '+name)
    const data=decoder.decode(levelData,size)
    if(data.length!==size)throw Error('KTX2展開エラー '+name)
    return {data,width,height}
  })

  // Preserve references to the real preview blocks until their matching
  // detail arrives. GPU upload clears mip.data on the texture's own wrappers.
  const tail=small?levels.map(level=>({...level})):[]
  if(file.keyValue.stationTail){
    if(!upgrade||(w>>levels.length)!==upgrade.tail[0].width)throw Error('Mismatched mip chain '+name)
    levels.push(...upgrade.tail)
  }
  if(small){
    const fullWidth=Number(new TextDecoder().decode(file.keyValue.stationWidth as Uint8Array).replace(/\0/g,''))
    // Reserve the complete mip chain. Replicate native 4x4 blocks in the temporary
    // upper levels, then replace them with the original blocks after first paint.
    if(![1024,2048,4096].includes(fullWidth))throw Error('Invalid preview size '+name)
    while(levels[0].width<fullWidth){
      const parent=levels[0],width=parent.width*2,height=parent.height*2
      const src=new Uint32Array(parent.data.buffer,parent.data.byteOffset,parent.data.byteLength/4)
      const dst=new Uint32Array(width*height/4)
      for(let i=0;i<dst.length;i+=4){
        const j=(i%width>>3)*4+(Math.floor(i/(width*2))*(width>>1))
        dst[i]=src[j];dst[i+1]=src[j+1];dst[i+2]=src[j+2];dst[i+3]=src[j+3]
      }
      levels.unshift({data:new Uint8Array(dst.buffer),width,height})
    }
  }
  if(adapterReady)await adapterReady
  if(!useNativeBC && gpuDevice){
    const kind=vkFormat===VK_FORMAT_BC5_UNORM_BLOCK?'bc5':hdr?'bc6h':'bc7'
    const output=upgrade?.target instanceof T.ExternalTexture?upgrade.target:undefined
    const decoded=await decodeBCToGpuTexture(gpuDevice,kind,levels,isMobile || !useNativeBC,output?.sourceTexture)
    if(output)return output
    const map=new T.ExternalTexture(decoded.gpuTexture)
    ;(map as unknown as {image:{width:number,height:number}}).image={width:decoded.width,height:decoded.height}
    map.name=name
    map.colorSpace=hdr?T.LinearSRGBColorSpace:vkFormat===VK_FORMAT_BC7_SRGB_BLOCK?T.SRGBColorSpace:T.NoColorSpace
    map.wrapS=T.RepeatWrapping
    map.generateMipmaps=false
    map.flipY=false
    if(hdr){
      map.minFilter=T.LinearFilter
      map.magFilter=T.LinearFilter
    }else{
      map.wrapT=T.RepeatWrapping
      map.minFilter=decoded.mipLevelCount>1?T.LinearMipmapLinearFilter:T.LinearFilter
      map.magFilter=T.LinearFilter
      map.anisotropy=isMobile?4:16
    }
    // The no-BC path already omits the largest mip. If the remaining
    // chain is wholly present, do not request or re-decode unused blocks.
    if(small&&decoded.width>tail[0].width)upgrades.set(name,{target:map,tail})
    const origDispose=map.dispose.bind(map)
    map.dispose=()=>{decoded.gpuTexture.destroy();origDispose()}
    return map
  }

  const map=new T.CompressedTexture(levels,levels[0].width,levels[0].height,format)
  map.name=name
  map.colorSpace=hdr?T.LinearSRGBColorSpace:vkFormat===VK_FORMAT_BC7_SRGB_BLOCK?T.SRGBColorSpace:T.NoColorSpace
  map.wrapS=T.RepeatWrapping
  if(hdr)map.minFilter=T.LinearFilter
  else{
    map.wrapT=T.RepeatWrapping
    map.anisotropy=8
  }
  map.needsUpdate=true
  if(small)upgrades.set(name,{target:map,tail})
  return map
}
