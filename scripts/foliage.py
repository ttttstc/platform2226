"""Bake camphor sprays and ground plants: colour, view normal and coverage.

blender -b --factory-startup -P scripts/foliage.py

Each quarter of the atlas is one metre square. The twig enters at the middle of
the lower edge, where the 3D branch ends (see src/wildTrees.ts).
The lower two carry finer foliage, for cards several metres wide.
leaves.webp holds colour, bled outwards past the outline; leaves-form.webp holds
coverage, normal X and normal Y. undergrowth*.webp hold an ivy leaf, a weed, a
fern frond and a tuft of grass in the same way (see src/leafAtlas.ts).
"""
import bpy, random, sys
from math import *
from mathutils import Vector, Matrix
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SIZE = 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def leaf_mesh(rng, length, width, fold, curl, wave):
    """A pointed oval blade: folded along the midrib, drooping to a drip tip."""
    rows, cols = 12, 6
    v, f, uv = [], [], []
    for j in range(rows+1):
        t = j/rows
        w = width*sin(pi*t**.82)**.86*(1-.18*t) + .0004
        bend = curl*t*t*length
        side = .05*length*sin(t*pi)*wave
        for i in range(cols+1):
            s = i/cols*2-1
            ripple = .035*width*sin(t*17+s*2+wave*9)*abs(s)
            v.append((s*w+side, t*length*(1-.12*abs(curl)*t), abs(s)*w*fold-bend+ripple))
            uv.append((s, t))
    for j in range(rows):
        for i in range(cols):
            a = j*(cols+1)+i
            f.append((a, a+1, a+cols+2, a+cols+1))
    return v, f, uv

def spray(index, rng):
    fine = index < 2; unit = .42 if fine else .62
    verts, faces, tint, coords = [], [], [], []
    wv, wf = [], []
    def twig(points, r0, r1):
        for k in range(len(points)-1):
            a, b = points[k], points[k+1]
            d = (b-a).normalized(); n = d.orthogonal().normalized(); m = d.cross(n)
            ra = r0+(r1-r0)*k/(len(points)-1); rb = r0+(r1-r0)*(k+1)/(len(points)-1)
            o = len(wv)
            for p, r in [(a, ra), (b, rb)]:
                for q in range(6):
                    c = q*pi/3
                    wv.append(p+n*r*cos(c)+m*r*sin(c))
            for q in range(6):
                wf.append((o+q, o+(q+1) % 6, o+6+(q+1) % 6, o+6+q))
    def leaf(p, d, young):
        length = rng.uniform(.058, .098)*(.76 if young > .7 else 1)*unit
        v, f, uv = leaf_mesh(rng, length, length*rng.uniform(.19, .25), rng.uniform(.1, .55), rng.uniform(-.05, .5), rng.uniform(-1, 1))
        # Blades turn their faces to the light, which comes over the viewer's shoulder.
        d = d.normalized()
        face = Vector((rng.gauss(0, .7), rng.uniform(-.1, 1.1), rng.gauss(.85, .5)))
        side = d.cross(face).normalized(); up = side.cross(d).normalized()
        m = Matrix((side, d, up)).transposed()
        o = len(verts)
        base = p+d*.012*unit
        verts.extend(base+m@Vector(q) for q in v)
        faces.extend(tuple(o+i for i in q) for q in f)
        r = rng.random()
        # Mature blades, pale new growth and the odd red one about to drop.
        if young > .7 and r < .75: c = (.15+.06*rng.random(), .215+.06*rng.random(), .046)
        elif r > .993: c = (.2, .105, .04)
        elif r > .965: c = (.2, .185, .05)
        else:
            k = rng.uniform(.62, 1.32); y = rng.uniform(-.02, .02)
            c = ((.078+y)*k, .134*k, (.035-y*.3)*k)
        tint.extend([(*c, 1)]*len(v)); coords.extend(uv)
        twig([p, base], .0011*unit, .0008*unit)
    def grow(p, d, length, rank, r):
        n = (13 if rank else 18)+(6 if fine and rank < 2 else 0)
        path = [p.copy()]
        for k in range(n):
            d = (d+Vector((rng.gauss(0, .11), .05-.05*rank+rng.gauss(0, .06), rng.gauss(0, .13)))).normalized()
            path.append(path[-1]+d*length/n)
        twig(path, r, r*.35)
        for k in range(2 if rank < 2 else 1, n+1):
            t = k/n
            here = path[k]; ahead = (path[k]-path[k-1]).normalized()
            for s in ([-1, 1] if rng.random() < .8 else [rng.choice([-1, 1])]):
                spin = Matrix.Rotation(s*rng.uniform(.5, 1.15), 3, 'Z')@Matrix.Rotation(rng.uniform(-.7, .7), 3, 'Y')
                out = spin@ahead
                if rank < 2 and rng.random() < (.86 if rank == 0 else .42) and t < .93:
                    grow(here, out, length*rng.uniform(.3, .54)*(1.15-t*.55), rank+1, r*.5)
                else:
                    out.y -= rng.uniform(0, .35)
                    leaf(here, out, t if rank else t*.8)
        for s in (-.5, 0, .5): leaf(path[-1], Matrix.Rotation(s+rng.uniform(-.2, .2), 3, 'Z')@d, 1)
    lean = (index-1.5)*.1
    grow(Vector((0, .004, 0)), Vector((lean, 1, 0)), .8, 0, .0065)
    for s in (-1, 1): grow(Vector((.004*s, .05, 0)), Vector((s*rng.uniform(.55, .95), .8, .1)), rng.uniform(.4, .56), 1, .004)
    # Keep everything inside the quarter without touching its neighbours.
    lim = .482
    for p in verts+wv:
        if abs(p.x) > .4: p.x = copysign(.4+(lim-.4)*tanh((abs(p.x)-.4)/(lim-.4)), p.x)
        if p.y > .9: p.y = .9+.082*tanh((p.y-.9)/.082)
        p.y = max(p.y, .003)
    place(index % 2-.5, (index >> 1)-.5, verts, faces, tint, coords, wv, wf)

def place(ox, oy, verts, faces, tint, coords, wv, wf):
    shift = Vector((ox, oy-.5, 0))
    for v in (verts, wv):
        for q in v: q.x = max(-.49, min(.49, q.x)); q.y = max(.002, min(.992, q.y))
    for name, vv, ff in [('leaf', verts, faces), ('wood', wv, wf)]:
        m = bpy.data.meshes.new(name); m.from_pydata([p+shift for p in vv], [], ff)
        if name == 'leaf':
            a = m.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.array(tint, 'f').ravel())
            b = m.attributes.new('blade', 'FLOAT2', 'POINT')
            b.data.foreach_set('vector', np.array(coords, 'f').ravel())
        m.polygons.foreach_set('use_smooth', [True]*len(m.polygons))
        o = bpy.data.objects.new(name, m); scene.collection.objects.link(o)
        m.materials.append(materials[name])

def undergrowth(kind, rng):
    verts, faces, tint, coords, wv, wf = [], [], [], [], [], []
    def rod(a, b, ra, rb):
        d = (b-a).normalized(); n = d.orthogonal().normalized(); m = d.cross(n); o = len(wv)
        for p, r in [(a, ra), (b, rb)]:
            for q in range(6): wv.append(p+n*r*cos(q*pi/3)+m*r*sin(q*pi/3))
        for q in range(6): wf.append((o+q, o+(q+1) % 6, o+6+(q+1) % 6, o+6+q))
    def blade(p, d, face, length, width, c, fold=.3, curl=.2):
        v, f, uv = leaf_mesh(rng, length, width, fold, curl, rng.uniform(-1, 1))
        d = d.normalized(); side = d.cross(face).normalized(); up = side.cross(d).normalized()
        m = Matrix((side, d, up)).transposed(); o = len(verts)
        verts.extend(p+m@Vector(q) for q in v); faces.extend(tuple(o+i for i in q) for q in f)
        tint.extend([(*c, 1)]*len(v)); coords.extend(uv)
    if kind == 0:
        lobes = [(0, .78), (.92, .55), (-.92, .55), (1.95, .37), (-1.95, .37)]
        rings, turns = 44, 240
        for j in range(rings+1):
            for i in range(turns+1):
                a = (i/turns*2-1)*2.82
                r = max(l*(1-min(1, abs(a-c)/.62)**1.25*.62) if abs(a-c) < .62 else l*.38 for c, l in lobes)*(1-.35*max(0, abs(a)-2.1))+.02
                q = j/rings*r
                x, y = q*sin(a), .17+q*cos(a)
                gap = min(q*abs(sin(a-c)) if cos(a-c) > 0 else 1 for c, l in lobes)
                near = min(lobes, key=lambda e: abs(a-e[0]))
                along = q*cos(a-near[0]); off = abs(q*sin(a-near[0]))
                fine = abs(((along-off*.9)*15) % 1-.5)
                vein = max(0, 1-gap/(.013*(1.15-j/rings)))+(.12 if fine < .05 else 0)
                verts.append(Vector((x*.94, y, .11*sin(a*2.6)*q+.05*(1-min(1, gap*18))-.16*q*q)))
                k = (.82+.3*rng.random()*.4+.16*(j/rings))
                tint.append((.092*k+.2*vein, .15*k+.22*vein, .045*k+.1*vein, 1)); coords.append((.5, .15))
        for j in range(rings):
            for i in range(turns):
                a = j*(turns+1)+i; faces.append((a, a+1, a+turns+2, a+turns+1))
        rod(Vector((0, .002, 0)), Vector((0, .18, .03)), .009, .007)
    elif kind == 1:
        # A tall weed. The card is half as wide as it is high, so spread X at the end.
        p = Vector((0, .004, 0)); d = Vector((0, 1, 0)); n = 19
        for k in range(n):
            t = k/n; q = p+d*(.9/n)
            rod(p, q, .008*(1-t*.75), .008*(1-t*.8)); p = q
            d = (d+Vector((rng.gauss(0, .05), .1, rng.gauss(0, .05)))).normalized()
            if t < .06: continue
            for s in (-1, 1):
                length = (.2*sin(pi*min(1, .3+t*.7))**.8+.03)*rng.uniform(.55, 1.2)
                out = Vector((s*rng.uniform(.7, 1.1), rng.uniform(.25, .9)+t*.5, rng.gauss(0, .5)))
                v = rng.uniform(.75, 1.25); y = rng.random()*.03
                c = (.19, .165, .06) if rng.random() < .05 else ((.088+y)*v, .15*v, .036*v)
                blade(p, out, Vector((0, rng.uniform(.1, .7), 1)), length, length*rng.uniform(.15, .22), c, .35, rng.uniform(.1, .7))
        for v in (verts, wv):
            for q in v: q.x = max(-.24, min(.24, q.x))*2
    elif kind == 2:
        p = Vector((0, .004, 0)); d = Vector((.02, 1, 0)); n = 21
        for k in range(n):
            t = k/n; q = p+d*(.96/n); rod(p, q, .006*(1-t*.8), .006*(1-t*.82)); p = q
            if t < .08: continue
            span = .235*min(1, t*3.4+.2)*(1-max(0, t-.3)/.72)**.85+.01
            for s in (-1, 1):
                a = Vector((s, .34+t*.5, rng.gauss(0, .16))).normalized()
                length = span*rng.uniform(.88, 1.08); m = max(5, int(length*62)); b = p.copy()
                v = rng.uniform(.8, 1.2)
                for j in range(m):
                    u = j/m; e = b+a*length/m; e.z -= .0012*j
                    rod(b, e, .0016, .001); b = e
                    for w in (-1, 1):
                        o = (Vector((-a.y, a.x, 0))*w+a*.55).normalized()
                        z = .026*(1-u*.82)*(1-.4*t)+.004
                        blade(b, o, Vector((rng.gauss(0, .25), rng.gauss(.1, .25), 1)), z, z*.23, (.1*v, .165*v, .038*v), .2, .3)
        for v in (verts, wv):
            for q in v: q.x = max(-.24, min(.24, q.x))*2
    else:
        for k in range(150):
            x = rng.gauss(0, .085); h = rng.uniform(.3, .97)*(1-abs(x)*1.4); lean = x*2.1+rng.gauss(0, .17)
            r = rng.uniform(.0035, .0085); dry = rng.random() < .13; v = rng.uniform(.65, 1.25); bend = rng.uniform(.1, 1)
            o = len(verts); n = 14; z = rng.gauss(0, .06)
            for j in range(n+1):
                t = j/n; px = max(-.48, min(.48, x+lean*h*(t*.4+t*t*bend*.6))); py = h*(t-.28*bend*abs(lean)*t**3)
                w = r*(1-t**2.4)+.0004
                for s in (-1, 0, 1):
                    verts.append(Vector((px+s*w, max(.003, py), z+abs(s)*w*.6))); coords.append((.5, .15))
                    g = .42+.58*min(1, t*2.4); c = (.27, .21, .1) if dry else (.13+.05*t, .2+.02*t, .05)
                    tint.append((c[0]*v*g, c[1]*v*g, c[2]*v*g, 1))
            for j in range(n):
                for s in range(2):
                    a = o+j*3+s; faces.append((a, a+1, a+4, a+3))
    place(kind % 2-.5, .5-(kind >> 1), verts, faces, tint, coords, wv, wf)

def shader(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True
    t = m.node_tree; t.nodes.clear(); new = t.nodes.new; link = t.links.new
    out = new('ShaderNodeOutputMaterial'); em = new('ShaderNodeEmission'); link(em.outputs[0], out.inputs[0])
    def math(op, a, b=None, c=None):
        n = new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: link(v, n.inputs[i])
        return n.outputs[0]
    ao = new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = .09
    shade = math('ADD', math('MULTIPLY', math('POWER', ao.outputs['AO'], 1.25), .68), .32)
    if kind == 'leaf':
        a = new('ShaderNodeAttribute'); a.attribute_name = 'tint'
        b = new('ShaderNodeAttribute'); b.attribute_name = 'blade'
        x = new('ShaderNodeSeparateXYZ'); link(b.outputs['Vector'], x.inputs[0])
        s = math('ABSOLUTE', x.outputs[0]); l = x.outputs[1]
        mid = math('SUBTRACT', 1, math('SMOOTH_MIN', math('MULTIPLY', s, 9), 1, .2))
        ribs = math('PINGPONG', math('SUBTRACT', math('MULTIPLY', l, 7), math('MULTIPLY', s, 1.6)), .5)
        rib = math('MULTIPLY', math('GREATER_THAN', .06, ribs), .16)
        noise = new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 90
        mot = math('ADD', math('MULTIPLY', noise.outputs[0], .5), .75)
        g = new('ShaderNodeNewGeometry')
        under = math('ADD', math('MULTIPLY', g.outputs['Backfacing'], .55), 1)
        gain = math('MULTIPLY', math('MULTIPLY', math('MULTIPLY', math('ADD', math('ADD', 1, math('MULTIPLY', mid, .55)), rib), mot), under), shade)
        base = a.outputs['Color']
    else:
        base = None; gain = shade
    mul = new('ShaderNodeVectorMath'); mul.operation = 'SCALE'
    if base: link(base, mul.inputs[0])
    else:
        mul.inputs[0].default_value = (.095, .076, .046); m['bark'] = True; mul.name = 'pigment'
    link(gain, mul.inputs['Scale'])
    colour = mul.outputs[0]
    # View normal turned towards the camera, for the second picture.
    g = new('ShaderNodeNewGeometry'); half = new('ShaderNodeVectorMath'); half.operation = 'MULTIPLY_ADD'
    link(g.outputs['Normal'], half.inputs[0]); half.inputs[1].default_value = (.5, .5, .5); half.inputs[2].default_value = (.5, .5, .5)
    mix = new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.name = 'which'
    mix.inputs[0].default_value = 0
    link(colour, mix.inputs[6]); link(half.outputs[0], mix.inputs[7]); link(mix.outputs[2], em.inputs[0])
    return m

materials = {k: shader(k) for k in ('leaf', 'wood')}

cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = 2
eye = bpy.data.objects.new('cam', cam); eye.location = (0, 0, 5); scene.collection.objects.link(eye); scene.camera = eye
scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = SIZE; scene.render.film_transparent = True
scene.view_settings.view_transform = 'Raw'; scene.render.dither_intensity = 0
scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_mode = 'RGBA'; scene.render.image_settings.color_depth = '32'
tmp = ROOT/'.cache'
def shoot(which):
    for m in materials.values(): m.node_tree.nodes['which'].inputs[0].default_value = which
    scene.render.filepath = str(tmp/f'foliage{which}.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(scene.render.filepath); im.colorspace_settings.name = 'Non-Color'
    px = np.empty(SIZE*SIZE*4, 'f'); im.pixels.foreach_get(px); return px.reshape(SIZE, SIZE, 4)
def bleed(rgb, a):
    """Push colour outwards so that smaller mips never pick up the background."""
    rgb = rgb*1.; w = a[..., None].copy(); out = rgb/np.maximum(w, 1e-4)
    known = a > .4; acc = np.where(known[..., None], out, 0); have = known.astype('f')
    levels = [(acc, have)]
    while levels[-1][0].shape[0] > 4:
        c, h = levels[-1]
        f = lambda q: q[::2, ::2]+q[1::2, ::2]+q[::2, 1::2]+q[1::2, 1::2]
        cc, hh = f(c), f(h); levels.append((cc/np.maximum(hh, 1e-6)[..., None]*(hh > 0)[..., None], (hh > 0).astype('f')))
    fill = levels[-1][0]
    for c, h in reversed(levels[:-1]):
        fill = np.repeat(np.repeat(fill, 2, 0), 2, 1); fill = np.where(h[..., None] > 0, c, fill)
    return fill
def save(name, data, quality):
    im = bpy.data.images.new(name, SIZE, SIZE, alpha=False); im.colorspace_settings.name = 'Non-Color'
    px = np.ones((SIZE, SIZE, 4), 'f'); px[..., :3] = np.clip(data, 0, 1); im.pixels.foreach_set(px.ravel())
    im.file_format = 'WEBP'; im.filepath_raw = str(ROOT/'public/textures'/name); im.save(quality=quality)
def bake(name, grow):
    if grow is undergrowth: materials['wood'].node_tree.nodes['pigment'].inputs[0].default_value = (.11, .135, .046)
    for o in list(scene.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    for i in range(4): grow(i, random.Random(5150+i*13))
    colour, form = shoot(0), shoot(1)
    alpha = colour[..., 3]
    rgb, nrm = bleed(colour[..., :3], alpha), bleed(form[..., :3], alpha)
    srgb = np.where(rgb < .0031308, rgb*12.92, 1.055*np.maximum(rgb, 1e-5)**(1/2.4)-.055)
    save(name+'.webp', srgb, 80)
    save(name+'-form.webp', np.dstack([alpha, nrm[..., 0], nrm[..., 1]]), 76)
    print('coverage', name, float((alpha > .3).mean()))
bake('leaves', spray)
bake('undergrowth', undergrowth)
