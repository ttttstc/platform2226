// Run against a production preview. Measure every T transition independently
// of screen capture. A cold run also counts the wait for the next station.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const url=new URL(process.env.STATION_URL||'http://127.0.0.1:5376/')
const cold=process.argv.includes('--cold')
if(cold)url.searchParams.set('ticket','0')
const direct=url.searchParams.get('ticket')==='0'
const years=[2006,2026,2126,2226]
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const describe=intervals=>{
  if(!intervals.length)return null
  const a=intervals.slice().sort((x,y)=>x-y)
  const round=n=>Math.round(n*10)/10
  return {fps:round(a.length*1000/a.reduce((s,n)=>s+n)),p95:round(a[Math.floor(.95*a.length)]),
    max:round(a.at(-1)),over50:a.filter(n=>n>50).length}
}
try{
  let page,errors=[]
  for(const [i,year] of years.entries()){
    const next=years[(i+1)%years.length]
    if(!page||cold){
      if(page)await page.context().close()
      page=await browser.newPage({viewport:{width:1600,height:900}})
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error'||/unavailable|uncaptured/i.test(m.text()))errors.push(m.text().slice(0,240))})
      url.searchParams.set('year',String(year))
      await page.goto(url.href)
      await page.waitForSelector('body.ready, #loading.failed',{state:'attached',timeout:90000})
      if(await page.locator('#loading.failed').count())throw Error(await page.innerText('#status'))
      if(!direct){
        await page.waitForSelector('#loading.due',{state:'attached'})
        await page.keyboard.press('Enter')
        await page.waitForSelector('#loading.gone',{state:'attached'})
      }
      if(await page.locator('body.help').count())await page.keyboard.press('h')
      const device=await page.evaluate(async()=>{
        const {info}=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
        return {vendor:info.vendor,architecture:info.architecture,fallback:info.isFallbackAdapter}
      })
      console.log(JSON.stringify({chrome:browser.version(),direct,cold,...device}))
      if(!cold){
        await page.waitForFunction(()=>performance.getEntriesByType('mark').filter(m=>/^station-\d+-ready$/.test(m.name)).length===4,null,{timeout:150000})
        await page.waitForTimeout(2800)
      }
    }
    assert.ok((await page.title()).includes(String(year)))
    await page.evaluate(next=>{
      window.crossing=new Promise((resolve,reject)=>{
        function start(e){
          if(e.code!=='KeyT')return
          removeEventListener('keydown',start,true)
          const begin=performance.now(),frames=[]
          let arrived=0
          function frame(t){
            if(t>=begin)frames.push(t)
            if(!arrived&&document.title.includes(next))arrived=t
            if(t-begin>90000)return reject(Error('Timed out travelling to '+next))
            if(!arrived||t-arrived<1000)return requestAnimationFrame(frame)
            const ready=performance.getEntriesByName('station-'+next+'-ready')[0].startTime
            resolve({wait:Math.max(0,ready-begin),elapsed:arrived-begin,ready,frames})
          }
          requestAnimationFrame(frame)
        }
        addEventListener('keydown',start,true)
      })
    },String(next))
    await page.keyboard.press('t')
    const {wait,elapsed,ready,frames}=await page.evaluate(()=>window.crossing)
    const intervals=frames.slice(1).map((t,j)=>t-frames[j])
    const split=frames.findIndex(t=>t>=ready)
    console.log(JSON.stringify({year,next,waitMs:Math.round(wait),toTitleMs:Math.round(elapsed),
      loading:describe(intervals.slice(0,split)),transition:describe(intervals.slice(split))}))
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
