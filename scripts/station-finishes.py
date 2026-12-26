# Encode measured CC0 surfaces for real-time rendering. Granite has colour
# only. Its height proxy and polished finish are fitted, not measured channels.
from coatings import write,np,Path
from PIL import Image
base=Path('texture-sources/surfaces')
def scan(name):
 return np.asarray(Image.open(base/(name+'.jpg')).convert('RGB').resize((2048,2048),Image.Resampling.LANCZOS),np.float32)[::-1]
def bake(name,rgb,r,n):
 write(name,np.clip(np.dstack([rgb,r]),0,255).astype('uint8'),False)
 write(name,np.clip(n,0,255).astype('uint8'),True)
 print(name,flush=True)
if __name__=='__main__':
 g=scan('granite')
 l=g.mean(axis=2)
 pigment=g*np.array([1.011,.951,.934])
 y,x=np.gradient(l)
 bake('granite',pigment,91+(l-145)*.37,np.stack([128-x*.51,128-y*.51],axis=-1))
 # The car body is maintained green enamel. Keep grain and a restrained
 # fraction of the scan's rust rather than projecting a derelict hull.
 d=scan('green_metal_rust_diff_2k')
 rgb=d*.135+np.array([19,53,34])
 r=scan('green_metal_rust_rough_2k')[:,:,0]*.36+45
 n=scan('green_metal_rust_nor_gl_2k')[:,:,:2]
 bake('enamel',rgb,r,128+(n-128)*.37)
