import * as T from 'three'
import { obstacles } from './parts'
import { bays } from './hangzhou'
import { Soundscape } from './audio'
import { waterMargin, splash } from './waterline'
import { oldCenters,oldDoors,coachCenters, doorOffsets, doorPositions, doorHalf, transit, tremor, reveal, collapse } from './transit'
import type { stationUI } from './ui'
import type { createAvatar } from './avatar'
import { chaseCamera } from './chase'
import { StepCycle, paceScale, runSpeed, walkSpeed } from './steps'

const {damp,clamp}=T.MathUtils
const start={x:2.28,z:28.93,yaw:.017,pitch:-.138}
const isMovementKey=(code:string)=>/^Key[WASD]$/.test(code)
const isRunKey=(code:string)=>code==='ShiftLeft'||code==='ShiftRight'

// The grating under each lift of the ruined station is a step up from the paving.
function deckLevel(x:number,z:number){
  let level=0
  for(const bay of bays)level=Math.max(level,.278*clamp((1.62-Math.abs(x))/.25,0,1)*clamp((1.42-Math.abs(z-bay))/.25,0,1))
  return level
}

export function constrain(p:T.Vector2,previous:T.Vector2) {
  // Resolve the vestibule, aisle and gangway as a connected walkable region.
  // Reserve the entire boarding strip before the door starts to close.
  if(transit.mode===3){
    const threshold=oldDoors.find(d=>Math.abs(d-previous.y)<=.328)
    if(transit.occupied){
      const center=oldCenters.reduce((a,b)=>Math.abs(previous.y-a)<Math.abs(previous.y-b)?a:b)
      const end=center+Math.sign(previous.y-center)*11.407
      if(previous.x> -4.896||p.x> -4.896&&Math.abs(p.y-end)<=.328&&Math.abs(end)<53.1){
        p.y=clamp(p.y,end-.328,end+.328)
        transit.level=.817*clamp((-p.x-4.15)/.735,0,1)
        if(p.x> -3.431){transit.occupied=false;transit.level=0}
        return
      }
      p.y=clamp(p.y,center-12.07,center+12.07)
      p.x=clamp(p.x,-7.078,-4.896)
      if(Math.abs(p.y-center)<10.862){
        if(Math.abs(previous.y-center)>=10.862&&Math.abs(p.x+5.91)>.34)p.y=clamp(previous.y,center-12.07,center+12.07)
        else p.x=clamp(p.x,-6.02,-5.727)
      }
      transit.level=.817
      return
    }
    if(transit.open>.999&&threshold!==undefined&&p.x< -3.433&&Math.abs(p.y-threshold)<=.328){
      transit.occupied=true
      return
    }
  }
  const door=transit.mode===3?undefined:doorPositions.find(d=>Math.abs(d-previous.y)<=doorHalf)
  if(transit.occupied){
    const z=coachCenters.reduce((a,b)=>Math.abs(previous.y-a)<Math.abs(previous.y-b)?a:b)
    if(transit.mode===1){
      const dz=p.y-z,was=previous.y-z
      const stair=previous.x< -6.53
      if(stair&&Math.abs(was)<2.03){
        p.x=clamp(p.x,-7.18,-6.74)
        transit.level=2.62*clamp((2-dz)/4,0,1)
        return
      }
      const high=transit.level>=2.619
      const landing=high?-1:1
      if(stair&&was*landing>=2.03&&dz*landing<2.03){
        p.x=clamp(p.x,-7.18,-6.74)
        transit.level=2.62*clamp((2-dz)/4,0,1)
        return
      }
      const access=dz*landing>=2.03&&dz*landing<=3.47
      if(high||Math.abs(dz)<7.92){
        if(!high&&Math.abs(was)>=7.92&&Math.abs(p.x+5.99)>.36){
          p.y=z+Math.sign(was)*7.92
          return
        }
        if(stair&&!access)p.y=z+3.47*landing
        p.x=clamp(p.x,access||stair?-7.18:-6.248,high?-5.71:-5.636)
        if(high)p.y=clamp(p.y,z-9.31,z+9.31)
        return
      }
    }
    const entry=z+doorOffsets[previous.y>z?0:1]
    if(previous.x> -4.77){
      p.y=clamp(p.y,entry-doorHalf,entry+doorHalf)
      if(p.x> -3.431){transit.occupied=false;p.x=-3.425}
      return
    }
    if(p.x> -4.77&&Math.abs(p.y-entry)<=doorHalf)return
    p.x=clamp(p.x,-7.22,-4.77)
    p.y=clamp(p.y,z-9.41,z+9.4)
    // Each row covers x -1.46..0 and .46..1.46 in local space.
    if(Math.abs(p.y-z)<7.92){
      if(p.x< -5.86||p.x> -5.65){
        if(Math.abs(previous.y-z)>=7.92){
          if(Math.abs(p.x+5.755)<.39){
            const step=Math.abs(p.y-previous.y)
            p.x+=clamp(-5.755-p.x,-step,step)
          }
          p.y=z+Math.sign(previous.y-z)*7.92
        }
        else p.x=clamp(p.x,-5.86,-5.65)
      }
    }
    return
  }
  if(transit.open>.999&&door!==undefined&&p.x< -3.433&&Math.abs(p.y-door)<=doorHalf){
    transit.occupied=true
    return
  }
  const r=.248
  if(transit.mode===2)transit.level=deckLevel(p.x,p.y)
  p.x=clamp(p.x,-3.433,3.433)
  p.y=clamp(p.y,-53.34,53.34)
  for(const {x,z,w,d} of obstacles){
    const dx=p.x-clamp(p.x,x-w,x+w)
    const dz=p.y-clamp(p.y,z-d,z+d)
    const dist=dx*dx+dz*dz
    if(dist>=r*r) continue
    if(dist===0){
      const side=x>2?-1:x< -2?1:Math.sign(p.x-x)||1
      p.x=x+side*(w+r)
      continue
    }
    const push=r/Math.sqrt(dist)-1
    p.x+=dx*push
    p.y+=dz*push
  }
}

export function walker(canvas:HTMLCanvasElement, camera:T.PerspectiveCamera, ui:ReturnType<typeof stationUI>,avatar?:ReturnType<typeof createAvatar>) {
  const chase=chaseCamera(canvas,camera)
  const cam=avatar?.cam
  const player=avatar?.root??new T.Object3D()
  const pos=new T.Vector2(start.x,start.z)
  let heldYaw:number|undefined
  const velocity=new T.Vector2()
  const target=new T.Vector2()
  const last=new T.Vector2()
  const keys=new Set<string>()
  const audio=new Soundscape()
  const help=(show:boolean)=>document.body.classList.toggle('help',show)
  let pitch=start.pitch,yaw=start.yaw,facing=yaw
  const steps=new StepCycle()
  let aim=yaw,tilt=pitch,crouch=0
  let dragging=false, crouchToggle=false, focused=true, firstLocked=false
  let lookPointerId:number|null=null, lookX=0, lookY=0
  let stickPointerId:number|null=null, stickX=0, stickY=0
  let turnFrom:number|undefined
  let tiltFrom=0, manual=false
  const stick=document.getElementById('stick')
  const stickKnob=document.getElementById('stickKnob')
  const btnCrouch=document.getElementById('btnCrouch')
  const btnMute=document.getElementById('btnMute')
  const btnRestart=document.getElementById('btnRestart')
  function resetStick(){
    stickPointerId=null
    stickX=0; stickY=0
    stick?.classList.remove('active')
    if(stickKnob)stickKnob.style.transform=''
  }
  function updateStick(clientX:number,clientY:number){
    if(!stick||!stickKnob)return
    const rect=stick.getBoundingClientRect()
    const radius=rect.width*.34
    const dx=clientX-(rect.left+rect.width*.5)
    const dy=clientY-(rect.top+rect.height*.5)
    const dist=Math.hypot(dx,dy)
    const clamped=Math.min(dist,radius)
    const nx=dist>0?dx/dist:0, ny=dist>0?dy/dist:0
    const mag=clamped/radius
    stickKnob.style.transform=`translate(${(nx*clamped).toFixed(1)}px,${(ny*clamped).toFixed(1)}px)`
    if(mag<.08){stickX=0;stickY=0}
    else{
      const scaled=(mag-.08)/.92
      stickX=nx*scaled
      stickY=-ny*scaled
    }
  }
  function move(dx:number,dy:number) {
    if(transit.seconds>=0 && (dx||dy))manual=true
    aim-=clamp(dx,-350,350)*.00192
    tilt=clamp(tilt-clamp(dy,-350,350)*.00192,-1.08,.42)
  }
  const locked=()=>document.pointerLockElement===canvas
  function begin(){
    transit.running=true
    audio.start()
    if(!chase.streaming)help(false)
  }
  function resetPointer(){
    dragging=false
    if(lookPointerId!==null && canvas.hasPointerCapture(lookPointerId))canvas.releasePointerCapture(lookPointerId)
    lookPointerId=null
    resetStick()
  }
  function clear(){
    resetPointer()
    keys.clear()
    heldYaw=undefined
    velocity.set(0,0)
  }
  function restart(){
    if(transit.occupied)return
    pos.set(start.x,start.z)
    aim=yaw=start.yaw
    tilt=pitch=start.pitch
    facing=yaw
    chase.restart()
    avatar?.restart()
    steps.reset()
    crouch=0
    crouchToggle=false
    btnCrouch?.setAttribute('aria-pressed','false')
    transit.restart()
    ui.resetCrossing()
    begin()
    clear()
  }
  function nextMode(){
    if(!cam)return
    chase.nextMode()
    help(!locked() || chase.streaming)
    // FPS and TPS share the same movement axes and pointer lock.
    if(!chase.firstPerson && !chase.streaming)return
    resetPointer()
    // Keep the same world-space movement while the camera swings around.
    // A new WASD combination takes its bearing from the camera again.
    for(const code of keys)if(!isMovementKey(code) && !isRunKey(code))keys.delete(code)
    if([...keys].some(isMovementKey))heldYaw??=chase.viewYaw
    else velocity.set(0,0)
    // Stop steering without snapping the pose, spring bones or camera.
    steps.turn=0
    if(transit.seconds>=0)manual=true
    if(chase.streaming){
      if(locked())document.exitPointerLock()
      void cam.start()
    }else{
      cam.stop()
      // Keep the avatar still and bring the FPS view to its heading.
      aim=yaw=facing
    }
  }
  document.getElementById('mode')!.onclick=nextMode
  window.addEventListener('pagehide',()=>{if(chase.streaming)nextMode()})
  document.addEventListener('pointerlockchange',()=>{
    firstLocked=locked()
    if(chase.streaming || locked())resetPointer()
    else clear()
    if(chase.streaming && locked())document.exitPointerLock()
    help(!locked())
  })
  window.addEventListener('blur',()=>{focused=false;clear();audio.pause()})
  window.addEventListener('focus',()=>{focused=true;firstLocked=locked();if(transit.running)audio.start()})
  canvas.addEventListener('pointerdown',event=>{
    if(!document.body.classList.contains('ready'))return
    if(chase.streaming || event.pointerType==='touch'){
      if(chase.streaming){
        if(event.pointerType!=='mouse'||event.button!==0)return
        canvas.focus()
      }else begin()
      if(lookPointerId===null){
        lookPointerId=event.pointerId
        lookX=event.clientX
        lookY=event.clientY
        try { canvas.setPointerCapture(event.pointerId) } catch { /* ignore */ }
      }
      return
    }
    if(event.button!==0)return
    dragging=true;lookX=event.clientX;lookY=event.clientY
    begin()
    canvas.focus()
    if(!locked()) {
      // Drag and arrow-key look remain usable in embedded browser windows.
      try {void canvas.requestPointerLock?.()?.catch(()=>{})} catch { /* drag */ }
    }
  })
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId===lookPointerId){
      const dx=event.clientX-lookX, dy=event.clientY-lookY
      lookX=event.clientX; lookY=event.clientY
      if(chase.streaming)chase.orbit(dx,dy)
      else move(dx*1.45,dy*1.45)
    }
  })
  const endLook=(event:PointerEvent)=>{
    if(event.pointerId===lookPointerId)lookPointerId=null
  }
  canvas.addEventListener('pointerup',endLook)
  canvas.addEventListener('pointercancel',endLook)
  canvas.addEventListener('lostpointercapture',endLook)
  canvas.addEventListener('dblclick',()=>{if(chase.streaming)chase.front()})
  // iOS Safari reliably unlocks AudioContext on touchend as well as pointerdown.
  canvas.addEventListener('touchend',()=>{if(transit.running)audio.start()},{passive:true})

  if(stick){
    stick.addEventListener('pointerdown',event=>{
      if(!document.body.classList.contains('ready') || stickPointerId!==null)return
      event.stopPropagation()
      begin()
      stickPointerId=event.pointerId
      stick.classList.add('active')
      try { stick.setPointerCapture(event.pointerId) } catch { /* ignore */ }
      updateStick(event.clientX,event.clientY)
    })
    stick.addEventListener('pointermove',event=>{
      if(event.pointerId!==stickPointerId)return
      event.stopPropagation()
      updateStick(event.clientX,event.clientY)
    })
    const endStick=(event:PointerEvent)=>{
      if(event.pointerId===stickPointerId)resetStick()
    }
    stick.addEventListener('pointerup',endStick)
    stick.addEventListener('pointercancel',endStick)
  }

  window.addEventListener('pointerup',()=>{dragging=false})
  window.addEventListener('pointercancel',()=>{dragging=false})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
  window.addEventListener('mousemove',e=>{
    if(chase.streaming||!focused||document.hidden)return
    if(locked()){
      // Pointer lock may deliver a warp to screen centre after focus changes.
      const {movementX:dx,movementY:dy}=e
      const limit=firstLocked?96:240
      firstLocked=false
      if(Math.max(Math.abs(dx),Math.abs(dy))>limit)return
      move(dx,dy)
    }else if(dragging){
      if(!(e.buttons&1)){dragging=false;return}
      const dx=e.clientX-lookX,dy=e.clientY-lookY
      lookX=e.clientX;lookY=e.clientY
      if(Math.max(Math.abs(dx),Math.abs(dy))<=240)move(dx,dy)
    }
  })
  function cross(){
    ui.acknowledgeTravel()
    if(!chase.streaming)begin()
    transit.travel()
    canvas.focus()
  }
  document.querySelectorAll('#cross,#mobileCross,#returnHint').forEach(button=>button.addEventListener('click',cross))
  btnCrouch?.addEventListener('click',()=>{
    begin()
    crouchToggle=!crouchToggle
    btnCrouch.setAttribute('aria-pressed',String(crouchToggle))
  })
  btnMute?.addEventListener('click',()=>{
    begin()
    const muted=audio.toggle()
    btnMute.setAttribute('aria-pressed',String(muted))
  })
  btnRestart?.addEventListener('click',restart)
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||!document.body.classList.contains('ready'))return
    if(e.target instanceof HTMLSelectElement && e.code.startsWith('Arrow'))return
    if(/^Digit[1234]$/.test(e.code)){ui.acknowledgeTravel();begin();const era=Number(e.code.slice(-1))-1;if(transit.mode===3&&era===0)transit.travel();else transit.select(era);return}
    if(e.code==='KeyF'){ui.toggleReflections();return}
    if(e.code==='KeyH'){document.body.classList.toggle('help'); return}
    if(e.code==='KeyM'){const muted=audio.toggle();btnMute?.setAttribute('aria-pressed',String(muted));return}
    if(e.code==='KeyG'){ui.toggleAuto();return}
    if(e.code==='KeyP'){ui.togglePerf();return}
    if(e.code==='KeyT'){e.preventDefault();cross();return}
    if(e.code==='Escape'){clear();help(true);return}
    if(e.code==='KeyV'){nextMode();return}
    const {streaming}=chase
    if(streaming && e.code==='KeyN'){cam?.recenter();return}
    if(!streaming && e.code==='KeyR'){restart();return}
    const lookOrCrouch=!streaming && /^(KeyC|Arrow(Up|Down|Left|Right))$/.test(e.code)
    if(!isMovementKey(e.code) && !isRunKey(e.code) && !lookOrCrouch)return
    e.preventDefault()
    if(isMovementKey(e.code))heldYaw=undefined
    keys.add(e.code)
    begin()
  })
  window.addEventListener('keyup',e=>{
    if(keys.delete(e.code) && isMovementKey(e.code))heldYaw=undefined
  })
  const down=(code:string)=>Number(keys.has(code))
  function update(dt:number,t:number){
    const {streaming}=chase
    const time=transit.seconds
    if(time<0){
      manual=false
      turnFrom=undefined
    }
    move(857*dt*(down('ArrowRight')-down('ArrowLeft')),631*dt*(down('ArrowDown')-down('ArrowUp')))
    const strafe=clamp(down('KeyD')-down('KeyA')+stickX,-1,1)
    const forward=clamp(down('KeyW')-down('KeyS')+stickY,-1,1)
    const stickMag=Math.hypot(stickX,stickY)
    // Only a stationary viewer glances up automatically. Any look or walking
    // input takes over immediately, from the angle already on screen.
    if(!streaming && !transit.manual && time>.4 && time<4.5) {
      if(strafe||forward)manual=true
      if(!manual){
        if(turnFrom===undefined){turnFrom=aim;tiltFrom=tilt}
        const u=T.MathUtils.smootherstep(time,.67,4.18)
        const arc=-.396-turnFrom
        aim=turnFrom+Math.atan2(Math.sin(arc),Math.cos(arc))*u
        tilt=T.MathUtils.lerp(tiltFrom,.117,u)
      }
    }
    yaw=damp(yaw,aim,26,dt)
    pitch=damp(pitch,tilt,25,dt)
    crouch=damp(crouch,streaming?0:Math.max(down('KeyC'),crouchToggle?1:0),10,dt)
    const fast=down('ShiftLeft')||down('ShiftRight')||stickMag>.85
    const pace=(fast?runSpeed:walkSpeed)*(1-crouch*.58)
    const moveScale=Math.min(1,Math.hypot(strafe,forward))
    const viewYaw=heldYaw??(streaming?chase.viewYaw:yaw)
    const sin=Math.sin(viewYaw),cos=Math.cos(viewYaw)
    target.set(strafe*cos-forward*sin,-forward*cos-strafe*sin)
    if(target.lengthSq()>0)target.normalize().multiplyScalar(pace*moveScale)
    // Brake for tight cuts, then accelerate out of the planted step.
    // Retain side/back steps across a switch without forcing a U-turn.
    const fixedFacing=streaming || heldYaw!==undefined
    let rotation=0,brake=0
    if(fixedFacing){
      if(target.lengthSq()){
        const lateral=(target.y*Math.sin(facing)-target.x*Math.cos(facing))/target.length()
        target.multiplyScalar(paceScale(lateral))
      }
      steps.steer(dt,0)
    }else{
      const desired=target.lengthSq()?Math.atan2(-target.x,-target.y)-facing:0
      const angle=Math.atan2(Math.sin(desired),Math.cos(desired))
      rotation=steps.steer(dt,angle)
      facing+=rotation
      if(!chase.firstPerson)brake=T.MathUtils.smoothstep(Math.abs(angle),.38,1.92)
      target.multiplyScalar(1-.96*brake)
    }
    velocity.lerp(target,1-Math.exp(-dt*(target.lengthSq()?10+2*brake:14)))
    last.copy(pos)
    pos.addScaledVector(velocity,dt)
    constrain(pos,last)
    const traveled=pos.distanceTo(last)
    const speed=traveled/Math.max(.0001,dt)
    if(fixedFacing && traveled>.00001)steps.direction=Math.atan2(pos.x-last.x,pos.y-last.y)-(facing+Math.PI)
    else if(!fixedFacing && moveScale)steps.direction=0
    if(steps.advance(dt,traveled,speed,crouch,rotation)){
      // Turning on the spot also moves the feet, but it is not walking.
      if(moveScale>0&&speed>.4)transit.step()
      const side=Math.floor(steps.cycle/Math.PI)%2?.111:-.111
      const heading=facing
      const x=pos.x+side*Math.cos(heading)-.17*Math.sin(heading)
      const z=pos.y-side*Math.sin(heading)-.17*Math.cos(heading)
      const wet=transit.age.value>.5?T.MathUtils.smoothstep(waterMargin(x,z),0,.21):0
      if(wet>0)splash(x,z,t)
      audio.step(Math.max(speed,Math.abs(steps.turn)),Math.abs(pos.x)>2.95,wet,side)
    }
    const {weight}=steps
    player.position.set(pos.x,transit.level,pos.y)
    player.rotation.y=facing+Math.PI
    const motion=weight+.39*steps.run
    const opacity=chase.update(dt,t,player,yaw,pitch,crouch,motion,steps.cycle,strafe,yaw-aim)
    audio.position(pos.x,pos.y,chase.viewYaw)
    const blend=chase.blend
    if(avatar){
      avatar.opacity=opacity
      avatar.update(dt,t,steps,crouch,blend>0?{
        capture:avatar.cam.capture,lens:camera.position,blend
      }:undefined)
    }
    if(time>=0 && !transit.manual && blend<1) {
      const kick=(1-blend)*(.51*tremor(time,.68)+tremor(time,reveal)+1.26*tremor(time,collapse))
      const tide=(1-blend)*transit.field.value.z
      camera.rotation.x+=.032*kick+.0026*tide*Math.sin(1.9*time)
      camera.rotation.y+=.009*kick*Math.cos(63*time)
      camera.rotation.z+=.019*kick+.014*tide*Math.cos(.79*time)
      camera.position.y+=.058*kick
    }
    return motion
  }
  return {
    update,
    // The punch of the ticket is the first gesture, so sound can begin with it.
    listen(){audio.start();audio.punch()},
    player,steps,get crouch(){return crouch},
    get z(){return pos.y},
    // Fixed viewpoints for scripted screenshots; only reachable from the dev build.
    stand(x:number,z:number,heading:number,look:number){
      clear()
      pos.set(x,z)
      aim=yaw=facing=heading
      tilt=pitch=look
      steps.reset()
    },
    get streaming(){return chase.streaming || chase.blend>0}
  }
}
