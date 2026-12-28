"""Pack the CC0 Metal032 JPG set with the matching upstream 1024-square KTX2 headers."""
from textures import encode,mip,np,Image
import zipfile,io,struct,zstandard,sys
from pathlib import Path
with zipfile.ZipFile(sys.argv[1]) as bundle:
 def read(n):
  return np.asarray(Image.open(io.BytesIO(bundle.read('Metal032_1K-JPG_'+n+'.jpg'))).convert('RGB'))
 for normal in [False,True]:
  suffix='-normal' if normal else ''
  template=Path('sources/textures/asphalt_02'+suffix+'.ktx2').read_bytes()
  assert struct.unpack_from('<II',template,20)==(1024,1024) and struct.unpack_from('<II',template,40)==(11,2)
  hdr=bytearray(template[:min(struct.unpack_from('<Q',template,80+24*i)[0] for i in range(11))])
  pixels=(read('NormalGL')[:,:,:2] if normal else np.dstack([read('Color'),read('Roughness')[:,:,1]]))[::-1]
  chunks=[]
  for i in range(11):
   if i:pixels=mip(pixels)
   data=encode(pixels,'BC5_UNORM_BLOCK' if normal else 'BC7_SRGB_BLOCK')
   chunks.append((zstandard.ZstdCompressor().compress(data),len(data)))
  for i in reversed(range(11)):
   b,n=chunks[i]
   struct.pack_into('<QQQ',hdr,80+24*i,len(hdr),len(b),n)
   hdr.extend(b)
  Path('sources/textures/metal032'+suffix+'.ktx2').write_bytes(hdr)
  Path('texture-sources/surfaces/metal032_'+('nor_gl' if normal else 'diff')+'_1k.jpg').write_bytes(bundle.read('Metal032_1K-JPG_'+('NormalGL' if normal else 'Color')+'.jpg'))
