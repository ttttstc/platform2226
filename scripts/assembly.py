"""Assemble an editable 2026 or 2126 station scene. Run after node scripts/assembly.mjs."""
from pathlib import Path
import bpy,math,sys
legacy="--legacy" in sys.argv
orbital="--orbital" in sys.argv
from mathutils import Vector
base=Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(base/('.cache/assembly2006.glb' if legacy else '.cache/assembly2126.glb' if orbital else '.cache/assembly.glb')))
scene=bpy.context.scene
scene.name='杭州旧站 · 2006 · 普快' if legacy else '杭州东站 · 2126 · 轨道基地' if orbital else '杭州东站 · 2026 · 南3'
scene.unit_settings.system='METRIC'
scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.cycles.use_denoising=True
scene.render.resolution_x,scene.render.resolution_y=1600,900
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=.05
for o in scene.objects:
 if o.type=='EMPTY':o.empty_display_size=.08
for mat in bpy.data.materials:
 if not mat.name.startswith('HZFinish_'):continue
 skin=mat.name.split('_')[1].split('.')[0]
 img=base/'.cache/skins'/(skin+'-rough.png')
 if not img.is_file():continue
 node=mat.node_tree.nodes.new('ShaderNodeTexImage')
 node.image=bpy.data.images.load(str(img))
 node.image.colorspace_settings.name='Non-Color'
 node.location=(-570,-525)
 bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 mat.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Roughness'])
if not (orbital or legacy):
 # Rebuild the tactile field as vertex instances rather than 18,000 separate objects.
 pts=[(s*3.18+a*.054,53.85-j*.30+b*.054,.0097) for s in [-1,1] for j in range(360) for a in range(-2,3) for b in range(-2,3)]
 me=bpy.data.meshes.new('Tactile points')
 me.from_pydata(pts,[],[])
 inst=bpy.data.objects.new('盲道 · 18,000 个触点',me)
 scene.collection.objects.link(inst)
 inst.instance_type='VERTS'
 inst.show_instancer_for_render=False
 inst.show_instancer_for_viewport=False
 bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.013,radius2=.0105,depth=.0055)
 stud=bpy.context.object
 stud.parent=inst
 stud.name='单个触点'
 brass=bpy.data.materials.new('黄色防滑面')
 brass.use_nodes=True
 brass.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.87,.49,.061,1)
 stud.data.materials.append(brass)
world=bpy.data.worlds.new('Daylight')
scene.world=world
world.use_nodes=True
bg=world.node_tree.nodes['Background']
bg.inputs['Color'].default_value=(.645,.776,1,1)
bg.inputs['Strength'].default_value=1.55 if orbital else 1.26
def light(kind,name,xyz,target,power,color,size):
 data=bpy.data.lights.new(name,type=kind)
 obj=bpy.data.objects.new(name,data)
 scene.collection.objects.link(obj)
 obj.location=xyz
 obj.rotation_euler=(Vector(target)-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
 data.energy=power
 data.color=color
 if kind=='AREA':
  data.shape='RECTANGLE'
  data.size=size
  data.size_y=3.7
 else:data.angle=math.radians(.88)
light('SUN','日光',(47,81,59),(0,0,0),4.25,(1,.945,.872),0)
for i in range(-6,7):
 z=i*8
 light('AREA','棚下填光 %d'%i,(0,-z,6.23),(0,-z,0),760 if orbital else 620 if z>=8 else 290,(.97,.98,1),6.22)
bpy.ops.object.camera_add(location=(2.28,-28.93,1.563))
camera=scene.camera=bpy.context.object
camera.name='站台视角'
camera.rotation_euler=Vector((-.017,1,-.004)).to_track_quat('-Z','Y').to_euler()
camera.data.lens=19.5
camera.data.clip_start=.038
camera.data.clip_end=510
scene['说明']='实拍约束样段。位置与尺寸按透视估算。南3完整梯组和直梯未核实。列车为静态展示。'
if orbital:
 scene['说明']='2126 年工程设想。静态装配参考，屏幕、喷流、实时调色和部分小件在 Three.js 运行时完成。'
 camera.name='L02 · 轨道基地'
 camera.rotation_euler=Vector((-.017,1,-.137)).to_track_quat('-Z','Y').to_euler()
# The first coach centre is 17.25 metres behind the nose origin.
centre=(19 if orbital else 15.4)-17.25
for sign in [-1,1]:
 c=bpy.data.objects.new('车内 · 过道' if sign>0 else '车内 · 座背',camera.data.copy())
 scene.collection.objects.link(c)
 c.location=(-5.76,-centre-sign*4.1,1.56)
 c.rotation_euler=Vector((0,sign,-.117)).to_track_quat('-Z','Y').to_euler()
 c.data.lens=23
for dz in [-6,-2,2,6]:
 light('AREA','车内漫射 %d'%dz,(-5.99,-centre-dz,2.0),(-5.99,-centre-dz,.05),26 if orbital else 38,(.73,.91,1) if orbital else (1,.94,.82),1.12)
scene['照片许可']='LED panel by Yxh1433 and CRH380B headrest by XiaYZ2023. Adapted under CC BY-SA 4.0. See CREDITS.md.'
bpy.data.texts.new('CREDITS.md').write((base/'CREDITS.md').read_text(encoding='utf-8-sig'))
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active
   v.region_3d.view_perspective='CAMERA'
   v.shading.color_type='TEXTURE'
   v.shading.show_cavity=True
   v.overlay.show_overlays=False
for image in bpy.data.images:
 if image.type=='IMAGE' and image.size[0]>0 and not image.packed_file:image.pack()
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
print('Assembly',len(scene.objects),len(bpy.data.images),'objects and images')
bpy.ops.wm.save_as_mainfile(filepath=str(base/('Hangzhou-East-2006.blend' if legacy else 'Hangzhou-East-2126.blend' if orbital else 'Hangzhou-East-2026.blend')),compress=True)
