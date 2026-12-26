import { chromium } from 'playwright-core'
import { readFile,writeFile } from 'node:fs/promises'
// Corner coordinates measured on XiaYZ2023's 5678x4258 photograph, CC BY-SA 4.0.
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage()
 const data=await p.evaluate(async jpg=>{
  const img=new Image()
  img.src='data:image/jpeg;base64,'+jpg
  await img.decode()
  const canvas=document.createElement('canvas')
  // XiaYZ2023, CRH380B-358703. Map the printed face of the first headrest.
  canvas.width=736;canvas.height=592
  const c=canvas.getContext('2d')
  c.drawImage(img,44.5*5678/622,190*4258/467,79*5678/622,62.5*4258/467,0,0,736,592)
  return canvas.toDataURL('image/webp',.97).split(',')[1]
 },(await readFile('texture-sources/surfaces/crh-interior.jpg')).toString('base64'))
 await writeFile('public/textures/cloth.webp',Buffer.from(data,'base64'))
}finally{await browser.close()}
