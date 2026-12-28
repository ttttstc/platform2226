// What each era needs to open. scripts/pack-start.mjs reads this too, so that the page
// can ask for the files of its first era before any script has arrived.
export const kitsByEra=['hangzhou','orbital','summer','legacy']
export const probesByEra=['daylight','orbital','afterlight','legacy']
export const coatings=['pressure','traction','console','armature','coupler','fairing','switchgear','cabinet','intake','vessel','dock','porcelain','upholstery','veneer','granite','enamel']

export const coatingsOf=(era:number)=>era===2||era===3?[]:era===1?coatings.filter(n=>!['granite','enamel','veneer'].includes(n)):['veneer','granite']
export function surfacesOf(era:number){
  const pbr=era>=0?['metal032','concrete_floor_worn_001','ballast',...(era===1||era===2?['concrete_floor']:[])]:['metal032','asphalt_02','concrete_floor','concrete_floor_worn_001','corrugated_iron','ballast']
  return [...pbr,...pbr.map(key=>key+'-normal'),...(era>=0?['asphalt_02']:[]),
    ...(era===2||era===-1?['concrete_moss','forest_floor']:[]),...(era===0||era===3?[]:['rusty_metal_04'])]
}
export const texturesOf=(era:number)=>[...surfacesOf(era),...coatingsOf(era).flatMap(n=>[n,n+'-normal']),...(era===3?['leaves','leaves-form']:[])]
// One photographed sky with real cumulus for every year, turned to its own sun.
export const skyOf=(_era:number)=>'summer'
export const packedOf=(era:number)=>[`packed/${kitsByEra[era]}.kit`,`packed/${probesByEra[era]}.light`]
