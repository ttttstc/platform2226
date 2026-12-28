// Automatic and manual era changes, and the panel that explains them.
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5394,strictPort:true,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-webgpu','--ignore-gpu-blocklist']})
async function waitForStation(page){
 await page.waitForSelector('body.ready, #loading.failed',{state:'attached',timeout:240000})
 if(await page.locator('#loading.failed').count())throw Error(await page.locator('#status').innerText())
}
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 await p.route('**/pace-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto('http://127.0.0.1:5394/pace-test')
 const failures=await p.evaluate(async()=>{
  const {transit,stepGoal,years}=await import('/src/transit.ts')
  const bad=[],expect=(name,ok)=>{if(!ok)bad.push(name)}
  const stroll=()=>{for(let i=0;i<stepGoal;i++)transit.step()}
  const run=(seconds,stop=()=>false)=>{for(let t=0;t<seconds&&!stop();t+=.05)transit.advance(.05,0)}
  for(let era=0;era<years.length;era++){
   transit.setAuto(true);transit.select(era);stroll()
   run(400,()=>transit.mode!==era)
   expect('auto leaves '+years[era],transit.mode===(era+1)%years.length)
   transit.setAuto(false);transit.select(era);stroll()
   run(600)
   expect('manual stays in '+years[era],transit.mode===era&&transit.seconds<0)
   transit.travel();run(8)
   expect('manual T from '+years[era],transit.mode===(era+1)%years.length)
  }
  // Riding never counts, whichever way is chosen.
  transit.setAuto(true);transit.select(0);transit.occupied=true;stroll();run(300)
  expect('no steps aboard',transit.steps===0&&transit.mode===0);transit.occupied=false
  // Choosing manual during the approach of an automatic change calls it off.
  // The train has just left, so the long change with the black hole is under way.
  transit.times[0]=40;transit.select(0);stroll();run(400,()=>transit.seconds>3)
  transit.setAuto(false);run(60)
  expect('manual cancels a change',transit.mode===0&&transit.seconds<0)
  transit.setAuto(true)
  expect('auto starts a new stroll',transit.steps===0)
  return bad
 })
 if(failures.length)throw Error(failures.join('; '))
 // The panel itself, in a real station.
 const shot=process.argv[2]
 p.on('pageerror',e=>{throw e})
 await p.goto('http://127.0.0.1:5394/?ticket=0&year=2006')
 await waitForStation(p)
 const auto=()=>p.evaluate(()=>window.station.transit.auto)
 if(!await p.isVisible('#howto')||!await auto())throw Error('panel hidden or auto not the default')
 if(shot)await p.screenshot({path:shot+'-panel.png'})
 await p.click('#paceManual')
 if(await auto())throw Error('manual button has no effect')
 await p.mouse.click(640,80);await p.waitForTimeout(900)
 if(await p.isVisible('#howto'))throw Error('panel stays open while walking')
 if(shot)await p.screenshot({path:shot+'-walk.png'})
 await p.reload();await waitForStation(p)
 if(await auto())throw Error('choice forgotten after a reload')
 await p.keyboard.press('g')
 if(!await auto())throw Error('G has no effect')
 // The touch check needs a fresh station, not another four worlds rendering
 // alongside it. Release the desktop device before starting mobile emulation.
 await p.context().close()
 const touch=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'})
 const m=await touch.newPage()
 m.on('pageerror',e=>{throw e})
 await m.goto('http://127.0.0.1:5394/?ticket=0&year=2006');await waitForStation(m)
 if(shot)await m.screenshot({path:shot+'-mobile.png'})
 await m.tap('#btnAuto')
 if(await m.evaluate(()=>window.station.transit.auto))throw Error('touch button has no effect')
 console.log('Automatic and manual changes, saved choice, G, panel and touch button passed')
}finally{await browser.close();await server.close()}
