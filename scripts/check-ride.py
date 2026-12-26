from playwright.sync_api import sync_playwright
import sys,time,os
from pathlib import Path
out=Path(".cache/ride-check")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--disable-background-timer-throttling'])
 p=b.new_page(viewport=dict(width=1600,height=900))
 errors=[]
 def fail(e):
  if len(errors)<4:print('ERROR',str(e)[:220],flush=True)
  errors.append(str(e)[:220])
 p.on('console',lambda m:fail(m.text) if m.type=='error' else None)
 p.on('pageerror',fail)
 p.on('response',lambda r:fail(str(r.status)+r.url) if r.status>=400 else None)
 p.add_init_script("""const raf=window.requestAnimationFrame.bind(window);window.ticks=0;window.pause=false;let tickTime;window.requestAnimationFrame=cb=>raf(t=>{if(!document.body?.classList.contains('ready')){tickTime=t;cb(t);return}if(!pause&&window.lt!==t){window.lt=t;tickTime+=50;ticks++}cb(tickTime)});window.actions=async(n,keys=[])=>{let send=a=>keys.forEach(code=>window.dispatchEvent(new KeyboardEvent(a,{code,bubbles:true})));send('keydown');pause=false;let start=ticks;await new Promise(resolve=>{function check(){if(ticks-start>=n){pause=true;send('keyup');resolve()}else raf(check)}raf(check)})}""")
 t=time.time()
 p.goto(os.environ.get('STATION_URL','http://127.0.0.1:5376/'))
 p.wait_for_selector('body.ready',state='attached',timeout=45000)
 print('ready',round(time.time()-t,2),flush=True)
 p.evaluate('window.pause=true')
 if 'help' in p.evaluate('document.body.className'):p.keyboard.press('h')
 def go(n,*keys):p.evaluate('([n,keys])=>actions(n,keys)',[n,keys])
 def shot(tag):
  p.screenshot(path=str(out/(tag+'.png')))
  title=p.title()
  if tag.startswith(('open','inside','held','exit','depart','aisle')):
   assert str({'1':2026,'2':2126}[tag[-1]]) in title,tag
   msg=p.evaluate("document.querySelector('[role=status]:last-child')?.innerText||''")
   if tag.startswith(('inside','held','aisle')):assert '车内停留中' in msg,(tag,msg)
   if tag.startswith(('exit','open')):assert '车门已开' in msg,(tag,msg)
   if tag.startswith('depart'):assert '车内停留中' not in msg and '车门已开' not in msg,(tag,msg)
  if tag=='storytech':assert '2126' in title
  if tag=='storyruin':assert '2226' in title
  print(tag,p.evaluate("[document.title,document.querySelector('[role=status]:last-child')?.innerText,document.body.className]"),flush=True)
 def move(era):
  p.keyboard.press('r')
  if era==2:
   p.keyboard.press('2')
   p.wait_for_function("document.title.includes('2126')",timeout=60000)
  go(70);shot('entry'+str(era))
  go(30,'KeyW');go(12)
  go(19,'ArrowLeft');go(12)
  go(143);shot('stopped'+str(era));go(18);shot('sliding'+str(era));go(77);shot('open'+str(era))
  go(95,'KeyW');go(10);shot('inside'+str(era))
  go(5,'ArrowDown');go(8);shot('doorDetail'+str(era));go(5,'ArrowUp');go(8)
  go(19,'ArrowRight');go(9)
  go(53,'KeyW');go(8);shot('aisle'+str(era))
  go(38,'ArrowRight');go(11);shot('reverse'+str(era));go(6,'ArrowDown');go(7);shot('tray'+str(era));go(6,'ArrowUp');go(7);go(38,'ArrowLeft');go(10)
  for k in ['t','3','r']:p.keyboard.press(k)
  go(445);shot('held'+str(era))
  go(152,'KeyW') if 'through' in sys.argv else go(53,'KeyS')
  go(10);go(19,'ArrowLeft');go(10)
  go(65,'KeyS');go(10);shot('exit'+str(era))
  go(455);shot('depart'+str(era))
 def switch(key,year):
  t=time.time()
  p.keyboard.press(key)
  if key=='t':go(110)
  p.wait_for_function('document.title.includes("'+str(year)+'")',timeout=48000)
  print('switch',year,round(time.time()-t,2),flush=True)
 def check(tag,year,status):
  shot(tag)
  assert str(year) in p.title() and status in p.locator('[role=status]').last.inner_text(),tag
 if 'four' in sys.argv:
  switch('4',2006)
  p.keyboard.press('r')
  go(70);go(44,'KeyW');go(12);go(19,'ArrowLeft');go(12);go(220)
  check('oldOpen',2006,'车门已开')
  go(97,'KeyW');go(10)
  check('oldInside',2006,'车内停留中')
  go(19,'ArrowRight');go(10);go(62,'KeyS');go(10)
  check('oldAisle',2006,'车内停留中')
  go(62,'KeyW');go(10);go(19,'ArrowLeft');go(10);go(67,'KeyS');go(8)
  check('oldExit',2006,'车门已开')
  p.keyboard.press('r');go(420,'KeyW');go(975)
  shot('afterOld')
  assert '2026' in p.title()
  # The crossing turned the player's head. Re-establish the boarding heading.
  p.keyboard.press('r')
  switch('2',2126)
  go(70);go(30,'KeyW');go(12);go(19,'ArrowLeft');go(12);go(218)
  check('lowerOpen',2126,'车门已开')
  go(97,'KeyW');go(10);go(19,'ArrowRight');go(10);go(71,'KeyW');go(10)
  check('lowerInside',2126,'车内停留中')
  go(20,'KeyA');go(9);go(65,'KeyW');go(9);go(20,'KeyD');go(9)
  check('upperWalk',2126,'上层观测舱')
  go(20,'KeyA');go(9);go(65,'KeyS');go(9);go(20,'KeyD');go(9)
  check('lowerReturn',2126,'楼梯上行')
  go(71,'KeyS');go(9);go(19,'ArrowLeft');go(10);go(67,'KeyS');go(8)
  check('lowerExit',2126,'车门已开')
  switch('3',2226);switch('t',2006);switch('1',2026)
 if 'both' in sys.argv:
  switch('1',2026);move(1);move(2)
 if 'story' in sys.argv:
  switch('1',2026)
  p.keyboard.press('r');go(420,'KeyW');go(680);shot('eclipse');go(102);shot('transition');go(67);shot('storytech')
  # Undo the eclipse look-up before following the clear lane back past the lift bays.
  go(5,'ArrowLeft');go(9);go(420,'KeyS');go(768);shot('secondcross');go(67);shot('storyruin')
 elif 'both' not in sys.argv and 'four' not in sys.argv:
  switch('1',2026);move(1)
 b.close()
 assert not errors
