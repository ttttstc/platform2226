// node scripts/webp.mjs [name]... : make the pictures the page downloads (public/textures) out of
// the KTX2 masters (sources/textures). Chrome does the WebP coding.
// A picture holds the colour above and its alpha below, or X above and Y below for a normal map,
// so that nothing is stored in halved chroma or in lossless alpha. start/ has the 512 px versions.
// Stone and concrete travel as start/ plus grain/: a small sample of what 512 texels cannot hold and
// how strong it is from place to place. src/pictures.ts lays the sample out again at the full size.
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {zstdDecompressSync} from 'node:zlib'
import {chromium} from 'playwright-core'
import {read} from 'ktx-parse'
import {packField} from '../src/pack.ts'
import {squeeze} from './squeeze.mjs'
import {grains,sampleSize,cellSize,gainSize,gainRange} from '../src/grains.ts'

const from='sources/textures/',to='public/textures/'
// The lowest quality that keeps this many dB of the master, within these bounds.
const wanted=39.5,steps=[.74,.8,.85,.9]
// The weave of this cloth hides what the coder leaves out.
const woven=new Set(['upholstery'])
// The skies are smooth. A small half-float picture has their light; the WebP has
// what is left, in stops, on a scale that is finest around zero (see skyTexel in daylight.ts).
const skyBase=512,skyRange=5,floor=.002
for(const folder of ['start','grain'])mkdirSync(to+folder,{recursive:true})

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']})
const page=await browser.newPage()
await page.route('**/blank',r=>r.fulfill({contentType:'text/html',body:'<body>'}))
await page.goto('http://localhost/blank')
await page.evaluate(async()=>{
  const adapter=await navigator.gpu.requestAdapter()
  const device=await adapter.requestDevice({requiredFeatures:['texture-compression-bc'],requiredLimits:{maxBufferSize:adapter.limits.maxBufferSize}})
  const module=device.createShaderModule({code:`@group(0) @binding(0) var t:texture_2d<f32>;
    @vertex fn v(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(f32(i&1)*4-1,f32(i>>1)*4-1,0,1);}
    @fragment fn f(@builtin(position) p:vec4f)->@location(0) vec4f{return textureLoad(t,vec2i(p.xy),0);}`})
  const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
  const text=async blob=>new Promise(done=>{const r=new FileReader();r.onload=()=>done(r.result.split(',')[1]);r.readAsDataURL(blob)})
  async function pixels(blocks,w,h,format,target){
    const wide=target==='rgba32float'?16:4
    const source=device.createTexture({size:[w,h],format,usage:6}),out=device.createTexture({size:[w,h],format:target,usage:17})
    device.queue.writeTexture({texture:source},bytes(blocks),{bytesPerRow:w*4},[w,h])
    const pipeline=device.createRenderPipeline({layout:'auto',vertex:{module},fragment:{module,targets:[{format:target}]}})
    const encoder=device.createCommandEncoder(),pass=encoder.beginRenderPass({colorAttachments:[{view:out.createView(),loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(pipeline)
    pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:source.createView()}]}))
    pass.draw(3);pass.end()
    const buffer=device.createBuffer({size:w*h*wide,usage:9})
    encoder.copyTextureToBuffer({texture:out},{buffer,bytesPerRow:w*wide},[w,h])
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(1)
    const data=buffer.getMappedRange().slice(0)
    for(const o of [source,out,buffer])o.destroy()
    return data
  }
  async function encode(data,w,h,steps,wanted){
    const canvas=new OffscreenCanvas(w,h),c=canvas.getContext('2d',{willReadFrequently:true})
    for(const quality of steps){
      c.putImageData(new ImageData(data,w,h),0,0)
      const blob=await canvas.convertToBlob({type:'image/webp',quality})
      c.drawImage(await createImageBitmap(blob),0,0)
      const got=c.getImageData(0,0,w,h).data
      let e=0
      for(let i=0;i<got.length;i++)if(i%4<3)e+=(got[i]-data[i])**2
      const db=10*Math.log10(65025/(e/(w*h*3)))
      if(db>=wanted||quality===steps.at(-1))return {quality,db,webp:await text(blob)}
    }
  }
  window.surface=async(blocks,w,normal,steps,wanted)=>{
    const p=new Uint8ClampedArray(await pixels(blocks,w,w,normal?'bc5-rg-unorm':'bc7-rgba-unorm','rgba8unorm'))
    const n=w*w*4
    let opaque=!normal
    for(let i=3;opaque&&i<n;i+=4)if(p[i]<250)opaque=false
    const h=opaque?w:w*2,out=new Uint8ClampedArray(w*h*4).fill(255)
    for(let i=0;i<n;i+=4){
      for(let k=0;k<3;k++)out[i+k]=p[i+(normal?0:k)]
      if(!opaque)for(let k=0;k<3;k++)out[n+i+k]=p[i+(normal?1:3)]
    }
    return {h,...await encode(out,w,h,steps,wanted)}
  }
  // What the small picture lost, as a grey sample from the most even part of the surface.
  window.grain=async(full,small,[S,cell,G,range],window)=>{
    const load=async text=>{
      const i=await createImageBitmap(new Blob([bytes(text)])),c=new OffscreenCanvas(i.width,i.height).getContext('2d',{willReadFrequently:true})
      c.drawImage(i,0,0)
      return {w:i.width,h:i.height,d:c.getImageData(0,0,i.width,i.height).data}
    }
    const a=await load(full),s=await load(small),N=a.w,planes=a.h/N,m=N/s.w,B=N/G,span=Math.ceil(S/B)
    const light=(d,i)=>d[i]*.3+d[i+1]*.59+d[i+2]*.11
    const lost=[],gain=[]
    for(let k=0;k<planes;k++){
      const e=new Float32Array(N*N),g=new Float32Array(G*G)
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){
        const u=(x+.5)/m-.5,v=(y+.5)/m-.5,x0=Math.floor(u),y0=Math.floor(v),fx=u-x0,fy=v-y0
        const at=(p,q)=>light(s.d,(((q+s.w)%s.w+k*s.w)*s.w+(p+s.w)%s.w)*4)
        e[y*N+x]=light(a.d,((y+k*N)*N+x)*4)-(at(x0,y0)*(1-fx)+at(x0+1,y0)*fx)*(1-fy)-(at(x0,y0+1)*(1-fx)+at(x0+1,y0+1)*fx)*fy
        g[Math.floor(y/B)*G+Math.floor(x/B)]+=e[y*N+x]**2/B/B
      }
      lost.push(e);gain.push(g.map(Math.sqrt))
    }
    if(!window){
      const usual=gain.map(g=>[...g].sort((p,q)=>p-q)[G*G>>1])
      let best=1/0
      for(let j=0;j+span<=G;j+=2)for(let i=0;i+span<=G;i+=2){
        let e=0
        for(let k=0;k<planes;k++)for(let y=0;y<span;y++)for(let x=0;x<span;x++)e+=Math.abs(Math.log((gain[k][(j+y)*G+i+x]+.3)/(usual[k]+.3)))
        if(e<best){best=e;window=[i*B,j*B]}
      }
    }
    const h=S*planes+G,out=new Uint8ClampedArray(S*h*4).fill(255),amp=[]
    const put=(i,v)=>{out[i*4]=out[i*4+1]=out[i*4+2]=v}
    for(let i=0;i<S*h;i++)put(i,128)
    for(let k=0;k<planes;k++){
      const t=new Float32Array(S*S)
      for(let y=0;y<S;y++)for(let x=0;x<S;x++)t[y*S+x]=lost[k][(window[1]+y)*N+window[0]+x]
      const mean=t.reduce((p,q)=>p+q)/t.length,sd=Math.sqrt(t.reduce((p,q)=>p+(q-mean)**2,0)/t.length)
      const top=Math.max(8,Math.ceil([...t].map(v=>Math.abs(v-mean)).sort((p,q)=>p-q)[Math.floor(t.length*.999)]))
      amp.push(top)
      t.forEach((v,i)=>put(k*S*S+i,128+(v-mean)/top*127))
      for(let y=0;y<G;y++)for(let x=0;x<G;x++)put((S*planes+y)*S+k*G+x,gain[k][y*G+x]/Math.max(sd,.01)/range*255)
    }
    return {amp,window,...await encode(out,S,h,[.8],0)}
  }
  window.sky=async(blocks,w,h,bw,range,floor)=>{
    const v=new Float32Array(await pixels(blocks,w,h,'bc6h-rgb-ufloat','rgba32float'))
    const s=w/bw,bh=h/s,base=new Float32Array(bw*bh*4).fill(1)
    for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)for(let c=0;c<3;c++){
      let sum=0
      for(let j=0;j<s;j++)for(let i=0;i<s;i++)sum+=v[((y*s+j)*w+x*s+i)*4+c]
      // As stored: half floats without their last three bits.
      const f=new Float32Array(1),u=new Uint32Array(f.buffer);f[0]=sum/s/s
      u[0]=(u[0]+(1<<15))&~0xffff
      base[(y*bw+x)*4+c]=f[0]
    }
    const out=new Uint8ClampedArray(w*h*4).fill(255)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){
      const u=(x+.5)/s-.5,t=Math.min(bh-1,Math.max(0,(y+.5)/s-.5)),x0=Math.floor(u),y0=Math.floor(t),fx=u-x0,fy=t-y0
      const at=(a,b)=>base[(Math.min(bh-1,b)*bw+(a+bw)%bw)*4+c]
      const smooth=(at(x0,y0)*(1-fx)+at(x0+1,y0)*fx)*(1-fy)+(at(x0,y0+1)*(1-fx)+at(x0+1,y0+1)*fx)*fy
      const stops=Math.log2((v[(y*w+x)*4+c]+floor)/(smooth+floor))
      out[(y*w+x)*4+c]=128+127*Math.max(-1,Math.min(1,Math.asinh(2*stops)/Math.asinh(2*range)))
    }
    return {base:[...base],...await encode(out,w,h,[.9],0)}
  }
})

const half=v=>{
  const f=new Float32Array([v]),u=new Uint32Array(f.buffer)[0],e=(u>>>23&255)-112
  return e<=0?0:e>30?0x7bff:e<<10|u>>>13&1023
}
const only=process.argv.slice(2),windows={}
let total=0
for(const file of readdirSync(from)){
  const name=file.replace('.ktx2','')
  if(only.length&&!only.includes(name))continue
  const {levels,pixelWidth:w,pixelHeight:h,vkFormat}=read(new Uint8Array(readFileSync(from+file)))
  const blocks=i=>zstdDecompressSync(levels[i].levelData).toString('base64')
  const put=(path,text)=>{const b=Buffer.from(text,'base64');writeFileSync(to+path,b);total+=b.length;return (b.length/1e3).toFixed(0)+' kB'}
  if(vkFormat===143){
    const r=await page.evaluate(a=>sky(...a),[blocks(0),w,h,skyBase,skyRange,floor])
    const base=squeeze(packField(Uint16Array.from(r.base,half),skyBase,3))
    writeFileSync(to+name+'.sky',base);total+=base.length
    console.log(name,w+'x'+h,put(name+'.webp',r.webp),'+',(base.length/1e3).toFixed(0)+' kB',r.db.toFixed(1)+' dB')
    continue
  }
  const normal=vkFormat===141,small=levels.findIndex((_,i)=>w>>i===512)
  const full=await page.evaluate(a=>surface(...a),[blocks(0),w,normal,woven.has(name)?[.7]:steps,wanted])
  const start=await page.evaluate(a=>surface(...a),[blocks(small),512,normal,[.74],0])
  if(name in grains){
    const twin=normal?windows[name.replace('-normal','')]:undefined
    const r=await page.evaluate(a=>grain(...a),[full.webp,start.webp,[sampleSize,cellSize,gainSize,gainRange],twin?.size===w?twin.at:null])
    windows[name]={size:w,at:r.window}
    // Kept in src/grains.ts by hand: the page needs them before the sample arrives.
    if(''+grains[name]!==''+r.amp)console.warn('src/grains.ts:',name,'should be',r.amp)
    console.log(name.padEnd(32),w+'x'+full.h,'grain',put('grain/'+name+'.webp',r.webp),'instead of',(full.webp.length*.75/1e3).toFixed(0)+' kB','start',put('start/'+name+'.webp',start.webp))
    continue
  }
  console.log(name.padEnd(32),w+'x'+full.h,'q'+full.quality*100,full.db.toFixed(1)+' dB',put(name+'.webp',full.webp),'start',put('start/'+name+'.webp',start.webp))
}
console.log('total',(total/1e6).toFixed(1),'MB')
await browser.close()
