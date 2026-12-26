import { chromium } from 'playwright-core'
import { readFile,writeFile } from 'node:fs/promises'
// Corner coordinates measured on Yxh1433's 4032x3024 photograph, CC BY-SA 4.0.
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage()
 const data=await p.evaluate(async jpg=>{
  const img=new Image()
  img.src='data:image/jpeg;base64,'+jpg
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=3584;canvas.height=440
  const c=canvas.getContext('2d')
  const a=[36,150],b=[563,163],d=[30,212],e=[567,226],k=4032/590
  for(let x=0;x<3584;x++){
   const u=x/3584
   const top=a[1]+(b[1]-a[1])*u,bot=d[1]+(e[1]-d[1])*u
   const left=a[0]+(b[0]-a[0])*u,right=d[0]+(e[0]-d[0])*u
   c.save();c.setTransform(1,0,0,1,x,0)
   c.beginPath();c.rect(0,0,1,440);c.clip()
   c.transform(1,0,(left-right)*k/440,1,0,0);c.drawImage(img,0,top*k,4032,(bot-top)*k,-left*k,0,4032,440);c.restore()
  }
  c.resetTransform()
  return canvas.toDataURL('image/webp',.97).split(',')[1]
 },(await readFile('texture-sources/surfaces/hzd-led.jpg')).toString('base64'))
 await writeFile('public/textures/led.webp',Buffer.from(data,'base64'))
}finally{await browser.close()}
