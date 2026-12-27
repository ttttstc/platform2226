import bpy,bmesh,math,sys,os
from mathutils import Vector,Matrix
from math import sin,cos,pi
from pathlib import Path
base=Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
pal={}
def material(n,h,r=.43,m=.23):
 a=bpy.data.materials.new(n)
 a.diffuse_color=tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
 a.roughness=r;a.metallic=m
 a.use_nodes=True
 bsdf=a.node_tree.nodes.get('Principled BSDF')
 bsdf.inputs['Base Color'].default_value=a.diffuse_color
 bsdf.inputs['Roughness'].default_value=r
 bsdf.inputs['Metallic'].default_value=m
 pal[n]=a
for row in [('shell','d9dfdf',.28,.17),('chalk','f4f5f1',.22,.15),('blue','15418b'),('coal','222b33',.38,.54),('alloy','909da4',.26,.76),('shade','46535d',.47,.45),('ink','10171d'),('glass','1a3442',.12,.38),('gasket','192125',.84,0),('amber','f6a423'),('lamp','ffe4a3'),('ivory','b8bdb6'),('copper','975635',.4,.65),('teal','27867b')]:material(*row)
material('liner','e3e4e2',.42,0)
material('greytrim','b9bcbc',.44,.05)
material('rubber','55514d',.6,0)
material('laminate','7ba5ae',.116,.39)
material('fabric','405677',.86,.025)
material('trim','beb8a9',.43,.32)
material('aisle','565a60',.82,.04)
material('linen','e8e4db',.92,.01)
material('carpane','233e53',.105,.52)
material('safety','e46324',.36,.31)
material('seatweave','40535a',.83,.01)
def xyz(x,y,z):return Vector((x,-z,y))
def start(name):
 global kit,streams
 kit=name;streams={}
def be(m,rad):
 key=(m,rad)
 if key not in streams:streams[key]=bmesh.new()
 return streams[key]
def box(m,x,y,z,w,h,d,r=0,rot=0):
 bm=be(m,r)
 mat=Matrix.Translation(xyz(x,y,z))@(Matrix.Rotation(-rot,4,'X') if kit in ['ConcourseFlight','ExitEscalator_study'] else Matrix.Rotation(rot,4,'Y'))@Matrix.Diagonal((w,d,h,1))
 bmesh.ops.create_cube(bm,size=1,matrix=mat)
# A pierced section with continuous radiused returns around the glazing.
def flange(m,x,y,z,depth,outside,inside,n=5):
 bm=be(m,0)
 def loop(at,rect):
  w,h,r,dy=rect
  points=[]
  for j,(u,v) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
   for i in range(n+1):
    t=(j+i/n)*pi/2
    points.append(bm.verts.new(xyz(at,y+dy+v*(h/2-r)+r*sin(t),z+u*(w/2-r)+r*cos(t))))
  return points
 left=x-depth/2;right=x+depth/2
 loops=[loop(left,outside),loop(right,outside),loop(right,inside),loop(left,inside)]
 for j,ring in enumerate(loops):
  alt=loops[(j+1)%4]
  for i in range(len(ring)):
   bm.faces.new((alt[i-1],alt[i],ring[i],ring[i-1]))
def pipe(m,a,b,r,n=12,r2=None):
 bm=be(m,0)
 a,b=xyz(*a),xyz(*b)
 mat=Matrix.Translation((a+b)*.5)@(b-a).to_track_quat('Z','Y').to_matrix().to_4x4()
 f=bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=(a-b).length,matrix=mat)
 for v in f['verts']:
  for p in v.link_faces:
   if len(p.verts)==4:p.smooth=True
material('walnut','9e6849',.47,.02)
material('ceiling','d3cfc1',.69,.04)
material('bagblue','4d6a8c',.7,0)
material('bagtan','a98a63',.7,0)
material('baggrey','8b9196',.6,.05)
material('bagred','8d3b3d',.7,0)
material('charcoal','293139',.68,.17)
material('panelgrey','99a3aa',.5,.1)
material('harness','a94f1e',.74,.08)
material('coldled','bce5ef',.24,.1)
material('tanbar','aeb7be',.35,.6)
material('warmled','ffe6c0',.24,.1)
material('palepanel','e4e9ec',.5,.02)
material('spinegrey','a9b2b8',.5,.1)
material('framedark','4a535a',.5,.12)
material('deckplate','7d878e',.5,.2)
material('softled','cfe3e6',.4,.05)
material('dimled','93a6aa',.4,.05)
material('warmsoft','f3cf9c',.4,.05)
def seatback(m,x):
 # Cross sections of lumbar bolster, shoulder and curved top return.
 bm=be(m,0)
 last=[]
 for h,w,d,z in [(.42,.183,.041,-.175),(.51,.219,.073,-.173),(.634,.225,.076,-.191),(.93,.231,.065,-.245),(1.174,.227,.066,-.289),(1.25,.2235,.066,-.3),(1.271,.2195,.0655,-.303),(1.292,.211,.063,-.3055),(1.31,.199,.058,-.308),(1.325,.184,.051,-.3105),(1.335,.167,.042,-.3125),(1.341,.146,.031,-.314),(1.343,.12,.018,-.315)]:
  ring=[]
  for i in range(16):
   t=2*pi*i/16
   u=math.copysign(abs(cos(t))**.44,cos(t))
   v=math.copysign(abs(sin(t))**.58,sin(t))
   ring.append(bm.verts.new(xyz(x+u*w,h,z+d*v+.033*u*u)))
  if last:
   for i in range(16):bm.faces.new((last[i-1],ring[i-1],ring[i],last[i])).smooth=True
  else:bm.faces.new(ring)
  last=ring
 bm.faces.new(last[::-1])
def cloth(x):
 bm=be('linen',0);last=[]
 for i,(h,z) in enumerate([(1.085,-.19),(1.17,-.205),(1.25,-.2215),(1.293,-.231),(1.322,-.2445),(1.34,-.264),(1.349,-.288),(1.351,-.315),(1.348,-.341),(1.337,-.363),(1.318,-.379),(1.292,-.388),(1.22,-.389),(1.11,-.383)]):
  line=[]
  for j in range(11):
   u=(j-5)/5
   line.append(bm.verts.new(xyz(x+.134*u,h-(.012*u**4 if 3<i<11 else .004*u*u)+.0012*sin(3*j+7*x)+(.011*sin(x*9+j*.29) if i==0 else 0),z+.009*u*u+.0022*cos(2.4*j+i*.23+11*x))))
  if last:
   for j in range(10):bm.faces.new((last[j],last[j+1],line[j+1],line[j])).smooth=True
  last=line
# A panel drawn along the coach; it faces the point given.
def sheet(m,pts,z0,z1,towards=(0,1.2),away=False):
 bm=be(m,0)
 a,b=[[bm.verts.new(xyz(x,y,z)) for x,y in pts] for z in (z0,z1)]
 for i in range(len(pts)-1):
  (x0,y0),(x1,y1)=pts[i],pts[i+1]
  # Normal of a[i],a[i+1],b[i+1],b[i] in the x,y plane.
  nx,ny=(y1-y0),-(x1-x0)
  mx,my=(x0+x1)/2-towards[0],(y0+y1)/2-towards[1]
  out=nx*mx+ny*my>0
  q=(a[i],a[i+1],b[i+1],b[i])
  bm.faces.new(q if out==away else q[::-1]).smooth=True
# Cross section of the steel body above the platform: upright sides, a rolled roof.
def roofline(n=44):
 pts=[(1.642,2.036)]
 for i in range(n+1):
  t=i*pi/n;c=cos(t)
  pts.append((1.642*math.copysign(abs(c)**(2/2.4),c),2.055+.545*sin(t)**(2/2.4) if 0<i<n else 2.055))
 return pts+[(-1.642,2.036)]
def in_body(x,y):
 x=abs(x)
 if y>=2.055:return (x/1.642)**2.4+((y-2.055)/.545)**2.4<=1
 if y>=-.3:return x<=1.642
 return (x/1.642)**4+((-.3-y)/.39)**4<=1
NOSE=[(0,1.642,2.60,-.69),(1,1.64,2.585,-.69),(2,1.625,2.50,-.67),(3,1.58,2.28,-.65),(4,1.49,1.86,-.61),(5,1.33,1.24,-.53),(6,1.11,.62,-.42),(6.8,.85,.22,-.335),(7.25,.57,.07,-.265),(7.42,.04,-.09,-.12)]
nose_cache={}
def nose_ring(z):
 # 64 points anticlockwise from the right-hand side.
 z=max(-.05,min(7.42,z));key=round(z,4)
 if key in nose_cache:return nose_cache[key]
 j=max(0,min(len(NOSE)-2,sum(p[0]<=z for p in NOSE)-1))
 a,b=NOSE[j],NOSE[j+1];d=b[0]-a[0];t=max(0,(z-a[0])/d)
 def slope(i,k):
  if i==0:return 0
  if i==len(NOSE)-1:return (NOSE[i][k]-NOSE[i-1][k])/(NOSE[i][0]-NOSE[i-1][0])
  return (NOSE[i+1][k]-NOSE[i-1][k])/(NOSE[i+1][0]-NOSE[i-1][0])
 w,h,f=[(2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*d*slope(j,k)+(3*t*t-2*t**3)*b[k]+(t**3-t*t)*d*slope(j+1,k) for k in (1,2,3)]
 e=.45+.36*(max(0,z)/7.4)**2;mix=max(0,min(1,(z-.5)/3.6));mix=mix*mix*(3-2*mix)
 out=[]
 for k in range(64):
  c,s=cos(k*pi/32),sin(k*pi/32)
  x=w*math.copysign(abs(c)**e,c);y=(h+f)/2+(h-f)/2*math.copysign(abs(s)**e,s)
  if mix<1:
   # The same direction, met with the coach section.
   dx,dy=c*1.642,s*1.645;lo,hi=0,3
   for _ in range(30):
    m=(lo+hi)/2
    if in_body(dx*m,.955+dy*m):lo=m
    else:hi=m
   x=dx*lo+(x-dx*lo)*mix;y=.955+dy*lo+(y-.955-dy*lo)*mix
  out.append((x,y))
 nose_cache[key]=out
 return out
# Kits seen from two coaches away or more: small parts dropped, edges left sharp.
COARSE={'Cabin':(.3,.55),'Upper':(.3,.6),'Seat':(.11,.2)}
def coarse(size,ratio):
 root=bpy.data.objects.new('HZ_'+kit+'Far',None);scene.collection.objects.link(root)
 merged={}
 for (m,r),source in streams.items():
  bm=source.copy();bm.verts.ensure_lookup_table();seen=set();drop=[]
  for v in bm.verts:
   if v in seen:continue
   part=[v];seen.add(v)
   for q in part:
    for e in q.link_edges:
     o=e.other_vert(q)
     if o not in seen:seen.add(o);part.append(o)
   span=max(max(q.co[i] for q in part)-min(q.co[i] for q in part) for i in range(3))
   if span<size:drop.extend(part)
  bmesh.ops.delete(bm,geom=drop,context='VERTS')
  if not bm.verts:bm.free();continue
  m={'safety':'graphite','copper':'machined','harness':'sleeve','clothpad':'sleeve','charcoal':'graphite','teal':'ink'}.get(m,m)
  mesh=bpy.data.meshes.new(kit+'Far_'+m);bm.to_mesh(mesh);bm.free()
  mesh.materials.append(pal[m]);obj=bpy.data.objects.new(mesh.name,mesh);scene.collection.objects.link(obj);obj.parent=root
  if any(len(p.vertices)>4 or p.use_smooth for p in mesh.polygons):
   mod=obj.modifiers.new('Distance','DECIMATE');mod.ratio=ratio
def finish():
 if orbital and kit in COARSE:coarse(*COARSE[kit])
 root=bpy.data.objects.new(('HZ_'+kit if orbital else kit),None);scene.collection.objects.link(root)
 for (m,r),bm in streams.items():
  if orbital and kit in ('Coach','Nose','PlugDoor','CabEnd'):
   # Lift upper shoulders and headlining together; keep the sill on the platform.
   for v in bm.verts:v.co.z+=.266*min(1,max(0,(v.co.z-1.31)/.69))
  if orbital:
   m={'safety':'graphite','copper':'machined','harness':'sleeve','clothpad':'sleeve','charcoal':'graphite','teal':'ink'}.get(m,m)
  mesh=bpy.data.meshes.new(kit+'_'+m);bm.to_mesh(mesh);bm.free()
  mesh.materials.append(pal[m]);obj=bpy.data.objects.new(mesh.name,mesh);scene.collection.objects.link(obj);obj.parent=root
  if r:
   mod=obj.modifiers.new('Machined edges','BEVEL');mod.width=r;mod.segments=7 if r>=.15 else 4 if r>=.03 else 2;mod.harden_normals=True
   mod=obj.modifiers.new('Panel normals','WEIGHTED_NORMAL');mod.keep_sharp=True
# The transfer slab rests on bell-headed viaduct piers. Their long axis
# follows the line. The white forked supports belong to the open roof only.
material('mineral','a6a6a1',.64,.025)
material('shadowjoint','525555',.72,.09)
material('skirting','7a7972',.39,.48)
def pier_skin(radius,depth,y0,y1,joints,flare=0,rake=0):
 n=48 if radius<.6 else 64
 def ring_point(i,y,step):
  t=i*2*pi/n
  a,b=cos(t),sin(t)
  u=max(0,min(1,(y-2.86)/3.26))
  f=u*u*(1.48-.48*u)
  z=rake*(y-y0)/(y1-y0)
  r=radius+flare*.134*f
  d=depth+flare*f
  k=.69-.14*f if flare else 1
  return xyz((r+step)*math.copysign(abs(a)**k,a),y,z+(d+step)*math.copysign(abs(b)**k,b))
 def sleeve(m,rows):
  bm=be(m,0)
  uv=bm.loops.layers.uv.verify()
  previous=None
  for y,offset in rows:
   ring=[bm.verts.new(ring_point(j,y,offset)) for j in range(n)]
   if previous:
    for j in range(n):
     k=(j+1)%n
     face=bm.faces.new((previous[j],ring[j],ring[k],previous[k]))
     face.smooth=True
     if y-h0<.01:
      for edge in face.edges:edge.smooth=False
     for loop,x,h in zip(face.loops,[j,j,j+1,j+1],[h0,y,y,h0]):loop[uv].uv=(x/n,h/2.365)
   previous=ring;h0=y
 edges=[y0]+joints+[y1]
 for j,(bottom,top) in enumerate(zip(edges,edges[1:])):
  a,b=bottom+.004,top-.004
  path=[(a,-.0035),(a+.004,0)]
  if flare:
   path.extend((y,0) for y in [2.9+.145*i for i in range(23)] if a+.012<y<b-.012)
  path.extend([(b-.004,0),(b,-.0035)])
  sleeve('mineral',path)
  if j:sleeve('shadowjoint',[(bottom-.012,-.004),(bottom+.012,-.004)])
 if y0<.01:
  sleeve('skirting',[(-.011,.009),(.078,.009),(.084,.006),(.084,.0005)])
 sleeve('shadowjoint',[(y1-.072,.006),(y1,.006)])
material('twilled','385668',.86,.02)
material('clothpad','8d9c98',.76,.02)
material('sunburst','a6a99f',.44,.42)
material('porcelaincoat','dbdcd6',.41,.24)
material('machined','7c8283',.33,.72)
material('graphite','27292b',.57,.32)
material('sleeve','4b5153',.82,.03)
material('warningred','a43124',.48,.17)
for kitname in ['HZ_Mechanic','HZ_Upper','HZ_Bridge','HZ_Skiff','HZ_Rotor','PierWide','PierEdge','PierRake','PierPost','DayMast','Lift','Terminal','Pillar','Gate','Seat','Railcar','Nose','Cradle','Dock','Trunk','Wheel','Cargo','ConcourseFlight','DisplayArmor','CableRace','GateMotor','HZ_Lift','HZ_Railcar','HZ_Nose','HZ_Terminal','HZ_DisplayArmor','HZ_GateMotor','HZ_Dock','HZ_Switchgear','HZ_Impeller','HZ_Cargo','HZ_ControlRoom','Coach','HZ_Coach','PlugDoor','HZ_PlugDoor','CoachRow','CabEnd','HZ_CabEnd']:
 orbital=kitname.startswith('HZ_')
 start(kitname.removeprefix('HZ_'))
 if kit=='Lift':
  if orbital:
   # Structural tub, removable crown and true through-light cabin.
   box('coal',0,.55,0,2.48,.93,1.84,.136)
   box('ivory',0,.595,0,2.41,.79,1.91,.115)
   box('ivory',0,1.758,0,2.42,.388,1.91,.105)
   box('coal',0,1.941,0,2.06,.09,1.57,.035)
   box('shade',0,.975,0,2.13,.044,1.77,.012)
   for a in [-1,1]:
    box('ivory',a*1.086,1.272,0,.24,.666,1.895,.047)
    box('gasket',a*.995,1.281,0,.036,.574,1.848)
    box('lamp',a*.718,1.548,0,.032,.014,1.68)
    for t in [-1,1]:
     x=a*1.25;z=t*.745
     for y,r,h in [(.022,.172,.042),(.082,.158,.02),(1.885,.204,.03),(1.927,.166,.069)]:
      pipe('alloy',(x,y,z),(x,y+h,z),r,28)
     for k in range(8):
      theta=k*pi/4
      u=x+.161*cos(theta);v=z+.161*sin(theta)
      pipe('gasket',(u,1.907,v),(u,1.934,v),.014,6)
     for h in [.569,1.414]:
      pipe('alloy',(x,h,z+.185*t),(x,h,z+.241*t),.044,16)
      pipe('copper',(x,h,z+.24*t),(x,h,z+.251*t),.031,12)
     pipe('amber',(x,.571,z+.253*t),(x,1.414,z+.253*t),.019,10)
   for i in range(4):
    x=(i-1.5)*.49
    box('seatweave',x,1.174,-.135,.354,.4,.117,.052)
    box('gasket',x,1.391,-.136,.299,.152,.154,.049)
    for a in [-1,1]:
     box('safety',x+a*.097,1.204,-.068,.037,.323,.023,.007,-a*.14)
     box('alloy',x+a*.179,1.102,.021,.023,.043,.316,.009)
    box('alloy',x,1.133,-.042,.134,.052,.031,.008)
  else:
   box('coal',0,1,0,2.48,1.83,1.84,.19)
   box('ivory',0,1.075,0,2.41,1.75,1.91,.15)
  box('coal',0,.17,0,1.82,.31,1.38,.055)
  for s in [-1,1]:
   for i in range(4):
    x=(i-1.5)*.49
    if orbital:
     for a in [-1,1]:
      box('gasket',x+a*.217,1.28,.918*s,.064,.574,.136,.014)
      box('gasket',x,1.28+a*.251,.92*s,.404,.061,.134,.01)
      box('alloy',x,1.28+a*.221,.914*s,.365,.01,.116)
     box('laminate',x,1.28,.953*s,.38,.449,.008)
    else:
     box('gasket',x,1.28,.94*s,.424,.52,.082,.04)
     box('glass',x,1.28,.99*s,.374,.46,.034,.016)
    box('alloy',x,.695,.954*s,.472,.272,.027,.009)
    for j in range(6):box('ink',x,.608+j*.032,.97*s,.34,.015,.009)
   for j in range(11):box('shade',0,.12,(j-5)*.12,1.74,.24,.023)
   for e in [-1,1]:
    x,z=s*1.25,e*.745
    pipe('coal',(x,.09,z),(x,1.928,z),.196,20)
    for y in [.175,.31,.52,1.48,1.63,1.79]:
     pipe('alloy' if y!=.31 else 'amber',(x,y,z),(x,y+.078,z),.215,20)
    box('shade',x,1.012,z,.44,.88,.45,.054)
    box('shell',x,.98,z+e*.219,.324,.59,.026,.01)
    for h in [.74,1.22]:
     for k in [-1,1]:pipe('ink',(x+k*.112,h,z+e*.23),(x+k*.112,h,z+e*.252),.026,6)
    for k in range(3):
     u=x+s*.239
     pipe(['copper','alloy','gasket'][k],(u,.43,z+.059*(k-1)),(u,1.5,z+.059*(k-1)),.021,8)
    pipe('shade',(x,.15,z),(x,-.06,z),.109,16,.164)
    pipe('ink',(x,-.061,z),(x,-.064,z),.132,16)
   for k in [-1,1]:box('amber',s*.9,.394,k*.954,.24,.072,.024)
   box('alloy',s*1.218,1,0,.11,1.36,1.02,.042)
   box('glass',s*1.281,1.24,0,.025,.46,.66,.01)
 elif kit=='PierWide':
  pier_skin(.612,.816,-1.64,6.83,[.84,2.025,3.021,4.103,5.15,6.09],.78)
 elif kit=='PierEdge':
  pier_skin(.38,.38,-.18,6.78,[1.81,3.68,5.53])
 elif kit=='PierRake':
  pier_skin(.759,.846,-.68,7.58,[1.317,3.23,5.135,7.042],0,4.13)
 elif kit=='PierPost':
  pier_skin(.51,.51,-.26,6.79,[1.86,3.75,5.606])
 elif kit in ('Pillar','DayMast'):
  if kit=='DayMast':pier_skin(.305,.305,-.09,5.547,[1.92,3.74,5.41])
  else:pipe('shell',(0,0,0),(0,5.54,0),.305,48)
  for y in ([] if kit=='DayMast' else [.01,.12,1.92,3.74,5.41]):pipe('alloy',(0,y,0),(0,y+.016,0),.309,40)
  pipe('alloy',(0,5.49,0),(0,5.6,0),.338,40)
  for x in [-1,1]:
   for z in [-1,1]:
    pipe('shell',(.118*x,5.52,.118*z),(1.14*x,7.13,1.3*z),.094,18)
    pipe('alloy',(.14*x,5.55,.14*z),(.212*x,5.68,.226*z),.114,18)
    box('shade',1.14*x,7.12,1.3*z,.37,.09,.45,.016)
 elif kit=='Terminal':
  box('shade',0,.665,0,.66,1.28,.45,.035)
  box('shell',0,.658,.218,.54,1.107,.05,.022)
  box('ink',0,1.227,.25,.57,.324,.068,.023)
  box('glass',0,1.23,.291,.49,.236,.017)
  for j in range(8):box('coal',0,.232+j*.033,.245,.34,.017,.014)
  for s in [-1,1]:
   box('amber',s*.283,1.011,.231,.044,.057,.018)
   for y in [.16,.85]:pipe('coal',(s*.232,y,.244),(s*.232,y,.26),.017,6)
  box('ink',0,.811,.254,.32,.06,.034,.008)
  if orbital:
   box('coal',0,1.406,.256,.623,.041,.214,.011)
   box('alloy',0,.972,.271,.521,.112,.108,.015)
   for i in range(6):
    x=(i-2.5)*.071
    pipe('ink',(x,.976,.318),(x,.976,.339),.028,18)
    pipe('safety' if i==5 else 'lamp' if i==0 else 'shade',(x,.976,.34),(x,.976,.351),.019,18)
   for a in [-1,1]:
    box('alloy',a*.335,.643,0,.033,.88,.338,.01)
    for i in range(12):box('ink',a*.354,.341+i*.041,-.023,.012,.018,.204)
    for y in [.166,.693,1.111]:
     pipe('alloy',(a*.283,y,.239),(a*.283,y,.26),.025,12)
     pipe('ink',(a*.283,y,.259),(a*.283,y,.266),.014,6)
    pipe('coal',(a*.181,.71,.258),(a*.181,.556,.258),.022,10)
   box('shade',0,.612,.253,.271,.119,.033,.012)
   for i in range(5):box('amber',-.095+i*.048,.612,.276,.019,.081,.012,0,.3)
  box('alloy',0,.066,0,.71,.132,.49,.019)
 elif kit=='Gate':
  for s in [-1,1]:
   box('shade',s*.67,.616,0,.138,1.22,.233,.025)
   box('ivory',s*.668,.63,0,.177,.847,.258,.017)
   box('alloy',s*.67,.088,0,.227,.17,.29,.013)
  box('coal',0,.64,0,1.339,.925,.074,.028)
  box('glass',0,.7,0,1.19,.557,.094,.03)
  box('alloy',0,1.135,0,1.3,.136,.17,.024)
  box('amber',0,.242,0,1.23,.069,.107)
  for i in range(9):box('ink',-.555+i*.137,.242,0,.057,.071,.109,0,.33)
 elif kit=='Seat':
  for i in [-1,0,1]:
   x=i*.553
   for j in range(12):
    box('alloy',x,.461,(j-5.5)*.04,.52,.038,.032,.005)
    box('alloy',x,.524+j*.041,-.208-j*.008,.52,.034,.035,.005)
   for q in [-1,1]:pipe('shade',(x+q*.241,.41,-.19),(x+q*.241,.989,-.317),.02)
  for s in [-1,1]:
   x=.641*s;box('coal',x,.23,0,.084,.422,.097,.012)
   box('alloy',x,.021,0,.126,.042,.488,.009)
  box('coal',0,.386,0,1.64,.069,.173,.015)
 elif kit=='Trunk':
  box('shade',0,.192,0,.76,.38,.502,.042)
  box('coal',0,.282,0,.787,.044,.526,.012)
  for s in [-1,1]:
   box('alloy',s*.241,.278,.269,.065,.13,.018,.007)
   box('gasket',s*.286,.192,0,.043,.409,.53,.01)
  box('amber',0,.303,.27,.149,.033,.012)
  box('ink',0,.151,.275,.208,.067,.047,.009)
 elif kit=='Dock':
  box('coal',0,.106,0,3.19,.212,2.44,.069)
  box('shade',0,.226,0,3.09,.087,2.36,.037)
  for j in range(32):box('ink',(j-15.5)*.079,.272,0,.048,.012,1.78)
  for s in [-1,1]:
   for t in [-1,1]:
    x,z=1.25*s,.745*t
    box('alloy',x,.33,z,.387,.214,.44,.023)
    pipe('coal',(x,.42,z),(x,.49,z),.21,20)
    for i in range(4):box('amber',s*(.91+i*.151),.132,1.215*t,.084,.106,.016,0,.35)
 elif kit=='Cradle':
  for s in [-1,1]:
   for z in [-.86,.86]:
    x=1.28*s
    pipe('shade',(x,.1,z),(x,1.89,z),.202,24)
    for y in [.25,.49,1.41,1.69]:pipe('alloy',(x,y,z),(x,y+.09,z),.218,24)
 elif kit=='Switchgear':
  # Sealed outdoor DC power unit, front faces local +Z.
  box('coal',0,.094,0,1.576,.188,.892,.023)
  box('shade',0,1,0,1.429,1.838,.741,.051)
  box('alloy',0,1.926,0,1.551,.136,.866,.025)
  box('amber',0,1.956,0,1.562,.049,.877,.012)
  for a in [-1,1]:
   x=.345*a
   box('ivory',x,.998,.381,.657,1.62,.077,.022)
   box('gasket',x,.611,.429,.556,.513,.036,.008)
   for i in range(9):box('alloy',x,.396+i*.053,.458,.517,.017,.054)
   box('amber',x,.973,.426,.474,.043,.01)
   for h in [.334,1.077,1.743]:
    pipe('alloy',(a*.655,h-.067,.423),(a*.655,h+.067,.423),.022,10)
    box('shade',a*.611,h,.43,.082,.079,.027)
   for h in [.918,1.078]:pipe('alloy',(a*.094,h,.413),(a*.094,h,.489),.021,10)
   pipe('coal',(a*.094,.916,.489),(a*.094,1.079,.489),.018,10)
   box('coal',a*.717,1.227,0,.043,1.136,.672,.013)
   box('ivory',a*.747,1.226,0,.029,1.047,.586,.009)
   for i in range(10):box('ink',a*.766,1.287+i*.038,0,.018,.017,.453)
   for j in range(3):
    z=(j-1)*.142
    pipe('ink',(a*.574,.163,z),(a*.793,.163,z),.048,10)
    pipe('copper' if j==1 else 'gasket',(a*.793,.163,z),(a*.793,.825,z),.041,10)
    pipe('alloy',(a*.793,.823,z),(a*.752,.823,z),.059,10)
   for h in [.247,.597]:box('alloy',a*.794,h,0,.097,.036,.419,.007)
  box('ink',0,1.423,.434,1.239,.509,.048,.022)
  box('coal',0,1.711,.448,1.258,.048,.167,.008)
  for i in range(6):box('lamp' if i<4 else 'safety',-.495+i*.048,1.108,.433,.032,.026,.012)
 elif kit=='Impeller':
  # Recessed intake with blade pitch, segmented retaining ring and safety cage.
  pipe('coal',(0,0,-.188),(0,0,.004),1.177,56)
  pipe('ink',(0,0,0),(0,0,.026),1.064,56)
  for i in range(16):
   a=i*pi/8
   box('shade' if i%2 else 'alloy',.629*cos(a),.629*sin(a),.067,.765,.178,.038,.012,a+.371)
   x,y=1.113*cos(a),1.113*sin(a)
   pipe('alloy',(x,y,.003),(x,y,.093),.034,6)
   for r,z in [(1.035,.12),(1.17,.04)]:
    pipe('alloy',(r*cos(a),r*sin(a),z),(r*cos(a+pi/8),r*sin(a+pi/8),z),.023,8)
  pipe('shade',(0,0,.04),(0,0,.218),.31,32,.246)
  pipe('amber',(0,0,.219),(0,0,.24),.191,28)
  pipe('ink',(0,0,.241),(0,0,.273),.136,20)
  for i in range(-9,10):
   y=i*.105;d=(1.036**2-y*y)**.5
   box('coal',0,y,.303,d*2,.021,.03)
  for x in [-.72,-.36,0,.36,.72]:box('alloy',x,0,.323,.024,2*(1.036**2-x*x)**.5,.037)
 elif kit=='ControlRoom':
  # The side booth faces the tracks. Panes, return walls and real workstations.
  box('coal',0,.154,0,6.986,.307,5.662,.054)
  box('shade',0,.537,0,6.87,.643,5.523,.046)
  box('shade',0,1.707,-2.617,6.794,2.191,.179)
  box('alloy',0,2.858,0,7.081,.248,5.829,.049)
  box('coal',0,2.731,0,7.004,.097,5.691)
  for s in [-1,1]:
   box('shade',s*3.399,1.784,0,.077,1.899,5.357)
   box('amber',s*3.453,1.81,2.651,.102,1.821,.163,.02)
   for j in range(6):box('alloy',s*3.452,1.75,(j-2.5)*.861,.042,1.768,.798,.018)
  for i in range(-4,5):
   x=i*.832
   box('alloy',x,1.785,2.714,.067,1.954,.16,.009)
   box('ink',x,1.784,2.802,.021,1.869,.029)
   if i==4:continue
   x+=.416
   box('laminate',x,1.786,2.738,.766,1.824,.016)
   box('ivory',x,.548,2.774,.798,.474,.061,.011)
   for j in range(5):box('shade',x,.426+j*.056,2.814,.611,.025,.021)
   box('coal',x,1.163,1.431,.811,.618,.596,.034)
   box('ink',x,1.569,1.538,.629,.382,.075,.015)
   for j in range(5):box('lamp' if j==0 else 'teal',x-.071,1.681-j*.054,1.583,.274+.062*(j%3),.018,.013)
   box('lamp',x,2.652,1.28,.679,.036,.143)
   box('alloy',x,2.319,-2.423,.741,.495,.146,.014)
  for h in [.861,2.38,2.667]:box('coal',0,h,2.799,6.799,.066,.093)
  box('amber',0,.856,2.86,6.818,.038,.044)
 elif kit=='Cargo':
  if orbital:
   for a in [-1,1]:
    for x in [-.89,.89]:
     for h in [.22,.871]:
      pipe('shade',(x,h,1.31*a),(x,h,1.55*a),.143,16)
      pipe('alloy',(x,h,1.55*a),(x,h,1.592*a),.079,6)
     pipe('coal',(x,-.464,1.418*a),(x,.958,1.418*a),.056,12)
    for i in range(12):
     t=i*pi/6
     x=.562*cos(t);y=.562*sin(t)
     pipe('alloy',(x,y,2.318*a),(x,y,2.389*a),.048,6)
    pipe('coal',(0,0,2.326*a),(0,0,2.397*a),.349,32)
    pipe('amber',(0,0,2.398*a),(0,0,2.425*a),.227,24)
    for y in [-.39,-.32,.34]:
     x=a*(.787**2-y*y)**.5
     pipe('copper' if y==-.32 else 'alloy',(x,y,-2.04),(x,y,2.04),.032,12)
   box('coal',-.801,0,0,.082,.579,2.47,.028)
   box('ivory',-.856,0,0,.045,.476,2.349,.012)
  pipe('ivory',(0,0,-2.1),(0,0,2.1),.78,36)
  for s in [-1,1]:
   pipe('alloy',(0,0,2.09*s),(0,0,2.31*s),.766,32,.615)
   pipe('shade',(0,0,2.31*s),(0,0,2.33*s),.47,32)
   for i in range(6):pipe('shade',(0,0,s*(.1+i*.36)),(0,0,s*(.124+i*.36)),.794,32)
   box('amber',0,.959,s*1.43,1.86,.27,.32,.046)
   for t in [-1,1]:box('amber',t*.854,.12,s*1.43,.145,1.68,.263,.021)
   box('amber',0,-.746,s*1.43,1.82,.184,.299,.031)
 elif kit=='Wheel':
  for x in [-.75,.75]:
   pipe('coal',(x-.066,0,0),(x+.066,0,0),.422,32)
   pipe('alloy',(x-.075,0,0),(x+.075,0,0),.372,32)
   pipe('shade',(x-.085,0,0),(x+.085,0,0),.281,24)
  pipe('ink',(-.99,0,0),(.99,0,0),.133,16)
 elif kit=='Mechanic':
  box('coal',0,.144,0,.733,.282,1.179,.058)
  box('sunburst',0,.286,0,.712,.109,1.183,.027)
  for a in [-1,1]:
   for t in [-.403,.403]:
    for m,r,w in [('ink',.171,.408),('alloy',.111,.414),('shade',.078,.423)]:
     pipe(m,(a*.284,.176,t),(a*w,.176,t),r,28)
   for k in range(5):box('ink',a*.361,.285,k*.074-.148,.013,.074,.041)
  pipe('shade',(0,.331,-.182),(0,.56,-.182),.274,36)
  pipe('amber',(0,.495,-.182),(0,.529,-.182),.279,36)
  for m,y,z,h,t,r in [('sunburst',.53,-.182,1.281,-.423,.137),('ivory',1.281,-.423,1.684,.24,.104),('sunburst',1.684,.24,1.245,.461,.074)]:
   pipe(m,(0,y,z),(0,h,t),r,12,r*.741)
   for a in [-1,1]:
    pipe('ink',(a*.113,y,z),(a*.113,h,t),.022)
    pipe('alloy',(a*.132,y,z),(a*.132,h,t),.013)
    for n,w,u in [('coal',.167,.182),('alloy',.177,.143),('shade',.186,.094),('amber',.192,.037)]:
     pipe(n,(0,y,z),(a*w,y,z),u,32)
  box('coal',0,1.249,.452,.383,.126,.118,.024)
  for a in [-1,1]:
   pipe('shade',(a*.163,1.253,.452),(a*.142,1.027,.476),.035)
   box('alloy',a*.125,1.037,.467,.079,.037,.156,.009)
  box('shade',0,.712,.377,.542,.724,.401,.034)
  box('amber',0,.957,.377,.548,.056,.411,.007)
  box('ink',0,1.626,.406,.389,.114,.144,.032)
  for x in [-.113,0,.113]:pipe('coldled' if x else 'glass',(x,1.626,.471),(x,1.626,.49),.03,18)
 elif kit=='Upper':
  for j in range(10):
   z=(j-4.5)*1.931
   for a in [-1,1]:
    pipe('tanbar',(a*1.058,4.64,z-.9),(a*1.058,4.64,z+.9),.017,10)
    # Lamp cassette: louvred diffuser between screwed end caps.
    lamp='softled'
    box('framedark',a*.86,4.768,z,.3,.03,1.8,.008)
    box(lamp,a*.86,4.75,z,.2,.012,1.2,.003)
    for d in [-1,1]:
     box('palepanel',a*.86,4.745,z+d*.7,.26,.03,.2,.008)
     box('spinegrey',a*.86+d*.107,4.744,z,.008,.022,1.2)
     for x in [-.09,.09]:pipe('framedark',(a*.86+x,4.732,z+d*.7),(a*.86+x,4.726,z+d*.7),.009,8)
    for k in [-1,1]:
     pipe('spinegrey',(a*1.058,4.64,z+k*.62),(a*1.058,4.75,z+k*.62),.012,8)
    box('palepanel',a*1.43,4.675,z,.406,.347,1.915,.045)
    box('framedark',a*1.222,4.62,z,.006,.07,1.2)
    for k in range(3):box('spinegrey',a*1.219,4.602+k*.018,z,.006,.006,1.16)
    box('framedark',a*.64,4.777,z,.12,.038,1.863,.01)
    for k in range(7):box('spinegrey',a*.64,4.748,z-.803+k*.078,.136,.019,.033)
    box('coal',a*.299,2.63,z,.019,.007,1.926)
   box('palepanel',0,4.759,z,.391,.064,1.872,.021)
   for a in [-1,1]:
    box('palepanel',a*.42,4.752,z,.3,.03,1.84,.008)
    box('framedark',a*.42,4.735,z,.18,.006,.5)
    for k in range(6):box('palepanel',a*.42,4.732,z-.2+k*.08,.17,.005,.03)
   box('softled',0,4.722,z,.2,.01,1.6,.003)
  # Inspection bridge above the passenger deck. The stair well is open through
  # the actual slab and has a landing at each end.
  for x,z,w,d in [(.545,0,2.05,19.68),(-1.025,-5.94,1.09,7.8),(-1.025,5.94,1.09,7.8)]:
   box('palepanel',x,2.475,z,w,.244,d,.026)
   box('spinegrey',x,2.609,z,w,.024,d,.009)
  for k in range(16):
   h=(k+1)*2.62/16
   z=2-k*.25-.125
   # Folded plate treads on perforated stringers; daylight passes between them.
   box('deckplate',-.97,h-.013,z,.86,.026,.27,.006)
   box('framedark',-.97,h-.045,z+.118,.86,.05,.018,.004)
   box('tanbar',-.97,h+.001,z+.118,.84,.004,.022)
   box('coldled',-.97,h-.036,z-.02,.7,.006,.014)
   for a in [-1,1]:
    box('framedark',-.97+a*.44,h-.09,z,.026,.23,.262)
    pipe('spinegrey',(-.97+a*.424,h-.1,z),(-.97+a*.456,h-.1,z),.045,14)
  # Floor plates on the walk; the handrails are bent in orbital.py.
  for j in range(29):
   z=(j-14)*.672
   box('deckplate',0,2.6225,z,.5,.007,.662,.002)
   for a in [-1,1]:
    for d in [-.27,.27]:box('framedark',a*.2,2.6262,z+d,.05,.0015,.028)
  for x in [-1.413,-.511]:
   for i in range(6):pipe('spinegrey',(x,i*.524,2-.8*i),(x,.879+i*.524,2-.8*i),.023)
  for h in [3.01,3.53]:
   pipe('tanbar',(-.49,h,2.06),(-.49,h,-2.03),.028)
   pipe('tanbar',(-.49,h,2.06),(-1.47,h,2.06),.028)
  for i in range(5):pipe('alloy',(-.49,2.62,2-i),(-.49,3.53,2-i),.023)
  for a in [-1,1]:
   box('coal',a*1.53,2.89,0,.225,1.083,19.68,.044)
   for i in range(10):
    z=(i-4.5)*1.931
    box('palepanel',a*1.41,2.98,z,.014,.6,1.75,.01)
    box('panelgrey',a*1.4,2.95,z,.012,.44,1.7,.004)
    box('palepanel',a*1.4,3.36,z,.05,.1,1.87,.016)
    box('coldled',a*1.404,2.665,z,.012,.01,1.5)
    for d in [-.8,.8]:
     for y in [2.73,3.23]:pipe('framedark',(a*1.404,y,z+d),(a*1.399,y,z+d),.011,8)
   box('carpane',a*1.577,3.962,0,.021,1.203,19.43)
   box('framedark',a*1.43,4.675,0,.38,.3,19.681,.03)
   for h in [3.317,4.54]:
    box('ink',a*1.572,h,0,.169,.11,19.591,.016)
    box('alloy',a*1.645,h+.024,0,.036,.029,19.593)
   for i in range(11):
    z=(i-5)*1.931
    box('framedark',a*1.548,3.917,z,.183,1.356,.146,.024)
    for d in [-1,1]:
     box('palepanel',a*1.45,3.917,z+d*.058,.02,1.2,.02,.005)
    for d in [-.024,.004,.03]:pipe(['framedark','amber','spinegrey'][int(d*40+1)%3],(a*1.446,3.36,z+d),(a*1.446,4.5,z+d),.011,8)
    for y in [3.55,3.95,4.35]:box('spinegrey',a*1.446,y,z,.03,.03,.11,.005)
    box('alloy',a*1.65,3.963,z,.027,1.414,.041)
    # The rib carries on across the ceiling and meets its twin at the spine.
    box('framedark',a*.62,4.742,z,1.16,.07,.11,.008)
    for d in [-1,1]:box('spinegrey',a*.62,4.712,z+d*.049,1.14,.012,.014)
    box('framedark',a*1.3,4.6,z,.24,.2,.11,.012)
    for d in [-1,1]:box('spinegrey',a*1.18,4.6,z+d*.049,.012,.2,.014)
    if i==10:continue
    z+=.9655
    box('ivory',a*1.599,3.086,z,.118,.372,1.886,.036)
    box('porcelaincoat',a*1.666,3.232,z,.018,.048,1.828)
    for d in [-1,1]:
     box('shade',a*1.663,3.04,z+d*.797,.023,.161,.11,.007)
     pipe('alloy',(a*1.666,3.04,z+d*.797),(a*1.684,3.04,z+d*.797),.035,8)
    if abs(z)<3.1 and a<0:continue
    if i not in (0,9):continue
    box('shade',a*1.264,2.991,z,.271,.727,1.699,.037)
    box('alloy',a*1.106,3.398,z,.629,.074,1.76,.024)
    box('ink',a*1.191,3.675,z,.112,.506,.81,.042)
    box('teal',a*1.126,3.684,z,.027,.398,.704,.014)
    # Instrument cluster on a removable shock-mounted tray.
    box('porcelaincoat',a*1.26,3.675,z,.154,.622,1.445,.046)
    for side in [-1,1]:
     t=z+side*.556
     box('graphite',a*1.142,3.686,t,.105,.508,.273,.018)
     for h in [3.495,3.86]:
      pipe('machined',(a*1.084,h,t),(a*1.062,h,t),.053,24)
      pipe('ink',(a*1.063,h,t),(a*1.041,h,t),.043,24)
      pipe('trim',(a*1.039,h,t),(a*1.039,h+.028,t+.013),.006,8)
     for k in range(4):
      h=3.598+k*.052
      box('coldled' if k==1 else 'amber' if k==2 and side>0 else 'shade',a*1.082,h,t,.023,.021,.121,.005)
     for dz in [-.119,.119]:
      pipe('alloy',(a*.991,3.481,t+dz),(a*.991,3.895,t+dz),.013)
      for h in [3.481,3.895]:pipe('alloy',(a*.991,h,t+dz),(a*1.142,h,t+dz),.014)
     for n in range(3):
      q=t+side*(.151+.019*n)
      pipe('ink',(a*1.219,3.501,q),(a*1.41,3.421,q),.008)
      pipe('ink',(a*1.41,3.421,q),(a*1.415,3.197,q),.008)
    box('porcelaincoat',a*.974,3.449,z,.339,.032,1.537,.012)
    for k in range(10):
     t=z-.492+.081*k
     for r in range(3):
      box('graphite' if k<8 else 'shade',a*(.867+.067*r),3.479,t,.053,.033,.067,.004)
     box('coldled' if k in [0,4] else 'ink',a*.871,3.497,t,.01,.005,.043)
    for d in [-1,1]:
     t=z+d*.633
     pipe('ink',(a*.933,3.461,t),(a*.933,3.48,t),.088,28)
     pipe('machined',(a*.933,3.479,t),(a*.933,3.521,t),.074,28)
     pipe('warningred' if d>0 else 'graphite',(a*.933,3.519,t),(a*.933,3.552,t),.058,32)
     for k in range(12):
      u=k*pi/6;x=a*.933+.071*cos(u);q=t+.071*sin(u)
      pipe('ink',(x,3.487,q),(x,3.516,q),.005,6)
    for n in range(12):box('ink',a*1.216,3.987,z-.312+n*.057,.092,.006,.029)
    for d in [-1,1]:
     pipe('graphite',(a*1.19,3.996,z+d*.67),(a*1.19,4.062,z+d*.67),.021)
     pipe('graphite',(a*1.19,4.062,z+d*.67),(a*1.19,4.062,z+d*.45),.021)
     pipe('graphite',(a*1.19,4.062,z+d*.45),(a*1.19,3.996,z+d*.45),.021)
    pipe('gasket',(a*.798,2.621,z),(a*.798,2.99,z),.079)
    box('seatweave',a*.808,3.054,z,.437,.127,.478,.051)
    box('seatweave',a*.616,3.337,z,.112,.544,.455,.044)
    box('coal',a*.543,3.321,z,.042,.448,.35,.019)
    box('shade',a*.618,3.671,z,.124,.154,.34,.041)
    for d in [-1,1]:
     pipe('alloy',(a*.79,3.086,z+d*.201),(a*.79,3.236,z+d*.201),.022)
     box('gasket',a*.794,3.252,z+d*.209,.362,.057,.046,.021)
     pipe('charcoal',(a*.784,2.674,z+d*.273),(a*.784,2.674,z-d*.038),.023)
    box('trim',a*.547,3.45,z,.055,.023,.136)
    pipe('gasket',(a*1.019,3.416,z+.31),(a*1.028,3.557,z+.33),.022)
    pipe('ink',(a*1.026,3.539,z+.33),(a*1.028,3.59,z+.334),.038)
    for q in [-1,1]:
     pipe('alloy',(a*1.129,3.465,z+q*.383),(a*1.123,3.882,z+q*.383),.016)
    if i%3==1:
     box('charcoal',a*1.369,4.424,z,.297,.197,1.673,.032)
     for k in range(6):box('alloy',a*1.212,4.448,z-.731+k*.102,.02,.076,.022)
     box('amber',a*1.212,4.447,z+.47,.021,.048,.268)

   box('gasket',0,3.716,a*9.826,3.08,2.296,.093)
   box('shade',0,3.751,a*9.761,2.871,2.229,.064,.031)
   box('ink',0,3.923,a*9.718,2.22,1.13,.041,.017)
   box('amber',a*.389,2.629,0,.033,.009,19.409)
   for i in range(20):box('coldled',a*.332,2.63,i-9.5,.023,.011,.237)
  box('coal',0,4.912,0,3.163,.226,19.688,.11)
  for j in range(8):
   z=(j-3.5)*2.413
   box('ivory',0,5.062,z,2.88,.15,2.373,.061)
   box('shade',0,5.19,z,1.556,.202,1.903,.034)
   for i in range(10):box('alloy',0,5.314,z-.801+i*.173,1.43,.068,.047)
   for a in [-1,1]:
    pipe('copper',(a*1.038,5.197,z-1.219),(a*1.038,5.197,z+1.219),.071,16)
    for d in [-1,1]:box('coal',a*1.078,5.176,z+d*.823,.359,.231,.114,.023)
    box('ink',a*1.569,4.896,z,.129,.271,2.366,.026)
    for k in range(10):box('alloy',a*1.644,4.907,z-.811+k*.163,.033,.146,.041,0,.39*a)
 elif kit=='Bridge':
  # Pressure bridge, sloping front armour, radar blisters and observation band.
  for j,(z,w,h,b) in enumerate([(0,1.602,4.96,2.34),(1.246,1.596,4.949,2.36),(2.31,1.51,4.689,2.188),(3.47,1.37,3.72,1.853),(4.174,1.164,2.56,1.531),(4.68,1.08,1.74,1.35)]):
   ring=[]
   yz=[(-w,b),(-w,h-.47),(-w*.81,h),(.81*w,h),(w,h-.47),(w,b)]
   if j:
    for k in range(6):
     m='glass' if j in (3,4) and k in (0,1,2,3,4) else 'ivory'
     bm=be(m,0)
     verts=[bm.verts.new(p) for p in [before[k],xyz(yz[k][0],yz[k][1],z),xyz(yz[(k+1)%6][0],yz[(k+1)%6][1],z),before[(k+1)%6]]]
     bm.faces.new(verts)
   before=[xyz(x,y,z) for x,y in yz]
  box('coal',0,3.562,.044,3.17,2.727,.16,.069)
  for a in [-1,1]:
   pipe('alloy',(a*1.16,4.702,2.288),(a*.943,3.749,3.506),.073)
   pipe('alloy',(a*.946,3.755,3.498),(a*.784,2.57,4.22),.073)
   pipe('ivory',(a*.09,4.721,2.291),(a*.09,3.769,3.506),.046)
   pipe('ivory',(a*.09,3.769,3.506),(a*.09,2.534,4.228),.046)
   box('coal',a*1.486,3.54,1.104,.317,1.601,1.652,.123)
   box('safety',a*1.642,3.837,1.091,.032,.172,1.288)
   for k in range(9):box('alloy',a*1.65,3.275,.561+k*.133,.043,.497,.061)
   for h in [3.252,3.796,4.142]:
    pipe('ink',(a*1.361,h,1.91),(a*1.361,h,2.38),.169,24)
    pipe('coldled',(a*1.361,h,2.38),(a*1.361,h,2.395),.121,24)
   box('alloy',a*.927,5.082,1.282,.411,.264,2.195,.092)
  pipe('shade',(0,4.91,.871),(0,5.26,.871),.616,48)
  pipe('ivory',(0,5.26,.871),(0,5.422,.871),.585,48,.313)
 elif kit=='Skiff':
  box('coal',0,0,0,.815,.518,1.873,.179)
  box('ivory',0,.134,-.047,.766,.361,1.588,.154)
  box('glass',0,.03,.805,.623,.332,.392,.143)
  for a in [-1,1]:
   for d in [-1,1]:
    x,z=a*.881,d*.691
    box('shade',x*.68,0,z,.68,.129,.244,.043)
    for m,r,y in [('ink',.454,-.069),('ivory',.467,.049),('safety',.456,.105)]:
     for i in range(24):
      def at(k):return (x+r*cos(k*pi/12),y,z+r*sin(k*pi/12))
      pipe(m,at(i),at(i+1),.039,8)
    pipe('coal',(x,-.064,z),(x,.167,z),.107,24,.069)
    for i in range(3):
     t=i*2*pi/3+.45
     pipe('alloy',(x,.102,z),(x+.446*cos(t),.102,z+.446*sin(t)),.012)
    box('coldled' if d>0 else 'safety',x,.006,z+d*.464,.166,.041,.042,.012)
   pipe('alloy',(a*.281,-.171,.54),(a*.394,-.423,.476),.031)
   pipe('alloy',(a*.281,-.171,-.54),(a*.394,-.423,-.476),.031)
   pipe('gasket',(a*.394,-.423,-.715),(a*.394,-.423,.715),.038)
   box('safety',a*.402,.053,0,.019,.098,.71)
   for j in range(6):box('alloy',a*.412,-.104,.21-j*.083,.014,.088,.026)
  pipe('ink',(0,-.219,.466),(0,-.473,.466),.173,28)
  pipe('glass',(0,-.371,.561),(0,-.371,.683),.089,24)
 elif kit=='Rotor':
  for k in range(4):
   t=k*pi/2
   pipe('shade',(.07*cos(t),0,.07*sin(t)),(.407*cos(t+.183),0,.407*sin(t+.183)),.046,8,.016)
 elif kit=='Coach':
  # Real openings on the platform side. 20m fictional exhibition consist.
  stripe='amber' if orbital else 'blue'
  outer='ivory' if orbital else 'chalk'
  box('shade',0,-.282,0,3.121,.478,19.68,.106)
  box('aisle' if orbital else 'rubber',0,-.043,0,3.185,.105,19.728,.031)
  if not orbital:
   top=roofline()
   sheet(outer,top,-9.845,9.845,away=True)
   for t in [-1,1]:
    bm=be('coal',0);cap=[bm.verts.new(xyz(x,y,t*9.843)) for x,y in top];bm.faces.new(cap if t>0 else cap[::-1])
   # Vaulted ceiling between two light coves, open luggage shelves in front of them.
   sheet('liner',[(-.82+.082*i,2.235-.07*((i-10)/10)**2) for i in range(21)],-7.68,7.68)
   for a in [-1,1]:
    sheet('liner',[(a*x,y) for x,y in [(.835,2.158),(.93,2.147),(1.02,2.125)]],-7.68,7.68)
    sheet('dimled',[(a*x,y) for x,y in [(1.02,2.125),(1.1,2.097),(1.2,2.05),(1.32,1.96),(1.41,1.84)]],-7.68,7.68)
    sheet('greytrim',[(a*.82,2.165),(a*.822,2.148),(a*.836,2.146),(a*.838,2.16)],-7.68,7.68)
    sheet('liner',[(a*x,y) for x,y in [(.888,1.944),(.874,1.93),(.872,1.91),(.882,1.894),(.9,1.887),(1.07,1.848),(1.244,1.80)]],-7.68,7.68)
    pipe('alloy',(a*.876,1.946,-7.68),(a*.876,1.946,7.68),.011,12)
    pipe('alloy',(a*1.247,1.797,-7.68),(a*1.247,1.797,7.68),.006,8)
    sheet('greytrim',[(a*x,y) for x,y in [(1.25,1.798),(1.312,1.777),(1.366,1.742),(1.408,1.694),(1.434,1.634)]],-7.68,7.68)
    sheet('warmled',[(a*1.434,1.634),(a*1.446,1.612),(a*1.452,1.6)],-7.6,7.6)
   for t in [-1,1]:
    box('liner',0,2.115,t*8.74,3.0,.05,1.95)
    # Closed joint between the side lining and the ceiling, above and beside the doors.
    for q in [-1,1]:
     box('liner',q*1.497,2.078,t*8.76,.062,.1,2.05,.004)
     for z,l in ([(7.93,.34),(9.62,.46)] if t>0 else [(-7.8,.2),(-9.52,.66)]):box('liner',q*1.487,2.0,z,.045,.16,l,.004)
    box('liner',0,2.105,t*7.72,2.92,.33,.084,.01)
    box('ink',0,2.03,t*7.72,.35,.215,.13,.012)
    box('ink',-t*.515,2.02,t*7.72,.655,.13,.126,.008)
  wall='charcoal' if orbital else 'liner'
  for j in range(0):
   z=(j-7.5)*1.199
   box(wall,0,2.098,z,1.13,.068,1.194,.015)
   if orbital:
    box('coal',0,2.045,z,.549,.054,1.171,.012)
    for u in [-1,1]:
     box('alloy',u*.311,2.034,z,.021,.064,1.196)
     box('amber',u*.403,2.054,z,.054,.027,.527)
    for k in range(8):box('ink',0,2.014,z+(k-3.5)*.071,.42,.012,.026)
   elif j%4==0:
    box('alloy',0,2.051,z,.55,.025,.393,.01)
    box('glass',0,2.035,z,.511,.013,.347)
  for a in [-1,1]:
   for j in range(0):
    z=(j-6.5)*1.082
    box('coal' if orbital else 'greytrim',a*.98,.018,z,.991,.008,1.078)
    if orbital:
     box('amber',a*.492,.024,z,.021,.009,.59)
     for dx in [.56,.91,1.34]:box('ink',a*dx,.025,z,.018,.013,1.07)
     for k in range(4):box('alloy',a*.519,.033,z+.33+k*.046,.076,.011,.018)
   if not orbital:
    # The sheet turns up at the walls.
    sheet('rubber',[(a*1.4,.0095),(a*1.44,.014),(a*1.458,.032),(a*1.463,.09)],-7.68,7.68)
   for z in [] if orbital else [-7.72,7.72]:
    box('coal' if orbital else 'walnut',a*1.061,1.031,z,.81,2.041,.092,.032)
    box('alloy',a*.643,1.033,z,.035,2.034,.104,.011)
    box(wall,a*1.044,1.246,z+.057,.521,.628,.031,.012)
    box('alloy',a*1.045,.84,z+.1,.582,.029,.171,.012)
    if orbital:
     box('safety',a*.71,1.19,z+.061,.037,.772,.024)
     for k in range(6):box('ink',a*1.04,.54+k*.04,z+.061,.48,.023,.023)
  for z in [] if orbital else [-7.72,7.72]:
   box('shade' if orbital else 'liner',0,1.971,z,1.303,.182,.112,.024)
   for d in [-1,1]:
    for k in range(8):
     box('charcoal' if orbital else 'walnut',d*(.73+k*.082),1.81,z-.052,.057,.43,.041)
    box('warmled' if not orbital else 'coldled',d*.681,1.24,z-.067,.014,1.396,.015)

  for t in [-1,1]:
   box('coal',0,1.069,t*9.84,3.096,2.51,.117,.05)
   box('framedark' if orbital else 'walnut',0,1.061,t*9.768,2.991,2.123,.026)
   box('gasket',0,1.018,t*9.744,.962,2.03,.029,.013)
   box('palepanel' if orbital else 'alloy',0,1.012,t*9.718,.867,1.972,.024)
   box('glass',0,1.332,t*9.696,.554,.91,.024,.011)
   box('amber',0,.876,t*9.679,.819,.044,.013)
   for u in [-1,1]:pipe('alloy',(.68*u,.557,t*9.654),(.68*u,1.829,t*9.654),.021,12)
   for j in range(3):box('gasket',0,1.028,t*(9.913+j*.029),2.825,2.364,.028)
   for u in [-1,1]:
    box('ink',1.453*u,.337,t*7.771,.155,.565,.188,.017)
    pipe('alloy',(1.371*u,.078,t*7.777),(1.371*u,2.11,t*7.777),.023,14)
  for a in [-1,1]:
   x=a*1.567
   # belt panels stop at the doorway, open windows with liner returns
   for z,length in [(.1,15.99),(9.624,.451),(-9.525,.648)]:
    box(outer,x,.141,z,.146,1.204,length,.038)
    # The livery stops cleanly short of the rolled corner at the coach end.
    s,l=(z,length) if length>1 else (z-.05*(1 if z>0 else -1),length-.1)
    box('ink',a*1.585,.735,s,.126,.159,l)
    box(stripe,a*1.645,.529,s,.015,.091,l)
    box('alloy',a*1.641,.394,z,.012,.013,length)
    box(wall,a*1.486,.389,z,.044,.742,length,.013)
    if not orbital:box('liner',a*1.48,.764,z,.161,.056,length,.019)
   if orbital:
    box(outer,x,2.143,0,.131,.237,19.654,.046)
    box(outer,x,1.931,.1,.15,.364,15.99,.045)
   else:box(outer,x,1.902,.1,.15,.306,15.99,.002)
   box('ink',a*1.587,1.718,.1,.134,.127,15.99)
   box(wall,a*1.482,1.843,.1,.059,.362,15.956)
   box(outer,x,1.364,-9.523,.143,1.362,.646,.028)
   box(wall,a*1.481,1.202,-9.524,.041,1.562,.638)
   for t in [-8.55,8.75]:
    if orbital:box(outer,x,2.111,t,.143,.117,1.402,.018)
    box('ink',a*1.484,2.039,t,.065,.044,1.296)
    box('warmled' if not orbital else 'coldled',a*1.429,2.011,t,.066,.018,.745)
    for h in [.092,.206,.32]:box('alloy',a*1.565,h,t+.651,.136,.024,.023)
   for j in range(13):
    z=-7.8+j*1.3
    box('ink',a*1.59,1.235,z,.123,.965,.166)
    box(wall,a*1.496,1.235,z,.076,.959,.194)
    if j==12:continue
    z+=.65
    box('carpane',a*1.607,1.234,z,.011,.883,1.141)
    flange('gasket',a*1.594,1.234,z,.112,(1.169,.946,.067,0),(1.062,.808,.112,0),4)
    flange('ink',a*1.649,1.234,z,.007,(1.118,.859,.135,0),(1.089,.83,.12,0),4)
    for h in [.817,1.649]:box('alloy',a*1.518,h,z,.127,.027,1.122)
    box('shade',a*1.628,-.237,z,.029,.281,1.279,.013)
    box('alloy',a*1.65,-.183,z+.427,.017,.029,.12)
    if orbital:
     box('coal',a*1.622,1.209,z-.65,.109,1.057,.121,.023)
     box('shade',a*1.617,2.062,z,.121,.374,1.266,.024)
     for k in range(7):box('ink',a*1.682,2.094,z-.439+k*.113,.019,.149,.024,0,.28)
     box('amber',a*1.678,1.919,z,.036,.067,1.241)
     box('lamp',a*1.69,1.909,z,.023,.029,.657)
    if j%4==0:
     for k in range(14):box('ink',a*1.646,-.213,z-.4+k*.055,.013,.175,.025)
   for z,w in [(7.977,.264),(9.621,.457)]:
    box(outer,x,1.364,z,.143,1.362,w,.028)
   for z in [-9.202,-7.892,8.092,9.402]:
    box('gasket',x,1.033,z,.161,2.044,.044)
    box('alloy',a*1.469,1.033,z,.068,2.044,.041)
   for t in [-8.55,8.75]:
    box('alloy',x,.017,t,.283,.033,1.29)
    for d in [-1,1]:
     pipe('alloy',(a*1.34,.73,t+d*.697),(a*1.34,1.81,t+d*.697),.018,12)
     for h in [.73,1.81]:pipe('alloy',(a*1.34,h,t+d*.697),(a*1.474,h,t+d*.697),.022,10)
     for h in [.73,1.81]:
      pipe('gasket',(a*1.441,h,t+d*.697),(a*1.464,h,t+d*.697),.043,18)
      pipe('alloy',(a*1.428,h,t+d*.697),(a*1.449,h,t+d*.697),.038,18)
      pipe('alloy',(a*1.34,h-.042,t+d*.697),(a*1.34,h+.042,t+d*.697),.022,18)
    box('gasket',a*1.41,.016,t,.046,.024,1.293,.007)
    for k in range(6):box('alloy',a*(1.444+.024*k),.032,t,.014,.011,1.248,.004)
    box('coal' if orbital else 'greytrim',a*1.23,2.073,t,.48,.061,1.238,.023)
    box('coldled' if orbital else 'warmled',a*1.225,2.037,t,.083,.013,.911,.005)
   if not orbital:
    for t in [-8.55,8.75]:
     box('alloy',a*1.651,2.079,t,.043,.028,1.392,.009)
     box('gasket',a*1.647,2.054,t,.023,.014,1.326)
    for j in range(6):
     zz=(j-2.5)*2.6
     box('shade',a*1.641,.153,zz,.005,.388,.009)
     for y in [.057,.311]:
      pipe('alloy',(a*1.638,y,zz+.042),(a*1.645,y,zz+.042),.011,10)
   if orbital:
    # Cable raceways, a ventral field rail and interlocking roof heat exchangers.
    for y in [-.39,-.322,-.254]:
     pipe('copper' if y==-.322 else 'shade',(a*1.651,y,-7.73),(a*1.651,y,7.73),.027,10)
    for j in range(6):
     t=(j-2.5)*2.58
     box('coal',a*1.498,2.411,t,.322,.491,2.484,.062)
     box('shade',a*1.637,2.419,t,.102,.318,2.344,.024)
     box('ink',a*1.693,2.412,t,.023,.239,1.691,.009)
     for k in range(15):box('alloy',a*1.718,2.422,t+(k-7)*.105,.054,.201,.035,0,.28*a)
     for d in [-1,1]:
      box('safety',a*1.669,2.41,t+d*1.057,.057,.34,.119,.009)
      box('ivory',a*1.582,2.687,t+d*1.057,.246,.112,.188,.014)
      box('coal',a*1.639,.16,t+d*1.088,.103,.576,.167,.016)
     box('shade',a*1.641,.153,t,.068,.471,1.959,.022)
     box('ink',a*1.682,.181,t,.021,.268,1.782)
     for k in range(7):
      box('alloy',a*1.7,.166,t-.731+.244*k,.029,.188,.204,.008)
      box('amber',a*1.716,.196,t-.731+.244*k,.01,.039,.159)
     box('coldled',a*1.69,.034,t,.021,.022,1.741)
    for j in range(13):
     t=(j-6)*1.3
     box('coal',a*1.653,1.151,t,.089,1.395,.113,.024)
     for h in [.67,1.632]:
      box('alloy',a*1.701,h,t,.047,.149,.148,.012)
      pipe('ink',(a*1.727,h,t),(a*1.741,h,t),.039,8)
     box('amber',a*1.692,.811,t,.042,.054,.114)

   if not orbital:
    pass
   for j in range(0 if orbital else 12):
    z=(j-5.5)*1.3
    box('gasket' if orbital else 'greytrim',a*1.464,1.595,z,.081,.052,1.129,.009)
    box(wall,a*1.46,1.589-(j%4)*.018,z,.036,.091+(j%4)*.036,1.091)
    box('alloy',a*1.44,1.538-(j%4)*.036,z,.037,.017,1.098)
    for q in [-1,1]:
     box('coal' if orbital else 'liner',a*1.454,1.18,z+q*.532,.086,.821,.067,.018)
    if orbital:
     if a<0 and abs(z)<3.5:continue
     box('coal',a*1.159,1.924,z,.493,.219,1.272,.039)
     box('shade',a*.905,1.93,z,.045,.162,1.168,.018)
     box('ink',a*.878,1.951,z,.021,.061,.302)
     box('coldled',a*.864,1.954,z+.095,.013,.019,.057)
     box('safety',a*.864,1.908,z-.384,.018,.022,.247)
     box('coal',a*1.387,1.152,z-.644,.173,1.231,.122,.022)
     pipe('alloy',(a*1.25,1.69,z-.644),(a*.887,1.932,z-.644),.051,8)
     pipe('shade',(a*.887,1.932,z-.644),(a*.476,2.034,z-.644),.058,8)
    else:
     if j in (1,3,4,8,10):
      bag=['bagblue','bagtan','baggrey','bagred'][(j+a)%4]
      box(bag,a*1.09,1.965,z,.28,.15,.46,.05)
      for q in [-1,1]:box('gasket',a*1.09,1.966,z+q*.13,.29,.156,.019,.007)
      box('alloy',a*.945,1.97,z,.022,.03,.13,.008)
   for j in range(0):
    z=(j-7.5)*1.199
    if orbital and a<0 and abs(z)<2.4:continue
    box('coldled' if orbital else 'warmled',a*.776,2.046,z,.105 if orbital else .173,.028,.849 if orbital else 1.191,.007)
    box('shade' if orbital else 'greytrim',a*.584,2.058,z,.168,.037,1.19)
    for k in range(4):box('ink' if orbital else 'shade',a*(.524+k*.036),2.038,z,.014,.011,1.141)
    if orbital:
     for k in range(3):pipe(['copper','ink','alloy'][k],(a*(.518+k*.055),2.007,z-.6),(a*(.518+k*.055),2.007,z+.6),.022,8)
     box('amber',a*.565,1.989,z,.193,.029,.054)
   for z in [-7,7]:
    box('coal',a*1.246,-.563,z,.561,.567,3.323,.098)
    for t in [-1,1]:
     for m,d,r in [('gasket',1.42,.382),('alloy',1.508,.278),('coal',1.566,.193),('alloy',1.601,.094)]:
      pipe(m,(a*(d-.103),-.694,z+t*1.073),(a*d,-.694,z+t*1.073),r,24)
   if orbital:continue
   for j in range(8):
    z=(j-3.5)*2.23
    box('greytrim',a*.86,2.545,z,.5,.05,2.162,.02)
    for n in range(5):box('shade',a*.86,2.572,z+.119*n,.42,.02,.044)
  if not orbital:box('coal',0,2.625,-3.16,1.242,.12,2.613,.04)
  for j in range(0 if orbital else 14):box('alloy',0,2.69,-4.21+j*.155,1.088,.02,.056)
 elif kit=='PlugDoor':
  outer='ivory' if orbital else 'chalk'
  for name,x,d,w,h in [('gasket',0,.081,1.269,2.046),(outer,.047,.033,1.227,1.998),('linen',-.047,.032,1.227,1.998)]:
   flange(name,x,1.03,0,d,(w,h,.048,0),(.594,.923,.105,.278))
  flange('gasket',0,1.308,0,.146,(.616,.947,.119,0),(.523,.858,.088,0))
  box('carpane',0,1.308,0,.013,.868,.541)
  for a in [-1,1]:
   # Recessed handle cup, sprung escutcheon, switch bezel and threshold grille.
   box('gasket',a*.067,.796,-.435,.013,.348,.134,.006)
   box('alloy',a*.077,.797,-.435,.012,.326,.121,.005)
   box('charcoal',a*.084,.797,-.435,.009,.263,.089,.004)
   for h in [.65,.942]:
    pipe('ink',(a*.081,h,-.435),(a*.085,h,-.435),.009,12)
   for z in [-.53,.53]:
    for h in [.056,.219,1.938]:
     pipe('alloy',(a*.064,h,z),(a*.071,h,z),.009,10)
     box('gasket',a*.072,h,z,.001,.002,.009)
   for k in range(4):box('gasket',a*.072,.062+k*.041,0,.008,.021,1.107,.003)
   for k in range(2):
    z=.424+.018*k
    box('chalk',a*.103,1.021,z,.002,.021,.003)
    for d in [-1,1]:box('chalk',a*.103,1.021+.006*d,z+(-1 if k else 1)*.005,.002,.011,.003,0)
   for h in [1.952,1.984]:box('alloy',a*.065,h,0,.005,.006,.462)
   flange('alloy',a*.072,1.308,0,.005,(.593,.927,.109,0),(.581,.915,.103,0))
   for x,r,mat in [(.073,.063,'alloy'),(.083,.052,'ink'),(.092,.041,'teal')]:
    pipe(mat,(a*x,1.021,.434),(a*(x+.01),1.021,.434),r,24)
   for h in [.676,.916]:
    pipe('gasket',(a*.082,h,-.435),(a*.089,h,-.435),.012,8)
   box('alloy',a*.066,.149,0,.006,.22,1.195,.002)
   box('amber' if orbital else 'blue',a*.066,.529,0,.012,.091,1.209)
   box('shade',a*.086,.797,-.435,.006,.216,.068,.002)
   pipe('alloy',(a*.123,.697,-.435),(a*.123,.888,-.435),.017,20)
   for h in [.695,.884]:pipe('alloy',(a*.072,h,-.435),(a*.123,h,-.435),.019,16)
   for k in range(3):box('alloy',a*.069,.078+k*.043,0,.012,.018,1.151)

  if orbital:
   for dz in [-.522,.522]:
    box('coal',.081,1.021,dz,.072,1.928,.127,.021)
    for h in [.26,.708,1.662,1.881]:
     box('alloy',.12,h,dz,.034,.104,.171,.009)
     pipe('ink',(.14,h,dz),(.151,h,dz),.027,8)
   box('coal',.088,.272,0,.064,.343,.872,.024)
   for k in range(8):box('safety',.129,.276,(k-3.5)*.099,.022,.204,.052)
   box('coldled',.084,1.89,0,.02,.024,.648)
   box('signalred',.083,1.83,0,.016,.05,.72,.003) if 'signalred' in pal else None
   for t in range(10):
    q=t*pi/5
    box('framedark',.082,1.308+.57*sin(q),.4*cos(q),.03,.05,.05,.01)
    pipe('barealloy' if 'barealloy' in pal else 'alloy',(.096,1.308+.57*sin(q),.4*cos(q)),(.104,1.308+.57*sin(q),.4*cos(q)),.014,8)
 elif kit=='CoachRow':
  for x in ([-1.155,-.646,.646,1.155] if orbital else [-1.221,-.726,-.231,.703,1.196]):
   m='seatweave' if orbital else 'fabric'
   box('shade',x,.243,0,.093,.435,.246)
   box('coal',x,.384,0,.464,.083,.491,.027)
   box(m,x,.464,0,.446,.136,.466,.048)
   seatback(m,x)
   if orbital:
    box('charcoal',x,1.196,-.228,.34,.212,.113,.047)
    for d in [-1,1]:
     box('gasket',x+d*.179,1.175,-.175,.071,.237,.177,.031)
     pipe('alloy',(x+d*.182,.71,-.264),(x+d*.182,1.263,-.35),.019,8)
     box('amber',x+d*.179,1.204,-.079,.041,.022,.016)
     box('harness',x+d*.121,.88,-.125,.051,.565,.021,.008)
     box('alloy',x+d*.121,.785,-.107,.064,.061,.012)
     box('coal',x+d*.121,.785,-.099,.036,.027,.008)
    box('safety',x,.568,-.074,.109,.069,.032,.011)
   else:
    cloth(x)
    if x in (-.231,.703):
     q=1 if x<0 else -1
     # Tapered grab with a dished front and raised rim.
     bm=be('greytrim',0)
     last=None
     for y,w,d,bend in [(1.248,.025,.022,0),(1.304,.036,.03,-.002),(1.356,.035,.026,-.009),(1.39,.041,.028,-.007),(1.401,.041,.029,-.006),(1.409,.036,.022,-.006),(1.413,.021,.012,-.005)]:
      ring=[]
      for i in range(28):
       t=i*pi/14
       u=math.copysign(abs(cos(t))**.73,cos(t))
       v=math.copysign(abs(sin(t))**.69,sin(t))
       recess=.006*(1-u*u)*v*min(1,max(0,(1.391-y)/.017))
       ring.append(bm.verts.new(xyz(x+q*.174+w*u,y+.006*q*u,-.288+bend+d*v-recess)))
      if last:
       for j in range(28):bm.faces.new((last[j-1],ring[j-1],ring[j],last[j])).smooth=True
      last=ring
     bm.faces.new(last[::-1]).smooth=True
   box('charcoal' if orbital else 'shade',x,.824,-.347,.384,.547,.044,.018)
   box('charcoal' if orbital else 'greytrim',x,.84,-.372,.359,.374,.022,.009)
   pipe('alloy',(x,1.045,-.39),(x,1.045,-.409),.034,12)
   box('gasket',x,.591,-.384,.361,.132,.019,.008)
   for k in range(9):box('shade',x+(k-4)*.038,.59,-.395,.006,.121,.006)
   for h in [.552,.59,.628]:box('shade',x,h,-.395,.346,.006,.007)
   box('coal' if orbital else 'ivory',x,.844,-.389,.328,.307,.013,.006)
   box('alloy',x,1.026,-.414,.027,.068,.013)
   box('gasket',x,.663,-.398,.342,.017,.018)
   for d in [-1,1]:
    box('shade',x+.229*d,.625,-.022,.036,.066,.413,.016)
    box('greytrim' if not orbital else 'trim',x+.229*d,.667,-.022,.039,.021,.327,.009)
   if orbital:
    box('coal',x,.888,-.419,.297,.191,.048,.018)
    box('ink',x,.874,-.448,.284,.151,.023)
    box('teal',x,.881,-.465,.24,.113,.013)
 elif kit=='CabEnd':
  # Everything here is laid on the shell of the nose itself.
  def surf(z,k):
   r=nose_ring(z);i=int(math.floor(k));t=k-i;p,q=r[i%64],r[(i+1)%64]
   return Vector((p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,z))
  def flank(s):
   def at(z,y):
    r=nose_ring(z);side=[r[i%64] for i in range(48,81)]
    for p,q in zip(side,side[1:]):
     if p[1]<=y<=q[1]:
      t=(y-p[1])/max(1e-6,q[1]-p[1]);return Vector((s*(p[0]+(q[0]-p[0])*t),y,z))
    return Vector((s*side[-1 if y>0 else 0][0],y,z))
   return at
  def lay(m,at,u,v,ru,rv,off,sq=2.0,rings=8,n=64):
   # A rounded patch that follows the surface at a small distance.
   bm=be(m,0)
   out=[]
   def put(a,b):
    e=.01;p=at(a,b);w=(at(a+e,b)-at(a-e,b)).cross(at(a,b+e)-at(a,b-e));w.normalize()
    if w.dot(p-Vector((0,.7,min(p.z,3))))<0:w=-w
    out.append(xyz(*w));return bm.verts.new(xyz(*(p+w*off)))
   c=put(u,v);last=None
   for j in range(1,rings+1):
    ring=[]
    for i in range(n):
     q=i*2*pi/n;f=lambda h:math.copysign(abs(h)**(2/sq),h)
     ring.append(put(u+ru*j/rings*f(cos(q)),v+rv*j/rings*f(sin(q))))
    for i in range(n):
     g=bm.faces.new((ring[i-1],ring[i],c) if last is None else (ring[i-1],ring[i],last[i],last[i-1]));g.smooth=True
    last=ring
   # Turn the whole patch outwards.
   bm.faces.ensure_lookup_table();bm.normal_update()
   new=bm.faces[-n*rings:]
   if new[-1].normal.dot(out[-1])<0:bmesh.ops.reverse_faces(bm,faces=new)
  def band(m,s,z0,z1,lo,hi,off,n=40):
   bm=be(m,0);at=flank(s);last=None
   for i in range(n+1):
    z=z0+(z1-z0)*i/n;line=[]
    for j in range(5):
     p=at(z,lo(z)+(hi(z)-lo(z))*j/4);line.append(bm.verts.new(xyz(p.x+s*off,p.y,p.z+off*.3)))
    if last:
     for j in range(4):
      q=(last[j],line[j],line[j+1],last[j+1]);bm.faces.new(q if s<0 else q[::-1]).smooth=True
    last=line
  soft=lambda t:max(0,min(1,t))**2*(3-2*max(0,min(1,t)))
  lay('gasket',surf,3.55,16,1.29,7.75,.007,3.4,10,80)
  lay('glass',surf,3.55,16,1.25,7.5,.013,3.4,12,80)
  for d in [-1,1]:
   a,b=surf(4.72,16+d*1.2),surf(3.75,16+d*3.6)
   pipe('ink',(a.x,a.y+.025,a.z),(b.x,b.y+.03,b.z),.012,8)
   a,b=surf(4.1,16+d*2.1),surf(3.45,16+d*4.6)
   pipe('ink',(a.x,a.y+.035,a.z),(b.x,b.y+.03,b.z),.008,8)
   # Slanted lamp units: two lenses in a black well.
   kc=16+d*8.6
   lay('ink',surf,5.62,kc,.43,1.55,.007,2.5,8,48)
   for z in [5.42,5.72]:
    w=(surf(z,kc+.5)-surf(z,kc-.5)).length
    lay('alloy',surf,z,kc,.115,.105/w,.013,2,4,32)
    lay('lamp',surf,z,kc,.088,.08/w,.019,2,4,32)
   w=(surf(5.93,kc+.5)-surf(5.93,kc-.5)).length
   lay('signalred' if 'signalred' in pal else 'copper',surf,5.93,kc,.05,.05/w,.013,2,3,24)
   at=flank(d)
   mid=lambda z:1.218+.13*soft(z/2.6);half=lambda z:.562*(1-.3*soft(z/2.6))*math.sqrt(max(.0004,1-(max(0,z)/2.5)**7))
   band('ink',d,-.02,2.5,lambda z:mid(z)-half(z),lambda z:mid(z)+half(z),.006,56)
   band('blue',d,-.02,6.1,lambda z:.484-.33*soft(z/6.4),lambda z:.575-.36*soft(z/6.4),.006,60)
   # Side light of the cab and its door.
   lay('gasket',at,.62,1.25,.4,.36,.011,4,4,40)
   lay('glass',at,.62,1.25,.36,.32,.016,4,4,40)
   for z in [.12,1.12]:
    for i in range(12):
     p,q=at(z,-.42+i*.2),at(z,-.42+(i+1)*.2)
     pipe('shade',(p.x,p.y,z),(q.x,q.y,z),.005,6)
  for z in [6.52]:
   r=nose_ring(z)
   for i in range(64):pipe('shade',(*r[i-1],z),(*r[i],z),.006,6)
 elif kit=='Railcar':
  if orbital:
   # Longitudinal seam rails and independent bogie housings.
   for a in [-1,1]:
    for z in [-7.03,7.03]:
     box('shade',a*1.379,-.604,z,.493,.641,3.774,.101)
     for dz in [-1.21,1.21]:
      for m,d,r in [('gasket',1.52,.384),('alloy',1.596,.286),('coal',1.632,.204),('amber',1.649,.108)]:
       pipe(m,(a*(d-.074),-.594,z+dz),(a*d,-.594,z+dz),r,24)
     for i in range(6):box('ink',a*1.637,-.634,z+(i-2.5)*.197,.044,.194,.099,.009)
    for j in range(12):
     z=(j-5.5)*1.317
     for y in [.294,1.166]:box('alloy',a*1.664,y,z,.026,.029,1.217,.005)
     box('shade',a*1.668,.737,z+.615,.035,.932,.071,.007)
     for y in [.344,1.107]:pipe('ink',(a*1.68,y,z+.615),(a*1.696,y,z+.615),.021,6)
    for z in [-8.69,8.69]:
     for d in [-1,1]:box('alloy',a*1.691,.801,z+d*.527,.059,2.07,.043,.011)
     box('amber',a*1.713,1.694,z,.019,.071,.419)
   for j in range(-3,4):
    z=j*2.566
    box('shade',0,2.369,z,2.322,.145,2.424,.065)
    for a in [-1,1]:
     box('shell',a*.806,2.452,z,.578,.068,2.191,.031)
     for k in range(7):box('ink',a*.342,2.449,z+(k-3)*.249,.477,.021,.144)
  if orbital:
   # Break the monolithic shell at the window belt. Full-width glazed apertures,
   # luggage shelves, shoulder-height seat backs and a service passage.
   box('chalk',0,-.235,0,3.26,1.08,19.72,.161)
   box('chalk',0,1.745,0,3.26,1.195,19.72,.219)
   box('seatweave',0,1.193,0,3.24,.086,19.48)
   box('shade',0,.231,0,3.24,.17,19.42)
   for a in [-1,1]:
    box('coal',0,.731,a*9.027,3.269,1.113,1.64,.031)
    box('gasket',a*1.607,.294,0,.091,.096,16.502)
    box('gasket',a*1.607,1.146,0,.091,.137,16.502)
    box('lamp',a*1.288,1.099,0,.106,.023,16.414)
    box('shade',a*.893,1.041,0,.477,.072,16.401)
    box('alloy',a*1.131,1.04,0,.032,.107,16.389)
    for i in range(13):
     z=(i-6)*1.317
     box('gasket',a*1.588,.719,z,.123,.931,.142)
     box('ivory',a*1.498,.719,z,.063,.931,.184)
    for i in range(12):
     z=(i-5.5)*1.317
     for x in [.597,1.092]:
      box('seatweave',x*a,.534,z-.261,.444,.452,.103,.024)
      box('ivory',x*a,.756,z-.267,.319,.134,.116,.017)
      box('amber',x*a,.649,z-.203,.346,.026,.011)
     box('alloy',a*1.362,.447,z-.121,.039,.053,.305)
     box('shade',a*1.056,.38,z-.071,.386,.144,.359)
  else:
   box('chalk',0,.784,0,3.26,3.117,19.72,.39)
   box('gasket',0,.716,0,3.28,.988,19.37,.101)
  box('shade',0,-.62,0,2.96,.579,18.64,.16)
  box('coal',0,.76,-9.89,2.95,2.96,.215,.102)
  for s in [-1,1]:
   for i in range(12):
    z=(i-5.5)*1.317
    if orbital:box('carpane',s*1.614,.725,z,.011,.816,1.187)
    else:box('glass',s*1.638,.725,z,.043,.833,1.189,.021)
    box('shade',s*1.658,1.11,z,.008,.024,1.098)
   box('blue',1.634*s,.118,0,.018,.106,19.33)
   for z in [-8.69,8.69]:
    box('coal',1.643*s,.845,z,.041,1.989,1.058,.018)
    box('shell',1.667*s,.845,z,.026,1.952,1.012,.012)
    box('glass',1.684*s,1.113,z,.024,.703,.475,.01)
    box('blue',1.687*s,.118,z,.018,.106,1.012)
    box('alloy',1.681*s,.491,z+.31,.018,.243,.045)
   for i in range(14):box('shade',s*1.634,-.279,4.8+i*.044,.017,.204,.022)
   for i in range(14):
    z=-8.95+i*1.374
    box('shell',s*1.63,-.27,z,.012,.24,1.361,.005)
    box('alloy',s*1.638,-.201,z+.606,.012,.024,.089,.005)
   for i in range(12):
    z=(i-5.5)*1.317
    box('shade',s*1.66,.73,z,.011,.816,.016,.005)
    box('ink',s*1.664,.32,z,.011,.032,1.182,.004)
   for z in [-8.69,8.69]:
    box('ink',s*1.69,1.699,z,.013,.137,.614,.006)
    pipe('teal',(s*1.683,.661,z-.34),(s*1.702,.661,z-.34),.037,18)
    for i in range(3):box('alloy',s*1.682,-.07+i*.048,z,.011,.021,.957,.003)
   box('shade',1.634*s,-.419,0,.013,.043,18.988,.004)
   box('alloy',1.634*s,1.676,0,.011,.021,19.038,.003)
 elif kit=='Nose':
  # The nose of the 2026 train grows out of the coach section without a step.
  if not orbital:
   bm=be('chalk',0);last=None
   zs=[-.02]+[i*.16 for i in range(1,40)]+[6.4+i*.07 for i in range(1,12)]+[7.24,7.3,7.35,7.39,7.41,7.419]
   for z in zs:
    row=[bm.verts.new(xyz(x,y,z)) for x,y in nose_ring(z)]
    if last:
     for k in range(64):bm.faces.new((last[k],last[(k+1)%64],row[(k+1)%64],row[k])).smooth=True
    last=row
   bm.faces.new(last)
   box('gasket',0,.85,-.03,2.9,2.6,.05,.2)
   finish();continue
  profiles=None
  if orbital:
   # Short armoured pressure bow, raised cockpit and recessed docking collar.
   profiles=[(0,1.625,2.54,-.692),(1.35,1.652,2.601,-.689),(2.49,1.629,2.476,-.668),(3.42,1.604,2.23,-.644),(4.55,1.518,1.698,-.596),(5.38,1.47,1.295,-.541),(6.19,1.29,1.146,-.417),(6.66,1.073,1.066,-.29),(6.85,.862,.972,-.235),(6.89,.812,.911,-.223)]
   for m,z0,z1,r in [('coal',6.79,6.992,.592),('ivory',6.993,7.064,.548),('gasket',7.065,7.091,.482),('alloy',7.092,7.141,.414),('ink',7.142,7.155,.367),('shade',7.156,7.176,.246),('coal',7.177,7.186,.189)]:
    pipe(m,(0,.356,z0),(0,.356,z1),r,56)
   for i in range(16):
    q=i*pi/8
    for r,y,d in [(.513,7.067,.022),(.313,7.168,.027)]:
     x,h=r*cos(q),.356+r*sin(q)
     pipe('ink' if r>.4 else 'alloy',(x,h,y-.016),(x,h,y+.012),d,8)
    if i%2==0:
     x,h=.453*cos(q),.356+.453*sin(q)
     pipe('amber',(x,h,7.092),(x,h,7.116),.023,12)
   for a in [-1,1]:
    box('coal',a*.921,.399,6.659,.482,.884,.668,.154)
    box('shade',a*.921,.406,6.978,.385,.781,.134,.064)
    box('gasket',a*.92,.496,7.044,.31,.443,.073,.034)
    for i in range(3):
     h=.331+i*.155
     pipe('alloy',(a*.911,h,7.061),(a*.911,h,7.105),.071,24)
     pipe('coldled',(a*.911,h,7.105),(a*.911,h,7.131),.051,24)
    for j in range(5):box('safety',a*.929,.118+j*.021,7.047,.252,.011,.031)
    box('coal',a*1.351,.563,5.411,.413,1.039,1.704,.164)
    box('ivory',a*1.544,.594,5.283,.131,.792,1.321,.061)
    for j in range(8):box('ink',a*1.607,.598,4.851+j*.116,.032,.357,.061,0,.14*a)
    pipe('copper',(a*1.58,.161,4.91),(a*1.58,.161,5.935),.048,14)
    for h in [.215,1.056]:box('amber',a*1.538,h,5.231,.076,.062,1.392,.018)
    box('coal',a*.791,2.514,1.554,.422,.454,2.59,.108)
    for k in range(12):box('alloy',a*.793,2.756,.592+k*.166,.371,.062,.066,.011)
    pipe('alloy',(a*.882,2.352,2.646),(a*.743,1.516,4.962),.072,14)
    pipe('shade',(a*.066,2.473,2.577),(a*.064,1.474,5.102),.057,12)
    for k in range(4):
     x=a*(.233+k*.228)
     box('gasket',x,1.233,5.813,.192,.149,.353,.042)
     box('coldled',x,1.242,5.986,.149,.052,.022,.009)
  for m in ['chalk','glass','blue']:
   bm=be(m,0);last=None
   for j in range(len(profiles)-1):
    for step in range(5):
     def interp(k):
      a,b,c,d=[profiles[min(len(profiles)-1,max(0,j+p))][k] for p in (-1,0,1,2)]
      t=step/4
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
     z,w,h,f=map(interp,range(4));power=.45+.36*(z/7.4)**2
     def fn(v):return math.copysign(abs(v)**power,v)
     ring=[bm.verts.new(xyz(w*fn(cos(k*pi/32)),(h+f)/2+(h-f)/2*fn(sin(k*pi/32)),z)) for k in range(64)]
     if not orbital and m=='chalk':
      def rim(k):
       return ((w+.008)*fn(cos(k*pi/32)),(h+f)/2+((h-f)/2+.008)*fn(sin(k*pi/32)),z)
      if step==0 and j in [2,5]:
       for k in range(4,28):pipe('gasket',rim(k),rim(k+1),.018,8)
      if step and 2<=j<=4:
       for k in [4,16,28]:pipe('gasket',prevRim[k],rim(k),.016,8)
      prevRim={k:rim(k) for k in [4,16,28]}
     if orbital and m=='chalk':
      def pt(k,offset=.022):
       return ((w+offset)*fn(cos(k*pi/32)),(h+f)/2+((h-f)/2+offset)*fn(sin(k*pi/32)),z)
      if step:
       for k in [3,28,34,61]:
        if j<6:pipe('amber' if k in [34,61] else 'gasket',prior[k],pt(k),.026,10)
       if j in (2,3,4):
        pipe('coal',prior[16],pt(16),.042,10)
        for k in [4,28]:pipe('alloy',prior[k],pt(k),.029,10)
      if step==0 and j in [1,2,5,6]:
       for k in range(0,32):pipe('alloy' if j in [2,5] else 'shade',pt(k,.008),pt(k+1,.008),.019 if j in [2,5] else .009,8)
      prior={k:pt(k) for k in [3,4,16,28,34,61]}
     if step and last:
      for k in range(64):
       l=(k+1)%64
       choice='glass' if (2<=j<=4 and 4<=k<=27) or (j<3 and k in [0,31,32,63]) else 'blue' if j<5 and k in [34,61] else 'chalk'
       if choice==m:bm.faces.new((last[k],last[l],ring[l],ring[k])).smooth=True
     last=ring
   bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_edges],context='VERTS')
  for s in [-1,1]:
   if orbital:
    for i in range(3):
     x=s*(.617+i*.116)
     pipe('alloy',(x,.31,6.286),(x,.31,6.33),.053,20)
     pipe('lamp',(x,.31,6.33),(x,.31,6.34),.039,20)
    for k in range(6):box('alloy',s*.466,-.323+k*.024,6.616,.502,.01,.026,.003)
    box('shade',s*1.599,.698,.877,.11,.92,1.35,.052)
    box('glass',s*1.657,.774,.887,.027,.654,1.174,.013)
    for y in [.373,1.165]:box('amber',s*1.657,y,.887,.034,.035,1.286)
   if orbital:continue
   box('ink',s*.733,.294,6.189,.443,.198,.195,.069)
   for k in range(3):
    x=s*(.613+.116*k)
    pipe('alloy',(x,.304,6.275),(x,.304,6.305),.054,20)
    pipe('lamp',(x,.304,6.306),(x,.304,6.314),.039,20)
   for k in range(4):box('ink',s*.466,-.321+k*.037,6.615,.456,.012,.019)
   box('shade',s*.466,-.261,6.516,.557,.169,.190,.041)

 elif kit=='DisplayArmor':
  for a in [-1,1]:
   box('coal',0,a*.608,0,4.57,.18,.292,.035)
   box('alloy',0,a*.667,0,4.37,.052,.301,.011)
   for j in range(7):
    x=(j-3)*.59
    box('shade',x,a*.609,0,.56,.118,.321,.018)
    for b in [-1,1]:
     for dx in [-.24,.24]:pipe('ink',(x+dx,a*.611,b*.158),(x+dx,a*.611,b*.17),.022,6)
   box('coal',a*2.21,0,0,.274,1.265,.382,.061)
   box('ivory',a*2.228,0,0,.153,.792,.396,.024)
   for t in [-1,1]:
    box('alloy',a*2.188,t*.502,0,.326,.224,.435,.038)
    box('amber',a*2.342,t*.509,0,.04,.146,.404,.009)
    box('ink',a*2.282,t*.22,0,.049,.187,.422,.009)
    for b in [-1,1]:
     pipe('ink',(a*2.196,t*.504,b*.217),(a*2.196,t*.504,b*.231),.056,16)
     pipe('alloy',(a*2.196,t*.504,b*.231),(a*2.196,t*.504,b*.242),.03,6)
   for j in range(5):box('ink',a*2.219,(j-2)*.043,0,.106,.023,.404,.005)
   box('ink',a*1.502,.753,0,.384,.199,.332,.023)
   pipe('alloy',(a*1.502,.777,-.197),(a*1.502,.777,.197),.094,24)
   pipe('shade',(a*1.502,.777,-.21),(a*1.502,.777,.21),.066,6)
 elif kit=='CableRace':
  for sign in [-1,1]:
   box('coal',sign*.246,0,0,.034,.183,3.99,.007)
   box('alloy',sign*.24,-.088,0,.058,.026,3.99,.006)
  for j in range(13):box('shade',0,-.086,(j-6)*.31,.476,.027,.042,.006)
  for j in range(6):
   x=(j-2.5)*.073
   pipe(['coal','amber','ink','copper','gasket','alloy'][j],(x,-.03,-2),(x,-.03,2),.033,12)
   for z in [-1.24,1.24]:pipe('shade',(x,-.03,z-.023),(x,-.03,z+.023),.041,12)
 elif kit=='GateMotor':
  box('shade',0,0,0,.663,.758,.46,.046)
  box('ivory',0,0,.235,.62,.707,.037,.015)
  for i in range(9):box('coal',0,.076+.027*i,.257,.421,.012,.011,.002)
  box('ink',0,-.062,.259,.413,.12,.019,.003)
  for i in range(8):box('amber',-.155+i*.043,-.062,.271,.022,.063,.011,.003)
  for sign in [-1,1]:
   box('amber',sign*.319,0,.061,.051,.506,.326,.016)
   for y in [-.283,.283]:pipe('shade',(sign*.241,y,.242),(sign*.241,y,.276),.021,6)
   for x in [-.17,0,.17]:
    pipe('alloy',(x,.35*sign,0),(x,.462*sign,0),.065,6)
    pipe('ink',(x,.462*sign,0),(x,.57*sign,0),.046,12)
  box('coal',0,-.209,.256,.244,.098,.045,.011)
 elif kit=='ConcourseFlight':
  # Clad underside and steel/glass sides of the upper flight visible across the tracks.
  slope=math.atan2(6.85,13.35)
  box('ivory',0,3.052,0,3.62,.693,14.995,.043,slope)
  for i in range(42):
   z=(i-20.5)*.318
   box('shade',0,3.384+z*.513,z,3.448,.18,.324,.01)
   box('alloy',0,3.475+z*.513,z,3.448,.016,.32,.004)
  for x in [-1.788,1.788]:
   box('shell',x,3.494,0,.152,1.08,15.02,.015,slope)
   box('alloy',x,4.067,0,.149,.04,15.012,.012,slope)
   box('glass',x,4.399,0,.052,.569,15.02,.011,slope)
   box('ink',x,4.753,0,.124,.075,15.045,.031,slope)
   for i in range(13):
    z=(i-6)*1.059
    box('shade',x,3.946+z*.513,z,.16,1.58,.022,.004)
  for z in [-6.46,6.46]:
   box('shell',0,1.42+z*.256,z,3.59,max(.2,2.84+z*.512),.343,.016)
 if orbital and kit=='GateMotor':
  for a in [-1,1]:
   pipe('alloy',(a*.325,-.182,.05),(a*.394,-.182,.05),.126,20)
   pipe('coal',(a*.394,-.182,.05),(a*.401,-.182,.05),.092,20)
   for i in range(6):pipe('amber',(a*.403,-.182+.072*cos(i*pi/3),.05+.072*sin(i*pi/3)),(a*.419,-.182+.072*cos(i*pi/3),.05+.072*sin(i*pi/3)),.013,6)
 if orbital and kit=='DisplayArmor':
  # A station name as sign fitters build it: a folded steel name plate bolted over
  # the left of the screen, two wiring raceways, and four fabricated cans standing
  # on them. Each can keeps a bare metal rim round a flush opal face. src/hangzhou.ts
  # paints and lights the plate and the faces by position.
  material('signplate','3a4146',.62,.25);material('signface','e7e6d8',.36,.02)
  material('signcan','6f7577',.42,.7)
  font=bpy.data.fonts.load(os.environ.get('HZ_SIGN_FONT','C:/Windows/Fonts/msyhbd.ttc'))
  def glyphs(body,size,inset,extrude,bevel):
   curve=bpy.data.curves.new('letter','FONT')
   curve.body=body;curve.font=font;curve.size=size;curve.resolution_u=4
   curve.offset=-inset;curve.extrude=extrude;curve.bevel_depth=bevel;curve.bevel_resolution=1
   curve.align_x='CENTER';curve.space_character=1.16 if len(body)>1 else 1
   obj=bpy.data.objects.new('letter',curve);scene.collection.objects.link(obj)
   bpy.context.view_layer.update()
   mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
   bpy.data.objects.remove(obj,do_unlink=True);bpy.data.curves.remove(curve)
   return mesh
  def mount(name,mesh,side,x,y,z):
   mat=Matrix.Translation(xyz(side*x,y,side*z))@Matrix.Rotation(pi/2,4,'X')@Matrix.Rotation(0 if side>0 else pi,4,'Y')
   temp=mesh.copy();temp.transform(mat);be(name,0).from_mesh(temp);bpy.data.meshes.remove(temp)
  latin=glyphs('HANGZHOU EAST',.118,0,.011,0)
  for side in [-1,1]:
   box('signplate',side*-.7,0,side*.093,2.6,1.0,.03)
   for t in [-1,1]:
    box('signcan',side*-.7,t*.497,side*.101,2.62,.016,.05,.003)
    box('signcan',side*(-.7+t*1.303),0,side*.101,.016,1.0,.05,.003)
    # Raceways with their cover screws.
    box('signcan',side*-.7,.105+t*.125,side*.121,2.34,.05,.028,.004)
    for k in range(9):pipe('ink',(side*(-.7+(k-4)*.28),.105+t*.125,side*.135),(side*(-.7+(k-4)*.28),.105+t*.125,side*.138),.007,6)
    for k in range(5):pipe('alloy',(side*(-.7+(k-2)*.6),t*.452,side*.108),(side*(-.7+(k-2)*.6),t*.452,side*.116),.012,6)
   mount('signface',latin,side,-.7,-.4,.112)
   # Supply box with one gland and lead per letter.
   box('signcan',side*-1.86,-.3,side*.125,.15,.17,.05,.006)
   for k in range(4):pipe('gasket',(side*-1.785,-.25-.028*k,side*(.119+.004*k)),(side*(-1.612+k*.614),-.25-.028*k,side*(.119+.004*k)),.0062,8);pipe('gasket',(side*(-1.612+k*.614),-.25-.028*k,side*(.119+.004*k)),(side*(-1.612+k*.614),-.05,side*.14),.0062,8)
  for i,ch in enumerate('杭州东站'):
   can=glyphs(ch,.6,0,.034,.004);inner=glyphs(ch,.6,.0085,.003,.0015)
   cy=sum(f(v.co.y for v in can.vertices) for f in (min,max))*.5
   cx=sum(f(v.co.x for v in can.vertices) for f in (min,max))*.5
   for side in [-1,1]:
    x=-1.612+i*.614-cx;y=.105-cy
    mount('signcan',can,side,x,y,.176);mount('signface',inner,side,x,y,.2135)
   for m in (can,inner):bpy.data.meshes.remove(m)
  bpy.data.meshes.remove(latin)
  bpy.data.fonts.remove(font)
  for a in [-1,1]:
   for t in [-1,1]:
    pipe('alloy',(a*2.412,-.36,t*.138),(a*2.412,.36,t*.138),.028,12)
    for h in [-.36,.36]:pipe('shade',(a*2.292,h,t*.138),(a*2.412,h,t*.138),.043,12)
    for i in range(16):box('ink',(i-7.5)*.242,a*.61,t*.165,.173,.035,.009)
 if orbital and kit=='Dock':
  for a in [-1,1]:
   for t in [-1,1]:
    x=a*1.25;z=t*.745
    for i in range(12):
     u=x+.195*cos(i*pi/6);v=z+.195*sin(i*pi/6)
     pipe('alloy',(u,.467,v),(u,.509,v),.019,6)
    for i in range(4):box('shade',a*(.191+.203*i),.299,z,.161,.045,.26,.008)
 finish()
# Photo-based study. No surveyed association with the South 3 opening.
# Keep it editable in the .blend, separate from the installed GLB kit.
orbital=False
start('ExitEscalator_study')
for i in range(30):
 z=.34*i
 y=-.17*max(0,i-2)
 box('shade',0,y-.101,z,1.054,.201,.339,.006)
 for j in range(64):
  x=(j-31.5)*.0157
  box('alloy',x,y+.004,z,.009,.011,.329)
 box('amber',0,y+.008,z+.143,1.019,.009,.027)
 for sign in [-1,1]:box('amber',sign*.509,y+.009,z,.016,.01,.321)
box('alloy',0,-.02,-.698,1.272,.04,1.052,.01)
for i in range(62):
 x=(i-30.5)*.016
 box('amber',x,.003,-.182,.008,.008,.071)
for sign in [-1,1]:
 x=.613*sign
 a=math.atan(.5)
 box('alloy',x,-1.984,5.497,.158,1.122,10.768,.035,-a)
 box('alloy',x,.423,.059,.16,1.038,1.312,.053)
 box('ink',x,.987,.018,.112,.079,1.478,.021)
 box('gasket',x,-1.408,5.49,.112,.093,10.774,.026,-a)
 for i in range(24):
  def arc(j):return (x,.549+.438*cos(j*pi/24),-.662-.438*sin(j*pi/24))
  pipe('gasket',arc(i),arc(i+1),.054,14)
 pipe('alloy',(x-.081,.558,-.65),(x+.081,.558,-.65),.409,48)
 box('amber',x-sign*.083,.634,.212,.014,.256,.312,.006)
 for i in range(4):box('ink',x-sign*.092,.55+i*.048,.207,.004,.012,.229)
 for i in range(11):
  z=i*.931
  y=-.5*max(0,z-.68)
  box('alloy',x+.208*sign,y+.406,z,.038,.979,.039,.007)
  pipe('alloy',(x+.208*sign,y+.881,z),(x+.208*sign,y+.935,z),.036,16)
finish()
# Legacy modules are kept in this editable kit and exported separately.
exec(compile((base/'scripts'/'legacy.py').read_text(encoding='utf-8'),'legacy.py','exec'))
exec(compile((base/'scripts'/'orbital.py').read_text(encoding='utf-8'),'orbital.py','exec'))
for i,o in enumerate([o for o in scene.objects if not o.parent]):
 o.location=(i%4*6,i//4*24,0)
scene['geometry_note']='Modular construction kit. Y negative = track direction. Study pieces are not surveyed placements.'
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active
   v.region_3d.view_location=(8.6,35,1)
   v.region_3d.view_distance=54
   v.shading.color_type='MATERIAL'
   v.shading.show_cavity=True
   v.shading.cavity_type='WORLD'
   v.overlay.show_extras=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Hangzhou.blend'),compress=True)
for o in scene.objects:
 if not o.parent:o.location=(0,0,0)
# Export only the assemblies visible in each period. Keep every study piece in the editable kit.
common={'Pillar','CableRace','Seat','Trunk','Gate'}
groups={
 'hangzhou':{'PierWide','PierEdge','PierRake','PierPost','DayMast','ConcourseFlight','Coach','PlugDoor','CoachRow','Nose','CabEnd'},
 'orbital':common|{o.name for o in scene.objects if not o.parent and o.name.startswith('HZ_') and o.name not in {'HZ_Railcar','HZ_CabEnd'}},
 'legacy':{o.name for o in scene.objects if not o.parent and o.name.startswith('Old_')},
 'summer':common|{'GateMotor','DisplayArmor','Dock','Lift','Terminal','Cargo'},
}
for file,names in groups.items():
 assert not (names-set(o.name for o in scene.objects)),names-set(o.name for o in scene.objects)
 for o in scene.objects:o.select_set((o.parent or o).name in names)
 bpy.ops.export_scene.gltf(use_selection=True,filepath=str(base/'public'/(file+'.glb')),export_format='GLB',export_apply=True,export_yup=True,export_cameras=False,export_lights=False)
