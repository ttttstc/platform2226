# Run inside scripts/hangzhou.py after legacy.py: shares its tube(), bend(),
# outline() and finish(). Interior of the 2126 consist. Pale removable covers
# sit on a dark frame, and the services stay visible in the gaps between them.
# Heights here are final; unlike HZ_Coach nothing is lifted on export.
orbital=True
rng=_random.Random(2126)
material('seatdark','333a42',.9,0)
material('barealloy','989c9c',.33,.8)
material('webbing','a89e88',.94,0)
material('gripbar','2b3033',.66,0)
material('signalorange','d5672a',.48,.08)
material('signalred2','a0322a',.5,.1)
material('storageblue','424d60',.66,.04)
material('foil','b08a45',.3,.8)
material('rubberblack','15181a',.86,0)

def done():
 # Closed shells may be built in either winding.
 for bm in streams.values():bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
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

def cradle(x,z,y0):
 # Fourteen degrees of recline. The headrest floats clear of the shoulders,
 # and the floor stays visible through the trestle.
 B=lambda u,v,n:(x+u,y0+.470+.970*v+.242*n,z-.200-.242*v+.970*n)
 F=flat(x,y0,z)
 tbox('framedark',F,(0,.375,.005),(.4,.05,.43),.018)
 for a in [-1,1]:
  # Two thigh pads with a waterfall front edge.
  def thigh(u,v,n,a=a):
   f=-v
   return (x+a*.093+u,y0+.437+n+.062*f-(max(0,f-.12)**2)*1.5,z+.015+f)
  cush('seatdark',.176,.42,.078,.032,thigh,.016,.028)
  tbox('seatdark',F,(a*.198,.445,0),(.03,.1,.35),.013)
  # Side wings hug the ribs, broad at the hip and narrow at the shoulder.
  def wing(u,v,n,a=a):
   t=(v/.57+.5);w=u*(1-.3*t);q=.34*a
   return B(a*(.158-.032*t)+w*cos(q)-n*sin(q),.335+v,.022+n*cos(q)+w*sin(q))
  cush('seatdark',.1,.57,.092,.034,wing,.012,.026)
  # Back tray: only two strips; the space beside the spine is open.
  prism('framedark',B,[(a*.108,.02),(a*.2,.02),(a*.166,.585),(a*.118,.66),(a*.104,.66)],-.042,-.018)
  # Slot plate where the harness goes through to its reel.
  tbox('framedark',B,(a*.07,.655,.004),(.066,.03,.05),.006)
  tbox('barealloy',B,(a*.07,.672,.004),(.07,.005,.054))
  # Ladder frame, machined and unpainted.
  for n in [-.062,-.004]:tbox('barealloy',B,(a*.203,.3,n),(.018,.61,.014))
  for v in [.02,.17,.32,.47,.6]:tbox('barealloy',B,(a*.203,v,-.033),(.016,.022,.05))
  tbox('barealloy',F,(a*.196,.355,0),(.022,.055,.43),.006)
  for d in [-.17,.17]:screw(x+a*.207,y0+.355,z+d,'x' if a>0 else '-x',.008,'framedark')
  c=B(a*.208,0,0)
  pipe('barealloy',c,(c[0]+a*.014,c[1],c[2]),.044,20)
  pipe('framedark',(c[0]+a*.014,c[1],c[2]),(c[0]+a*.018,c[1],c[2]),.027,16)
  tbox('signalorange',B,(a*.206,.57,.022),(.028,.05,.01),.003)
  # Headrest wings hinge forward around the ears.
  tbox('seatdark',B,(a*.118,.805,.058),(.052,.15,.056),.02,-a*.49)
  pipe('barealloy',B(a*.06,.6,-.022),B(a*.06,.76,.012),.0085,8)
  # Armrest: pale beam on an open loop, controls at the fingertips.
  tbox('palepanel',F,(a*.233,.636,-.02),(.038,.04,.3),.01)
  tbox('rubberblack',F,(a*.233,.66,-.045),(.03,.009,.22),.004)
  tube('barealloy',bend([(x+a*.233,y0+.62,z+.105),(x+a*.222,y0+.385,z+.03),(x+a*.222,y0+.385,z-.05),(x+a*.233,y0+.62,z-.14)],.05,3),.0095,6)
  P=lambda u,v,n,a=a:(x+a*.233+u,y0+.655+v*.978-n*.208,z+.09+n*.978+v*.208)
  tbox('framedark',P,(0,.004,0),(.036,.024,.085),.006)
  for i in range(3):tbox('coldled' if i==1 else 'palepanel',P,(a*-.006+(i%2)*.012-.006,.018,-.026+i*.017),(.009,.004,.011))
  pipe('barealloy',P(0,.015,.028),P(0,.024,.028),.01,12)
  # Trestle legs with an open middle.
  for q in [-1,1]:bar('spinegrey',(x+a*.12,y0+.05,z+q*.145),(x+a*.12,y0+.345,z+q*.075),.018,.036,.004)
  tbox('spinegrey',F,(a*.12,.062,0),(.018,.026,.32),.004)
  tbox('framedark',F,(a*.12,.03,0),(.05,.036,.34),.006)
  for q in [-1,1]:tbox('signalorange',F,(a*.142,.05,q*.12),(.012,.01,.042))
 for v,h in [(.61,.1),(.1,.16)]:prism('framedark',B,[(-.112,v-h/2),(.112,v-h/2),(.112,v+h/2),(-.112,v+h/2)],-.042,-.018)
 cush('seatdark',.23,.15,.052,.03,lambda u,v,n:B(u,.115+v,.02+n+.35*u*u),.012)
 cush('seatdark',.21,.135,.047,.03,lambda u,v,n:B(u,.578+v,.016+n+.35*u*u),.01)
 # Hard spine insert between the pads.
 prism('spinegrey',B,[(-.075,.2),(.075,.2),(.066,.5),(-.066,.5)],-.03,.006)
 for v in [.25,.315,.38,.445]:tbox('framedark',B,(0,v,.005),(.09,.035,.006))
 tbox('palepanel',B,(.038,.47,.007),(.04,.022,.004))
 cush('seatdark',.19,.17,.072,.036,lambda u,v,n:B(u,.8+v,.036+n+1.1*u*u),.012,.022,6)
 # Moulded headrest shell on a hinge bar.
 cush('framedark',.185,.16,.022,.03,lambda u,v,n:B(u,.8+v,-.014-n+1.1*u*u),.008,.012,3)
 pipe('barealloy',B(-.07,.742,-.022),B(.07,.742,-.022),.0085,10)
 for a in [-1,1]:
  for v in [.765,.84]:pipe('barealloy',B(a*.062,v,-.024),B(a*.062,v,-.034),.006,8)
 tube('gripbar',bend([B(-.186,.52,-.05),B(-.186,.8,-.052),B(-.145,.955,-.055),B(.145,.955,-.055),B(.186,.8,-.052),B(.186,.52,-.05)],.06,7),.0125,10)
 # Piping along the upholstery seams.
 def piping(w,h,r,at):tube('rubberblack',[at(u,v) for u,v in outline(w,h,[r]*4,0,3)],.0026,4,True)
 piping(.186,.166,.034,lambda u,v:B(u,.8+v,.05+1.1*u*u))
 piping(.226,.146,.028,lambda u,v:B(u,.115+v,.034+.35*u*u))
 for a in [-1,1]:tube('rubberblack',[B(a*.186,.64,-.0512),B(a*.186,.76,-.0518)],.0175,8)
 pipe('spinegrey',(x,y0+.07,z-.15),(x,y0+.21,z-.02),.022,12)
 pipe('barealloy',(x,y0+.21,z-.02),(x,y0+.345,z+.105),.0105,10)
 pipe('signalorange',(x,y0+.196,z-.033),(x,y0+.208,z-.022),.0235,12)
 pipe('barealloy',(x-.12,y0+.1,z-.11),(x+.12,y0+.1,z-.11),.012,8)
 G=lambda u,v,n:(x+u,y0+.165+v*.82+n*-.57,z+.205+n*.82+v*.57)
 tbox('barealloy',G,(0,0,0),(.3,.011,.1),.003)
 for k in range(5):tbox('framedark',G,((k-2)*.05,.006,0),(.026,.003,.07))
 for a in [-1,1]:pipe('spinegrey',(x+a*.13,y0+.19,z+.19),(x+a*.13,y0+.35,z+.16),.008,6)
 # Harness: worn cream webbing, everything that may be pulled is orange.
 for a in [-1,1]:
  ribbon('webbing',smooth([B(a*.07,.655,.0),B(a*.0705,.648,.043),B(a*.07,.57,.052),B(a*.06,.42,.046),B(a*.045,.27,.049),B(a*.022,.13,.068)],3),.042,(1,0,0),.004)
  tbox('signalorange',B,(a*.06,.36,.056),(.022,.036,.006))
  tbox('framedark',B,(a*.066,.5,.06),(.05,.028,.01),.003)
  # Lap belt from the hip anchor over the pad to the buckle.
  ribbon('webbing',smooth([(x+a*.2,y0+.44,z-.17),(x+a*.188,y0+.52,z-.125),(x+a*.12,y0+.562,z-.105),(x+a*.02,y0+.585,z-.142)],3),.042,(0,.75,.45),.004)
  tbox('framedark',lambda u,v,n,a=a:(x+a*.13+u,y0+.562+v,z-.104+n),(0,0,0),(.04,.03,.018),.004)
 pipe('barealloy',B(0,.105,.062),B(0,.105,.08),.029,18)
 pipe('signalred2',B(0,.105,.08),B(0,.105,.084),.012,12)
 # Passenger behind: display, elastic stowage, breathing canister.
 tbox('framedark',F,(0,.9,-.424),(.26,.165,.032),.01)
 for a in [-1,1]:
  tbox('spinegrey',F,(a*.085,.9,-.385),(.02,.045,.07))
  tbox('rubberblack',F,(a*.127,.9,-.438),(.012,.172,.012),.004)
 tbox('framedark',F,(0,.645,-.352),(.29,.15,.05),.014)
 tbox('rubberblack',F,(0,.652,-.379),(.25,.112,.005))
 # Three shock cords laced over the pocket.
 for k in range(3):
  tube('storageblue',[(x-.13+.026*i,y0+.617+k*.034+(.005 if i%2 else -.005),z-.386) for i in range(11)],.0028,5)
  for a in [-1,1]:tbox('spinegrey',F,(a*.135,.617+k*.034,-.383),(.012,.014,.012),.002)
 pipe('signalred2',(x+.13,y0+.4,z-.3),(x+.13,y0+.56,z-.34),.026,12)
 pipe('webbing',(x+.13,y0+.47,z-.3175),(x+.13,y0+.49,z-.3225),.0268,12)
 pipe('barealloy',(x+.13,y0+.56,z-.34),(x+.13,y0+.59,z-.3475),.011,8)
 tube('rubberblack',bend([(x+.13,y0+.59,z-.347),(x+.13,y0+.7,z-.39),(x+.1,y0+.84,z-.4)],.05,3),.0055,5)

start('Seat')
cradle(0,0,0)
done()

start('Console')
# Service console beside every single seat.
K=flat(0,0,0)
prism('palepanel',lambda u,v,n:(n,v,u),[(-.26,.1),(.26,.1),(.26,.47),(.2,.56),(-.26,.56)],-.083,.083,.006)
tbox('framedark',K,(0,.055,0),(.13,.1,.44),.008)
tbox('framedark',K,(0,.561,-.06),(.13,.006,.34),.002)
tbox('framedark',K,(0,.49,0),(.1685,.006,.5215))
# Charging mark, tray lip and a carrying handle.
tube('dimled',[(.026*cos(i*pi/10),.5655,-.17+.026*sin(i*pi/10)) for i in range(20)],.0018,4,True)
tbox('dimled',K,(0,.5655,-.17),(.004,.002,.022))
for a in [-1,1]:tbox('spinegrey',K,(a*.064,.567,-.06),(.006,.01,.34),.002)
tube('barealloy',bend([(-.045,.56,-.225),(-.045,.6,-.225),(.045,.6,-.225),(.045,.56,-.225)],.02,3),.007,8)
pipe('framedark',(0,.556,.02),(0,.566,.02),.04,24);pipe('rubberblack',(0,.566,.02),(0,.567,.02),.034,24)
for a in [-1,1]:
 for k in range(6):tbox('framedark',K,(a*.084,.2+k*.02,-.13),(.004,.007,.13))
 tbox('framedark',K,(a*.084,.36,.1),(.004,.15,.18),.002)
 tbox('barealloy',K,(a*.088,.4,.1),(.008,.02,.09),.003)
 for z in [-.24,.24]:
  for y in [.13,.44]:screw(a*.083,y,z,'x' if a>0 else '-x')
 tbox('signalorange',K,(a*.086,.31,.1),(.004,.012,.12))
for k in [-1,1]:
 pipe('barealloy',(k*.03,.505,.243),(k*.03,.512,.252),.014,12)
 pipe('framedark',(k*.03,.512,.252),(k*.03,.514,.254),.009,10)
tube('rubberblack',[(.052+.016*cos(i*pi/3),.42-.0035*i,.27+.016*sin(i*pi/3)) for i in range(38)],.0045,4)
tbox('signalred2',K,(0,.18,.285),(.12,.17,.05),.02)
ribbon('webbing',[(0,.28,.262),(0,.268,.312),(0,.18,.3135),(0,.09,.312)],.025,(1,0,0))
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
  if l>.5:
   for k in range(int(l/.26)):
    v=.12+k*.26
    if v>l-.05:break
    tbox('framedark',at,(.03,v,0),(.03,.022,.085))
    for s in [-1,1]:
     p=at(.051,v,s*.049);q=at(.055,v,s*.049)
     pipe('barealloy',p,q,.0065,6)
 # Two hoses and a loom stay in the open channel and leave at the ceiling.
 for off,r,m in [(-.026,.0125,'rubberblack'),(.004,.0105,'signalorange' if abs(round(z/1.3))%3==1 else 'spinegrey'),(.028,.0085,'storageblue')]:
  tube(m,bend([(a*(x-.018),y,z+off) for x,y in path],.09,3),r,6)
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
   tbox('framedark',W,(0,2.17,.02),(.5,.3,.004))
   for k in range(8):tbox('spinegrey',W,(0,2.05+k*.034,.024),(.46,.012,.006))
   for u in [-.53,.53]:
    for v in [1.93,2.42]:screw(*W(u,v,.02),'x',.009,'framedark')
  # Kick plate, wash light, then a removable cover in one of four designs.
  tbox('framedark',W,(0,.075,.012),(L,.1,.03),.004)
  tbox('warmled' if j%5==0 else 'coldled',W,(0,.129,.01),(L-.2,.007,.012))
  kind=seed%4
  tbox('spinegrey',W,(0,.435,-.004),(L,.6,.012))
  if kind==0:
   for s in [-1,1]:
    tbox('palepanel',W,(s*.292,.435,.012),(.572,.585,.022),.005)
    for u in [-.25,.25]:
     for v in [.175,.695]:screw(*W(s*.292+u,v,.023),'x' if a<0 else '-x',.009,'framedark')
   for k in range(9):tbox('framedark',W,(-.292,.3+k*.022,.0235),(.34,.009,.004))
  elif kind==1:
   tbox('palepanel',W,(0,.435,.012),(1.15,.585,.022),.005)
   for k in range(3):
    tbox('framedark',W,(-.3,.23+k*.18,.0235),(.44,.15,.003))
    tbox('palepanel',W,(-.3,.23+k*.18,.026),(.425,.137,.007),.003)
    tbox('barealloy',W,(-.3,.262+k*.18,.034),(.12,.014,.014),.004)
   tbox('signalred2',W,(.35,.62,.026),(.2,.06,.006))
   tbox('framedark',W,(.35,.4,.026),(.22,.24,.006),.004)
   tube('barealloy',bend([W(.27,.36,.03),W(.27,.36,.06),W(.27,.45,.06),W(.27,.45,.03)],.02,2),.007,6)
  elif kind==2:
   tbox('palepanel',W,(-.2,.435,.012),(.745,.585,.022),.005)
   tbox('framedark',W,(.39,.435,.004),(.36,.585,.012))
   for k in range(5):
    tube('rubberblack' if k%2 else 'storageblue',bend([W(.25+k*.055,.15,.014),W(.25+k*.055,.4+.03*k,.024),W(.29+k*.045,.72,.014)],.1,3),.012,6)
   for v in [.26,.56]:tbox('barealloy',W,(.39,v,.03),(.33,.018,.012))
   for u in [-.5,.1]:
    for v in [.175,.695]:screw(*W(u,v,.023),'x' if a<0 else '-x',.009,'framedark')
  else:
   tbox('palepanel',W,(.2,.435,.012),(.745,.585,.022),.005)
   tbox('storageblue',W,(-.39,.435,.016),(.35,.56,.03),.012)
   for v in [.3,.57]:tbox('barealloy',W,(-.39,v,.034),(.36,.022,.006))
   tbox('framedark',W,(.2,.36,.0235),(.42,.2,.003))
   for k in range(14):tbox('spinegrey',W,(.2-.182+k*.028,.36,.026),(.008,.18,.006))
  # Slotted utility rail doubling as window sill.
  tbox('palepanel',W,(0,.79,.022),(L,.05,.07),.012)
  tbox('barealloy',W,(0,.757,.05),(L-.02,.026,.014),.003)
  for k in range(20):tbox('framedark',W,(-.5+k*.0526,.757,.0575),(.018,.012,.002))
  # Deep chamfered reveal round the glass.
  for m,n,d,o,i in [('palepanel',.018,.034,(1.17,1.02,.07,0),(1.075,.93,.12,0)),('framedark',.036,.008,(1.1,.955,.13,0),(1.06,.915,.115,0))]:
   flange(m,a*(1.455-n),1.33,z,d,o,i,3)
  for u in [-.52,.52]:
   for v in [.9,1.2,1.5,1.76]:screw(*W(u,v,.036),'x' if a<0 else '-x',.007)
  if seed in (1,6,8):
   h=[.3,.52,.4][seed%3]
   tbox('storageblue',W,(0,1.79-h/2,.01),(1.03,h,.008))
   tbox('barealloy',W,(0,1.79-h,.012),(1.03,.02,.016),.004)
  if seed%2==0 and not stairside:
   tube('tanbar',bend([W(-.562,1.06,.02),W(-.562,1.06,.085),W(.562,1.06,.085),W(.562,1.06,.02)],.035,3),.013,8)
   for u in [-.562,.562]:pipe('framedark',W(u,1.06,.02),W(u,1.06,.036),.024,14)
  # Header with air nozzles, reading lamps and a mask hatch.
  if not stairside:
   prism('palepanel',lambda u,v,n,z=z:(a*u,v,z+n),[(1.45,1.835),(1.4,1.835),(1.33,1.985),(1.45,1.985)],-L/2,L/2,.005)
   for q in [-.3,.3]:
    p=(a*1.366,1.905,z+q)
    pipe('framedark',p,(p[0]-a*.012,p[1]-.005,p[2]),.027,18)
    pipe('barealloy',(p[0]-a*.012,p[1]-.005,p[2]),(p[0]-a*.02,p[1]-.009,p[2]),.015,12)
    pipe('warmled',(p[0],p[1],p[2]+.08),(p[0]-a*.008,p[1]-.004,p[2]+.08),.013,12)
   tbox('signalorange',flat(a*1.369,1.9,z),(0,0,0),(.004,.014,.13))
  if stairside:continue
  # Overhead stowage: two doors, a net of soft bags or a small rack.
  prof=[(1.45,1.995),(1.05,1.995),(.93,2.05),(.885,2.13),(.885,2.27),(.93,2.31),(1.45,2.31)]
  C=lambda u,v,n,z=z:(a*u,v,z+n)
  kindo='net' if seed%4==1 else 'rack' if seed in (3,10) else 'doors'
  if kindo=='doors':
   for s in [-1,1]:
    prism('palepanel',C,prof,s*.295-.288,s*.295+.288,.008)
    X=lambda u,v,n,z=z,s=s:(a*(.885-n),v,z+s*.295-a*u)
    tbox('framedark',X,(0,2.165,.0005),(.13,.052,.004),.002)
    tbox('barealloy',X,(0,2.158,.006),(.09,.026,.01),.004)
    tbox('framedark',X,(-.2,2.225,.001),(.12,.036,.003))
    tbox('coldled' if (j+s)%4 else 'signalorange',X,(.24,2.225,.001),(.012,.012,.004))
  else:
   tbox('spinegrey',C,(1.18,2.0,0),(.54,.014,L),.004)
   tbox('framedark',C,(1.18,2.312,0),(.54,.012,L))
   if kindo=='net':
    for k in range(3):
     m=['webbing','storageblue','webbing'][k]
     cush(m,.36,.24,.4,.07,lambda u,v,n,k=k:(a*(1.16+n),2.13+v,z+(k-1)*.385+u),.03,.05)
    for k in range(9):
     q=-.55+k*.1375
     ribbon('framedark',[(a*.95,2.0,z+q),(a*.9,2.1,z+q),(a*.9,2.22,z+q),(a*.95,2.31,z+q)],.012,(0,0,1))
    for v in [2.07,2.16,2.25]:pipe('framedark',(a*.9,v,z-.575),(a*.9,v,z+.575),.005,5)
   else:
    for k in range(3):
     X=lambda u,v,n,k=k:(a*(.9-n),2.155+v,z+(k-1)*.385-a*u)
     tbox('palepanel',lambda u,v,n,k=k:(a*u,v,z+(k-1)*.385+n),(1.17,2.155,0),(.5,.27,.36),.008)
     tbox('framedark',X,(0,.02,.021),(.3,.16,.003))
     tube('barealloy',bend([X(-.09,-.095,.02),X(-.09,-.095,.05),X(.09,-.095,.05),X(.09,-.095,.02)],.02,2),.007,6)
     for i in range(6):
      for h in range(2):tbox('coldled' if (i*7+k*3+h)%5 else 'signalorange',X,(-.12+i*.022,.07-h*.022,.0235),(.009,.007,.003))
     for i in range(5):tbox('spinegrey',X,(.07,.075-i*.022,.0235),(.12,.008,.004))
  # Light under the front lip, tucked into a hood.
  tbox('framedark',C,(1.0,1.99,0),(.05,.014,1.05))
  tbox('dimled' if (j+(a>0))%2==0 else 'softled',C,(1.0,1.982,0),(.022,.006,1.0))
  # Main lamp cassette with end caps and screws.
  tbox('framedark',C,(.765,2.325,0),(.17,.03,1.16),.004)
  lamp='warmsoft' if (j+(a>0)*2)%5==2 else 'dimled' if (j+(a>0))%2 else 'softled'
  tbox(lamp,C,(.765,2.307,0),(.105,.008,.93))
  for k in range(15):tbox('spinegrey',C,(.765,2.302,-.434+k*.062),(.105,.008,.004))
  for q in [-.52,.52]:
   tbox('palepanel',C,(.765,2.305,q),(.15,.022,.085),.005)
   for d in [-.05,.05]:screw(a*.765+d,2.294,z+q,'-y')
  tbox('palepanel',C,(.5,2.316,0),(.34,.018,1.16),.005)
  for q in [-.5,.5]:
   for x in [.36,.64]:screw(a*x,2.307,z+q,'-y',.008,'framedark')
  if j%3==0:
   for k in range(7):tbox('framedark',C,(.5,2.3065,-.2+k*.035),(.2,.003,.014))
  elif j%3==1:
   pipe('framedark',(a*.5,2.31,z),(a*.5,2.288,z),.055,20,.045);pipe('glass',(a*.5,2.288,z),(a*.5,2.28,z),.03,16,.018)
   tbox('signalorange',C,(.5,2.306,.2),(.12,.003,.012))
# Ceiling service spine. Two C rails carry the travelling arm.
for s in [-1,1]:
 for w,x,y,h in [(.045,.16,2.28,.006),(.006,.14,2.257,.05),(.006,.18,2.257,.05)]:tbox('barealloy',flat(0,0,0),(s*x,y,0),(w,h,15.2))
 for x in [.146,.174]:tbox('barealloy',flat(0,0,0),(s*x,2.233,0),(.012,.005,15.2))
 tbox('tanbar',flat(0,0,0),(s*.33,2.262,0),(.012,.012,15.2))
 for j in range(23):
  tbox('spinegrey',flat(0,0,0),(s*.16,2.297,-7.5+j*.68),(.07,.03,.05))
tbox('framedark',flat(0,0,0),(0,2.342,0),(.68,.02,15.3))
for j in range(12):
 z=-7.15+1.3*j;C=flat(0,0,z);k=j%4
 if k==0:
  tbox('palepanel',C,(0,2.3,0),(.25,.05,1.1),.008)
  tbox('softled',C,(0,2.272,0),(.17,.008,.86))
  for i in range(13):tbox('spinegrey',C,(0,2.267,-.39+i*.065),(.17,.008,.004))
  for q in [-.49,.49]:
   for d in [-.09,.09]:screw(d,2.275,z+q,'-y',.008,'framedark')
 elif k==1:
  for q in [-.5,-.17,.17,.5]:tbox('barealloy',C,(0,2.262,q),(.25,.012,.024))
  for i in range(5):
   x=-.095+.047*i
   tube(['rubberblack','storageblue','rubberblack','signalorange','spinegrey'][i],[(x+.006*sin(n+i),2.288-.012*abs(sin(n*pi/4)),z-.62+n*.155) for n in range(9)],[.017,.012,.02,.009,.014][i],6)
 elif k==2:
  tbox('framedark',C,(0,2.3,0),(.25,.05,1.1),.006)
  for i in range(16):tbox('barealloy',C,(0,2.268,-.45+i*.06),(.2,.024,.005),0,0,.5)
 else:
  tbox('palepanel',C,(0,2.3,0),(.25,.05,1.1),.008)
  tbox('framedark',C,(0,2.2735,0),(.19,.004,.62))
  tbox('palepanel',C,(0,2.27,0),(.18,.01,.6),.004)
  for q in [-.24,.24]:tbox('signalred2',C,(0,2.263,q),(.1,.006,.03))
  tube('barealloy',[(.045*cos(i*pi/6),2.258,z+.045*sin(i*pi/6)) for i in range(12)],.005,5,True)
# Floor: latched plates, seat tracks, open side gutters.
for j in range(23):
 z=-7.36+.67*j
 tbox('deckplate',flat(.045,0,z),(0,.0165,0),(.75,.013,.655),.003)
 for d in [-1,1]:
  for q in [-1,1]:
   tbox('framedark',flat(.045+d*.27,.0232,z+q*.27),(0,0,0),(.055,.0015,.03))
   tbox('barealloy',flat(.045+d*.27,.0242,z+q*.27),(0,0,0),(.034,.0015,.014))
for a in [-1,1]:
 for x in ([.646-.12,.646+.12,1.155-.12,1.155+.12] if a>0 else [.86-.12,.86+.12]):
  tbox('barealloy',flat(a*x,0,0),(0,.017,0),(.036,.012,15.3))
  tbox('framedark',flat(a*x,0,0),(0,.0235,0),(.012,.0015,15.3))
 tbox('tanbar',flat(.045+a*.362,0,0),(0,.0185,0),(.01,.009,15.3))
 for j in range(12):
  z=-7.15+1.3*j
  tbox('spinegrey',flat(a*.93,0,z),(0,.0115,0),(1.07,.007,1.285))
  if bay(a,z):continue
  # Light tile under a screwed grille, on alternating sides of the walk.
  if (j+(a>0))%2:
   tbox('framedark',flat(.045+a*.4,0,z),(0,.0165,0),(.055,.011,.42))
   tbox('warmled',flat(.045+a*.4,0,z),(0,.0225,0),(.03,.0025,.38))
   for k in range(6):tbox('framedark',flat(.045+a*.4,0,z-.175+k*.07),(0,.0245,0),(.05,.0025,.008))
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
# Hero rack: one dense cluster on each side of the stair well.
for z,s in [(-2.98,1),(2.98,-1)]:
 R=lambda u,v,n,z=z:(-1.4+n,v,z-u)
 tbox('framedark',R,(0,.99,.0),(.62,1.9,.05))
 for u in [-.3,.3]:tbox('spinegrey',R,(u,.99,.11),(.03,1.9,.22),.005)
 for v in [.05,1.93]:tbox('spinegrey',R,(0,v,.11),(.62,.04,.22),.005)
 tbox('foil',R,(0,1,.03),(.55,1.8,.01))
 for k in range(6):
  v=.21+k*.3
  if k==3:
   tbox('framedark',R,(0,v,.12),(.5,.24,.18),.01)
   continue
  tbox('palepanel',R,(-.02,v,.13),(.5,.262,.18),.008)
  tbox('framedark',R,(-.09,v+.03,.221),(.3,.13,.003))
  for i in range(12):
   for h in range(3):
    if (i*5+h*3+k)%7<4:tbox('signalorange' if (i+h*k)%11==5 else 'coldled',R,(-.22+i*.024,v+.075-h*.03,.2235),(.005,.005,.003))
  tube('barealloy',bend([R(-.18,v-.09,.22),R(-.18,v-.09,.255),R(-.02,v-.09,.255),R(-.02,v-.09,.22)],.02,2),.008,6)
  for i in range(3):
   pipe('barealloy',R(.11+i*.045,v-.02,.22),R(.11+i*.045,v-.02,.238),.013,10)
   if k<5 and k!=2:tube(['rubberblack','storageblue','signalorange'][i],bend([R(.11+i*.045,v-.02,.238),R(.12+i*.045,v-.02-.012*k,.275+.01*((k+i)%3)),R([.2,.235,.16][(k+i)%3]+i*.012,v+.09+.03*((k*2+i)%3),.3-i*.012),R(.11+i*.045,v+.28,.275+.012*((k+2*i)%3)),R(.11+i*.045,v+.28,.238)],.05,3),.0075,5)
 tbox('signalred2',R,(.02,.03+.18,.255),(.3,.14,.07),.03)
# Partition portals with cut upper corners.
for d in [-1,1]:
 z=d*7.74
 for a in [-1,1]:
  C=lambda u,v,n:(a*u,v,z+n)
  prism('framedark',C,[(.5,.02),(1.46,.02),(1.46,2.33),(.31,2.33),(.31,2.24),(.5,2.05)],-.05,.05)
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
     tube('coldled',[C(prev[0],prev[1],s*.042),C(q[0],q[1],s*.042)],.005,5)
    prev=q
   for k in range(5):tbox('barealloy',C,(.53,.3+k*.4,s*.056),(.045,.06,.02),.004)
  pipe('signalred2',C(1.3,.95,-d*.13),C(1.3,1.3,-d*.13),.05,18);pipe('framedark',C(1.3,1.3,-d*.13),C(1.3,1.37,-d*.13),.02,10)
  for v in [1.02,1.22]:tbox('barealloy',C,(1.3,v,-d*.1),(.12,.025,.07),.004)
 tbox('framedark',flat(0,0,z),(0,2.23,0),(1.2,.19,.12),.01)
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
 tbox('framedark',V,(0,2.336,0),(1.1,.02,1.75))
 for m,r,r2,y0,y1 in [('spinegrey',.5,.5,2.33,2.3),('palepanel',.46,.44,2.3,2.275),('framedark',.36,.36,2.28,2.272),('spinegrey',.33,.3,2.272,2.262),('framedark',.12,.12,2.262,2.256)]:
  pipe(m,(0,y0,z),(0,y1,z),r,40,r2)
 tube('coldled',[(.4*cos(i*pi/20),2.273,z+.4*sin(i*pi/20)) for i in range(40)],.006,5,True)
 for i in range(12):
  t=i*pi/6
  H=lambda u,v,n,t=t:(cos(t)*n-sin(t)*u,2.285+v,z+sin(t)*n+cos(t)*u)
  tbox('barealloy',H,(0,0,.475),(.075,.03,.05),.005)
  if i%3==0:tbox('signalred2',H,(0,-.024,.24),(.05,.008,.09))
 tube('tanbar',bend([(-.11,2.256,z),(-.11,2.2,z),(.11,2.2,z),(.11,2.256,z)],.03,3),.011,8)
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

# Travelling service arm: carriage, two links, wrist tool.
start('ArmBase')
tbox('palepanel',flat(0,0,0),(0,0,0),(.34,.07,.26),.016)
tbox('framedark',flat(0,0,0),(0,.045,0),(.36,.03,.2),.006)
for a in [-1,1]:
 for q in [-1,1]:pipe('barealloy',(a*.15,.03,q*.09),(a*.172,.03,q*.09),.022,14)
 tbox('signalorange',flat(0,0,0),(a*.171,-.005,0),(.004,.02,.16))
pipe('framedark',(0,-.03,0),(0,-.07,0),.06,24);pipe('signalorange',(0,-.07,0),(0,-.078,0),.058,24)
pipe('palepanel',(0,-.078,0),(0,-.13,0),.055,24)
done()
for name,l,r in [('ArmUpper',.36,.034),('ArmFore',.34,.028)]:
 start(name)
 pipe('palepanel',(-.05,0,0),(.05,0,0),r*1.65,24)
 for a in [-1,1]:
  pipe('framedark',(a*.05,0,0),(a*.058,0,0),r*1.3,20);pipe('signalorange',(a*.042,0,0),(a*.046,0,0),r*1.68,24)
 pipe('rubberblack',(0,0,.03),(0,0,.09),r*1.05,16,r*.86)
 pipe('palepanel',(0,0,.08),(0,0,l-.06),r,20,r*.86)
 pipe('rubberblack',(0,0,l-.07),(0,0,l-.02),r*.8,16)
 tube('framedark',bend([(.03,r*1.5,0),(.012,r*1.6,.1),(.012,r*1.5,l-.1),(.03,r*1.4,l)],.05,3),.008,6)
 for k in range(3):tbox('spinegrey',flat(0,0,0),(.012,r*1.1,.11+k*.07),(.024,.02,.014))
 done()
start('ArmTool')
pipe('spinegrey',(-.045,0,0),(.045,0,0),.038,20)
pipe('palepanel',(0,0,.02),(0,0,.09),.036,20)
pipe('signalorange',(0,0,.09),(0,0,.096),.037,20)
pipe('framedark',(0,0,.096),(0,0,.115),.044,24)
tube('coldled',[(.033*cos(i*pi/8),.033*sin(i*pi/8),.117) for i in range(16)],.004,5,True)
pipe('glass',(0,0,.115),(0,0,.121),.015,16)
for i in range(3):
 t=i*2*pi/3
 c,s=cos(t),sin(t)
 tube('barealloy',bend([(c*.04,s*.04,.11),(c*.062,s*.062,.15),(c*.032,s*.032,.195)],.03,3),.007,6)
 tube('rubberblack',[(c*.036,s*.036,.188),(c*.026,s*.026,.205)],.009,6)
done()

