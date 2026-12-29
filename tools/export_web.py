"""Blender models -> one small GLB for the browser, plus light versions (…_low) for everything that stands far away.  python tools/export_web.py  (needs bpy)"""
import os, random, sys
import bpy, bmesh
H = os.path.dirname(os.path.abspath(__file__)); random.seed(4)
bpy.ops.wm.open_mainfile(filepath=os.path.join(H, 'uptown_assets.blend'))
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def reduce(o, r):
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
def light(o, keep, grow, wood):
    c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_low'; c.data.name = c.name; bpy.context.scene.collection.objects.link(c)
    leaf = [i for i, m in enumerate(c.data.materials) if m.name.startswith('M_Leaf')]; bm = bmesh.new(); bm.from_mesh(c.data); seen, gone, bark = set(), [], []
    for f in bm.faces:
        if f in seen: continue
        if f.material_index not in leaf: bark.append(f); seen.add(f); continue
        isl, todo = [], [f]; seen.add(f)
        while todo:
            a = todo.pop(); isl.append(a)
            for e in a.edges:
                for b in e.link_faces:
                    if b not in seen and b.material_index in leaf: seen.add(b); todo.append(b)
        vs = {v for a in isl for v in a.verts}
        if random.random() > keep: gone += isl
        else:
            mid = sum((v.co for v in vs), next(iter(vs)).co * 0) / len(vs)
            for v in vs: v.co = mid + (v.co - mid) * grow
    if wood == 0: gone += bark
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    if 0 < wood < 1:
        big = [f for f in bm.faces if f.material_index not in leaf]; big.sort(key=lambda f: -f.calc_area()); bmesh.ops.delete(bm, geom=big[int(len(big) * wood):], context='FACES')
    bm.to_mesh(c.data); bm.free(); return c
O = {o.name[3:]: o for o in bpy.data.objects if o.name.startswith('SM_')}
for o in list(bpy.data.objects):
    if not o.name.startswith('SM_'): bpy.data.objects.remove(o)
for n, r in (('Cow', .22), ('Rock', .35), ('Hay', .5)): reduce(O[n], r)
light(O['TreeA'], .13, 2.6, .10); light(O['TreeB'], .13, 2.6, .10); light(O['Bush'], .09, 3.0, 1); light(O['TreeA'], 0.45, 1.45, .6).name = 'SM_TreeA_mid'; light(O['TreeB'], .45, 1.45, .6).name = 'SM_TreeB_mid'; light(O['Bush'], .35, 1.6, 1).name = 'SM_Bush_mid'
for o in bpy.data.objects: o.location = (0, 0, 0); print('%-18s %6d' % (o.name, tris(o)))
bpy.ops.export_scene.gltf(filepath=sys.argv[1], export_format='GLB', export_yup=False, export_animations=False, export_image_format='NONE', export_apply=True, export_tangents=False)
