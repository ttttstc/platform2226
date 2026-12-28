import {zstdCompressSync,constants as Z} from 'node:zlib'
// The decoder in the page wants to know the full length beforehand.
export function squeeze(bytes){
  const head=Buffer.alloc(4)
  head.writeUInt32LE(bytes.length)
  return Buffer.concat([head,zstdCompressSync(bytes,{params:{[Z.ZSTD_c_compressionLevel]:22,[Z.ZSTD_c_windowLog]:23}})])
}
