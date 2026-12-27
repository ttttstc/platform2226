# Run inside scripts/hangzhou.py after legacy.py: shares its tube(), bend(),
# outline() and finish(). Interior of the 2126 consist: a bright, quiet
# cabin of cold white shells, silver and graphite, with the services covered up.
# Heights here are final; unlike HZ_Coach nothing is lifted on export.
orbital=True
rng=_random.Random(2126)
material('barealloy','aeb7be',.32,.7)
material('webbing','b4bcc2',.94,0)
material('signalorange','c98552',.48,.08)
material('signalred2','a0322a',.5,.1)
material('storageblue','6f7f8c',.66,.04)
material('rubberblack','2f353a',.86,0)
material('cushion','56616a',.92,0)
material('cushaccent','939ea6',.92,0)
material('shellpale','e6ebee',.36,.03)
material('carpet','7b858c',.95,0)

def done():
 # Closed shells may be built in either winding.
 # The seat shell is wound by hand: its strips are open and would be guessed one by one.
 for key,bm in streams.items():
  if key!=('shellpale',0):bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
 finish()
def flat(x,y,z):return lambda u,v,n:(x+u,y+v,z+n)
def tbox(m,at,c,size,r=0,yaw=0,pitch=0):
 # A box in any local frame; yaw turns about v, pitch about u.
 o=xyz(*at(*c))
 ex,ey,ez=[xyz(*at(*[c[i]+(i==k) for i in range(3)]))-o for k in range(3)]
 if yaw:ex,ez=ex*cos(yaw)-ez*sin(yaw),ez*cos(yaw)+ex*sin(yaw)
 if pitch:ey,ez=ey*cos(pitch)-ez*sin(pitch),ez*cos(pitch)+ey*sin(pitch)
 M=Matrix.Identity(4)
 for k,e in enumerate((ex,ey,ez)):
  for i in range(3):M[i][k]=e[i]*size[k]
 for i in range(3):M[i][3]=o[i]
 bmesh.ops.create_cube(be(m,r),size=1,matrix=M)
def prism(m,at,poly,n0,n1,r=0):
 bm=be(m,r)
 a=[bm.verts.new(xyz(*at(u,v,n0))) for u,v in poly]
 b=[bm.verts.new(xyz(*at(u,v,n1))) for u,v in poly]
 bm.faces.new(a[::-1]);bm.faces.new(b)
 for i in range(len(poly)):bm.faces.new((a[i-1],a[i],b[i],b[i-1]))
def bar(m,p,q,w,t,r=0):
 # Flat bar between two points lying in a plane of constant x.
 p,q=Vector(p),Vector(q);d=q-p
 e=d.normalized();s=Vector((0,-e.z,e.y))
 tbox(m,lambda u,v,n:tuple(p+Vector((u,0,0))+e*v+s*n),(0,d.length/2,0),(w,d.length,t),r)
def cush(m,w,h,thick,radius,at,puff=.012,edge=.022,n=3,taper=0,shape=None):
 # Upholstery: rolled edge and a slightly domed face, about 200 triangles.
 bm=be(m,0);last=None;ends=[]
 k0=min(w,h)*.5
 for inset,z,dome in [(k0*.62,-.5,-puff*.4),(edge,-.42,0),(0,-.12,0),(0,.16,0),(edge*.55,.42,0),(edge*1.5,.5,puff*.45),(k0*.66,.5,puff)]:
  ring=[]
  for u,v in outline(w,h,[radius]*4,min(inset,k0*.8),n):
   s=1+taper*(v/h)
   p=(u*s,v,z*thick+dome)
   ring.append(bm.verts.new(xyz(*at(*(shape(*p) if shape else p)))))
  if last:
   for i in range(len(ring)):bm.faces.new((last[i-1],last[i],ring[i],ring[i-1])).smooth=True
  ends.append(ring);last=ring
 bm.faces.new(ends[0][::-1]).smooth=True;bm.faces.new(last).smooth=True
def ribbon(m,pts,w,side,t=.0035):
 # Seat webbing as one closed strip; side is the direction across it.
 bm=be(m,0);last=None;side=Vector(side).normalized()
 P=[Vector(p) for p in pts]
 for i,p in enumerate(P):
  d=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized()
  n=d.cross(side).normalized()*t/2;s=side*w/2
  ring=[bm.verts.new(xyz(*q)) for q in (p-s-n,p+s-n,p+s+n,p-s+n)]
  if last:
   for k in range(4):bm.faces.new((last[k-1],last[k],ring[k],ring[k-1]))
  else:bm.faces.new(ring)
  last=ring
 bm.faces.new(last[::-1])
def smooth(pts,k=4):
 # Catmull-Rom through the given points.
 P=[Vector(p) for p in pts];P=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]];out=[]
 for i in range(1,len(P)-2):
  a,b,c,d=P[i-1:i+3]
  for j in range(k):
   t=j/k
   out.append(tuple(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)))
 return out+[tuple(P[-2])]
def screw(x,y,z,axis,r=.006,m='barealloy'):
 a={'x':(1,0,0),'z':(0,0,1),'y':(0,1,0)}[axis[-1]];s=-1 if axis[0]=='-' else 1
 pipe(m,(x,y,z),(x+a[0]*s*.003,y+a[1]*s*.003,z+a[2]*s*.003),r,6)

def shellseat(x,z,y0):
 # One thin folded shell from the knee to the head on a single blade, with flat
 # pads set into it. Everything follows one side profile, front lip to top.
 side=[(.4,.262),(.425,.24),(.433,.15),(.424,.02),(.41,-.09),(.424,-.165),(.482,-.21),(.6,-.24),(.8,-.29),(1.0,-.338),(1.12,-.362),(1.2,-.37),(1.225,-.372)]
 P=[Vector((0,y,q)) for _,y,q in smooth([(0,y,q) for y,q in side],3)]
 S=[0]
 for a,b in zip(P,P[1:]):S.append(S[-1]+(b-a).length)
 def on(s,u,n):
  s=max(0,min(S[-1]-1e-6,s))
  i=next(k for k in range(len(S)-1) if S[k+1]>s)
  t=(s-S[i])/(S[i+1]-S[i]);p=P[i].lerp(P[i+1],t)
  T0=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized();T1=(P[min(i+2,len(P)-1)]-P[i]).normalized()
  d=T0.lerp(T1,t).normalized()
  return (x+u,y0+p.y-d.z*n,z+p.z+d.y*n)
 def ramp(v,pts):
  for (a,p),(b,q) in zip(pts,pts[1:]):
   if v<=b:return p+(q-p)*max(0,(v-a)/(b-a))
  return pts[-1][1]
 L=S[-1]
 rings=[]
 for i,s in enumerate(S):
  h=P[i].y;back=s>.42
  w=ramp(h,[(.5,.232),(.98,.222),(1.13,.15),(1.225,.135)]) if back else ramp(s,[(0,.2),(.05,.222),(.42,.232)])
  k=ramp(s,[(0,.012),(.1,.03),(.42,.062),(.85,.056),(1.05,.03),(L,.018)])
  rings.append([(-w,k),(-w+.01,k+.002),(-w+.045,.004),(w-.045,.004),(w-.01,k+.002),(w,k),(w-.035,-.024),(-w+.035,-.024)])
 bm=be('shellpale',0)
 # Strips do not share vertices, so folds stay sharp and curves stay smooth.
 for j in range(8):
  last=None
  for s,ring in zip(S,rings):
   e=[bm.verts.new(xyz(*on(s,*ring[q%8]))) for q in (j,j+1)]
   if last:bm.faces.new((last[1],last[0],e[0],e[1])).smooth=True
   last=e
 for s,ring in ((0,rings[0]),(L,rings[-1][::-1])):bm.faces.new([bm.verts.new(xyz(*on(s,u,n))) for u,n in ring])
 def slab(m,s0,s1,w,t=.034):
  cush(m,w,s1-s0-.007,t,.012,lambda u,v,n:on((s0+s1)/2+v,u,.004+t/2+n),.002,.006,3)
 slab('cushion',.035,.2,.35);slab('cushion',.2,.375,.35)
 for k in range(5):slab('cushion',.45+k*.122,.572+k*.122,.345-.012*max(0,k-3),.03)
 slab('cushaccent',1.1,1.235,.225,.036)
 # A hairline of light along both shoulders.
 for a in [-1,1]:
  tube('coldled',[on(.5+k*.05,a*ramp(.5+k*.05,[(.5,.224),(1.0,.214)]),.012) for k in range(10)],.0032,4)
  # Blade arms carried by one strut, touch control at the tip.
  tbox('framedark',F:=flat(x,y0,z),(a*.24,.64,-.05),(.034,.016,.33),.005)
  tbox('shellpale',F,(a*.24,.626,-.05),(.026,.014,.31),.004)
  bar('barealloy',(x+a*.24,y0+.625,z-.13),(x+a*.232,y0+.43,z-.13),.05,.012)
  tbox('coldled',F,(a*.24,.6485,.085),(.016,.002,.03))
 tbox('framedark',F,(0,.012,-.02),(.3,.02,.34),.006)
 prism('barealloy',lambda u,v,n:(x+n,y0+v,z+u),[(-.13,.02),(.07,.02),(.1,.4),(-.06,.4)],-.018,.018,.004)
 # Passenger behind: a slim display and a flat pocket.
 tbox('framedark',F,(0,.9,-.424),(.262,.165,.03),.006)
 tbox('barealloy',F,(0,.9,-.375),(.12,.05,.07))
 tbox('cushion',F,(0,.63,-.29),(.3,.17,.03),.008)

start('Seat')
shellseat(0,0,0)
done()

start('Console')
# Service console beside every single seat.
K=flat(0,0,0)
prism('palepanel',lambda u,v,n:(n,v,u),[(-.26,.1),(.26,.1),(.26,.47),(.2,.56),(-.26,.56)],-.083,.083,.006)
tbox('framedark',K,(0,.055,0),(.13,.1,.44),.008)
tbox('framedark',K,(0,.563,-.03),(.172,.018,.46),.007)
tube('softled',[(.026*cos(i*pi/10),.5735,-.17+.026*sin(i*pi/10)) for i in range(20)],.0018,4,True)
pipe('framedark',(0,.566,.05),(0,.574,.05),.038,24)
for a in [-1,1]:
 tbox('barealloy',K,(a*.088,.4,.1),(.008,.02,.09),.003)
tbox('coldled',K,(0,.3,.262),(.1,.004,.004))
done()

HOLE=2.45
def bay(a,z):return a<0 and abs(z)<HOLE
start('Cabin')
POSTS=[-7.8+1.3*j for j in range(13)]
def frame(a,z,full):
 # U-section portal rib. Path in the cross plane, open face towards the room.
 path=[(1.44,.03),(1.44,1.83),(1.225,2.12),(.93,2.3),(.31,2.3)] if full else [(1.44,.03),(1.44,2.5)]
 for (x0,y0),(x1,y1) in zip(path,path[1:]):
  d=Vector((x1-x0,y1-y0));l=d.length;e=d/l;nx,ny=(-e.y,e.x) if True else 0
  at=lambda u,v,n,x0=x0,y0=y0,e=e,nx=nx,ny=ny:(a*(x0+e.x*v+nx*u),y0+e.y*v+ny*u,z+n)
  ext=.012
  tbox('framedark',at,(-.006,l/2,0),(.02,l+ext,.11))
  for s in [-1,1]:
   tbox('spinegrey',at,(.022,l/2,s*.049),(.05,l+ext,.014),.003)
   tbox('palepanel',at,(.049,l/2,s*.049),(.005,l,.018))
  tbox('palepanel',at,(.034,l/2,0),(.03,l+ext,.086))
for a in [-1,1]:
 for j,z in enumerate(POSTS):
  if j in (0,12):continue
  frame(a,z,not bay(a,z))
  if not bay(a,z):
   tbox('framedark',flat(a*1.392,1.53,z),(0,0,0),(.012,.12,.1),.004)
   if j%3==1:
    # Warm work lamp in a guard, the only non-white light in the room.
    tbox('framedark',flat(a*1.36,1.72,z),(0,0,0),(.06,.05,.09),.01)
    tbox('warmled',flat(a*1.33,1.706,z),(0,0,0),(.012,.02,.07))
    tube('barealloy',bend([(a*1.385,1.05,z-.03),(a*1.33,1.05,z-.03),(a*1.33,1.3,z-.03),(a*1.385,1.3,z-.03)],.03,3),.011,8)
 for j in range(12):
  z=-7.15+1.3*j;L=1.17
  W=lambda u,v,n,z=z:(a*(1.455-n),v,z-a*u)   # face the wall, n into the room
  seed=(j*5+(a>0)*3)%12
  stairside=bay(a,z)
  if stairside:
   # Lining continues past the opening in the upper deck.
   tbox('palepanel',W,(0,2.17,.008),(L,.6,.022),.006)
   tbox('panelgrey',W,(0,2.17,.02),(L-.12,.44,.006),.003)
   for u in [-.53,.53]:
    for v in [1.93,2.42]:screw(*W(u,v,.02),'x',.009,'framedark')
  # Kick plate, wash light, then a removable cover in one of four designs.
  tbox('framedark',W,(0,.075,.012),(L,.1,.03),.004)
  tbox('coldled',W,(0,.129,.01),(L-.2,.007,.012))
  tbox('spinegrey',W,(0,.435,-.004),(L,.6,.012))
  tbox('panelgrey',W,(0,.435,.012),(1.15,.585,.022),.006)
  # Slotted utility rail doubling as window sill.
  tbox('palepanel',W,(0,.79,.022),(L,.05,.07),.012)
  tbox('barealloy',W,(0,.757,.05),(L-.02,.026,.014),.003)
  # Deep chamfered reveal round the glass.
  for m,n,d,o,i in [('palepanel',.018,.034,(1.17,1.02,.07,0),(1.075,.93,.12,0)),('framedark',.036,.008,(1.1,.955,.13,0),(1.06,.915,.115,0))]:
   flange(m,a*(1.455-n),1.33,z,d,o,i,3)
  if seed in (1,6,8):
   h=[.3,.52,.4][seed%3]
   tbox('cushaccent',W,(0,1.79-h/2,.01),(1.03,h,.008))
   tbox('barealloy',W,(0,1.79-h,.012),(1.03,.02,.016),.004)
  if seed%2==0 and not stairside:
   tube('barealloy',bend([W(-.562,1.06,.02),W(-.562,1.06,.085),W(.562,1.06,.085),W(.562,1.06,.02)],.035,3),.013,8)
   for u in [-.562,.562]:pipe('framedark',W(u,1.06,.02),W(u,1.06,.036),.024,14)
  # Header with air nozzles, reading lamps and a mask hatch.
  if not stairside:
   prism('palepanel',lambda u,v,n,z=z:(a*u,v,z+n),[(1.45,1.835),(1.4,1.835),(1.33,1.985),(1.45,1.985)],-L/2,L/2,.005)
   for q in [-.3,.3]:
    p=(a*1.366,1.905,z+q)
    pipe('framedark',p,(p[0]-a*.012,p[1]-.005,p[2]),.027,18)
    pipe('barealloy',(p[0]-a*.012,p[1]-.005,p[2]),(p[0]-a*.02,p[1]-.009,p[2]),.015,12)
    pipe('warmled',(p[0],p[1],p[2]+.08),(p[0]-a*.008,p[1]-.004,p[2]+.08),.013,12)
  if stairside:continue
  # Overhead stowage: two doors, a net of soft bags or a small rack.
  prof=[(1.45,1.995),(1.05,1.995),(.93,2.05),(.885,2.13),(.885,2.27),(.93,2.31),(1.45,2.31)]
  C=lambda u,v,n,z=z:(a*u,v,z+n)
  kindo='net' if seed%4==1 else 'doors'
  if kindo=='doors':
   for s in [-1,1]:
    prism('palepanel',C,prof,s*.295-.288,s*.295+.288,.008)
    X=lambda u,v,n,z=z,s=s:(a*(.885-n),v,z+s*.295-a*u)
    tbox('framedark',X,(0,2.165,.0005),(.13,.052,.004),.002)
    tbox('barealloy',X,(0,2.158,.006),(.09,.026,.01),.004)
    tbox('framedark',X,(-.2,2.225,.001),(.12,.036,.003))
    tbox('softled',X,(.24,2.225,.001),(.012,.012,.004))
  else:
   tbox('spinegrey',C,(1.18,2.0,0),(.54,.014,L),.004)
   tbox('framedark',C,(1.18,2.312,0),(.54,.012,L))
   if kindo=='net':
    for k in range(3):
     m=['cushaccent','storageblue','webbing'][k]
     cush(m,.36,.24,.4,.07,lambda u,v,n,k=k:(a*(1.16+n),2.13+v,z+(k-1)*.385+u),.03,.05)
    for k in range(9):
     q=-.55+k*.1375
     ribbon('framedark',[(a*.95,2.0,z+q),(a*.9,2.1,z+q),(a*.9,2.22,z+q),(a*.95,2.31,z+q)],.012,(0,0,1))
    for v in [2.07,2.16,2.25]:pipe('framedark',(a*.9,v,z-.575),(a*.9,v,z+.575),.005,5)
  # Light under the front lip, tucked into a hood.
  tbox('framedark',C,(1.0,1.99,0),(.05,.014,1.05))
  tbox('softled',C,(1.0,1.982,0),(.022,.006,1.0))
  # Main lamp cassette with end caps and screws.
  tbox('spinegrey',C,(.765,2.325,0),(.17,.03,1.16),.004)
  tbox('softled',C,(.765,2.306,0),(.13,.008,.98))
  for q in [-.52,.52]:
   tbox('palepanel',C,(.765,2.305,q),(.15,.022,.085),.005)
   for d in [-.05,.05]:screw(a*.765+d,2.294,z+q,'-y')
  tbox('palepanel',C,(.5,2.316,0),(.34,.018,1.16),.005)
  for q in [-.5,.5]:
   for x in [.36,.64]:screw(a*x,2.307,z+q,'-y',.008,'framedark')
# Ceiling service spine. Two C rails carry the travelling arm.
for s in [-1,1]:
 for w,x,y,h in [(.045,.16,2.28,.006),(.006,.14,2.257,.05),(.006,.18,2.257,.05)]:tbox('barealloy',flat(0,0,0),(s*x,y,0),(w,h,15.2))
 for x in [.146,.174]:tbox('barealloy',flat(0,0,0),(s*x,2.233,0),(.012,.005,15.2))
 tbox('barealloy',flat(0,0,0),(s*.33,2.262,0),(.012,.012,15.2))
 for j in range(23):
  tbox('spinegrey',flat(0,0,0),(s*.16,2.297,-7.5+j*.68),(.07,.03,.05))
tbox('palepanel',flat(0,0,0),(0,2.342,0),(.68,.02,15.3))
for j in range(12):
 C=flat(0,0,-7.15+1.3*j)
 tbox('palepanel',C,(0,2.3,0),(.25,.05,1.24),.008)
 tbox('softled',C,(0,2.273,0),(.15,.008,1.12))
# Floor: latched plates, seat tracks, open side gutters.
for j in range(23):
 z=-7.36+.67*j
 tbox('deckplate',flat(.045,0,z),(0,.0165,0),(.75,.013,.655),.003)
for a in [-1,1]:
 for x in ([.646-.12,.646+.12,1.155-.12,1.155+.12] if a>0 else [.86-.12,.86+.12]):
  tbox('barealloy',flat(a*x,0,0),(0,.017,0),(.036,.012,15.3))
  tbox('framedark',flat(a*x,0,0),(0,.0235,0),(.012,.0015,15.3))
 tbox('barealloy',flat(.045+a*.362,0,0),(0,.0185,0),(.01,.009,15.3))
 for j in range(12):
  z=-7.15+1.3*j
  tbox('carpet',flat(a*.93,0,z),(0,.0115,0),(1.07,.007,1.3))
  if bay(a,z):continue
  # Light tile under a screwed grille, on alternating sides of the walk.
  if (j+(a>0))%2:
   tbox('framedark',flat(.045+a*.4,0,z),(0,.0165,0),(.055,.011,.42))
   tbox('warmled',flat(.045+a*.4,0,z),(0,.0225,0),(.03,.0025,.38))
# Window ledge lockers beside the single seats.
for j in range(12):
 z=-7.15+1.3*j
 if bay(-1,z):continue
 tbox('palepanel',flat(-1.285,0,z),(0,.33,0),(.22,.6,1.13),.012)
 tbox('framedark',flat(-1.285,0,z),(0,.06,0),(.19,.08,1.1))
 for q in [-1,1]:
  tbox('framedark',flat(-1.174,0,z+q*.28),(0,.36,0),(.004,.44,.53))
  tbox('palepanel',flat(-1.172,0,z+q*.28),(0,.36,0),(.01,.42,.51),.004)
  tbox('framedark',flat(-1.166,0,z+q*.28),(0,.5,0),(.003,.045,.12))
  tbox('barealloy',flat(-1.163,0,z+q*.28),(0,.494,0),(.007,.024,.08),.003)
 if j%3==0:
  cush('webbing',.3,.2,.34,.06,lambda u,v,n:(-1.27+n*.55,.735+v,z+.25+u),.03,.04)
  ribbon('framedark',[(-1.175,.64,z+.25),(-1.17,.8,z+.25),(-1.27,.845,z+.25),(-1.37,.78,z+.25)],.025,(0,0,1))
 elif j%3==1:
  tbox('storageblue',flat(-1.28,0,z-.2),(0,.72,0),(.17,.17,.36),.014)
  for q in [-.1,.1]:tbox('barealloy',flat(-1.194,0,z-.2+q),(0,.73,0),(.006,.05,.03),.002)
# Cabinet on each side of the stair well: a niche for the route
# display with closed doors above and below.
for z in (-2.98,2.98):
 R=lambda u,v,n,z=z:(-1.4+n,v,z-u)
 tbox('panelgrey',R,(0,.99,.0),(.62,1.9,.05),.004)
 for u in [-.3,.3]:tbox('panelgrey',R,(u,.99,.11),(.03,1.9,.22),.005)
 for v in [.05,.93,1.29,1.93]:tbox('panelgrey',R,(0,v,.11),(.58,.03,.215),.004)
 tbox('shellpale',R,(0,1.11,.12),(.5,.3,.17),.012)
 for v,h in [(.49,.82),(1.61,.58)]:
  for u in [-.143,.143]:
   tbox('shellpale',R,(u,v,.21),(.278,h,.018),.006)
   tbox('panelgrey',R,(u-math.copysign(.11,u),v,.224),(.014,.14,.014),.004)
# Partition portals with cut upper corners.
for d in [-1,1]:
 z=d*7.74
 for a in [-1,1]:
  C=lambda u,v,n:(a*u,v,z+n)
  prism('panelgrey',C,[(.5,.02),(1.46,.02),(1.46,2.33),(.31,2.33),(.31,2.24),(.5,2.05)],-.05,.05)
  for s in [-1,1]:
   prism('palepanel',C,[(.63,.16),(1.43,.16),(1.43,2.02),(1.38,2.08),(.78,2.08),(.63,1.93)],s*.052,s*.064)
   for v in [.86,1.68]:tbox('framedark',C,(1.03,v,s*.0645),(.8,.008,.003))
   for v in [.94,1.6]:
    for u in [.68,1.38]:
     pipe('barealloy',C(u,v,s*.064),C(u,v,s*.07),.012,12);tbox('framedark',C,(u,v,s*.0705),(.016,.003,.002))
   tbox('framedark',C,(1.03,.5,s*.066),(.6,.5,.004));tbox('palepanel',C,(1.03,.5,s*.07),(.58,.48,.012),.006)
   for k in range(7):tbox('framedark',C,(1.03,.36+k*.025,s*.077),(.4,.01,.003))
   for v in [.28,.72]:
    for u in [.77,1.29]:pipe('barealloy',C(u,v,s*.075),C(u,v,s*.08),.011,6)
   tbox('signalred2',C,(1.03,1.86,s*.068),(.56,.13,.008))
   tube('barealloy',bend([C(.56,.95,s*.055),C(.56,.95,s*.11),C(.56,1.55,s*.11),C(.56,1.55,s*.055)],.03,3),.013,8)
   prev=None
   for q in [(.507,.1),(.507,2.045),(.325,2.23)]:
    if prev:
     tube('softled',[C(prev[0],prev[1],s*.042),C(q[0],q[1],s*.042)],.005,5)
    prev=q
   for k in range(5):tbox('barealloy',C,(.53,.3+k*.4,s*.056),(.045,.06,.02),.004)
  pipe('signalred2',C(1.3,.95,-d*.13),C(1.3,1.3,-d*.13),.05,18);pipe('framedark',C(1.3,1.3,-d*.13),C(1.3,1.37,-d*.13),.02,10)
  for v in [1.02,1.22]:tbox('barealloy',C,(1.3,v,-d*.1),(.12,.025,.07),.004)
 tbox('panelgrey',flat(0,0,z),(0,2.23,0),(1.2,.19,.12),.01)
# Vestibules: a docking hatch overhead, ribbed lining, crew handset.
for d in [-1,1]:
 z=d*8.75
 V=flat(0,0,z)
 for a in [-1,1]:
  tbox('palepanel',V,(a*.98,2.33,0),(.88,.02,1.75),.006)
  for q in [-.8,.8]:
   for x in [.62,1.34]:screw(a*x,2.32,z+q,'-y',.01,'framedark')
  tbox('framedark',V,(a*.98,2.318,-.5),(.5,.004,.3))
  for k in range(8):tbox('spinegrey',V,(a*.98,2.315,-.62+k*.034),(.46,.006,.014))
  tbox('signalorange',V,(a*.98,2.318,.55),(.3,.004,.02))
 tbox('palepanel',V,(0,2.336,0),(1.1,.02,1.75))
 for m,r,r2,y0,y1 in [('spinegrey',.5,.5,2.33,2.3),('palepanel',.46,.44,2.3,2.275),('framedark',.36,.36,2.28,2.272),('spinegrey',.33,.3,2.272,2.262),('framedark',.12,.12,2.262,2.256)]:
  pipe(m,(0,y0,z),(0,y1,z),r,40,r2)
 tube('softled',[(.4*cos(i*pi/20),2.273,z+.4*sin(i*pi/20)) for i in range(40)],.006,5,True)
 for i in range(12):
  t=i*pi/6
  H=lambda u,v,n,t=t:(cos(t)*n-sin(t)*u,2.285+v,z+sin(t)*n+cos(t)*u)
  tbox('barealloy',H,(0,0,.475),(.075,.03,.05),.005)
  if i%3==0:tbox('signalred2',H,(0,-.024,.24),(.05,.008,.09))
 tube('barealloy',bend([(-.11,2.256,z),(-.11,2.2,z),(.11,2.2,z),(.11,2.256,z)],.03,3),.011,8)
 for a in [-1,1]:
  X=lambda u,v,n,a=a:(a*u,v,d*(7.81+n))
  tbox('framedark',X,(.83,1.18,.004),(.16,.26,.03),.008)
  tbox('signalorange',X,(.83,1.2,.03),(.045,.19,.035),.012)
  tube('rubberblack',[X(.83+.014*cos(i*pi/3),1.08-.006*i,.03+.014*sin(i*pi/3)) for i in range(40)]+[X(.83,.835,.024)],.004,4)
  tbox('framedark',X,(.83,.82,.004),(.09,.08,.026),.006)
  tbox('barealloy',X,(.83,.835,.02),(.034,.03,.012),.004)
  for q in [-.034,.034]:pipe('barealloy',X(.83+q,.8,.016),X(.83+q,.8,.02),.005,6)
  tbox('coldled',X,(.89,1.28,.02),(.012,.012,.006))
# Stair handrails: bent tube down to a flange at either end.
for x,wall in [(-1.413,1),(-.511,0)]:
 tube('barealloy',bend([(x,.03,2.12),(x,.89,2.12),(x,.92,1.94),(x,3.47,-1.955),(x,3.499,-2.2),(x,2.64,-2.2)],.09,6),.0225,12)
 for y,z in [(.03,2.12),(2.63,-2.2)]:pipe('framedark',(x,y,z),(x,y+.014,z),.045,18)
tbox('palepanel',flat(-1.43,2.59,0),(0,0,0),(.02,.26,4.95))
# Underside and edge of the opening in the upper deck.
for d in [-1,1]:
 U=flat(-.98,0,d*2.24)
 tbox('palepanel',U,(0,2.342,0),(.86,.016,.4),.004)
 for q in [-.36,.36]:
  for n in [-.15,.15]:screw(-.98+q,2.334,d*2.24+n,'-y',.009,'framedark')
 tbox('framedark',flat(-.98,0,d*2.04),(0,2.47,0),(.9,.3,.05),.012)
 tbox('warmsoft',flat(-.98,0,d*2.01),(0,2.4,0),(.8,.014,.006))
tbox('framedark',flat(-.47,0,0),(0,2.47,0),(.05,.3,4.1),.012)
tbox('warmsoft',flat(-.499,0,0),(0,2.4,0),(.006,.014,3.8))
# Ceiling handrails above the walk.
for a in [-1,1]:
 tube('barealloy',[(a*.68,2.06,-7.6),(a*.68,2.06,-2.6 if a<0 else 7.6)],.0145,8)
 if a<0:tube('barealloy',[(a*.68,2.06,2.6),(a*.68,2.06,7.6)],.0145,8)
 for j,z in enumerate(POSTS):
  if j in (0,12) or bay(a,z):continue
  bm=None
  pipe('spinegrey',(a*.68,2.06,z),(a*.74,2.29,z),.011,8)
done()
