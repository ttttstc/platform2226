"""Procedural millimetre-scale coatings. BC7 sRGB + roughness, BC5 XY normals."""
from textures import encode,mip,np
from pathlib import Path
import struct,zstandard
def write(name,pixels,normal):
 suffix='-normal' if normal else ''
 if '--preview' in __import__('sys').argv or '--both' in __import__('sys').argv:
  preview=pixels
  from PIL import Image
  root=Path('.cache/skins')
  root.mkdir(exist_ok=True,parents=True)
  if normal:
   xy=(pixels.astype('float32')-128)/127
   z=np.sqrt(np.maximum(0,1-(xy**2).sum(axis=2)))
   pixels=np.dstack([pixels,128+127*z]).astype('uint8')
  else:
   Image.fromarray(pixels[::-1,:,3]).save(root/(name+'-rough.png'))
   pixels=pixels[:,:,:3]
  Image.fromarray(pixels[::-1]).save(root/(name+suffix+'.png'))
  if '--both' not in __import__('sys').argv:return
  pixels=preview
 root=Path('sources/textures')
 size=pixels.shape[0]
 count=size.bit_length()
 template='concrete_floor' if size==2048 else 'asphalt_02'
 src=(root/(template+suffix+'.ktx2')).read_bytes()
 assert struct.unpack_from('<II',src,20)==(size,size) and struct.unpack_from('<II',src,40)==(count,2)
 hdr=bytearray(src[:min(struct.unpack_from('<Q',src,80+24*i)[0] for i in range(count))])
 levels=[]
 for i in range(count):
  if i:pixels=mip(pixels)
  data=encode(pixels,'BC5_UNORM_BLOCK' if normal else 'BC7_SRGB_BLOCK')
  levels.append((zstandard.ZstdCompressor().compress(data),len(data)))
 for i in reversed(range(count)):
  b,n=levels[i]
  struct.pack_into('<QQQ',hdr,80+24*i,len(hdr),len(b),n)
  hdr.extend(b)
 (root/(name+suffix+'.ktx2')).write_bytes(hdr)
def make(name,seed,tint,rough,nx,ny,depth,leaks):
 rng=np.random.default_rng(seed)
 size=2048 if name in ('pressure','traction','console','fairing','armature','coupler','porcelain','upholstery') else 1024
 y,x=np.mgrid[0:size,0:size].astype('float32')/size
 def field(w,h):
  a=rng.standard_normal((h,w),dtype='f')
  u=x*w;v=y*h;i=u.astype(np.int32);j=v.astype(np.int32)
  du=u-i.astype("float32");dv=v-j.astype("float32")
  return ((1-du)*a[j,i]+du*a[j,(i+1)%w])*(1-dv)+dv*((1-du)*a[(j+1)%h,i]+du*a[(j+1)%h,(i+1)%w])
 def clip(a):return np.clip(a,0,1)
 dust=field(18,21)*.51+field(61,37)*.28+field(97,113)*.21
 grain=field(size,size)
 brush=field(nx,ny)
 wear=clip((field(309,5)*.6+dust+.18*grain-.75)*1.32)
 scars=np.zeros_like(x)
 # Work only in the small footprint of each physical abrasion.
 for i in range(320):
  px,py=rng.integers(0,size,2)
  L=int(rng.uniform(.004,.074)*size)
  a=rng.normal(0,.21) if i%3 else rng.random()*6.28
  v,u=np.mgrid[-L:L+1,-L:L+1]
  mask=clip(1-abs(u*np.sin(a)+v*np.cos(a))/(rng.uniform(.4,1.1)*size/1024))*clip(1-abs(u*np.cos(a)-v*np.sin(a))/L)
  scars[(v+py)%size,(u+px)%size]+=mask
 chip=clip((dust+grain*.25+wear*.66-1.22)*6+scars*2)
 panel=np.minimum(abs((x*2+.5)%1-.5),abs((y*2+.5)%1-.5))*512
 seam=clip(1.43-panel)
 rim=clip(1-abs(panel-2)*.55)
 grime=clip(1-panel/16)**2*clip(.49+dust*.49+brush*.11)
 freckles=clip((grain*.23+field(192,101)*.33+dust*.65-.86)*3)
 chip=clip(chip*.68+freckles*.38+grime*.29)
 rim*=clip(.68+dust*.65+grain*.16)
 tint=np.array(tint,dtype='float32')
 c=(1+dust*.078+grain*.014+brush*.036+rim*.21-seam*.51-grime*.26)[:,:,None]*tint
 c-=wear[:,:,None]*np.array([39,52,61])*leaks
 c+=(np.array([94,88,78])-c)*chip[:,:,None]*.85
 r=rough+grain*6+brush*13+wear*48+seam*34-chip*36+grime*31-rim*27
 h=(grain*.012+brush*.038-seam*.65+rim*.092-chip*.209+scars*.055)*depth
 if name=='veneer':
  fibre=field(340,4)*.42+field(126,3)*.32+field(56,2)*.25
  band=np.sin(2*np.pi*(x*39+field(8,3)*.41+np.sin(y*2*np.pi)*.13))
  wave=fibre*.18+band*.037+grain*.018
  c=tint*(1+wave[:,:,None])
  h=.13*wave
  r=rough+fibre*11
 if name=='upholstery':
  warp=np.sin(2*np.pi*(x*227+y*36))
  weft=np.cos(2*np.pi*(y*239-x*29))
  cross=np.sin(2*np.pi*(x+y)*34)*np.cos(2*np.pi*(x-y)*42)
  h=.064*warp+.055*weft+grain*.012
  c=(1+.16*warp+.13*weft+.14*cross+grain*.049+dust*.074)[:,:,None]*tint
  r=rough+warp*12+grain*6
 if name in ('fairing','traction'):
  c=c*.69+tint*.31
  r=r*.67+rough*.33+brush*8
  h=h*.6
 if name=='porcelain':
  c=np.minimum(255,c*.205+tint*.795)
  r=rough+grain*3+brush*12+wear*27+seam*11
 a,b=np.gradient(h*(size/1024))
 inv=127/np.sqrt(1+a*a+b*b)
 if name in ('porcelain','upholstery'):
  from PIL import Image
  def scan(channel):
   src='metal_plate_02' if name=='porcelain' else 'fabric_pattern_05'
   return np.asarray(Image.open(Path('texture-sources/surfaces')/(src+'_'+channel+'_2k.jpg')).convert('RGB'),dtype='float32')
  roughscan=scan('Rough')[:,:,0]
  norm=scan('nor_gl')[:,:,:2]
  if name=='porcelain':
   r=np.clip(r*.62+roughscan*.145,55,139)
   a=.29*a-.037*(norm[:,:,1]-128)/127
   b=.29*b-.037*(norm[:,:,0]-128)/127
  else:
   yarn=scan('col_02').mean(2)
   c*=np.clip((yarn/yarn.mean())**.41,.78,1.21)[:,:,None]
   r=r*.32+roughscan*.68
   a=.27*a-.68*(norm[:,:,1]-128)/127
   b=.27*b-.68*(norm[:,:,0]-128)/127
  inv=127/np.sqrt(1+a*a+b*b)
 write(name,np.clip(np.dstack([c,r]),0,255).astype('uint8'),False)
 write(name,np.stack([128-b*inv,128-a*inv],axis=2).astype('uint8'),True)
 print(name,flush=True)
skins=[('veneer',620,(158,106,70),126,10,10,.21,.02),('porcelain',1202,(248,247,241),88,112,890,.41,.27),('upholstery',1421,(63,91,128),213,509,641,.81,.14),('pressure',101,(213,208,192),119,70,750,1.24,.95),('traction',205,(213,220,220),89,40,995,.74,.49),('console',307,(183,188,182),141,824,34,1.14,1.24),('armature',409,(125,132,136),126,338,58,1.63,1.48),('coupler',517,(219,201,166),143,360,190,1.55,1.35),('fairing',630,(196,205,205),85,25,820,.59,.48),
 ('switchgear',716,(190,191,178),149,724,41,1.12,1.16),('cabinet',838,(139,149,156),131,94,628,1.07,.89),
 ('intake',927,(144,147,147),121,440,74,1.42,1.14),('vessel',1019,(221,216,193),112,532,28,.86,.95),
 ('dock',1123,(118,122,123),162,380,259,1.92,1.55)]
if __name__=='__main__':
 import sys,concurrent.futures
 with concurrent.futures.ProcessPoolExecutor(2) as pool:
  jobs=[pool.submit(make,*row) for row in skins if not [a for a in sys.argv[1:] if not a.startswith('--')] or row[0] in sys.argv[1:]]
  for job in jobs:job.result()
