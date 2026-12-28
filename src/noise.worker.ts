import { bankField } from './pools'
import { random } from './random'

const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v))
const lerp=(a:number,b:number,t:number)=>(1-t)*a+t*b
const smoothstep=(v:number,lo:number,hi:number)=>{const t=clamp((v-lo)/(hi-lo),0,1);return t*t*(3-2*t)}

// A seamless breakup field. Branching cracks and the broad lower-frequency
// weather pattern use different scales so consecutive slabs age differently.
export function decayField(){
  const n=1024,rng=random(101027)
  const canvas=new OffscreenCanvas(n,n)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  function fracture(x:number,y:number,a:number,d:number,w:number){
    for(let i=0;i<d;i++){
      a+=(rng()-.5)*1.18
      const px=x+Math.cos(a)*(3+15*rng()),py=y+Math.sin(a)*(3+15*rng())
      ctx.lineWidth=w*(1-i/d)+.36
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);ctx.stroke()
      if(w>1.12 && rng()<.17)fracture(px,py,a+(rng()<.5?-1:1),12+rng()*8,w*.52)
      x=px;y=py
    }
  }
  for(let i=0;i<22;i++)fracture(n*rng(),n*rng(),rng()*6.28,17+33*rng(),.97+3*rng())
  const data=ctx.getImageData(0,0,n,n).data
  const arr=new Uint8Array(data.length)
  const sum=new Float32Array(n*n)
  for(let j=0;j<8;j++){
    const k=4<<j,step=n/k
    const field=new Float32Array(k*k)
    for(let i=0;i<field.length;i++)field[i]=rng()-.5
    // The two axes share the same sample positions for every row and column.
    const lo=new Uint16Array(n),hi=new Uint16Array(n),blend=new Float64Array(n)
    for(let i=0;i<n;i++){
      lo[i]=Math.floor(i/step);hi[i]=(lo[i]+1)%k
      blend[i]=smoothstep(i/step-lo[i],0,1)
    }
    const weight=158*Math.pow(.694,j)
    for(let y=0;y<n;y++){
      const a=lo[y]*k,b=hi[y]*k,v=blend[y]
      for(let x=0;x<n;x++){
        const x0=lo[x],x1=hi[x],u=blend[x]
        sum[y*n+x]+=weight*lerp(lerp(field[a+x0],field[a+x1],u),
          lerp(field[b+x0],field[b+x1],u),v)
      }
    }
  }
  for(let i=0;i<sum.length;i++){
    arr[4*i]=clamp(128+sum[i],0,255)
    arr[4*i+1]=data[4*i+3]
    arr[4*i+2]=rng()*255
    arr[4*i+3]=255
  }
  return arr
}

// Periodic wave slopes. Trace a regular sheet of rays through those slopes
// onto a receiver below, concentrating light where refracted rays converge.
// RG stores direction, B stores the resulting caustic intensity.
export function waveField(){
  const n=384
  const rng=random(51512)
  const dx=new Float32Array(n*n),dz=new Float32Array(n*n)
  const light=new Float32Array(n*n)
  const data=new Uint8Array(n*n*4)
  const ix=(x:number,y:number)=>((x+n)%n)+((y+n)%n)*n
  for(let i=0;i<26;i++){
    const a=rng()*6.283,frequency=2+rng()**1.55*21
    const kx=Math.round(Math.cos(a)*frequency),ky=Math.round(Math.sin(a)*frequency)
    const phi=rng()*6.283,weight=.33/(1+frequency*.025)
    // Integer wave vectors repeat the same phase across a whole diagonal.
    // Keep the original (unwrapped) arguments and double precision.
    const offset=(Math.max(0,-kx)+Math.max(0,-ky))*(n-1)
    const slopes=new Float64Array((Math.abs(kx)+Math.abs(ky))*(n-1)+1)
    for(let j=0;j<slopes.length;j++)slopes[j]=weight*Math.sin((j-offset)*2*Math.PI/n+phi)
    for(let z=0;z<n;z++){
      for(let x=0;x<n;x++){
        const w=slopes[offset+kx*x+ky*z]
        dx[z*n+x]+=w*kx/frequency
        dz[z*n+x]+=w*ky/frequency
      }
    }
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x
    const u=x-dx[i]*6.4,v=z-dz[i]*6.4
    const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b
    light[ix(a,b)]+=(1-s)*(1-t)
    light[ix(a+1,b)]+=s*(1-t)
    light[ix(a,b+1)]+=(1-s)*t
    light[ix(a+1,b+1)]+=s*t
    data[i*4]=clamp(128+dx[i]*66,0,255)
    data[i*4+1]=clamp(128+dz[i]*66,0,255)
    data[i*4+3]=255
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x
    const sum=light[i]*4+light[ix(x-1,z)]+light[ix(x+1,z)]+light[ix(x,z+1)]+light[ix(x,z-1)]
    data[i*4+2]=Math.min(255,sum*5.6)
  }
  return data
}

// R broad stains, G finer mottling, B distance to a crack, A grain.
// R, G and A are histogram-equalised: a threshold of .4 covers 40% of the area.
export function grungeField(){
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
  return data
}

const fields={grunge:grungeField,decay:decayField,waves:waveField,bank:bankField}
self.onmessage=({data}:MessageEvent<(keyof typeof fields)[]>)=>{
  for(const name of data){
    const field=fields[name]()
    self.postMessage({name,field},{transfer:[field.buffer]})
  }
}
