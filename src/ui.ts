import {stepGoal,transit,years} from './transit'
import { waterSSR } from './waterline'
import { isMobile } from './device'
import { ticketGate } from './intro'

const messages={
  controls:{reflectionTitle:'水面反射',planar:'平面',ratioAuto:'自动'},
  touch:{crouch:'下蹲',mute:'静音',restart:'重置',perf:'帧率'},
  touchCanvas:'杭州东站站台。左侧摇杆移动，拖动画面环顾。',
  canvas:'杭州东站站台。点击开始，WASD 移动，鼠标环顾，T 切换年代，G 选择自动或手动切换，数字键 1、2、3、4 直达 2026、2126、2226、2006。',
  webgpu:'请使用支持 WebGPU 的浏览器并开启硬件加速。',
  hdr:'需要支持 HDR 绘制的显卡。',
  lost:'显卡连接中断，请刷新重试。',
  compression:'显卡需要支持以下纹理压缩格式',
  load:'场景加载失败，请刷新重试。'
}

export class StartupError extends Error {
  constructor(readonly reason:'webgpu'|'hdr'|'compression'|'lost',readonly detail='',cause?:unknown){
    super(reason+' '+detail,{cause})
  }
}

export function stationUI(startInFuture:boolean){
  if(isMobile)document.body.classList.add('mobile')
  const reflections=document.getElementById('reflections')!
  const ssr=document.getElementById('ssr')!
  const planar=document.getElementById('planar')!
  const year=document.getElementById('year')!
  const era=document.getElementById('era')!
  const next=document.getElementById('destination')!
  const mobileCross=document.getElementById('mobileCross')!
  const touchUI=document.getElementById('touchUI')!
  const btnCrouch=document.getElementById('btnCrouch')!
  const btnMute=document.getElementById('btnMute')!
  const btnRestart=document.getElementById('btnRestart')!
  const btnPerf=document.getElementById('btnPerf')!
  const cross=document.querySelector<HTMLButtonElement>('#cross')!
  const returnHint=document.getElementById('returnHint')!
  const gate=ticketGate((years[transit.mode]===2006?'杭州　':'杭州东　')+years[transit.mode])
  const journey=document.getElementById('journey')!
  const journeyText=document.getElementById('journeyText')!
  const service=document.createElement('div')
  service.id='service'
  service.setAttribute('role','status')
  service.style.cssText='position:fixed;bottom:12%;left:50%;transform:translateX(-50%);background:#091620c9;color:#fff;letter-spacing:.08em;border-radius:4px;padding:.55em 1em;pointer-events:none;font:13px system-ui;white-space:nowrap;z-index:7'
  service.hidden=true
  document.body.append(service)
  const text=messages
  let age=startInFuture?1:0, future=startInFuture, finish=0
  let shown=transit.mode
  let failure:StartupError | 'load' | undefined
  let peekTimer=0
  let onPerfToggle:(()=>boolean)|undefined
  const travelKey='hangzhou.travelUsed'
  let travelUsed=false
  try { travelUsed=localStorage.getItem(travelKey)==='1' } catch { /* Storage may be blocked. */ }

  // How the eras change is the visitor's choice and survives a reload.
  const paceKey='hangzhou.autoTravel'
  const paceAuto=document.getElementById('paceAuto')!
  const paceManual=document.getElementById('paceManual')!
  const paceNote=document.getElementById('paceNote')!
  const btnAuto=document.getElementById('btnAuto')!
  let notice='',noticeUntil=-1,clock=0
  function setAuto(on:boolean,announce=true){
    transit.setAuto(on)
    paceAuto.setAttribute('aria-pressed',String(on))
    paceManual.setAttribute('aria-pressed',String(!on))
    btnAuto.setAttribute('aria-pressed',String(on))
    btnAuto.textContent=on?'自动':'手动'
    paceNote.textContent=on?'每 '+stepGoal+' 步':isMobile?'点按钮':'T 或数字键'
    if(!announce)return
    notice=on?'自动切换':'手动切换'
    noticeUntil=clock+3.2
    try { localStorage.setItem(paceKey,on?'1':'0') } catch { /* Remember for this page only. */ }
  }
  let savedPace=true
  try { savedPace=localStorage.getItem(paceKey)!=='0' } catch { /* Storage may be blocked. */ }
  setAuto(savedPace,false)
  paceAuto.onclick=()=>setAuto(true)
  paceManual.onclick=()=>setAuto(false)
  btnAuto.onclick=()=>setAuto(!transit.auto)

  function setSSR(enabled:boolean){
    waterSSR.value=enabled
    ssr.setAttribute('aria-pressed',String(enabled))
    planar.setAttribute('aria-pressed',String(!enabled))
  }
  ssr.onclick=()=>setSSR(true)
  planar.onclick=()=>setSSR(false)
  setSSR(waterSSR.value)

  function updateTime(){
    reflections.hidden=age===0
    shown=transit.mode
    mobileCross.hidden=false
    year.textContent=String(years[shown])
    era.textContent=['杭州东站','轨道基地','无人之夏','旧站台'][shown]
    const dest='切换到 '+years[transit.next]
    next.textContent=dest
    mobileCross.textContent=dest
    document.title='站台 · '+year.textContent
  }

  function localize(){
    for(const [id,label] of Object.entries(text.controls))document.getElementById(id)!.textContent=label
    btnCrouch.setAttribute('aria-label',text.touch.crouch)
    btnMute.setAttribute('aria-label',text.touch.mute)
    btnRestart.setAttribute('aria-label',text.touch.restart)
    btnPerf.setAttribute('aria-label',text.touch.perf)
    document.querySelector('canvas')!.setAttribute('aria-label',isMobile?text.touchCanvas:text.canvas)
    updateTime()
    if(failure)gate.fail(failure==='load'?text.load:[text[failure.reason],failure.detail].filter(Boolean).join(' '))
  }
  localize()
  window.addEventListener('languagechange',localize)

  return {
    gate,
    ready(){
      cross.disabled=false
      touchUI.setAttribute('aria-hidden',String(!isMobile))
      document.body.classList.add('ready')
      gate.ready()
    },
    resetCrossing(){
      updateTime()
    },
    acknowledgeTravel(){
      if(travelUsed)return
      travelUsed=true
      returnHint.classList.remove('show')
      try { localStorage.setItem(travelKey,'1') } catch { /* Remember for this page only. */ }
    },
    bindPerf(handler:()=>boolean){
      onPerfToggle=handler
      btnPerf.onclick=()=>{
        const on=handler()
        btnPerf.setAttribute('aria-pressed',String(on))
      }
    },
    syncPerf(on:boolean){
      btnPerf.setAttribute('aria-pressed',String(on))
    },
    toggleAuto(){setAuto(!transit.auto)},
    togglePerf(){
      const on=onPerfToggle?.()
      if(typeof on==='boolean')btnPerf.setAttribute('aria-pressed',String(on))
    },
    setReflections:setSSR,
    toggleReflections(){
      if(reflections.hidden)return
      setSSR(!waterSSR.value)
      if(!document.body.classList.contains('help')){
        reflections.classList.add('peek')
        clearTimeout(peekTimer)
        peekTimer=window.setTimeout(()=>reflections.classList.remove('peek'),1600)
      }
    },
    progress(percent:number){
      gate.progress(percent)
    },
    display(t:number,value:number,target:boolean){
      clock=t
      if(shown!==transit.mode||age!==value||future!==target){
        returnHint.classList.toggle('show',value===1 && target && !travelUsed)
        finish=t+2.15
        age=value
        future=target
        updateTime()
      }
      const targetEra=transit.pending>=0?transit.pending:transit.auto&&!transit.manual&&!transit.future&&!transit.occupied?transit.next:-1
      const msg=t<noticeUntil?notice:transit.failed.has(targetEra)?years[targetEra]+' 年载入失败，请刷新重试或切换年代':
        transit.pending>=0?'正在载入 '+years[transit.pending]+' 年':''
      const walked=transit.steps+' / '+stepGoal+'　'+years[transit.next]
      if(journeyText.textContent!==walked){
        journeyText.textContent=walked
        journey.style.setProperty('--walked',String(transit.steps/stepGoal))
      }
      journey.classList.toggle('show',transit.auto&&!transit.occupied&&transit.running&&transit.seconds<0&&transit.pending<0)
      if(service.textContent!==msg){service.textContent=msg;service.hidden=!msg}
      document.body.classList.toggle('travel',t<finish)
    },
    fail(error:unknown){
      if(failure instanceof StartupError&&failure.reason==='lost')return
      failure=error instanceof StartupError?error:'load'
      localize()
    }
  }
}
