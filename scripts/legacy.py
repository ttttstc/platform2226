# Run inside scripts/hangzhou.py, using the same metre convention.
# Ribbed green coaches of the 22 series, a DF11 and the limewashed platform
# roof of the 1990s. Dimensions of small parts are read off period photographs.
import random as _random
orbital=False
rng=_random.Random(2006)
# The names below select a weathered surface in src/weathering.ts.
material('oldgreen','3f6e52',.38,.03)
material('oldstripe','d2ac55',.42,.02)
material('oldroof','6f7472',.7,.04)
material('locoblue','1d3274',.32,.04)
material('locoroof','8b97a1',.55,.05)
material('locoglass','1b2a30',.08,.2)
material('lococream','e9e1bf',.34,.02)
material('dustiron','4a3b2f',.92,.08)
material('wornrail','6f5847',.72,.18)
material('seatvinyl','24513a',.44,0)
material('cabinwall','cfcec0',.46,0)
material('cabinceil','d8d2c0',.28,0)
material('lino','5a3029',.52,0)
material('dirtyglass','6d6c66',.1,0)
material('curtain','5f7c90',.96,0)
material('soffit','c4bfb6',.94,0)
material('skyblue','4a8cc6',.5,.05)
material('redtile','8c3b2c',.24,.02)
# Ordinary painted parts.
material('sashmetal','7d7a6e',.5,.45)
material('mint','9fc4b5',.33,.05)
material('whiteenamel','d6d5cb',.4,.04)
material('tabletop','dcdac8',.34,.02)
material('batten','8f7a58',.6,.02)
material('lamphouse','7fa88c',.55,.12)
material('biscuit','d7d2ba',.69,.04)
material('signalred','9a2115',.35,.32)
material('agedcast','87857d',.88,.04)
material('railcream','c9c6b3',.63,.035)
material('bottle','7ca9bb',.2,.31)
material('binred','a3281d',.46,.03)
material('nylonblack','3d4147',.86,0)
material('nylonnavy','27334d',.84,0)
material('nylonred','7d2a2a',.82,0)
material('canvas','5c5f45',.9,0)
material('wovenblue','4b6c9c',.6,0)
material('wovenwhite','c9c8c2',.62,0)
material('cardboard','9c7a52',.9,0)
material('plasticbag','c9cfcd',.34,0)
material('eggs','6b4227',.6,0)
material('steelpot','a3a6a3',.34,.7)

def tube(m,pts,r,n=8,closed=False,r2=None):
 # Continuous smooth sweep: no gaps at the bends, unlike chained cylinders.
 bm=be(m,0)
 p=[xyz(*a) for a in pts]
 k=len(p);rings=[]
 side=None
 for i in range(k):
  a=p[(i-1)%k] if closed or i else p[0]
  b=p[(i+1)%k] if closed or i<k-1 else p[-1]
  t=(b-a).normalized()
  if side is None:
   side=t.cross(Vector((0,0,1)) if abs(t.z)<.9 else Vector((1,0,0))).normalized()
  side=(side-t*side.dot(t)).normalized()
  up=t.cross(side)
  q=r if r2 is None else r+(r2-r)*i/(k-1)
  rings.append([bm.verts.new(p[i]+side*(q*cos(2*pi*j/n))+up*(q*sin(2*pi*j/n))) for j in range(n)])
 pairs=[(i,(i+1)%k) for i in range(k if closed else k-1)]
 for i,j in pairs:
  for s in range(n):
   bm.faces.new((rings[i][s-1],rings[i][s],rings[j][s],rings[j][s-1])).smooth=True
 if not closed:
  bm.faces.new(rings[0]);bm.faces.new(rings[-1][::-1])
def bend(pts,r=.04,steps=5):
 # Round the corners of a polyline before sweeping it.
 out=[pts[0]]
 for a,b,c in zip(pts,pts[1:],pts[2:]):
  a,b,c=Vector(a),Vector(b),Vector(c)
  u=(a-b);v=(c-b)
  d=min(r,u.length*.48,v.length*.48)
  s,e=b+u.normalized()*d,b+v.normalized()*d
  for i in range(steps+1):
   t=i/steps
   out.append(tuple((1-t)**2*s+2*t*(1-t)*b+t*t*e))
 return out+[pts[-1]]
def outline(w,h,radii,inset=0,n=6):
 # Counter-clockwise from the upper right; radii are UR, UL, LL, LR.
 pts=[]
 for j,(u,v) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
  r=max(.004,radii[j]-inset)
  for i in range(n+1):
   t=(j+i/n)*pi/2
   pts.append((u*(w/2-inset-r)+r*cos(t),v*(h/2-inset-r)+r*sin(t)))
 return pts
def pad(m,w,h,thick,radii,place,edge=.026,puff=.012,flip=False,welt=None,taper=1,corner=4):
 # A stuffed panel: rolled edges, slightly domed faces. place(u,v,n)->(x,y,z).
 bm=be(m,0)
 # place() may mirror the panel; keep its faces pointing outwards either way.
 o,a,b,c=[Vector(place(*q)) for q in [(0,0,0),(.001,0,0),(0,.001,0),(0,0,.001)]]
 flip=(a-o).cross(b-o).dot(c-o)<0
 rows=[(edge*3.2+.03,-.5,-puff),(edge*1.5,-.5,-puff*.55),(edge*.45,-.42,0),(0,-.2,0),(0,.2,0),(edge*.45,.42,0),(edge*1.5,.5,puff*.55),(edge*3.2+.03,.5,puff)]
 last=None;first=None
 for inset,at,dome in rows:
  ring=[]
  for u,v in outline(w,h,radii,min(inset,min(w,h)*.44),corner):
   k=1+(taper-1)*(v/h+.5)
   ring.append(bm.verts.new(xyz(*place(u,v,at*thick*k+dome))))
  if last:
   for i in range(len(ring)):
    f=(last[i-1],last[i],ring[i],ring[i-1])
    bm.faces.new(f[::-1] if flip else f).smooth=True
  else:first=ring
  last=ring
 for ring,rev in ((first,not flip),(last,flip)):
  bm.faces.new(ring[::-1] if rev else ring).smooth=True
 if welt:
  for s in (-1,1):
   tube(welt,[place(u,v,s*.36*thick*(1+(taper-1)*(v/h+.5))) for u,v in outline(w,h,radii,edge*.2,corner)],.0042,4,True)
def arch(half,y,rise,z0,z1,mat,inner=False,power=1.0,n=32):
 bm=be(mat,0);last=[]
 for j in range(n+1):
  t=(j-n/2)*pi/n
  s=sin(t);c=cos(t)
  x=half*math.copysign(abs(s)**power,s);h=y+rise*abs(c)**power
  line=[bm.verts.new(xyz(x,h,z)) for z in (z0,z1)]
  if j:
   f=(last[0],last[1],line[1],line[0])
   bm.faces.new(f[::-1] if inner else f).smooth=True
  last=line
def helix(x,y,z,r,h,turns,wire,m):
 n=turns*12
 tube(m,[(x+r*cos(2*pi*i/12),y+h*i/n,z+r*sin(2*pi*i/12)) for i in range(n+1)],wire,6)
def bag(kind,x,y,z,w,h,d,turn=0):
 # Soft luggage, always sitting on y.
 c,s=cos(turn),sin(turn)
 def at(u,v,n):
  sag=1-.1*(v/h+.5)**2
  return (x+(u*c+n*s)*sag,y+h/2+v,z+(-u*s+n*c)*sag)
 pad(kind,w,h,d,[min(w,h)*.24]*2+[min(w,h)*.1]*2,at,min(d,.12)*.3,.018,corner=6)
 if kind not in ('plasticbag','cardboard'):
  # Outer pocket, zips and compression webbing on both faces.
  trimm='nylonnavy' if kind=='nylonblack' else 'nylonblack'
  for f in (-1,1):
   e=d*.5+.012
   pad(kind,w*.66,h*.5,.05,[.03]*4,lambda u,v,n:at(u*f,v-h*.12,f*(e+n)),.014,.008)
   tube('sashmetal',[at(-w*.3,h*.17,f*(e+.012)),at(w*.3,h*.17,f*(e+.012))],.0035,4)
   for q in (-1,1):
    tube(trimm,bend([at(q*w*.27,-h*.44,f*(e-.02)),at(q*w*.27,-h*.3,f*(e+.036)),at(q*w*.27,h*.2,f*(e+.03)),at(q*w*.25,h*.47,f*d*.3)],.05,3),.008,5)
  tube('sashmetal',[at(-w*.38,h*.485,0),at(w*.38,h*.485,0)],.004,4)
 return at
def strap(m,at,w,h,d,lift):
 tube(m,bend([at(-w*.24,h*.5-.03,d*.12),at(-w*.2,h*.5+lift,d*.1),at(w*.2,h*.5+lift,d*.1),at(w*.24,h*.5-.03,d*.12)],lift*.7),.009,6)

def trucks(center,axles):
 long=3.119 if len(axles)==2 else 4.321
 for s in [-1,1]:
  # Cast side frame with lowered pedestals over each axlebox.
  box('dustiron',s*1.085,.205,center,.13,.2,long,.03)
  box('dustiron',s*1.085,.285,center,.19,.05,long*.94,.016)
  box('dustiron',s*1.075,.02,center,.16,.15,long*.36,.03)
  for q in axles:
   z=center+q
   for x,r,d,m in [(.717,.412,.19,'dustiron'),(.782,.391,.074,'dustiron'),(.83,.336,.032,'dustiron'),(1.193,.177,.33,'dustiron')]:
    pipe(m,(s*(x-d),.056,z),(s*x,.056,z),r,28)
   # The tread is the only part rubbed bright by the rail and the shoes.
   pipe('alloy',(s*.67,.056,z),(s*.705,.056,z),.4145,40)
   pipe('dustiron',(s*1.19,.056,z),(s*1.232,.056,z),.128,20,.11)
   for k in range(4):
    t=pi/4+k*pi/2
    pipe('dustiron',(s*1.22,.056+.088*sin(t),z+.088*cos(t)),(s*1.243,.056+.088*sin(t),z+.088*cos(t)),.013,6)
   for k in [-1,1]:
    helix(s*1.185,.075,z+.3*k,.082,.235,5,.0155,'dustiron')
    pipe('dustiron',(s*1.185,.05,z+.3*k),(s*1.185,.08,z+.3*k),.108,16)
    pipe('dustiron',(s*1.185,.3,z+.3*k),(s*1.185,.33,z+.3*k),.104,16)
    box('dustiron',s*.76,.17,z+k*.47,.11,.34,.05,.012)
    box('dustiron',s*.76,.06,z+k*.437,.085,.26,.034,.01)
  tube('dustiron',[(s*1.24,-.06,center-long*.33),(s*1.24,-.06,center+long*.33)],.021,8)
  tube('dustiron',[(s*1.2,.27,center+.19),(s*1.255,-.09,center+.19)],.031,10)
  tube('gasket',bend([(s*1.02,.34,center-.42),(s*1.14,.02,center-.36),(s*1.1,.1,center+.05),(s*.98,.36,center+.12)],.12),.016,7)

start('Old_Bin')
# Municipal wheeled bin; the lid never shuts flat.
pad('binred',.53,.53,.86,[.05]*4,lambda u,v,n:(u*(1+.12*n),.452+n,v*(1+.12*n)),.02,.004)
box('binred',0,.888,0,.63,.045,.61,.016)
pad('binred',.61,.6,.052,[.06]*4,lambda u,v,n:(u,.93+n+.045*max(0,v/.3),v),.018,.016)
tube('nylonblack',bend([(-.25,.83,-.29),(-.25,.93,-.37),(.25,.93,-.37),(.25,.83,-.29)],.05),.014,8)
for a in [-1,1]:
 pipe('gasket',(a*.2,.09,-.235),(a*.262,.09,-.235),.092,20)
 pipe('dustiron',(a*.255,.09,-.235),(a*.268,.09,-.235),.05,14)
 for k in range(3):box('binred',a*.292,.52+k*.05,.02,.01,.018,.3,.004)
finish()

start('Old_Trolley')
# Waist-high hawker's cart: tea eggs in a steaming pot, noodles, water and fruit.
for a in [-1,1]:
 for q in [-1,1]:
  x,z=.285*a,.47*q
  for m,d,r in [('gasket',.024,.119),('dustiron',.03,.08),('wornrail',.04,.024)]:
   pipe(m,(x-d,.123,z),(x+d,.123,z),r,24)
  for d in [-1,1]:box('dustiron',x+d*.036,.2,z,.008,.19,.05,.003)
  tube('whiteenamel',[(a*.334,.263,.584*q),(a*.334,1.02,.584*q)],.016,8)
 tube('wornrail',bend([(a*.303,.62,-.574),(a*.303,.99,-.66),(a*.303,1.01,-.83)],.06),.017,8)
 for y in [.307,.985]:tube('whiteenamel',[(a*.336,y,-.589),(a*.336,y,.589)],.013,8)
tube('nylonblack',[(-.33,1.01,-.83),(.33,1.01,-.83)],.021,8)
box('whiteenamel',0,.594,0,.662,.576,1.151,.014)
for y in [.298,.905]:box('steelpot',0,y,0,.718,.03,1.236,.012)
for a in [-1,1]:
 box('sashmetal',a*.333,.59,-.02,.006,.46,.01)
 pipe('wornrail',(a*.334,.62,.05),(a*.352,.62,.05),.012,10)
 # Printed board leaning outwards, propped on two pegs.
 box('whiteenamel',a*.352,.66,0,.012,.36,1.08,.004)
for j in range(4):
 for k in range(3):
  x,z=(j-1.5)*.094+.01*rng.uniform(-1,1),k*.088+.31+.008*rng.uniform(-1,1)
  for m,y,r,R,h in [('bottle',.92,.031,.033,.135),('bottle',1.055,.033,.013,.045),('nylonred',1.1,.015,.015,.02),('wovenwhite',.965,.0335,.0335,.05)]:pipe(m,(x,y,z),(x,y+h,z),r,12,R)
for j in range(3):
 for k in range(2):
  for l in range(1+(j!=1)):
   x,z,y=(j-1)*.142+.012*rng.uniform(-1,1),-.471+k*.148,.92+l*.112
   pipe('nylonred' if (j+l)%3 else 'oldstripe',(x,y,z),(x,y+.104,z),.047,18,.06)
   pipe('tabletop',(x,y+.104,z),(x,y+.109,z),.062,18)
# Tea-egg pot on a coal briquette stove.
pipe('dustiron',(-.13,.92,-.02),(-.13,1.02,-.02),.15,22)
pipe('steelpot',(-.13,1.02,-.02),(-.13,1.17,-.02),.158,28)
tube('steelpot',[(-.13+.162*cos(i*pi/14),1.172,-.02+.162*sin(i*pi/14)) for i in range(28)],.007,6,True)
pipe('eggs',(-.13,1.135,-.02),(-.13,1.147,-.02),.15,24)
for i in range(13):
 t=i*2.4;r=.036*math.sqrt(i)
 x,z=-.13+r*cos(t),-.02+r*sin(t)
 pipe('eggs' if i%4 else 'cardboard',(x,1.14,z),(x,1.165,z),.021,9,.012)
tube('wornrail',bend([(-.05,1.15,.03),(.05,1.23,.08),(.09,1.32,.12)],.05),.006,6)
for i in range(7):
 pad('plasticbag' if i%2 else 'nylonred',.15,.1,.05,[.02]*4,lambda u,v,n,i=i:(.17+u,.93+i*.021+n*.4+.006*u,-.02+v+.008*(i%3)),.012,.008)
finish()

start('Old_Coach')
Z=12.559
box('dustiron',0,.6,0,2.72,.25,25.151,.049)
box('lino',0,.7945,0,3.032,.056,25.142)
box('dustiron',0,.735,0,3.05,.06,25.142,.02)
# Roof sheets overlap every 1.79 m; one ring in four is a rain-proof rib.
arch(1.588,3.21,.599,-Z,Z,'oldroof')
for k in range(-7,8):
 z=k*1.79
 tube('oldroof',[(1.592*sin((j-12)*pi/24),3.21+.602*cos((j-12)*pi/24),z) for j in range(25)],.006,5)
# Vault with wide coves, brown battens and the joints between boards.
arch(1.42,2.735,.43,-10.6,10.6,'cabinceil',True,.62,36)
for z in [-11.6,11.6]:box('cabinceil',0,3.05,z,2.96,.05,2.0,.01)
for a in [-1,1]:
 box('batten',a*.455,3.146,0,.035,.012,20.1,.003)
 for k in range(-6,7):
  if k%2:box('sashmetal',a*.8,3.115,k*1.642,.26,.012,.34,.004)
  if k%2:
   for j in range(8):box('nylonblack',a*.8,3.107,k*1.642-.13+j*.037,.21,.006,.017)
for k in range(-6,6):
 z=(k+.5)*1.642
 box('batten',0,3.158,z,.9,.006,.012)
 if k%2==0:
  box('whiteenamel',0,3.147,z+.33,.36,.03,.3,.01)
  box('tabletop',0,3.13,z+.33,.3,.02,.24,.008)
for i,k in enumerate([-5,-3,-1,1,3,5]):
 # Caged fans on a yoke, each left pointing where somebody last pushed it.
 z=k*1.642;yaw=rng.uniform(-1.3,1.3);tilt=rng.uniform(.35,.95)
 pipe('whiteenamel',(0,3.158,z),(0,3.12,z),.075,20,.06)
 pipe('mint',(0,3.13,z),(0,3.03,z),.017,10)
 axis=Vector((sin(yaw)*cos(tilt),-sin(tilt),cos(yaw)*cos(tilt)))
 u=axis.cross(Vector((0,1,0))).normalized();v=u.cross(axis)
 o=Vector((0,2.985,z))
 def spot(r,t,d,o=o,u=u,v=v,axis=axis):return tuple(o+u*(r*cos(t))+v*(r*sin(t))+axis*d)
 pipe('mint',spot(0,0,-.1),spot(0,0,.0),.052,18,.04)
 pipe('sashmetal',spot(0,0,0),spot(0,0,.05),.028,14)
 for q in range(3):
  t=q*2*pi/3+i
  bm=be('mint',0)
  f=[spot(.03,t-.3,.03),spot(.155,t-.18,.018),spot(.165,t+.42,.05),spot(.03,t+.5,.042)]
  vs=[bm.verts.new(xyz(*p)) for p in f];bm.faces.new(vs)
  vs=[bm.verts.new(xyz(*p)) for p in f];bm.faces.new(vs[::-1])
 for r,d in [(.19,.035),(.13,.072),(.07,.085),(.185,-.01)]:
  tube('sashmetal',[spot(r,j*pi/14,d) for j in range(28)],.0026,4,True)
 for j in range(22):
  t=j*pi/11
  tube('sashmetal',[spot(.02,t,.086),spot(.13,t,.072),spot(.19,t,.035),spot(.185,t,-.01),spot(.09,t,-.055)],.0015,3)
for d in [-1,1]:
 trucks(8.871*d,[-1.19,1.19])
 box('gasket',0,1.942,12.605*d,1.45,2.256,.296,.061)
 for k in range(4):box('nylonblack',0,1.942,d*(12.5+.066*k),1.5,2.3,.02,.008)
 box('oldgreen',0,1.953,d*12.505,3.077,2.633,.111,.032)
 box('dustiron',0,1.932,d*12.431,1.102,2.169,.057,.029)
 box('cabinwall',0,1.907,d*12.391,.985,2.036,.051,.022)
 box('nylonblack',0,2.167,d*12.364,.68,.972,.008)
 box('dirtyglass',0,2.167,d*12.352,.68,.972,.008)
 for q in [-1,1]:
  box('gasket',q*.35,2.167,d*12.355,.035,1.04,.03,.008)
  box('gasket',0,2.167+q*.5,d*12.355,.72,.035,.03,.008)
 box('wornrail',.41,1.72,d*12.35,.03,.16,.03,.008)
 box('oldroof',0,3.388,d*12.502,2.84,.534,.102,.154)
 for q in [-1,1]:
  box('dustiron',q*.853,.472,d*12.503,.261,.238,.301,.041)
  box('cabinwall',q*.99,1.92,d*12.436,.86,2.24,.03,.006)
  box('sashmetal',q*.985,.93,d*12.417,.81,.2,.006)
  # Saloon bulkhead: painted boarding with a kicking plate, both sides of the doorway.
  box('cabinwall',q*.974,1.992,d*10.616,.9,2.44,.07,.012)
  box('sashmetal',q*.974,.93,d*10.578,.88,.2,.006)
  box('batten',q*.527,1.9,d*10.612,.03,2.18,.1,.008)
  tube('gasket',bend([(q*.62,.56,d*12.42),(q*.62,.44,d*12.6),(q*.62,.1,d*12.7),(q*.62,.13,d*12.8)],.12),.028,8)
 box('cabinwall',0,3.02,d*10.616,1.1,.36,.07,.01)
for a in [-1,1]:
 for z,l in [(0,21.798),(-12.235,.64),(12.235,.64)]:
  box('oldgreen',a*1.499,1.131,z,.148,.981,l,.019)
  # Folded skirt and a drip seam.
  box('oldgreen',a*1.566,.655,z,.03,.05,l,.012)
  box('oldstripe',a*1.5665,1.545,z,.026,.142,l,.0125)
  for h in [1.335,1.1]:
   if z==0:tube('oldgreen',[(a*1.5715,h,z-l/2+.12),(a*1.5715,h,z+l/2-.12)],.0135,8)
  box('cabinwall',a*1.411,1.193,z,.028,.783,l)
  if z:box('oldgreen',a*1.503,2.284,z,.145,1.511,l)
 box('oldgreen',a*1.499,3.015,0,.149,.446,25.099,.026)
 box('oldstripe',a*1.571,2.86,0,.028,.092,21.8,.013)
 for z in [-12.235,12.235]:box('oldstripe',a*1.573,2.86,z,.012,.092,.64,.004)
 tube('oldgreen',[(a*1.571,2.985,-10.75),(a*1.571,2.985,10.75)],.0125,8)
 box('dustiron',a*1.588,3.215,0,.034,.05,25.143,.01)
 tube('oldroof',[(a*1.602,3.245,-12.55),(a*1.602,3.245,12.55)],.011,6)
 box('cabinwall',a*1.409,2.93,0,.032,.5,20.2)
 for zz in [-11.407,11.407]:box('oldgreen',a*1.6,3.13,zz,.03,.024,1.15,.008)
 for j in range(14):
  z=(j-6.5)*1.642
  box('oldgreen',a*1.503,2.187,z,.146,1.241,.457)
  # The last piers end at the saloon bulkhead.
  last_pier=j in (0,13)
  if last_pier:box('cabinwall',a*1.408,2.209,math.copysign(10.502,z),.043,1.272,.164,.006)
  else:
   box('cabinwall',a*1.408,2.209,z,.043,1.272,.506,.006)
   box('batten',a*1.383,2.209,z,.006,1.27,.016)
  for q in [] if last_pier else [-1,1]:
   # A pair of round-based coat hooks on every pier, one lower down.
   for h in [2.42]+([1.98] if (j+q)%3==0 else []):
    pipe('sashmetal',(a*1.388,h,z+q*.12),(a*1.379,h,z+q*.12),.024,14)
    tube('sashmetal',bend([(a*1.382,h+.012,z+q*.12),(a*1.335,h+.012,z+q*.12),(a*1.325,h+.045,z+q*.12)],.02),.006,6)
  if j==13:continue
  z+=.821
  # Brown reveal, then a frame that has been repainted too often.
  flange('oldgreen',a*1.507,2.193,z,.137,(1.235,1.217,.025,0),(1.157,1.124,.096,0),5)
  flange('batten',a*1.45,2.193,z,.06,(1.235,1.217,.025,0),(1.12,1.09,.09,0),5)
  flange('gasket',a*1.566,2.193,z,.036,(1.179,1.163,.101,0),(1.095,1.06,.086,0),5)
  flange('sashmetal',a*1.58,2.193,z,.022,(1.124,1.094,.082,0),(1.036,1.007,.063,0),5)
  # Upper light fixed, lower light lifted to a different height in every bay.
  lift=[0,.34,.06,.42,0,.21,.38,0,.12,.4,0,.28,.05][(j*5+(a>0)*3)%13]
  box('dirtyglass',a*1.548,2.465,z,.008,.47,1.05)
  box('sashmetal',a*1.552,2.215,z,.03,.034,1.06,.006)
  low=1.955+lift
  box('dirtyglass',a*1.516,low,z,.008,.5,1.03)
  for v in [-1,1]:
   box('sashmetal',a*1.516,low+v*.262,z,.03,.036,1.06,.006)
   box('sashmetal',a*1.516,low,z+v*.52,.03,.5,.034,.006)
   tube('sashmetal',bend([(a*1.5,low-.25,z+v*.26-.045),(a*1.462,low-.25,z+v*.26-.045),(a*1.462,low-.25,z+v*.26+.045),(a*1.5,low-.25,z+v*.26+.045)],.02),.007,6)
   box('sashmetal',a*1.43,2.19,z+v*.575,.03,1.13,.026,.006)
  box('sashmetal',a*1.496,low+.262,z,.02,.05,.07,.008)
  box('whiteenamel',a*1.394,1.632,z,.1,.03,1.2,.01)
  # Small table with a screwed metal edge on one bent leg.
  tx=a*1.185
  box('tabletop',tx,1.512,z,.4,.026,.6,.011)
  tube('sashmetal',[(tx+u*.2,1.512,z+v*.3) for u,v in [(1,.94),(.94,1),(-.94,1),(-1,.94),(-1,-.94),(-.94,-1),(.94,-1),(1,-.94)]],.0085,6,True)
  tube('whiteenamel',bend([(a*1.39,1.12,z),(a*1.14,1.3,z),(a*1.1,1.5,z)],.1),.014,8)
  # Heating pipe behind a knocked louvre.
  tube('whiteenamel',[(a*1.33,.93,z-.8),(a*1.33,.93,z+.8)],.032,10)
  tube('whiteenamel',[(a*1.35,1.03,z-.8),(a*1.35,1.03,z+.8)],.018,8)
  box('sashmetal',a*1.375,1.4,z+.62,.006,.05,.09,.004)
  # Curtains: gathered cloth, most tied in the middle, some let go.
  for q in [-1,1]:
   if rng.random()<.1:continue
   tied=rng.random()<.72
   bm=be('curtain',0);last=None
   knot=rng.uniform(.42,.56);wide=rng.uniform(.17,.24);seed=rng.uniform(0,9)
   for i in range(15):
    t=i/14;h=2.74-1.06*t
    pinch=1-(.72*math.exp(-((t-knot)/.13)**2) if tied else 0)
    if tied and t>knot:pinch=min(pinch,.42+.5*(t-knot))
    line=[]
    for c in range(17):
     s=c/16
     fold=.017*(1-.35*t)*sin(s*31+seed+.7*sin(t*3+seed))*(.6+.4*pinch)
     line.append(bm.verts.new(xyz(a*(1.352+fold),h+.006*sin(s*9+seed),z+q*(.6-s*wide*pinch))))
    if last:
     for c in range(16):bm.faces.new((last[c],last[c+1],line[c+1],line[c])).smooth=True
    last=line
   if tied:
    h=2.74-1.06*knot;zz=z+q*(.6-wide*.14)
    tube('curtain',[(a*1.352+.026*cos(k*pi/6),h,zz+.036*sin(k*pi/6)) for k in range(12)],.009,5,True)
  tube('sashmetal',[(a*1.352,2.752,z-.62),(a*1.352,2.752,z+.62)],.007,6)
  for q in [-1,1]:
   x=a*(.824 if a<0 else .93)
   w=1.29 if a<0 else .96
   aisle=x-a*w/2
   # One tall wedge per bench, thinner and rounded towards the aisle at the top.
   def back(u,v,n,q=q,x=x,z=z):return (x+u,1.6+v,z+q*(.722+.05*(v/.66)-n))
   r=[.1,.045,.03,.03] if a<0 else [.045,.1,.03,.03]
   pad('seatvinyl',w,.68,.118,r,back,.024,.011,flip=q>0,welt='seatvinyl',taper=.66)
   def seat(u,v,n,q=q,x=x,z=z):return (x+u,1.222+n+.016*(v/.23),z+q*(.442-v))
   r=[.075,.03,.02,.02] if a<0 else [.03,.075,.02,.02]
   pad('seatvinyl',w,.47,.1,r,seat,.026,.014,flip=q<0,welt='seatvinyl')
   # White tube frame, open underneath.
   box('whiteenamel',x,1.152,z+q*.44,w-.1,.03,.3,.006)
   for e in [aisle+a*.075,x+a*(w/2-.12)]:
    tube('whiteenamel',bend([(e,.835,z+q*.28),(e,1.14,z+q*.28),(e,1.14,z+q*.63),(e,.835,z+q*.63)],.05),.0165,8)
    for v in [.28,.63]:pipe('whiteenamel',(e,.823,z+q*v),(e,.833,z+q*v),.043,14)
   tube('whiteenamel',[(aisle+a*.075,.93,z+q*.63),(x+a*(w/2-.12),.93,z+q*.63)],.0125,7)
   # Grab handle at the shoulder, brown where the enamel has gone.
   tube('wornrail',bend([(aisle+a*.012,1.72,z+q*.70),(aisle-a*.022,1.74,z+q*.70),(aisle-a*.022,1.88,z+q*.71),(aisle+a*.012,1.9,z+q*.71)],.02),.009,7)
 # Luggage rack of close cross slats between two enamelled rails.
 for x,y,r in [(.8,2.73,.021),(1.35,2.76,.019)]:
  tube('mint',[(a*x,y,-10.55),(a*x,y,10.55)],r,10)
  for k in range(-5,6):pipe('mint',(a*x,y,k*1.93-.05),(a*x,y,k*1.93+.05),r+.004,12)
 tube('mint',[(a*.8,2.785,-10.55),(a*.8,2.785,10.55)],.009,7)
 for k in range(400):box('mint',a*1.075,2.742,-10.5+k*.0527,.54,.007,.021)
 for k in range(-6,7):
  z=k*1.642
  tube('mint',bend([(a*1.385,2.62,z),(a*1.15,2.69,z),(a*.8,2.71,z)],.12),.014,8)
  box('mint',a*1.39,2.65,z,.012,.13,.05,.005)
 for d in [-1,1]:
  z=d*11.407
  for q in [-1,1]:
   tube('wornrail',bend([(a*1.56,.86,z+q*.567),(a*1.632,.88,z+q*.567),(a*1.632,2.47,z+q*.567),(a*1.56,2.49,z+q*.567)],.05),.0165,9)
   for h in [.862,2.488]:
    box('dustiron',a*1.576,h,z+q*.567,.016,.09,.07,.006)
  for k in range(3):
   # Chequer plate in a pressed box; the noses are worn, never painted twice.
   x=a*(1.606-.096*k);y=.217+.204*k
   box('dustiron',x,y,z,.197,.03,.921,.008)
   box('wornrail',a*(1.702-.096*k),y+.004,z,.014,.034,.906,.005)
   for i in range(9):box('dustiron',x,y+.018,z-.4+i*.1,.15,.006,.034,.002)
  for u in [-1,1]:box('dustiron',a*1.585,.496,z+u*.471,.208,.593,.024,.006)
  box('nylonblack',a*1.4,.834,z,.3,.018,.92,.006)
  # Vestibule linings.
  # Vestibule: boarded on both sides of the door, up to the ceiling and over it.
  e=1 if z>0 else -1
  box('cabinwall',a*1.411,2.2,e*10.775,.028,1.25,.25,.004)
  box('cabinwall',a*1.411,1.9,e*12.175,.03,2.2,.52,.004)
  box('cabinwall',a*1.411,2.914,e*11.54,.03,.24,1.78,.004)
  for zz in [10.908,11.906]:box('sashmetal',a*1.402,1.81,e*zz,.03,1.99,.022,.005)
  box('sashmetal',a*1.402,2.802,e*11.407,.03,.022,1.02,.005)
 for z,l in [(-4.6,1.7),(1.7,2.3),(4.9,1.4)]:
  box('dustiron',a*.985,.3,z,.72,.5,l,.03)
  for k in range(max(2,int(l/.55))):
   zz=z-l/2+.3+k*.56
   if zz>z+l/2-.2:break
   box('dustiron',a*1.352,.31,zz,.018,.4,.48,.01)
   for u in [-1,1]:box('wornrail',a*1.366,.47,zz+u*.15,.02,.05,.03,.005)
   box('wornrail',a*1.368,.14,zz,.02,.035,.09,.006)
  tube('dustiron',[(a*1.3,.57,z-l/2-.3),(a*1.3,.57,z+l/2+.3)],.022,7)
 tube('dustiron',[(a*.62,.02,-6.6),(a*.62,.02,6.2)],.026,8)
pipe('dustiron',(-.62,.22,-2.05),(.62,.22,-2.05),.23,24)
pipe('dustiron',(-.62,.22,7.0),(.62,.22,7.0),.2,24)
# Mushroom ventilators in pairs and gaps, a taller flue over the boiler.
for z in [-10.3,-8.9,-6.2,-5.1,-2.4,.3,1.5,4.4,5.6,8.3]:
 x=rng.choice([-.34,.34,0])
 pipe('oldroof',(x,3.74,z),(x,3.9,z),.1,20)
 pipe('oldroof',(x,3.875,z),(x,3.915,z),.185,24,.175)
 pipe('oldroof',(x,3.915,z),(x,3.965,z),.175,24,.06)
pipe('dustiron',(.62,3.6,11.6),(.62,4.05,11.6),.075,18)
for y in [3.93,4.04]:pipe('dustiron',(.62,y,11.6),(.62,y+.03,11.6),.135,20,.1)
# Bags left by people who are out on the platform buying supper.
kinds=['nylonblack','nylonnavy','canvas','nylonred','nylonblack','wovenblue']
for a in [-1,1]:
 z=-10.1
 while z<10:
  z+=rng.uniform(.42,.7)
  if rng.random()<.46:z+=rng.uniform(.5,1.7);continue
  if z>10.1:break
  kind=rng.choice(kinds);w=rng.uniform(.36,.56);h=rng.uniform(.24,.33);d=rng.uniform(.26,.36)
  at=bag(kind,a*1.09,2.752,z,w,h,d,pi/2+rng.uniform(-.25,.25))
  if kind=='wovenblue':
   for k in range(4):
    u=-w*.36+k*w*.24
    tube('wovenwhite' if k%2 else 'nylonred',[at(u,-h*.42,s*(d*.5+.02)) if e else at(u,h*.42,s*(d*.5+.02)) for s,e in ((1,0),(1,1))],.008,4)
  strap('nylonblack' if kind!='nylonblack' else 'nylonnavy',at,w,h,d,.05)
for j in range(13):
 z=(j-6)*1.642
 for a in [-1,1]:
  if rng.random()<.62:
   # Water, noodles, sunflower seeds and an enamel mug.
   n=rng.randint(1,3)
   for i in range(n):
    x,zz=a*rng.uniform(1.06,1.3),z+(i-(n-1)/2)*.17+rng.uniform(-.02,.02)
    c=rng.random()
    if c<.45:
     for m,y,r,R,h in [('bottle',1.526,.031,.033,.135),('bottle',1.661,.033,.013,.045),('nylonred',1.706,.015,.015,.02),('wovenwhite',1.571,.0335,.0335,.05)]:pipe(m,(x,y,zz),(x,y+h,zz),r,12,R)
    elif c<.7:
     pipe('nylonred',(x,1.526,zz),(x,1.63,zz),.047,18,.06);pipe('tabletop',(x,1.63,zz),(x,1.635,zz),.062,18)
    elif c<.86:
     pipe('whiteenamel',(x,1.526,zz),(x,1.612,zz),.043,18)
     tube('whiteenamel',bend([(x,1.6,zz+.042),(x,1.59,zz+.075),(x,1.545,zz+.072),(x,1.54,zz+.042)],.02),.005,6)
    else:pad('plasticbag',.2,.13,.05,[.03]*4,lambda u,v,k,x=x,zz=zz:(x+v,1.55+k,zz+u),.016,.012)
  if rng.random()<.3:bag(rng.choice(['wovenblue','nylonblack','cardboard','canvas']),a*rng.uniform(.95,1.2),.824,z+rng.choice([-.44,.44]),.34,.24,.24,rng.uniform(-.3,.3))
finish()

start('Old_Door')
flange('oldgreen',0,1.803,0,.066,(1.014,2.419,.019,0),(.726,1.139,.071,.341))
flange('gasket',.032,2.144,0,.03,(.744,1.151,.067,0),(.682,1.067,.052,0))
flange('gasket',-.032,2.144,0,.03,(.744,1.151,.067,0),(.682,1.067,.052,0))
box('dirtyglass',0,2.138,0,.01,1.117,.742)
for d in [-1,1]:
 box('sashmetal',d*.045,1.366,.36,.02,.177,.073,.008)
 tube('wornrail',bend([(d*.05,1.393,.36),(d*.1,1.393,.36),(d*.1,1.393,.24)],.02),.011,8)
 if d>0:box('oldstripe',.034,1.545,0,.012,.142,.98,.004)
 for h in [1.335,1.1]:tube('oldgreen',[(d*.034,h,-.44),(d*.034,h,.44)],.011,6)
 box('sashmetal',d*.036,.72,0,.006,.18,.92,.003)
 tube('sashmetal',[(d*.05,1.72,-.33),(d*.05,1.72,.33)],.008,7)
for y in [.893,1.81,2.516]:pipe('wornrail',(.043,y,-.485),(.043,y+.09,-.485),.02)
finish()

start('Old_Diesel')
# DF11 0302 of the Hangzhou depot, after photographs taken at Hangzhou station in 2009.
for d in [-1,1]:
 trucks(d*5.926,[-1.787,0,1.787])
# Each level is a closed plan outline; the ends lean back above the waist and
# the roof rolls over the cab. (height at the side, height on the nose, half width, half length)
LEVELS=[(.52,.50,1.545,9.60),(.74,.74,1.6,9.70),(.99,.97,1.602,9.775),(1.035,1.015,1.602,9.785),(1.40,1.30,1.602,9.83),
 (1.83,1.735,1.602,9.86),(1.885,1.79,1.602,9.858),(1.925,1.83,1.602,9.852),(2.35,2.30,1.598,9.715),(2.84,2.83,1.585,9.565),(2.93,2.94,1.56,9.52),(3.02,3.06,1.50,9.43),
 (3.13,3.18,1.385,9.27),(3.245,3.295,1.21,9.02),(3.35,3.395,.985,8.70),(3.44,3.475,.70,8.34),(3.495,3.52,.40,8.0),(3.515,3.535,.08,7.8)]
SKIN=['oldroof','locoblue','lococream','locoblue','locoblue','lococream','locoblue','lococream','lococream','locoroof','locoroof']+['locoroof']*6
def lerp_level(y):
 # Half width and length of the nose at a height measured on the nose.
 for p,q in zip(LEVELS,LEVELS[1:]):
  if y<=q[1]:
   t=max(0,(y-p[1])/(q[1]-p[1]));return p[2]+(q[2]-p[2])*t,p[3]+(q[3]-p[3])*t
 return LEVELS[-1][2:]
def nose_z(x,w,l):
 # Gently bowed across the front, with a firm corner.
 u=min(1,abs(x)/max(w,.001))
 r=min(.27,w*.6);e=max(0,abs(x)-(w-r))
 return l-.105*u*u-(r-math.sqrt(max(0,r*r-e*e)))
def ring(ys,yn,w,l):
 pts=[]
 xs=[-1,-.995,-.975,-.94,-.9,-.84,-.7,-.5,-.25,0,.25,.5,.7,.84,.9,.94,.975,.995,1]
 zs=[8.6,8.2,7.6,7.0,6.4,4.2,2.1,0,-2.1,-4.2,-6.4,-7.0,-7.6,-8.2,-8.6]
 def h(z):
  t=max(0,min(1,(abs(z)-6.4)/2.3));t=t*t*(3-2*t)
  return ys+(yn-ys)*t
 k=min(1,(l-.4)/9.2)
 for q in xs:pts.append((q*w,yn,nose_z(q*w,w,l)))
 for z in zs:pts.append((w,h(z),z*k))
 for q in xs[::-1]:pts.append((q*w,yn,-nose_z(q*w,w,l)))
 for z in zs[::-1]:pts.append((-w,h(z),z*k))
 return pts
last=None
for i,level in enumerate(LEVELS):
 pts=ring(*level)
 if last:
  bm=be(SKIN[i-1],0)
  a=[bm.verts.new(xyz(*p)) for p in last];b=[bm.verts.new(xyz(*p)) for p in pts]
  for j in range(len(pts)):bm.faces.new((a[j],b[j],b[j-1],a[j-1])).smooth=True
 last=pts
bm=be('locoroof',0);bm.faces.new([bm.verts.new(xyz(*p)) for p in last])
def on_nose(x,y,d,off=0):
 w,l=lerp_level(y);_,l2=lerp_level(y+.02)
 slope=(l2-l)/.02
 return (x*d,y-off*slope*.9,d*(nose_z(x,w,l)+off))
def plaque(m,x,y,w,h,r,d,off,thick=.02,n=5):
 # A rounded panel that follows the curve of the nose.
 bm=be(m,0)
 edge=[(x+u,y+v) for u,v in outline(w,h,[r]*4,0,n)]
 inner=[(x+u,y+v) for u,v in outline(w,h,[r]*4,min(.03,min(w,h)*.2),n)]
 rows=[[bm.verts.new(xyz(*on_nose(px,py,d,off-thick))) for px,py in edge],
  [bm.verts.new(xyz(*on_nose(px,py,d,off-.004))) for px,py in edge],[bm.verts.new(xyz(*on_nose(px,py,d,off))) for px,py in inner]]
 for a,b in zip(rows,rows[1:]):
  for j in range(len(a)):
   f=(a[j-1],a[j],b[j],b[j-1]);bm.faces.new(f if d>0 else f)
 # Strips across the panel keep the bow of the glass.
 top=rows[2];k=len(top)//2
 for j in range(k-1):
  try:bm.faces.new((top[(j+n//2+1)%len(top)],top[(j+n//2+2)%len(top)],top[(n//2-j-1)%len(top)],top[(n//2-j)%len(top)])).smooth=True
  except ValueError:pass
for d in [-1,1]:
 # Two large panes in black rubber, a cream pillar between them.
 for a in [-1,1]:
  plaque('gasket',a*.69,2.36,1.28,.84,.07,d,.024)
  plaque('locoglass',a*.69,2.36,1.2,.76,.055,d,.03)
  tube('ink',[on_nose(a*.36,1.98,d,.05),on_nose(a*.62,2.2,d,.06),on_nose(a*.9,2.46,d,.055)],.011,6)
  tube('ink',[on_nose(a*.80,2.31,d,.056),on_nose(a*1.0,2.64,d,.052)],.013,6)
  # Marker lamp and tail lamp in bright rims.
  for q,m in [(.93,'signalred'),(1.2,'lamp')]:
   p=on_nose(a*q,1.545,d);z=p[2]
   pipe('wornrail',(p[0],p[1],z-d*.05),(p[0],p[1],z+d*.045),.105,28,.098)
   pipe('gasket',(p[0],p[1],z+d*.04),(p[0],p[1],z+d*.05),.084,24)
   pipe(m,(p[0],p[1],z+d*.045),(p[0],p[1],z+d*.058),.074,24,.05)
  tube('sashmetal',bend([on_nose(a*1.36,1.95,d,.01),on_nose(a*1.36,1.97,d,.075),on_nose(a*1.38,2.72,d,.075),on_nose(a*1.38,2.74,d,.01)],.03),.014,7)
  for q in [.42,.98]:
   # Brake and main-pipe cocks above the skirt.
   p=on_nose(a*q,.80,d)
   pipe('dustiron',(p[0],p[1],p[2]-d*.05),(p[0],p[1],p[2]+d*.09),.035,12)
   box('signalred',p[0]+a*d*.05,p[1]+.045,p[2]+d*.085,.13,.022,.022,.006)
   hx=p[0]
   tube('gasket',bend([(hx,.79,p[2]+d*.07),(hx,.62,p[2]+d*.24),(hx-d*a*.05,.34,p[2]+d*.27),(hx-d*a*.13,.27,p[2]+d*.24),(hx-d*a*.17,.36,p[2]+d*.17)],.1),.029,10)
 # Kick board and the rail above it.
 tube('sashmetal',[on_nose(x*.1,1.135,d,.055) for x in range(-12,13)],.014,7)
 for x in [-1.1,-.4,.4,1.1]:tube('sashmetal',[on_nose(x,1.135,d,-.01),on_nose(x,1.135,d,.055)],.012,6)
 # Headlight on the brow of the roof.
 pipe('locoroof',(0,3.2,d*8.65),(0,3.2,d*9.40),.275,40,.262)
 pipe('wornrail',(0,3.2,d*9.40),(0,3.2,d*9.445),.262,40,.25)
 pipe('gasket',(0,3.2,d*9.44),(0,3.2,d*9.45),.226,36)
 pipe('lamp',(0,3.2,d*9.445),(0,3.2,d*9.475),.205,36,.15)
 for a in [-1,1]:
  pipe('oldroof',(a*.5,3.56,d*8.35),(a*.5,3.56,d*8.62),.034,16,.05);pipe('oldroof',(a*.5,3.56,d*8.62),(a*.5,3.56,d*8.8),.05,20,.105)
  box('dustiron',a*.5,3.49,d*8.42,.07,.1,.1,.01)
 pipe('oldroof',(.0,3.53,d*7.6),(.0,3.76,d*7.6),.013,8);pipe('oldroof',(0,3.53,d*7.2),(0,3.6,d*7.2),.11,20,.07)
 # Skirt, coupler and the striped plough.
 box('oldroof',0,.36,d*9.50,2.96,.38,.12,.03)
 for a in [-1,1]:box('gasket',a*1.23,.36,d*9.563,.09,.2,.012,.006)
 def plough(x,y):
  return (x,y,d*(9.70-.10*abs(x)-.18*max(0,y-.02)))
 n=22
 for j in range(n):
  m='signalred' if j%2 else 'whiteenamel'
  bm=be(m,0)
  def edge(q,y):
   u=q/n*2-1;lean=.13*(1 if u>0 else -1)*(y-.10)
   return max(-1.33+.25*(y+.14),min(1.33-.25*(y+.14),u*1.33+lean))
  p=[plough(edge(j,-.14),-.14),plough(edge(j+1,-.14),-.14),plough(edge(j+1,.2),.2),plough(edge(j,.2),.2)]
  f=[bm.verts.new(xyz(*q)) for q in p]
  try:bm.faces.new(f if d>0 else f[::-1])
  except ValueError:pass
 box('dustiron',0,.03,d*9.50,2.5,.32,.06,.01)
 box('dustiron',0,.47,d*9.80,.42,.36,.36,.05)
 box('wornrail',0,.47,d*10.08,.28,.27,.34,.05)
 box('wornrail',.13,.47,d*10.27,.13,.27,.2,.04);box('wornrail',-.12,.47,d*10.21,.1,.27,.1,.03)
 for a in [-1,1]:
  # Cab side window, recessed door, its rails and steps.
  box('ink',a*1.594,2.36,d*8.72,.03,.74,.74,.012);box('locoglass',a*1.606,2.36,d*8.72,.02,.66,.66,.008)
  box('sashmetal',a*1.615,2.36,d*8.72,.012,.66,.022)
  box('gasket',a*1.594,1.86,d*7.92,.026,1.86,.66,.01);box('lococream',a*1.602,2.35,d*7.92,.034,.86,.6,.01);box('locoblue',a*1.602,1.405,d*7.92,.034,.93,.6,.01)
  box('ink',a*1.612,2.45,d*7.92,.026,.52,.4,.012);box('locoglass',a*1.62,2.45,d*7.92,.018,.45,.33)
  for q in [-.4,.4]:tube('sashmetal',bend([(a*1.6,1.02,d*7.92+q),(a*1.67,1.02,d*7.92+q),(a*1.67,2.7,d*7.92+q),(a*1.6,2.7,d*7.92+q)],.05),.015,8)
  for j in range(3):box('dustiron',a*1.53,.34-j*.2,d*7.92,.2,.035,.5,.006)
# Machine room: tall intake louvres towards one end, small windows, radiator shutters at the other.
def louvre(a,z,y,w,h,step=.058):
 box('ink',a*1.592,y,z,.03,h,w,.01)
 for k in range(int(h/step)):box('nylonblack',a*1.612,y-h/2+step*(k+.5),z,.026,.018,w-.05)
 for q in [-1,1]:box('lococream' if y>1.9 else 'locoblue',a*1.608,y,z+q*(w/2+.012),.03,h+.03,.024)
for a in [-1,1]:
 for z in [5.95,5.0,4.05]:
  louvre(a,z,2.42,.82,.74);louvre(a,z,1.46,.82,.62)
 for z in [2.7,1.75,-.55,-1.5]:
  box('ink',a*1.594,2.45,z,.03,.56,.42,.012);box('locoglass',a*1.606,2.45,z,.02,.48,.34,.008)
 for z in [-4.2,-5.15,-6.1]:louvre(a,z,2.42,.82,.74)
 louvre(a,-5.15,1.46,1.6,.5)
 # Sill and equipment boxes.
 box('oldroof',a*1.5,.49,0,.1,.12,18.9,.012)
 for z in [-2.65,2.7]:box('dustiron',a*1.22,.18,z,.5,.42,.7,.02)
box('oldroof',0,.13,0,2.7,.86,4.2,.14)
for a in [-1,1]:
 box('dustiron',a*1.36,.13,-1.1,.03,.5,.7,.01);pipe('signalred',(a*1.35,.36,1.4),(a*1.41,.36,1.4),.06,18)
# Roof hatches, fan rings and the exhaust.
for z in [5.1,3.6,-1.9]:box('locoroof',0,3.525,z,1.5,.05,1.2,.02)
for z in [-4.3,-5.9]:
 pipe('oldroof',(0,3.49,z),(0,3.6,z),.72,40);pipe('nylonblack',(0,3.6,z),(0,3.603,z),.64,36)
 for k in range(-4,5):
  u=k*.14;t=math.sqrt(.4-u*u);pipe('dustiron',(u,3.608,z-t),(u,3.608,z+t),.014,6)
box('dustiron',0,3.6,1.1,.5,.18,.9,.03);box('nylonblack',0,3.692,1.1,.36,.01,.74)
for a in [-1,1]:
 for z in [6.6,2.4,-3.2]:
  box('ink',a*1.28,3.19,z,.05,.16,.9,.01)
finish()

start('Old_Shelter')
# Twelve metres of roof: flat slab, deep longitudinal beams, one column.
box('soffit',0,2.191,0,.5,4.382,.594,.012)
box('agedcast',0,.05,0,.6,.1,.71,.014)
for side in [-1,1]:
 for k in range(6):
  for j in range(6):
   # Upright glazed tiles, 100 x 200 mm; a few corners have gone.
   if rng.random()<.03:continue
   box('redtile',side*.262,.205+j*.203,(k-2.5)*.106,.026,.194,.1,.003)
   if k<5:box('redtile',(k-2)*.106,.205+j*.203,side*.309,.1,.194,.026,.003)
 for e in [-1,1]:box('sashmetal',side*.268,.71,e*.316,.02,1.22,.02,.004)
box('agedcast',0,1.327,0,.574,.03,.668,.005)
box('soffit',0,4.15,0,7.5,.36,.42,.016)
for a in [-1,1]:
 # Tapered bracket below the cross beam.
 bm=be('soffit',0)
 pts=[(a*.24,3.98),(a*1.35,3.98),(a*.24,3.52)]
 for zz in (-1,1):
  vs=[bm.verts.new(xyz(x,y,zz*.17)) for x,y in pts]
  bm.faces.new(vs if zz*a>0 else vs[::-1])
 vs=[bm.verts.new(xyz(x,y,z)) for x,y,z in [(a*1.35,3.98,-.17),(a*1.35,3.98,.17),(a*.24,3.52,.17),(a*.24,3.52,-.17)]]
 bm.faces.new(vs if a<0 else vs[::-1])
 box('soffit',a*1.28,4.315,0,.26,.42,11.996,.014)
 box('soffit',a*3.62,4.335,0,.2,.36,11.996,.014)
 box('soffit',a*2.1,4.565,0,4.32,.12,11.998)
 box('agedcast',a*4.24,4.56,0,.07,.17,11.998,.008)
 # Corrugated blue fascia, the colour every traveller remembers.
 bm=be('skyblue',0);last=None
 n=11*24
 for i in range(n+1):
  z=-5.999+i*11.998/n
  x=a*(4.305+.016*sin(i*2*pi/6))
  line=[bm.verts.new(xyz(x,y,z)) for y in (4.36,4.79)]
  if last:
   f=(last[0],line[0],line[1],last[1])
   bm.faces.new(f if a<0 else f[::-1]).smooth=True
  last=line
 bm=be('skyblue',0);last=None
 for i in range(n+1):
  z=-5.999+i*11.998/n
  x=a*(4.302+.016*sin(i*2*pi/6))
  line=[bm.verts.new(xyz(x,y,z)) for y in (4.36,4.79)]
  if last:
   f=(last[0],line[0],line[1],last[1])
   bm.faces.new(f[::-1] if a<0 else f).smooth=True
  last=line
 box('skyblue',a*4.31,4.795,0,.09,.02,11.998)
 box('skyblue',a*4.3,4.357,0,.07,.012,11.998)
 # Eight-sided green lamp housings, most of them older than the bulbs.
 for z in [-4,0,4]:
  pipe('lamphouse',(a*2.45,4.505,z),(a*2.45,4.42,z),.18,8,.165)
  pipe('nylonblack',(a*2.45,4.424,z),(a*2.45,4.414,z),.125,16)
  pipe('warmled',(a*2.45,4.416,z),(a*2.45,4.404,z),.062,14)
  for r in [.125,.08]:tube('lamphouse',[(a*2.45+r*cos(k*pi/8),4.405,z+r*sin(k*pi/8)) for k in range(16)],.004,4,True)
 # Slack wiring clipped along the beam.
 for j in range(2):
  tube('nylonblack',[(a*(1.43+.03*j),4.44-.035*abs(sin(i*pi/4+j*.3)),-6+i*.5) for i in range(25)],.0085,5)
 for z in [-4,0,4]:tube('nylonblack',bend([(a*1.44,4.44,z+.2),(a*1.9,4.49,z+.1),(a*2.27,4.49,z)],.1),.007,5)
# Downpipe with a crooked joint, cream above and black below.
tube('wovenwhite',bend([(-.3,1.35,.36),(-.31,2.6,.36),(-.295,2.66,.36),(-.3,4.1,.36)],.03),.043,12)
tube('nylonblack',[(-.3,.03,.36),(-.3,1.37,.36)],.047,12)
for y in [.5,1.36,2.62,3.7]:box('sashmetal',-.3,y,.353,.12,.028,.11,.006)
finish()

start('Old_Horn')
# Grey re-entrant loudspeakers, one for each platform side.
box('dustiron',0,0,0,.1,.16,.1,.012)
for a in [-1,1]:
 pipe('oldroof',(a*.05,-.03,0),(a*.16,-.05,0),.045,16,.05)
 pipe('oldroof',(a*.16,-.05,0),(a*.42,-.11,0),.05,28,.17)
 tube('oldroof',[(a*(.42+.0*k),-.11+.17*cos(k*pi/14),.17*sin(k*pi/14)) for k in range(28)],.009,5,True)
 pipe('nylonblack',(a*.405,-.107,0),(a*.41,-.108,0),.15,24)
finish()

start('Old_Luggage')
# A family's things, set down where the coach should stop.
# Black wheeled suitcase with the handle left up.
at=bag('nylonblack',.66,.045,.1,.42,.6,.24,-.2)
for u in [-.13,.13]:tube('sashmetal',[at(u,.27,-.05),at(u,.62,-.06)],.006,6)
tube('nylonblack',[at(-.14,.62,-.06),at(.14,.62,-.06)],.013,7)
for u in [-.15,.15]:pipe('gasket',at(u-.018,-.31,-.09),at(u+.018,-.31,-.09),.035,14)
tube('nylonnavy',[at(-.21,-.05,.05),at(-.21,.27,.05),at(.21,.27,.05),at(.21,-.05,.05)],.004,4)
at=bag('nylonred',-.52,0,.18,.3,.4,.2,.5)
strap('nylonblack',at,.3,.4,.2,.06)
bag('plasticbag',.33,0,.42,.26,.2,.18,.8)
finish()
