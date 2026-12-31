import { MathUtils, Vector4 } from 'three'
import { renderGroup, uniform } from 'three/tsl'
import { trainSpeed } from './daylight'

export const reveal=2.05, collapse=12.25, duration=14.65
export const stopZ=94.9
export const doorOffsets=[8.75,-8.55]
export const coachCenters=Array.from({length:5},(_,i)=>stopZ-17.25-20*(i+2))
export const doorPositions=coachCenters.flatMap(z=>doorOffsets.map(t=>z+t))
export const doorHalf=.42
const {smoothstep}=MathUtils
const hold=14,close=36,exit=38,period=66
// Half way between two calls the consist is out of sight at one end and joins the other.
const turn=(exit+period+hold)/2
// Every era is entered with an empty platform, its train still far down the line.
export const arrival=period-6
// Position and opening are functions of one clock, including the bridge.
export function schedule(t:number){
  const brake=9
  const before=t>turn?hold+period-t:Math.max(0,hold-t),after=t>turn?0:Math.max(0,t-exit)
  const dt=Math.max(before,after)
  // Steady acceleration all the way, so the far stretch out of sight is over quickly.
  const distance=trainSpeed*dt*dt/(2*brake)
  return {z:stopZ+(before?-distance:distance),speed:trainSpeed*dt/brake,
    open:smoothstep(t,hold+.45,hold+1.95)*(1-smoothstep(t,close,close+1.5))}
}
export const years=[2026,2126,2226,2006]
// Walking is the clock of the journey: footfalls on the platform add up, and the
// next era arrives with the last of them, wherever the train is.
export const stepGoal=60
// The black hole needs an empty track for its fifteen seconds. While a train
// calls, the eras change with the shorter time front instead.
const clearFrom=exit+1
export const oldCenters=Array.from({length:6},(_,i)=>stopZ-32.75-25.5*i)
export const oldDoors=oldCenters.flatMap(z=>[z-11.407,z+11.407]).filter(z=>Math.abs(z)<53.1)
export const transit={
  ready:(_era:number)=>true,failed:new Set<number>(),pending:-1,pendingManual:false,steps:0,
  get next(){return (this.mode+1)%years.length},
  level:0,mode:0,times:years.map(()=>arrival),running:true,railSeconds:0,seconds:-1,impactZ:0,
  // With auto off the eras change only when the visitor asks (T, 1-4 or the button).
  auto:true,future:false,manual:false,occupied:false,age:uniform(0),blend:uniform(0),
  field:uniform(new Vector4(-1,0,0,0)).setGroup(renderGroup),
  velocity:uniform(trainSpeed),position:0,open:0,clock:0,
  select(index:number,manual=false){
    if(this.occupied)return
    this.pending=this.ready(index)?-1:index
    this.pendingManual=manual
    if(this.pending>=0)return
    this.level=0
    this.steps=0
    this.mode=index
    this.manual=manual
    this.future=index===2
    this.age.value=this.future?1:0
    this.seconds=-1
    this.field.value.set(-1,0,0,0)
    this.blend.value=0
    this.railSeconds=this.times[index]
    this.clock=this.railSeconds%period
    this.sync()
  },
  // One footfall. Steps inside a carriage never count towards the next era.
  step(){
    if(this.occupied||this.seconds>=0||this.pending>=0)return
    this.steps=Math.min(stepGoal,this.steps+1)
  },
  setAuto(on:boolean){
    if(this.auto===on)return
    this.auto=on
    // Start a fresh stroll, so switching back on never jumps at once.
    this.steps=0
    // Call off a crossing that has begun by itself, unless the next era already shows.
    if(!on&&!this.manual&&this.seconds>=0&&this.blend.value===0){
      this.seconds=-1
      this.field.value.set(-1,0,0,0)
    }
  },
  get strolled(){return this.auto&&!this.occupied&&this.steps>=stepGoal},
  travel(){
    if(this.occupied||this.seconds>=0||this.blend.value>0)return
    this.pending=this.next
    this.pendingManual=true
  },
  restart(){
    this.occupied=false
    this.times.fill(arrival)
    this.select(this.mode===3?3:0,false)
  },
  // The far side of a crossing.
  arrive(){
    const next=this.next
    this.times[next]=arrival
    this.select(next)
  },
  sync(){
    const train=schedule(this.clock)
    this.open=this.future?0:train.open
    this.position=this.future?-180:train.z
    this.velocity.value=this.future?0:train.speed
  },
  advance(dt:number,z:number){
    if(this.occupied){
      this.pending=-1
      if(this.manual){
        this.manual=false
        this.blend.value=0
        this.seconds=-1
      }
      return
    }
    if(this.pending>=0&&this.ready(this.pending)){
      if(this.pendingManual){
        this.pending=-1
        this.manual=true
        this.impactZ=z
        this.seconds=0
      }else this.select(this.pending)
    }
    if(this.manual&&this.seconds>=0){
      this.seconds+=dt
      // Leaving 2006, the tickets take to the air before the front moves.
      const from=years[this.mode]===2006?1.7:0
      this.blend.value=smoothstep(this.seconds,from,from+4.8)
      if(this.seconds>=from+4.8)this.arrive()
      return
    }
    this.times[this.mode]+=dt
    this.railSeconds=this.times[this.mode]
    if(this.future){
      // No train runs in the ruins, so the time front sets off as soon as the walk is done.
      if(this.pending<0&&this.strolled&&this.ready(this.next)){
        this.pending=this.next
        this.pendingManual=true
      }
      return
    }
    // The next train waits out of sight while the black hole is open.
    this.clock=this.seconds>=0?Math.min(turn,this.clock+dt):(this.clock+dt)%period
    this.sync()
    if(this.pending>=0||!this.ready(this.next))return
    if(this.seconds<0&&this.strolled){
      if(this.clock<clearFrom||this.clock>turn){
        this.pending=this.next
        this.pendingManual=true
        return
      }
      this.impactZ=z
      this.seconds=0
    }
    if(this.seconds<0)return
    this.seconds+=dt
    const t=this.seconds
    const night=smoothstep(t,.47,1.3)*(1-smoothstep(t,collapse-.08,collapse+.74))
    const size=smoothstep(t,reveal,reveal+.9)*(1-smoothstep(t,10.94,collapse))
    this.field.value.set(t,night,size,this.impactZ)
    this.blend.value=smoothstep(t,collapse-1.7,duration)
    if(this.mode===1)this.age.value=this.blend.value
    if(t>=duration)this.arrive()
  }
}
export function tremor(t:number,hit:number){
  const u=t-hit
  return u>=0?Math.exp(-4.1*u)*Math.sin(22*u):0
}
