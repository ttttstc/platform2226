// RGBA16F is eight bytes per probe. Group each byte lane for gzip so repeated
// exponents compress together. Transposing the planes restores every bit.
export function transposeProbes(bytes:Uint8Array,columns:number){
  if(!Number.isInteger(columns)||columns<1||bytes.length%columns)throw Error('Invalid probe layout')
  const out=new Uint8Array(bytes.length)
  let k=0
  for(let c=0;c<columns;c++){
    for(let i=c;i<bytes.length;i+=columns)out[k++]=bytes[i]
  }
  return out
}
