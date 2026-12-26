// Prepare the photographed letter masks offline so the entry frame does no pixel readback.
import { chromium } from 'playwright-core'
import { readFile,writeFile } from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage()
 const maps=await p.evaluate(async inputs=>{
 const [ledPhoto,exitPhoto,floorPhoto]=await Promise.all(inputs.map(async url=>{
  const im=new Image();im.src=url;await im.decode();return im
 }))
 const label=(w,h,fn)=>{
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  fn(canvas.getContext('2d',{willReadFrequently:true}))
  return {canvas,color:{setScalar(){}}}
 }
 const text=(c,s,x,y,size,color,weight)=>{
  c.font=weight+' '+size+'px Arial';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y)
 }
 const smooth=(n,l,h)=>{const u=Math.min(1,Math.max(0,(n-l)/(h-l)));return u*u*(3-2*u)}
 // Extract the printed outlines from the actual South 3 panel (Leiem, CC0).
 // Correct the small tilt column by column. White paint separates from blue
 // even though the station lights clip the sign background in the photograph.
 const mask=document.createElement('canvas')
 mask.width=1700;mask.height=208
 const m=mask.getContext('2d')
 for(let x=0;x<1700;x++){
  const u=x/1700
  m.drawImage(exitPhoto,64+u*842,85-u*7,1,101,x,0,1,208)
 }
 const data=m.getImageData(0,0,1700,208)
 for(let j=0;j<data.data.length;j+=4){
  const k=smooth(data.data[j],176,231)
  data.data[j]=234;data.data[j+1]=244;data.data[j+2]=248;data.data[j+3]=255*k
 }
 m.putImageData(data,0,0)
 const name=label(1536,252,c=>{
  c.fillStyle='#112a47';c.fillRect(0,0,1536,252)
  c.drawImage(mask,125,9,650,170,270,9,996,230)
 },.32)
 name.roughness=.61;name.color.setScalar(.38)
 const exit=label(1700,307,c=>{
  c.fillStyle='#e5ebea';c.fillRect(0,0,1700,307)
  c.fillStyle='#0c2942';c.beginPath();c.roundRect(0,0,1700,209,[0,0,28,28]);c.fill()
  c.drawImage(mask,0,0)
  c.drawImage(exitPhoto,340,184,301,39,551,213,602,78)
  const strip=c.getImageData(552,216,600,69)
  for(let i=0;i<strip.data.length;i+=4){
   const val=36+195*smooth(strip.data[i],187,253)
   strip.data[i]=val;strip.data[i+1]=val+3;strip.data[i+2]=val+8
  }
  c.putImageData(strip,552,216)
 },.42)
 exit.roughness=.58;exit.color.setScalar(.4)
 // The photograph faces the opposite direction. Keep the writing legible on both sides.
 const makeLED=(reverse)=>{
  const panel=label(3584,440,c=>{
   c.drawImage(ledPhoto,0,0)
   // Lift the complete photographed pairs, preserving the spacing within
   // each number. Optical margins are matched at both outer bezels.
   const numbers=document.createElement('canvas')
   numbers.width=3584;numbers.height=440
   numbers.getContext('2d').drawImage(c.canvas,0,0)
   const fields=[[0,361,53,302],[3190,394,3256,301]]
   for(const side of [0,1]){
    const [x,w]=fields[side]
    const [, ,source,width]=fields[reverse?side:1-side]
    const centre=side?3381:192
    c.save()
    c.beginPath();c.rect(x,64,w,266);c.clip()
    c.drawImage(numbers,x,45,w,7,x,64,w,266)
    c.drawImage(numbers,source,66,width,268,centre-142,66,284,268)
    c.restore()
   }
   // Use the recorded strokes and their real spacing, including the matrix
   // numerals. Separate the overexposed red channel from the cyan backlight.
   const film=c.getImageData(0,0,3584,440)
   const pixels=film.data
   for(let i=0;i<pixels.length;i+=4){
    const x=(i/4)%3584,y=Math.floor(i/14336)
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
    const lit=smooth(Math.max(g,r,b),91,235)
    const cyan=smooth(g-r,38,179)
    const neutral=smooth(r,169,248)
    const white=neutral*lit
    const mask=1-.081*Number(x%5===0||y%5===0)
    pixels[i]=(5+r*(.22+.71*lit)+white*4)*mask
    pixels[i+1]=(8+g*(.24+.54*lit-.479*cyan))*mask
    pixels[i+2]=(27+b*(.55+.27*lit-.178*cyan))*mask
   }
   // The two cyan bars have clipped green and blue but their red channel
   // still resolves the glyph outlines. Remove the halo around adjacent strokes.
   const src=c.getImageData(0,0,3584,440).data
   for(let y=48;y<287;y++)for(let x=437;x<1427;x++){
    if(y<166&&(x>741||y>143)||y>=166&&y<198)continue
    const j=(y*3584+x)*4
    if(src[j+2]<183)continue
    const r=src[j]*.67+Math.min(src[j-12],src[j+12],src[j-43008],src[j+43008])*.33
    const coverage=smooth(r,152,233)
    pixels[j]=11+226*coverage;pixels[j+1]=67+168*coverage;pixels[j+2]=159+88*coverage
   }
   c.putImageData(film,0,0)
   // Recover dial markings lost in the source highlight. Fixed time just before departure.
   c.save();c.translate(1813,216)
   const dial=c.createRadialGradient(12,-26,15,0,0,168)
   dial.addColorStop(0,'#ebebdf');dial.addColorStop(.93,'#d5d6d0');dial.addColorStop(1,'#a0a5aa')
   c.fillStyle=dial;c.beginPath();c.arc(0,0,167,0,Math.PI*2);c.fill()
   for(let i=0;i<60;i++){
    c.fillStyle='#333633';c.fillRect(-1.7,-157,3.4,i%5?8:17)
    c.rotate(Math.PI/30)
   }
   for(let i=1;i<=12;i++){
    const a=i*Math.PI/6
    text(c,String(i),Math.sin(a)*120,-Math.cos(a)*120,27,'#282c2d',500)
   }
   c.fillStyle='#222528'
   c.rotate((9+55/60)*Math.PI/6);c.fillRect(-5,-88,10,104)
   c.rotate((11-9-55/60)*Math.PI/6);c.fillRect(-3,-131,6,155)
   c.restore()
  },.51)
  panel.color.setScalar(.055)
  panel.roughness=.38
  panel.metalness=.08
  return panel
 }

 const platform=label(2176,144,c=>{
  for(let j=0;j<2176;j++){
   const u=j/2176
   const x=64+500*u+26*u*(u-1)
   const y=174+(x-64)*.144
   const dx=8-9*u,h=14.7+5.1*u
   const k=floorPhoto.width/648
   c.save();c.translate(j,0);c.beginPath();c.rect(0,0,1,144);c.clip()
   c.transform(1,0,dx*k/144,1,0,0);c.drawImage(floorPhoto,0,y*k,floorPhoto.width,h*k,-x*k,0,floorPhoto.width,144);c.restore()
  }
 })
 const out={platform,station:name,exit,depart:makeLED(false),return:makeLED(true)}
 return Object.fromEntries(Object.entries(out).map(([key,val])=>[key,val.canvas.toDataURL('image/webp',.98).split(',')[1]]))
 },await Promise.all(['public/textures/led.webp','texture-sources/surfaces/south3.jpg','texture-sources/surfaces/platform.jpg'].map(async path=>'data:image/'+(path.endsWith('jpg')?'jpeg':'webp')+';base64,'+(await readFile(path)).toString('base64'))))
 for(const [key,data] of Object.entries(maps))await writeFile('public/textures/'+key+'.webp',Buffer.from(data,'base64'))
}finally{await browser.close()}
