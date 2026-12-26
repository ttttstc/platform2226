import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try {
  const p=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[],models=[]
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('request',r=>{
    const path=new URL(r.url()).pathname
    if(path.endsWith('.glb'))models.push(path.split('/').pop())
  })
  let release
  const held=new Promise(resolve=>{release=resolve})
  await p.route('**/orbital.glb',async r=>{await held;await r.abort()})
  const url=new URL(process.env.STATION_URL||'http://127.0.0.1:5376/')
  url.searchParams.set('year','2026')
  await p.goto(url.href)
  await p.waitForSelector('body.ready',{state:'attached',timeout:45000})
  assert.equal(models[0],'hangzhou.glb')
  const expected=['hangzhou.glb','legacy.glb','orbital.glb','summer.glb']
  assert.deepEqual([...models].sort(),expected)
  release()
  await p.keyboard.press('2')
  await p.getByText('2126 年载入失败',{exact:false}).waitFor({timeout:16000})
  assert.match(await p.title(),/2026/)
  await p.keyboard.press('4')
  await p.waitForFunction(()=>document.title.includes('2006'),undefined,{timeout:40000})
  await p.keyboard.press('1')
  await p.waitForFunction(()=>document.title.includes('2026'))
  assert.deepEqual([...models].sort(),expected)
  assert.deepEqual(errors,[])
  console.log('All four kits requested before entry without blocking the first scene. Simulated 2126 failure was reported and 2006/2026 remained accessible.')
}finally{await browser.close()}
