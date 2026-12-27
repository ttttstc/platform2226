import { defineConfig } from 'vite'

// three compiles shaders in fixed slices of 8 ms, one per frame. Let the page set
// the slice (see paceBackground), so an era somebody is waiting for comes sooner.
const compileSlice={
  name:'compile-slice',
  transform(code:string,id:string){
    if(!/three\.webgpu\.js/.test(id))return
    const fixed='>= _compileYieldInterval'
    if(!code.includes(fixed))throw Error('three no longer yields by _compileYieldInterval')
    return {code:code.replace(fixed,'>= ( globalThis.compileSlice?.() ?? _compileYieldInterval )'),map:null}
  }
}

// Keep the renderer cacheable independently from the station model.
export default defineConfig({
  base: './',
  plugins:[compileSlice],
  worker:{format:'es'},
  build:{
    rolldownOptions:{
      output:{
        codeSplitting:{
          groups:[
            {name:'vrm',test:/@pixiv\/three-vrm/},
            {name:'three-core',test:/three\.core\.js$/,priority:3},
            {name:'three-tsl',test:/three\.tsl\.js$/,priority:2},
            {name:'three-renderer',test:/three\.(?:webgpu|module)\.js$/,priority:1}
          ]
        }
      }
    }
  }
})
