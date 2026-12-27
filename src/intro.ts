// The way in. A ticket prints itself while the station loads; once the train has
// slowed, the visitor punches it and passes through the hole onto the platform.
// ?ticket=0 opens the station directly, for scripts and kiosks.
const direct=new URLSearchParams(location.search).get('ticket')==='0'
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

// `place` names the station under the title.
export function ticketGate(place:string){
  const loading=document.getElementById('loading')!
  const ticket=loading.querySelector<HTMLElement>('.ticket')!
  const code=loading.querySelector<HTMLElement>('.code')!
  const status=document.getElementById('status')!
  const board=document.querySelector<HTMLButtonElement>('#board')!
  const title=document.getElementById('title')!
  const canvas=document.querySelector('canvas')!
  const rows=[...loading.querySelectorAll<HTMLElement>('.row')]
  const moving=[...loading.querySelectorAll<HTMLElement>('.cars,.shade')].flatMap(e=>e.getAnimations())
  let percent=0,waiting=false,failed=false
  const enter:(()=>void)[]=[]
  const boarded=()=>document.body.classList.remove('boarding')

  // The train loses speed as the station comes closer to being ready.
  function speed(rate:number){
    for(const a of moving){
      if(!rate){a.pause();continue}
      a.updatePlaybackRate(rate)
      if(a.playState==='paused')a.play()
    }
  }

  function lean(event:PointerEvent){
    if(!waiting||event.pointerType!=='mouse')return
    ticket.style.setProperty('--ry',((event.clientX/innerWidth-.5)*9).toFixed(2)+'deg')
    ticket.style.setProperty('--rx',((.5-event.clientY/innerHeight)*7).toFixed(2)+'deg')
  }

  async function punch(x?:number,y?:number){
    if(!waiting||failed)return
    waiting=false
    // Aim at the printed mark unless the visitor chose a spot on the paper.
    const paper=ticket.getBoundingClientRect(),mark=board.getBoundingClientRect()
    const w=Math.max(46,paper.width*.135),h=w*.7
    if(x===undefined||y===undefined||x<paper.left+w*.6||x>paper.right-w*.6||y<paper.top+h*.8||y>paper.bottom-h*.8){
      x=mark.left+mark.width/2;y=mark.top+mark.height/2
    }
    const angle=parseFloat(getComputedStyle(loading).getPropertyValue('--lean'))
    enter.forEach(f=>f())
    loading.classList.remove('due')
    loading.classList.add('punched')
    if(calm){
      await loading.animate({opacity:[1,0]},{duration:500,fill:'forwards'}).finished
      loading.classList.add('gone')
      boarded()
      return
    }
    speed(.12)
    ticket.animate({scale:['1','.968','1.006','1']},{duration:420,easing:'cubic-bezier(.3,0,.3,1)'})
    canvas.style.transform='scale(1.16)'
    await wait(85)
    const W=innerWidth,H=innerHeight,r=h*.2
    const hole=`<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}'><mask id='m'><rect width='100%' height='100%' fill='white'/><rect x='${x-w/2}' y='${y-h/2}' width='${w}' height='${h}' rx='${r}' transform='rotate(${angle} ${x} ${y})'/></mask><rect width='100%' height='100%' mask='url(#m)'/></svg>`
    const mask=`url("data:image/svg+xml,${encodeURIComponent(hole)}") 0 0/100% 100% no-repeat`
    const box=`left:${x-w/2}px;top:${y-h/2}px;width:${w}px;height:${h}px;border-radius:${r}px;`
    const rim=document.createElement('div'),chad=document.createElement('div')
    rim.className='cut';rim.style.cssText=box+`transform:rotate(${angle}deg) scale(1.03)`
    chad.className='chad';chad.style.cssText='position:fixed;z-index:11;'+box
    loading.style.setProperty('-webkit-mask',mask)
    loading.style.setProperty('mask',mask)
    loading.append(rim)
    document.body.append(chad)
    void chad.animate([
      {transform:`rotate(${angle}deg)`,easing:'cubic-bezier(.5,0,.9,.6)'},
      {transform:`translate(${w*.35}px,${H-y+h}px) rotate(74deg) rotateX(520deg)`}
    ],{duration:820,fill:'forwards'}).finished.then(()=>chad.remove())
    // A beat to look at the platform through the hole, then walk towards it.
    await wait(620)
    loading.style.transformOrigin=`${x}px ${y}px`
    const reach=2.3*Math.max(Math.max(x,W-x)/w,Math.max(y,H-y)/h)
    canvas.animate({transform:['scale(1.16)','scale(1)']},{duration:2300,easing:'cubic-bezier(.35,0,.15,1)'})
    canvas.style.transform=''
    void showTitle()
    await loading.animate({transform:['scale(1)',`scale(${reach})`]},{duration:1350,easing:'cubic-bezier(.75,.02,.9,.42)',fill:'forwards'}).finished
    loading.classList.add('gone')
  }

  async function showTitle(){
    title.querySelector('span')!.textContent=place
    const card=title.animate({opacity:[0,1,1,0],offset:[0,.24,.72,1]},{delay:1050,duration:3100,easing:'ease-in-out'})
    title.querySelector('b')!.animate({letterSpacing:['.34em','.56em']},{delay:1050,duration:3100,easing:'cubic-bezier(.2,.6,.3,1)',fill:'both'})
    // Starting to play cuts the title short.
    const skip=()=>{card.updatePlaybackRate(4);boarded()}
    canvas.addEventListener('pointerdown',skip,{once:true})
    window.addEventListener('keydown',skip,{once:true})
    await card.finished.catch(()=>{})
    canvas.removeEventListener('pointerdown',skip)
    window.removeEventListener('keydown',skip)
    boarded()
  }

  loading.addEventListener('click',e=>{void punch(...(e.detail?[e.clientX,e.clientY]:[]) as [])})
  loading.addEventListener('pointermove',lean)
  // Any of the walking keys also punches the ticket, and still does its own job.
  window.addEventListener('keydown',e=>{
    if(!waiting||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.target===board)return
    if(/^(Key|Digit|Arrow|Space|Enter)/.test(e.code))void punch()
  },true)

  return {
    // True while the ticket covers the finished station.
    get waiting(){return waiting},
    onEnter(f:()=>void){enter.push(f)},
    progress(value:number){
      percent=Math.min(100,Math.max(percent,value))
      code.style.setProperty('--progress',String(percent/100))
      code.setAttribute('aria-valuenow',String(Math.round(percent)))
      if(!failed)status.textContent=Math.round(percent)+'%'
      for(const row of rows)row.classList.toggle('on',percent>=Number(row.dataset.at)||row.classList.contains('on'))
      const near=Math.min(1,Math.max(0,(percent-24)/32))
      // The long blur of a fast train gives way to separate windows.
      loading.style.setProperty('--fast',percent>=36?'0':'1')
      // Stop the train while WebGPU compiles the station. The print still
      // advances. Resume the slow roll when the ticket can be punched.
      speed(direct||percent>=56?0:1-.94*near)
    },
    ready(){
      if(failed)return
      if(direct){
        loading.classList.add('plain')
        boarded()
        setTimeout(()=>loading.classList.add('gone'),260)
        return
      }
      waiting=true
      board.disabled=false
      loading.classList.add('due')
      speed(.09)
      status.textContent='点击车票进站'
    },
    fail(message:string){
      failed=true
      waiting=false
      speed(0)
      for(const a of loading.getAnimations())a.cancel()
      loading.style.removeProperty('mask')
      loading.style.removeProperty('-webkit-mask')
      loading.classList.remove('due','punched','plain')
      loading.classList.add('failed')
      document.body.classList.add('boarding')
      status.textContent=message
    },
    direct
  }
}
