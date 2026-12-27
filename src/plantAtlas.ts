import * as T from 'three'

// Tree sprays of 2006, modelled and baked by scripts/foliage.py. The first picture is colour;
// the second holds coverage in red and the leaf normal in green and blue.
type Pair=[HTMLImageElement,HTMLImageElement]
const jobs=new Map<string,Promise<void>>(),pictures=new Map<string,Pair>()

export function preloadPlants(...names:string[]){
  const load=(key:string)=>new T.ImageLoader().loadAsync(import.meta.env.BASE_URL+'textures/'+key+'.webp')
  return Promise.all(names.map(name=>{
    let job=jobs.get(name)
    if(!job)jobs.set(name,job=Promise.all([load(name),load(name+'-form')]).then(pair=>{pictures.set(name,pair)}))
    return job
  }))
}

export function plantMaterial(name:string,finish:string){
  const [map,alphaMap]=pictures.get(name)!.map((image,i)=>{
    const c=document.createElement('canvas')
    c.width=image.width;c.height=image.height
    c.getContext('2d')!.drawImage(image,0,0)
    const t=new T.CanvasTexture(c)
    if(i)t.userData.hint='color'
    else t.colorSpace=T.SRGBColorSpace
    t.anisotropy=4
    return t
  })
  const m=new T.MeshStandardMaterial({map,alphaMap,vertexColors:true,side:T.DoubleSide,alphaTest:.36,roughness:.74})
  m.userData={organic:true,sway:true,finish,blades:true}
  return m
}
