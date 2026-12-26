import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {writeFile} from 'node:fs/promises'
const srv=await createServer({server:{host:'127.0.0.1',port:5393,strictPort:true,watch:null,hmr:false}})
await srv.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 await page.route('**/field-export',route=>route.fulfill({body:'<!doctype html>',contentType:'text/html'}))
 await page.goto('http://127.0.0.1:5393/field-export')
 await page.route('**/fields-ready',async route=>{
   await writeFile('public/fields.bin',route.request().postDataBuffer())
   await route.fulfill({body:'ok'})
 })
 await page.evaluate(async()=>{
   const {decayMap}=await import('/src/patina.ts')
   const {bankTexture}=await import('/src/waterline.ts')
   const {waveTexture}=await import('/src/ripples.ts')
   const maps=await Promise.all([decayMap(),bankTexture(),waveTexture()])
   const fields=new Blob(maps.map(t=>t.image.data))
   const data=await new Response(fields.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
   const decoded=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   const expected=new Uint8Array(await fields.arrayBuffer())
   if(!new Uint8Array(decoded).every((v,i)=>v===expected[i])||expected.length!==decoded.byteLength)throw Error('Field mismatch')
   await fetch('/fields-ready',{method:'POST',body:data})
 })
}finally{await browser.close();await srv.close()}
