// node scripts/trim-ktx2.mjs <file.ktx2>...
// Halve a texture by dropping its largest mip. Levels in a KTX2 file are compressed
// one by one, so the remaining ones are copied untouched and nothing is encoded twice.
import {readFileSync,writeFileSync} from 'node:fs'
for(const path of process.argv.slice(2)){
  const b=readFileSync(path)
  if(b.toString('latin1',1,7)!=='KTX 20')throw Error('Not KTX2: '+path)
  const width=b.readUInt32LE(20),height=b.readUInt32LE(24),levels=b.readUInt32LE(40),scheme=b.readUInt32LE(44)
  if(width<=1024||levels<2){console.log(path,width+'x'+height,'left alone');continue}
  if(scheme===1)throw Error('Shared codebook, cannot drop a level: '+path)
  const at=i=>80+24*i
  const old=Array.from({length:levels},(_,i)=>({offset:Number(b.readBigUInt64LE(at(i))),size:Number(b.readBigUInt64LE(at(i)+8)),raw:b.readBigUInt64LE(at(i)+16)}))
  const metaStart=at(levels),metaEnd=Math.min(...old.map(l=>l.offset))
  const head=Buffer.concat([b.subarray(0,at(0)),b.subarray(at(1),metaStart),b.subarray(metaStart,metaEnd)])
  head.writeUInt32LE(width>>1,20);head.writeUInt32LE(Math.max(1,height>>1),24);head.writeUInt32LE(levels-1,40)
  for(const field of [48,56])if(head.readUInt32LE(field+4))head.writeUInt32LE(head.readUInt32LE(field)-24,field)
  if(head.readBigUInt64LE(72))head.writeBigUInt64LE(head.readBigUInt64LE(64)-24n,64)
  // Uncompressed blocks must stay 16-byte aligned; supercompressed ones need no alignment.
  const parts=[head];let end=head.length
  for(let i=levels-1;i>=1;i--){
    const pad=scheme===0?(16-end%16)%16:0
    if(pad){parts.push(Buffer.alloc(pad));end+=pad}
    const l=old[i];parts.push(b.subarray(l.offset,l.offset+l.size))
    head.writeBigUInt64LE(BigInt(end),at(i-1));head.writeBigUInt64LE(BigInt(l.size),at(i-1)+8);head.writeBigUInt64LE(l.raw,at(i-1)+16)
    end+=l.size
  }
  const out=Buffer.concat(parts)
  writeFileSync(path,out)
  console.log(path,width+'x'+height,'->',(width>>1)+'x'+(height>>1),(b.length/1e6).toFixed(2),'->',(out.length/1e6).toFixed(2),'MB')
}
