import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {resolve} from 'node:path'
const legacy=process.argv.includes('--legacy')
const orbital=process.argv.includes('--orbital')
const srv=await createServer({server:{host:'127.0.0.1',port:orbital?5394:5391,strictPort:true,watch:null,hmr:false}})
await srv.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({acceptDownloads:true})
 const file=new Promise((ok,fail)=>{
  p.once('download',ok)
  p.once('pageerror',fail)
  p.once('crash',()=>fail(Error('Page crashed')))
 })
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))})
 await p.goto(legacy?'http://127.0.0.1:5391/scripts/assembly.html?legacy':orbital?'http://127.0.0.1:5394/scripts/assembly.html?orbital':'http://127.0.0.1:5391/scripts/assembly.html')
 const dl=await file
 await dl.saveAs(resolve(legacy?'.cache/assembly2006.glb':orbital?'.cache/assembly2126.glb':'.cache/assembly.glb'))
}finally{
 await browser.close()
 await srv.close()
}
