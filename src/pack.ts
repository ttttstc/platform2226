// Compact forms of the station's large files, for scripts/pack-start.mjs and the
// browser alike. Numbers become small differences whose bytes are kept in separate
// planes; zstd does the rest.
export const zigzag=(v:number)=>(v<<1)^(v>>31)
const back=(v:number)=>(v>>>1)^-(v&1)

// Half-float RGBA rows. Differences run down the columns, red and blue relative to
// green. `drop` low mantissa bits are rounded away (4 leaves less than 0.8 % error).
export function packField(data:Uint16Array,columns:number,drop:number){
  const rows=data.length/4/columns,n=columns*rows
  if(!Number.isInteger(rows))throw Error('Invalid field')
  const out=new Uint8Array(n*6),top=0x7bff>>drop
  const q=[1,0,2].map(c=>Int32Array.from({length:n},(_,i)=>Math.min(top,(data[i*4+c]+(drop?1<<drop-1:0))>>drop)))
  for(const c of [1,2])for(let i=0;i<n;i++)q[c][i]-=q[0][i]
  let k=0
  for(const v of q){
    let last=0
    for(let x=0;x<columns;x++)for(let y=0;y<rows;y++){
      const i=y*columns+x,d=zigzag(v[i]-(y?last:x?v[x-1]:0))
      last=v[i];out[k]=d;out[k+n]=d>>8;k++
    }
    k+=n
  }
  return out
}
export function unpackField(bytes:Uint8Array,columns:number,drop:number){
  const n=bytes.length/6,rows=n/columns,out=new Uint16Array(n*4)
  for(let p=0;p<3;p++){
    const c=[1,0,2][p]
    let k=p*n*2,first=0
    for(let x=0;x<columns;x++){
      let v=first
      for(let y=0;y<rows;y++){
        v+=back(bytes[k]|bytes[k+n]<<8);k++
        if(!y)first=v
        out[(y*columns+x)*4+c]=v
      }
    }
  }
  for(let i=0;i<out.length;i+=4){
    const g=out[i+1]
    out[i]=out[i]+g<<drop;out[i+1]=g<<drop;out[i+2]=out[i+2]+g<<drop;out[i+3]=0x3c00
  }
  return out
}

// A GLB whose shapes are stored on a grid of 1/16 mm, with normals folded onto an
// octahedron in 1/2047 steps. Triangles count back from the newest vertex.
type Accessor={bufferView:number,byteOffset?:number,componentType:number,count:number,type:string}
type Gltf={accessors:Accessor[],bufferViews:{byteOffset?:number,byteLength:number,byteStride?:number,buffer:number,target?:number}[],
  buffers:{byteLength:number}[],meshes:{primitives:{attributes:Record<string,number>,indices:number}[]}[]}
type Kind='P'|'N'|'T'|'I'
const grid=16384,fold=2047
const parts={P:9,N:4,T:8,I:0} as const

export function packKit(glb:Uint8Array){
  const view=new DataView(glb.buffer,glb.byteOffset,glb.byteLength),head=view.getUint32(12,true)
  const gltf=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+head))) as Gltf,bin=glb.subarray(28+head)
  const kinds:(Kind|undefined)[]=[]
  for(const {primitives} of gltf.meshes)for(const {attributes,indices} of primitives){
    for(const name in attributes)kinds[attributes[name]]=({POSITION:'P',NORMAL:'N',TEXCOORD_0:'T'} as const)[name]
    kinds[indices]='I'
  }
  const streams:Record<Kind,number[]>={P:[],N:[],T:[],I:[]}
  gltf.accessors.forEach((a,id)=>{
    const kind=kinds[id],v=gltf.bufferViews[a.bufferView]
    if(!kind||v.byteStride)throw Error('Unexpected accessor '+id)
    const size=kind==='I'?1:kind==='T'?2:3,wide=a.componentType!==5123,from=(v.byteOffset??0)+(a.byteOffset??0)
    const raw=new Uint8Array(bin.subarray(from,from+a.count*size*(wide?4:2))).buffer,out=streams[kind]
    if(kind==='I'){
      let next=0
      for(const i of wide?new Uint32Array(raw):new Uint16Array(raw)){out.push(next-i);if(i>=next)next=i+1}
      return
    }
    const f=new Float32Array(raw)
    if(kind==='T'){for(const u of new Int32Array(raw))out.push(u);return}
    const last=[0,0,0]
    for(let i=0;i<f.length;i+=3){
      let q:number[]
      if(kind==='P')q=[0,1,2].map(k=>Math.round(f[i+k]*grid))
      else{
        const s=Math.abs(f[i])+Math.abs(f[i+1])+Math.abs(f[i+2])||1
        let x=f[i]/s,y=f[i+1]/s
        if(f[i+2]<0)[x,y]=[(1-Math.abs(y))*(x<0?-1:1),(1-Math.abs(x))*(y<0?-1:1)]
        q=[Math.round(x*fold),Math.round(y*fold)]
      }
      q.forEach((v,k)=>{
        if(Math.abs(v-last[k])>=1<<23)throw Error('Shape too large')
        out.push(zigzag(v-last[k]));last[k]=v
      })
    }
  })
  // The unpacked file gives every accessor a view of its own.
  let end=0
  const views=gltf.accessors.map((a,id)=>{
    const kind=kinds[id]!,byteLength=a.count*(kind==='I'?(a.componentType===5123?2:4):kind==='T'?8:12)
    const view={buffer:0,byteOffset:end,byteLength,target:kind==='I'?34963:34962}
    end+=byteLength+3&~3;a.bufferView=id;delete a.byteOffset
    return view
  })
  gltf.bufferViews=views;gltf.buffers=[{byteLength:end}]
  const json=new TextEncoder().encode(JSON.stringify(gltf)),order=new TextEncoder().encode(kinds.join(''))
  const planes=(v:number[],step:number,bytes:number)=>{
    // step components of `bytes` bytes, each byte in a plane of its own
    const n=v.length/step,out=new Uint8Array(v.length*bytes)
    for(let i=0;i<n;i++)for(let k=0;k<step;k++)for(let b=0;b<bytes;b++)out[(k*bytes+b)*n+i]=v[i*step+k]>>>8*b
    return out
  }
  const wide=streams.I.some(v=>zigzag(v)>65535)?3:2
  const body=[planes(streams.P,3,3),planes(streams.N,2,2),planes(streams.T,2,4),planes(streams.I.map(zigzag),1,wide)]
  const header=new Uint32Array([json.length,order.length,streams.P.length/3,streams.N.length/2,streams.T.length/2,streams.I.length,wide,end])
  const all=[new Uint8Array(header.buffer),json,order,...body],out=new Uint8Array(all.reduce((s,a)=>s+a.length,0))
  let at=0
  for(const a of all){out.set(a,at);at+=a.length}
  return out
}

export function unpackKit(bytes:Uint8Array){
  const [json,order,np,nn,nt,ni,wide,size]=new Uint32Array(new Uint8Array(bytes.subarray(0,32)).buffer)
  let at=32
  const text=bytes.subarray(at,at+=json),kinds=bytes.subarray(at,at+=order)
  const P=at,N=P+np*parts.P,T=N+nn*parts.N,I=T+nt*parts.T
  const pad=json+3&~3,glb=new ArrayBuffer(28+pad+size),view=new DataView(glb),u8=new Uint8Array(glb)
  ;[0x46546c67,2,glb.byteLength,pad,0x4e4f534a].forEach((v,i)=>view.setUint32(i*4,v,true))
  u8.fill(32,20,20+pad);u8.set(text,20)
  view.setUint32(20+pad,size,true);view.setUint32(24+pad,0x004e4942,true)
  const {accessors}=JSON.parse(new TextDecoder().decode(text)) as Gltf
  let p=0,n=0,t=0,i=0,to=28+pad
  accessors.forEach(({count,componentType},id)=>{
    const kind=String.fromCharCode(kinds[id])
    if(kind==='P'){
      const f=new Float32Array(glb,to,count*3);to+=count*12
      for(let k=0;k<3;k++){
        const a=P+k*3*np
        let v=0
        for(let j=0,o=k;j<count;j++,o+=3){const e=a+p+j;v+=back(bytes[e]|bytes[e+np]<<8|bytes[e+2*np]<<16);f[o]=v/grid}
      }
      p+=count
    }else if(kind==='N'){
      const f=new Float32Array(glb,to,count*3);to+=count*12
      let a=0,b=0
      for(let j=0,o=0;j<count;j++,o+=3){
        const e=N+n+j
        a+=back(bytes[e]|bytes[e+nn]<<8);b+=back(bytes[e+2*nn]|bytes[e+3*nn]<<8)
        let x=a/fold,y=b/fold
        const z=1-Math.abs(x)-Math.abs(y)
        if(z<0){const u=x;x=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(u))*(y<0?-1:1)}
        const l=1/Math.sqrt(x*x+y*y+z*z)
        f[o]=x*l;f[o+1]=y*l;f[o+2]=z*l
      }
      n+=count
    }else if(kind==='T'){
      const f=new Int32Array(glb,to,count*2);to+=count*8
      for(let j=0;j<count*2;j++){
        const e=T+t+(j>>1)+(j&1)*4*nt
        f[j]=bytes[e]|bytes[e+nt]<<8|bytes[e+2*nt]<<16|bytes[e+3*nt]<<24
      }
      t+=count
    }else{
      const short=componentType===5123,f=short?new Uint16Array(glb,to,count):new Uint32Array(glb,to,count)
      let next=0
      for(let j=0;j<count;j++){
        const e=I+i+j,v=next-back(bytes[e]|bytes[e+ni]<<8|(wide>2?bytes[e+2*ni]<<16:0))
        f[j]=v;if(v>=next)next=v+1
      }
      i+=count;to+=count*(short?2:4)+3&~3
    }
  })
  return glb
}
