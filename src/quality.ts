import type { WebGPURenderer } from 'three/webgpu'

// Every machine starts with the full picture unless its graphics are known to share
// the processor's memory, and stays there as long as it keeps up. Otherwise the scene
// is drawn with fewer pixels (`inner`, along each side) and the full size is put back
// together from successive frames, see the temporal pass in optics.ts. The
// finished picture always keeps its full size.
const steps=[
  {inner:1,detail:.8},{inner:.83,detail:1},{inner:.71,detail:1.3},{inner:.6,detail:1.7},{inner:.6,detail:3}
]
// Milliseconds on the graphics unit, for 60 pictures a second.
const goal=14.5,limit=16.5
// Share of a frame that goes into shapes (fewer of them far away in the last step), into the pixels of the scene and into the finished picture.
const cost=(l:number)=>(.5+.5*steps[l].inner**2)*(steps[l].detail>2?.93:1)

type Pool={timestamps:Map<string,number>}
type Backend={trackTimestamp?:boolean,hasFeature(name:string):boolean,timestampQueryPool?:{render?:Pool},device?:{adapterInfo?:GPUInfo}}
type GPUInfo={vendor?:string,architecture?:string,type?:string}

export function adaptiveQuality(renderer:WebGPURenderer,changed:()=>void){
  const backend=renderer.backend as unknown as Backend,timed=backend.hasFeature('timestamp-query')
  const {vendor='',architecture=''}=backend.device?.adapterInfo??{}
  const shared=(/intel/i.test(vendor)&&!/hpg|xe-?2|battlemage/i.test(architecture))||/qualcomm|arm|img/i.test(vendor)
  let level=0,last=0,patience=3,good=0,raised=-1e9,tick=0,asked=false,own=false
  const spans:number[]=[],loads:number[]=[]
  const middle=(a:number[])=>[...a].sort((x,y)=>x-y)[a.length>>1]
  const go=(to:number)=>{level=to;good=0;spans.length=loads.length=0;last=0;changed()}
  const fit=(time:number,spare=1)=>{
    let to=0
    while(to<steps.length-1&&time*cost(to)/cost(level)*spare>goal)to++
    return to
  }
  return {
    // Without memory of its own: every extra picture of the scene is dear.
    shared,
    get inner(){return steps[level].inner},
    get detail(){return steps[level].detail},
    get level(){return level},
    get load(){return loads.length?middle(loads):0},
    // A first guess for graphics without memory of their own, from the size of the picture.
    guess(pixels:number){if(shared)level=fit((3.5+pixels*10.5e-6)*1.1)},
    // Time the picture on the graphics unit now and then: work on the other eras does not disturb that.
    begin(){
      own=timed&&!asked&&++tick%6===0&&!backend.trackTimestamp
      if(own)backend.trackTimestamp=true
    },
    end(){
      if(!own)return
      asked=true
      const at=level
      renderer.resolveTimestampsAsync('render').then(()=>{
        let sum=0
        for(const ms of backend.timestampQueryPool?.render?.timestamps.values()??[])sum+=ms
        if(at===level&&sum>0&&sum<1000)loads.push(sum)
        if(loads.length>5)loads.shift()
      }).catch(()=>{}).finally(()=>{asked=false})
      backend.trackTimestamp=false
    },
    // steady: nothing is loading, compiling or crossing.
    frame(now:number,steady:boolean){
      const span=now-last;last=now
      if(span>400){spans.length=0;return}
      spans.push(span)
      if(spans.length<24)return
      const pace=middle(spans);spans.length=0
      let load=0
      if(loads.length>=3)load=middle(loads)
      else if(!timed&&steady)load=pace>limit*1.3?pace:pace*.8
      if(!load)return
      // The clock of an idle unit is low and its times are long: only a picture that is late needs help.
      const better=fit(load,1.08)
      if(load>limit&&pace>18&&level<steps.length-1){
        if(now-raised<15000)patience=Math.min(48,patience*2)
        go(Math.max(level+1,fit(load)))
      }else if(better<level){
        if(++good>=patience){raised=now;go(better)}
      }else good=0
    }
  }
}
