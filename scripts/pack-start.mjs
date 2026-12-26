import { readFileSync,writeFileSync,mkdirSync,readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { read,write } from 'ktx-parse'

// Keep the original BC blocks and all smaller mips. No second texture encoding.
const out='dist/textures/start/'
mkdirSync(out,{recursive:true})
for(const name of readdirSync('dist/textures')){
  if(!name.endsWith('.ktx2')||['sunrise.ktx2','summer.ktx2'].includes(name))continue
  const file=read(new Uint8Array(readFileSync('dist/textures/'+name)))
  file.keyValue['stationWidth']=String(file.pixelWidth)
  while(file.pixelWidth>512&&file.levels.length>1){
    file.pixelWidth>>=1
    file.pixelHeight>>=1
    file.levels.shift()
    file.levelCount=file.levels.length
  }
  writeFileSync(out+name,write(file))
}
for(const name of ['legacy','hangzhou','orbital','summer']){
  const file=name+'.glb'
  writeFileSync(out+file,gzipSync(readFileSync('dist/'+file),{level:9}))
}
for(const name of ['legacy','daylight','orbital','afterlight']){
  const file=name+'.bin'
  writeFileSync(out+file,gzipSync(readFileSync('dist/'+file),{level:9}))
}
