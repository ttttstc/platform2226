import {chromium} from 'playwright-core'
import {createServer} from 'vite'
const server=await createServer({server:{host:'127.0.0.1',port:5392,strictPort:true,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 await p.route('**/door-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto('http://127.0.0.1:5392/door-test')
 const errors=await p.evaluate(async()=>{
  const {constrain}=await import('/src/walk.ts')
  const {transit,doorPositions,oldDoors,coachCenters,stepGoal,minimumStay}=await import('/src/transit.ts')
  const {boundaries}=await import('/src/hangzhou.ts')
  const failures=[]
  const {flightPose}=await import('/src/operations.ts')
  // Includes propeller guards, undercarriage, banking and yaw through both end turns.
  for(let j=0;j<6000;j++){
    const fleet=[0,1,2].map(i=>flightPose(j*2*Math.PI/(6000*.206),i))
    for(let k=0;k<3;k++){
      const a=fleet[k],b=fleet[(k+1)%3]
      if(Math.abs(a.z-b.z)<3.9&&Math.abs(a.y-b.y)<1.28)throw Error('patrol clearance '+j)
    }
  }
  if(doorPositions.length!==10)throw Error('door count')
  for(const era of [0,1]){
   boundaries(era)
   transit.select(era)
   for(const [i,d] of doorPositions.entries()){
    transit.open=1
    transit.occupied=false
    const a={x:-2.15,y:d}
    function move(x,y,n){
     for(let k=0;k<n;k++){
      const prev={...a}
      a.x+=x;a.y+=y;constrain(a,prev)
     }
    }
    move(-.06,0,60)
    if(!transit.occupied||Math.abs(a.x+5.75)>.08){failures.push([era,d,'board',{...a}]);continue}
    move(0,(doorPositions[i^1]-d)/290,290)
    if(Math.abs(a.y-doorPositions[i^1])>.15)failures.push([era,d,'aisle',{...a}])
    move(.06,0,60)
    if(transit.occupied||a.x< -2.25)failures.push([era,d,'exit',{...a}])
   }
  }
  // Enter the far-side staircase from its lower landing, turn on the
  // upper deck, descend, and exit via the second vestibule.
  function stride(a,dx,dy,n){
    for(let step=0;step<n;step++){
      const previous={...a}
      a.x+=dx;a.y+=dy;constrain(a,previous)
    }
  }
  for(const z of coachCenters){
    transit.occupied=false
    transit.select(1);transit.open=1
    const a={x:-2.15,y:z+8.75}
    stride(a,-.06,0,60)
    stride(a,0,-.05,120)
    stride(a,-.05,0,24)
    stride(a,0,-.05,110)
    stride(a,.05,0,20)
    if(Math.abs(transit.level-2.62)>.001||a.x< -6.32)failures.push(['upper',z,{...a},transit.level])
    transit.clock=29
    for(let j=0;j<400;j++)transit.advance(.05,a.y)
    transit.travel()
    if(!transit.occupied||transit.mode!==1||transit.open!==1)failures.push(['premature departure',z])
    stride(a,-.05,0,20)
    stride(a,0,.05,110)
    stride(a,.05,0,20)
    if(transit.level>.001)failures.push(['return',z,transit.level])
    stride(a,0,-.05,226)
    stride(a,.06,0,66)
    if(transit.occupied)failures.push(['leave',z,{...a}])
  }
  boundaries(3)
  for(const d of oldDoors){
    transit.occupied=false;transit.select(3);transit.open=1
    const a={x:-2.15,y:d}
    stride(a,-.06,0,60)
    if(!transit.occupied||Math.abs(transit.level-.817)>.002)failures.push(['old steps',d])
    const other=oldDoors.find(t=>Math.abs(Math.abs(d-t)-22.814)<.001)
    if(other!==undefined)stride(a,0,(other-d)/458,458)
    stride(a,.06,0,60)
    if(transit.occupied||transit.level>.001)failures.push(['old exit',d,{...a}])
  }
  transit.occupied=false
  transit.restart()
  const tick=n=>{for(let i=0;i<n;i++)transit.advance(.05,14)}
  tick(1420)
  if(transit.mode!==3||transit.seconds>=0)failures.push('idle crossing')
  for(const year of [0,1,2]){
    transit.steps=0
    transit.occupied=true
    // A whole journey on foot inside the carriage must not advance the era.
    for(let i=0;i<stepGoal*3;i++)transit.step()
    if(transit.steps)failures.push('onboard steps')
    transit.steps=stepGoal
    transit.platformTime=minimumStay-48
    const clock=transit.clock
    tick(1800);transit.travel();transit.select(year)
    if(transit.clock!==clock||transit.mode===year||transit.pending>=0)failures.push('onboard crossing')
    transit.occupied=false
    tick(990)
    if(transit.seconds<=0||transit.mode===year)failures.push('missing approach')
    tick(300)
    if(transit.mode!==year||transit.steps!==0)failures.push('missed crossing')
  }
  transit.select(0)
  transit.clock=20;transit.sync();transit.travel();tick(18)
  transit.occupied=true;tick(1)
  if(transit.blend.value!==0||transit.seconds!==-1||transit.mode!==0)failures.push('blended cabin')
  transit.occupied=false;transit.select(2)
  for(let i=0;i<stepGoal;i++)transit.step()
  tick(minimumStay*20-20)
  if(transit.mode!==2||transit.seconds>=0)failures.push('hurried ruins')
  tick(200)
  if(transit.mode!==3||transit.steps)failures.push('ruins crossing')
  transit.select(2)
  transit.travel();tick(48)
  if(transit.blend.value<.4||transit.blend.value>.6)failures.push('manual cut')
  tick(52)
  if(transit.mode!==3)failures.push('manual destination')
  return failures
 })
 if(errors.length)throw Error(JSON.stringify(errors))
 console.log('20 modern boarding routes, five stair round trips all legacy entrances and 6000 patrol samples passed')
}finally{await browser.close();await server.close()}
