import { mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { packField,packKit,unpackField,unpackKit } from '../src/pack.ts'
import { kitsByEra,packedOf,probesByEra,skyOf,texturesOf } from '../src/assets.ts'
import { squeeze } from './squeeze.mjs'

// Ship the compact forms only.
const out='dist/packed/'
mkdirSync(out,{recursive:true})
for(const name of kitsByEra){
  const raw=readFileSync('public/'+name+'.glb'),flat=packKit(raw)
  const count=b=>JSON.parse(new TextDecoder().decode(b.subarray(20,20+new DataView(b.buffer,b.byteOffset).getUint32(12,true)))).accessors.map(a=>a.count)
  assert.deepEqual(count(new Uint8Array(unpackKit(flat))),count(new Uint8Array(raw)),name)
  writeFileSync(out+name+'.kit',squeeze(flat))
}
for(const name of probesByEra){
  const raw=new Uint8Array(readFileSync('public/'+name+'.bin')),field=new Uint16Array(raw.buffer)
  const flat=packField(field,192*12,4),back=unpackField(flat,192*12,4)
  for(let i=0;i<field.length;i++)assert(Math.abs(field[i]-back[i])<=8,name)
  writeFileSync(out+name+'.light',squeeze(flat))
}
for(const file of readdirSync('dist'))if(/\.(glb|bin|vrm)$/.test(file))rmSync('dist/'+file)

// Ask for the files of the first era while the scripts are still on their way.
const small=[2026,2126,2226,2006].map((year,era)=>year+':'+JSON.stringify([
  ...packedOf(era),'textures/'+skyOf(era)+'.webp','textures/'+skyOf(era)+'.sky',...texturesOf(era).map(n=>'textures/start/'+n+'.webp')]))
const early=`<script>{const f={${small.join()}},y=new URLSearchParams(location.search).get('year');self.early=new Map((f[y]??f[2006]).map(u=>['./'+u,fetch('./'+u)]));for(const r of early.values())r.catch(()=>{})}
self.earlyDevice=(async()=>{const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance',featureLevel:'compatibility'});return a.requestDevice({requiredFeatures:[...a.features]})})().catch(()=>null)</script>`
const page=readFileSync('dist/index.html','utf8')
assert(page.includes('<head>'))
writeFileSync('dist/index.html',page.replace(/<meta charset[^>]*>/i,tag=>tag+early))
assert(readFileSync('dist/index.html','utf8').includes('self.early'))
