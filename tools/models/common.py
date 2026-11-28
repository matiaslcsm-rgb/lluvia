# Shared helpers for the game's models, made by script in Blender (the user, 2026-11-28: "descargá Blender y creá
# los modelos vos"). Run with Blender in the background, for example:
#   D:/MattBox/Herramientas/blender/blender-4.5.17-windows-x64/blender.exe -b -P tools/models/zombi.py
# Conventions (the house style, see docs/MODELOS.md):
#   - low poly, flat colors (no textures), meters, about 1.75 m tall, feet at 0, facing -Y in Blender (+Z in the game);
#   - one mesh per figure, rigidly skinned: every part follows one bone;
#   - bones: hips, spine, head, arm_upper.L/R, arm_lower.L/R, leg_upper.L/R, leg_lower.L/R;
#   - actions (looping clips): quieto, caminar, golpe; exported all together to models/<name>.glb;
#   - previews: a few frames rendered with Workbench to a PNG sheet for review.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'models')


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 24
    return sc


def material(name, rgb):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1)
    bsdf.inputs['Roughness'].default_value = 0.9
    m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1)  # for the Workbench previews
    return m


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Body:
    """Collects boxes, tapered cylinders and balls into one mesh. Every vertex is tagged (a bmesh int layer) with the
    bone it follows, and every face gets its material, as each part is made."""

    def __init__(self, name):
        self.bm = bmesh.new()
        self.name = name
        self.mats = []        # materials, in order
        self.bones = []       # bone names, in order
        self.layer = self.bm.verts.layers.int.new('bone')

    def _tag(self, verts, bone, m):
        if m not in self.mats:
            self.mats.append(m)
        if bone not in self.bones:
            self.bones.append(bone)
        mi, bi = self.mats.index(m), self.bones.index(bone)
        for v in verts:
            v[self.layer] = bi
            for f in v.link_faces:
                f.material_index = mi

    def box(self, center, size, bone, m, rot=(0, 0, 0)):
        verts = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=verts)
        bmesh.ops.rotate(self.bm, cent=Vector((0, 0, 0)), matrix=Euler(rot).to_matrix(), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector(center), verts=verts)
        self._tag(verts, bone, m)

    def limb(self, top, bottom, r_top, r_bottom, bone, m, sides=6):
        """A tapered cylinder from `top` to `bottom`."""
        a, b = Vector(top), Vector(bottom)
        verts = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=sides, radius1=r_bottom, radius2=r_top, depth=(a - b).length)['verts']
        q = Vector((0, 0, 1)).rotation_difference((a - b).normalized())
        bmesh.ops.rotate(self.bm, cent=Vector((0, 0, 0)), matrix=q.to_matrix(), verts=verts)
        bmesh.ops.translate(self.bm, vec=(a + b) / 2, verts=verts)
        self._tag(verts, bone, m)

    def ball(self, center, radius, bone, m, squash=(1, 1, 1)):
        verts = bmesh.ops.create_icosphere(self.bm, subdivisions=1, radius=radius)['verts']
        bmesh.ops.scale(self.bm, vec=Vector(squash), verts=verts)
        bmesh.ops.translate(self.bm, vec=Vector(center), verts=verts)
        self._tag(verts, bone, m)

    def build(self):
        bi = [v[self.layer] for v in self.bm.verts]  # in vertex order, as the mesh will have them
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for m in self.mats:
            me.materials.append(m)
        groups = [ob.vertex_groups.new(name=b) for b in self.bones]
        for i, b in enumerate(bi):
            groups[b].add([i], 1.0, 'REPLACE')
        if 'bone' in me.attributes:
            me.attributes.remove(me.attributes['bone'])
        for p in me.polygons:
            p.use_smooth = False
        return ob


# The skeleton: (bone, head, tail, parent).
def humanoid_bones(h=1.75):
    s = h / 1.75
    P = lambda x, y, z: (x * s, y * s, z * s)
    return [
        ('hips', P(0, 0, 0.95), P(0, 0, 1.05), None),
        ('spine', P(0, 0, 1.05), P(0, 0, 1.45), 'hips'),
        ('head', P(0, 0, 1.47), P(0, 0, 1.75), 'spine'),
        ('arm_upper.L', P(0.21, 0, 1.42), P(0.24, 0, 1.13), 'spine'),
        ('arm_lower.L', P(0.24, 0, 1.13), P(0.26, 0, 0.85), 'arm_upper.L'),
        ('arm_upper.R', P(-0.21, 0, 1.42), P(-0.24, 0, 1.13), 'spine'),
        ('arm_lower.R', P(-0.24, 0, 1.13), P(-0.26, 0, 0.85), 'arm_upper.R'),
        ('leg_upper.L', P(0.1, 0, 0.95), P(0.1, 0, 0.5), 'hips'),
        ('leg_lower.L', P(0.1, 0, 0.5), P(0.1, 0, 0.06), 'leg_upper.L'),
        ('leg_upper.R', P(-0.1, 0, 0.95), P(-0.1, 0, 0.5), 'hips'),
        ('leg_lower.R', P(-0.1, 0, 0.5), P(-0.1, 0, 0.06), 'leg_upper.R'),
    ]


def armature(name, bones, mesh):
    arm = bpy.data.armatures.new(name + '_rig')
    rig = bpy.data.objects.new(name + '_rig', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for (bn, head, tail, parent) in bones:
        b = arm.edit_bones.new(bn)
        b.head, b.tail = Vector(head), Vector(tail)
        if parent:
            b.parent = eb[parent]
            b.use_connect = False
        eb[bn] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.parent = rig
    mod = mesh.modifiers.new('rig', 'ARMATURE')
    mod.object = rig
    return rig


def action(rig, name, frames, keys):
    """keys: {frame: {bone: (rx, ry, rz) in degrees, or ('loc', (x, y, z)) for hips}}; looping: last = first.
    Rotations and moves are in the body's axes, whatever way each bone points: X+ tips a part backward (the front
    is -Y), so a forward lean of the spine is +X, an arm or a leg forward is -X, a knee bends with +X."""
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for f in sorted(keys):
        for bn, val in keys[f].items():
            pb = rig.pose.bones[bn]
            M = rig.data.bones[bn].matrix_local.to_quaternion()
            if isinstance(val, tuple) and len(val) == 2 and val[0] == 'loc':
                pb.location = M.inverted() @ Vector(val[1])
                pb.keyframe_insert('location', frame=f)
            else:
                R = Euler(tuple(math.radians(v) for v in val)).to_quaternion()
                pb.rotation_quaternion = M.inverted() @ R @ M
                pb.keyframe_insert('rotation_quaternion', frame=f)
    act.use_fake_user = True
    # A track per action, so the exporter keeps them all.
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 1, act)
    rig.animation_data.action = None
    return act


def export(name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
                              export_apply=False, export_yup=True)
    print('Exportado: ' + path)
    return path


def preview(rig, name, act=None, frames=(1,), out_dir=None, angle=35):
    """Renders frames with Workbench (flat colors) from a 3/4 front view; returns the PNG paths."""
    sc = bpy.context.scene
    out_dir = out_dir or os.path.join(ROOT, 'tools', 'models', 'previews')
    os.makedirs(out_dir, exist_ok=True)
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 360, 480
    sc.world = bpy.data.worlds.new('w') if not sc.world else sc.world
    cam = bpy.data.objects.get('cam')
    if not cam:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        sc.collection.objects.link(cam)
    a = math.radians(angle)
    cam.location = (math.sin(a) * 4.2, -math.cos(a) * 4.2, 1.3)
    cam.rotation_euler = Euler((math.radians(86), 0, a))
    cam.data.lens = 50
    sc.camera = cam
    if act:
        rig.animation_data.action = act
    paths = []
    for f in frames:
        sc.frame_set(f)
        p = os.path.join(out_dir, '%s_%s_%03d.png' % (name, act.name if act else 'pose', f))
        sc.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    if act:
        rig.animation_data.action = None
    return paths
