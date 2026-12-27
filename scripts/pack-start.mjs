import { readFileSync,writeFileSync,mkdirSync,readdirSync,rmSync } from 'node:fs'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { read,write } from 'ktx-parse'
import { transposeProbes } from '../src/probeLayout.ts'

// Keep the original BC blocks and all smaller mips. No second texture encoding.
const out='dist/textures/start/'
mkdirSync(out,{recursive:true})
for(const name of readdirSync('dist/textures')){
  if(!name.endsWith('.ktx2')||['sunrise.ktx2','summer.ktx2'].includes(name))continue
  const source=read(new Uint8Array(readFileSync('public/textures/'+name)))
  const split=source.levels.findIndex((_,i)=>(source.pixelWidth>>i)<=512)
  assert(split>0&&source.pixelWidth===source.pixelHeight,'Unexpected texture size: '+name)
  // The first request carries the complete tail. A refinement supplies only
  // missing high levels, with identical BC bytes, dimensions and colour space.
  const tail=write({...source,pixelWidth:512,pixelHeight:512,levels:source.levels.slice(split),
    levelCount:source.levels.length-split,keyValue:{...source.keyValue,stationWidth:String(source.pixelWidth)}})
  const detail=write({...source,levels:source.levels.slice(0,split),levelCount:split,
    keyValue:{...source.keyValue,stationTail:'512'}})
  const chain=[...read(detail).levels,...read(tail).levels]
  assert.equal(chain.length,source.levels.length)
  for(const [i,level] of chain.entries()){
    assert.equal(level.uncompressedByteLength,source.levels[i].uncompressedByteLength)
    assert.deepEqual(level.levelData,source.levels[i].levelData,name+' mip '+i)
  }
  writeFileSync(out+name,tail)
  writeFileSync('dist/textures/'+name,detail)
}
// The production build generates these fields locally (see patina.ts).
// Avoid shipping the offline VRM if it was present during a local build.
rmSync('dist/fields.bin',{force:true})
rmSync('dist/AvatarSample_L.vrm',{force:true})
for(const name of ['legacy','hangzhou','orbital','summer']){
  const file=name+'.glb'
  writeFileSync(out+file,gzipSync(readFileSync('dist/'+file),{level:9}))
}
for(const name of ['legacy','daylight','orbital','afterlight']){
  const file=name+'.bin',raw=readFileSync('dist/'+file)
  const planes=transposeProbes(raw,8)
  assert(raw.equals(transposeProbes(planes,raw.length/8)),file+' probe layout')
  writeFileSync(out+'planes-'+file,gzipSync(planes,{level:9}))
}
