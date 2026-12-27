// Run against npm run dev. Output belongs outside the shipped site.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
const dir=process.argv[2]||'.cache/cinematic'
const url=process.env.STATION_URL||'http://127.0.0.1:5326/'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('Walking shadow unavailable'))errors.push(m.text())})
  const frames=n=>page.evaluate(count=>new Promise(done=>{
    const tick=()=>--count?requestAnimationFrame(tick):done()
    requestAnimationFrame(tick)
  }),n)
  const shot=async name=>{
    if(errors.length)throw Error(errors.slice(0,3).join('\n'))
    await page.screenshot({path:join(dir,name+'.png')})
    console.log(name)
  }
  await page.goto(new URL('?ticket=0&year=2006',url).href)
  await page.waitForSelector('body.ready',{state:'attached',timeout:90000})
  console.log(await page.evaluate(async()=>{
    const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
    const {vendor,architecture,description,isFallbackAdapter}=a.info
    return {vendor,architecture,description,isFallbackAdapter}
  }))
  if(await page.locator('body.help').count())await page.keyboard.press('h')
  await page.waitForFunction(()=>window.station.worlds.filter(Boolean).length===4,null,{timeout:150000})
  await page.addStyleTag({content:'body>*:not(canvas){visibility:hidden!important}'})
  await page.evaluate(async()=>{
    const {transit:t,walk}=window.station
    const update=walk.update.bind(walk)
    // Stop at the requested gait phase before Playwright's capture delay.
    walk.update=(dt,elapsed)=>{
      if(window.walkFor===undefined)return update(dt,elapsed)
      if(!window.walkFor)return 0
      const slice=Math.min(dt,window.walkFor),speed=update(slice,elapsed)
      if(walk.steps.weight>0)window.walkFor-=slice
      return speed
    }
    const {schedule}=await import('/src/transit.ts')
    let lo=0,hi=14
    for(let i=0;i<32;i++){
      const mid=(lo+hi)/2
      if(schedule(mid).z< -24.6)lo=mid
      else hi=mid
    }
    window.frontTime=lo
    // Freeze only the train clock. Leave view motion, walking and TAA live.
    t.advance=()=>{t.clock=t.railSeconds=t.times[t.mode];t.sync();t.velocity.value=0}
  })
  const stand=async(era,view,front=false)=>{
    await page.evaluate(({era,view,front})=>{
      const {walk,transit:t}=window.station
      window.walkFor=undefined
      t.times[era]=front?window.frontTime:24
      t.select(era)
      walk.stand(...view)
    },{era,view,front})
    await frames(28)
  }
  const stride=async(name,duration=.6)=>{
    await page.evaluate(seconds=>{window.walkFor=seconds},duration)
    await page.keyboard.down('w')
    await page.waitForFunction(()=>window.walkFor===0,null,{timeout:5000})
    await shot(name)
    await page.keyboard.up('w')
  }
  const views={
    platform:[2.28,28.9,.12,-.06],middle:[2.2,20,0,-.12],roof:[1.8,-6,.05,.28],
    paving:[2.4,3,.3,-.75],coach:[-3,12.85,1.57,-.03],front:[-2.4,-20,.25,.05],
    sky:[3.1,9,-1.44,.24],bench:[2.42,4,.71,-.26],
    lamps:[2.45,18,.03,-.39],side:[-2.79,6,.24,-.22],
    cab:[-3.48,-20.6,.56,.07],column:[1.28,26,.59,.02]
  }
  for(const [name,view] of Object.entries(views)){
    await stand(3,view,name==='front'||name==='cab')
    await shot(name)
  }
  for(const [era,year] of [[3,2006],[0,2026],[1,2126],[2,2226]]){
    if(era!==3){
      await stand(era,[2.28,28.9,.12,-.06])
      await page.waitForTimeout(2400)
      await shot(String(year))
    }
    const yaw=await page.evaluate(async era=>{
      const {sunDir,summerSun}=await import('/src/daylight.ts')
      const sun=era===2?summerSun:sunDir
      return Math.atan2(sun.x,sun.z)
    },era)
    // Clear sight lines between machines, pillars and water on each platform.
    const [x,z]=[[2.9,-8],[3.2,-25],[3.2,-25],[2.32,-34]][era]
    await stand(era,[x,z,yaw,era===3?-1.08:era===2?-.94:-.72])
    await stride('shadow-'+year)
    if(era===3){
      await stand(era,[2.32,-34,yaw,-1.08])
      await stride('shadow-2006-step',1.05)
      await stand(era,[2.32,-34,yaw,-.56])
      await stride('shadow-2006-wide')
    }
  }
}finally{await browser.close()}
