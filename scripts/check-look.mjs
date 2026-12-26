import {chromium} from 'playwright-core'
import {createServer} from 'vite'
const server=await createServer({server:{host:'127.0.0.1',port:5392,strictPort:true,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage()
 await p.route('**/door-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto('http://127.0.0.1:5392/door-test')
 const results=await p.evaluate(async()=>{
  const {walker}=await import('/src/walk.ts')
  const {transit}=await import('/src/transit.ts')
  const T=await import('/node_modules/three/build/three.module.js')
  document.body.innerHTML='<canvas></canvas><button id="mode"></button>'
  document.body.classList.add('ready')
  const canvas=document.querySelector('canvas'),camera=new T.PerspectiveCamera()
  const w=walker(canvas,camera,{})
  transit.select(0)
  let t=0
  const advance=()=>{for(let i=0;i<24;i++)w.update(1/60,t+=1/60)}
  const mouse=(y,buttons=0)=>window.dispatchEvent(new MouseEvent('mousemove',{movementY:y,buttons}))
  Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>canvas})
  document.dispatchEvent(new Event('pointerlockchange'))
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
  advance()
  const base=camera.rotation.x
  mouse(720);mouse(560);advance()
  const spike=camera.rotation.x
  for(let i=0;i<8;i++)mouse(8)
  advance()
  const smooth=camera.rotation.x
  window.dispatchEvent(new Event('blur'))
  mouse(95);advance()
  const lost=camera.rotation.x
  return {base,spike,smooth,lost}
 })
 console.log(results)
 if(Math.abs(results.spike-results.base)>.03||Math.abs(results.smooth-results.spike+.123)>.03||Math.abs(results.lost-results.smooth)>.03)throw Error('unexpected pitch')
}finally{await browser.close();await server.close()}
