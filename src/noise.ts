// Seeded noise takes half a second to work out. Two workers do it while the page
// waits for the models and the graphics device.
type Name='grunge'|'decay'|'waves'|'bank'
type Field=Uint8Array<ArrayBuffer>
const jobs=new Map<Name,Promise<Field>>()
function start(...names:Name[]){
  const worker=new Worker(new URL('./noise.worker.ts',import.meta.url),{type:'module'})
  const done=new Map<Name,(field:Field)=>void>()
  let fail:(error:Error)=>void
  const failed=new Promise<never>((_,reject)=>{fail=reject})
  failed.catch(()=>{})
  for(const name of names)jobs.set(name,Promise.race([new Promise<Field>(resolve=>done.set(name,resolve)),failed]))
  worker.onmessage=({data}:MessageEvent<{name:Name,field:Field}>)=>{
    done.get(data.name)!(data.field)
    done.delete(data.name)
    if(!done.size)worker.terminate()
  }
  worker.onerror=e=>fail(Error('Noise worker: '+e.message))
  worker.postMessage(names)
}
start('grunge')
start('decay','bank','waves')
export const noise=(name:Name)=>jobs.get(name)!
