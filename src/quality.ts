// The picture starts at full quality and stays there on any machine that keeps
// up. Only when it does not are the pixel count and the distance at which
// simplified shapes take over lowered, one step at a time, and raised again
// as soon as there is time to spare.
const steps=[{pixels:1,detail:.8},{pixels:.82,detail:1.1},{pixels:.68,detail:1.5},{pixels:.56,detail:2}]
const slow=30,fast=20,window=45

export function adaptiveQuality(changed:()=>void){
  let level=0,last=0,poor=0,good=0,patience=6,raised=-1e9
  const spans:number[]=[]
  const go=(to:number)=>{level=to;poor=good=0;spans.length=0;last=0;changed()}
  return {
    get pixels(){return steps[level].pixels},
    get detail(){return steps[level].detail},
    get level(){return level},
    // steady: nothing is loading, compiling or crossing, so the time is that of the picture alone.
    frame(now:number,steady:boolean){
      const span=now-last;last=now
      if(!steady||span>250){spans.length=0;return}
      spans.push(span)
      if(spans.length<window)return
      const middle=[...spans].sort((a,b)=>a-b)[window>>1]
      spans.length=0
      poor=middle>slow?poor+1:0
      good=middle<fast?good+1:0
      if(poor>=2&&level<steps.length-1){
        // A step up that did not hold is not tried again soon.
        if(now-raised<15000)patience=Math.min(96,patience*2)
        go(level+1)
      }else if(good>=patience&&level>0){raised=now;go(level-1)}
    }
  }
}
