import * as T from 'three'

// Tree sprays of 2006, modelled and baked by scripts/foliage.py. The first picture is colour;
// the second holds coverage in red and the leaf normal in green and blue.
const pictures=new Map<string,T.Texture[]>()

export async function preloadPlants(load:(name:string)=>Promise<T.Texture>,...names:string[]){
  await Promise.all(names.map(async name=>pictures.set(name,await Promise.all([load(name),load(name+'-form')]))))
}

export function plantMaterial(name:string,finish:string){
  const [map,alphaMap]=pictures.get(name)!
  const m=new T.MeshStandardMaterial({map,alphaMap,vertexColors:true,side:T.DoubleSide,alphaTest:.36,roughness:.74})
  m.userData={organic:true,sway:true,finish,blades:true}
  return m
}
