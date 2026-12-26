// Serve only the files bundled alongside this launcher, on this computer.
import {createServer} from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {extname,resolve,sep} from 'node:path'
import {spawn} from 'node:child_process'
const root=fileURLToPath(new URL('./station/',import.meta.url))
const types={'.webp':'image/webp','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html; charset=utf-8','.ktx2':'image/ktx2','.wasm':'application/wasm','.glb':'model/gltf-binary','.wav':'audio/wav','.json':'application/json'}
const server=createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
    if(!path.startsWith(resolve(root)+sep)||!['GET','HEAD'].includes(req.method))throw Error()
    const stat=statSync(path)
    if(!stat.isFile())throw Error()
    const etag='"'+stat.size+'-'+stat.mtimeMs+'"'
    res.setHeader('ETag',etag)
    if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}
    res.writeHead(200,{'content-type':types[extname(path)]??'application/octet-stream','content-length':stat.size,'cache-control':'no-cache','x-content-type-options':'nosniff'})
    if(req.method==='HEAD')return res.end()
    createReadStream(path).on('error',()=>res.destroy()).pipe(res)
  }catch{res.writeHead(404);res.end()}
})
let port=5376
server.on('error',err=>{
  if(err.code==='EADDRINUSE'&&port<5386)server.listen(++port,'127.0.0.1')
  else throw err
})
server.on('listening',()=>{
  const url='http://127.0.0.1:'+port+'/'
  console.log('Hangzhou East  '+url+'   /   Ctrl+C to close')
  if(process.argv.includes('--open')&&process.platform==='win32')
    spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).unref()
})
server.listen(port,'127.0.0.1')
