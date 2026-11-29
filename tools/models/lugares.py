# The places people recognize, each built on its real footprint from the map (tools/models/landmarks.json, made by
# tools/models/landmarks.js). Without photos (the user's answer 2 b, 2026-11-29), the shapes are typical of each
# kind of building, on the right spot and at the right size: the details are approximate.
#   blender -b -P tools/models/lugares.py   -> models/catedral.glb, municipalidad.glb, estacion.glb, plaza.glb
# Map meters: x east, y south; in Blender (x, -y, z), so that the game gets them the right way (see common.py).
import sys, os, json, math
sys.path.insert(0, os.path.dirname(__file__))
from common import *

LM = json.load(open(os.path.join(os.path.dirname(__file__), 'landmarks.json'), encoding='utf8'))
B = lambda p: (p[0], -p[1])   # map (x, y south) -> Blender (x, y north)


def palette():
    return {k: material(k, hexrgb(v)) for k, v in {
        'crema': '#d9cfb8', 'crema2': '#c9bea4', 'teja': '#7a4a3a', 'pizarra': '#4a4c52', 'oscuro': '#2a2622',
        'vidrio': '#2a3540', 'madera': '#5e432a', 'piedra': '#a8a194', 'blanco': '#e8e4da', 'metal': '#6b6f75',
        'celeste': '#74acdf', 'hormigon': '#9c988e', 'rojo': '#8a3a2a', 'verde': '#3e5a34', 'azul': '#2c4a7a',
        'amarillo': '#c9a24a', 'negro': '#1e1c1a', 'bronce': '#6e5a3a'}.items()}


class Static:
    """Boxes and shapes into one mesh, by material (no skeleton): a building."""

    def __init__(self, name):
        self.bm = bmesh.new(); self.name = name; self.mats = []

    def _m(self, verts, m):
        if m not in self.mats: self.mats.append(m)
        mi = self.mats.index(m)
        for v in verts:
            for f in v.link_faces: f.material_index = mi

    def box(self, c, size, m, rz=0.0):
        v = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=v)
        bmesh.ops.rotate(self.bm, cent=Vector((0, 0, 0)), matrix=Euler((0, 0, rz)).to_matrix(), verts=v)
        bmesh.ops.translate(self.bm, vec=Vector(c), verts=v)
        self._m(v, m)

    def cyl(self, c, r, h, m, sides=12, r2=None, rot=(0, 0, 0)):
        v = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=h)['verts']
        bmesh.ops.rotate(self.bm, cent=Vector((0, 0, 0)), matrix=Euler(rot).to_matrix(), verts=v)
        bmesh.ops.translate(self.bm, vec=Vector(c), verts=v)
        self._m(v, m)

    def prism(self, pts, z0, z1, m):
        """A footprint (Blender x, y) extruded from z0 to z1."""
        vb = [self.bm.verts.new((p[0], p[1], z0)) for p in pts]
        f = self.bm.faces.new(vb)
        r = bmesh.ops.extrude_face_region(self.bm, geom=[f])
        top = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(self.bm, vec=Vector((0, 0, z1 - z0)), verts=top)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:] if hasattr(self.bm.faces, '__getitem__') else list(self.bm.faces))
        self._m(vb + top, m)

    def tri_prism(self, a, b, c, d, height, m):
        """A gabled roof over the rectangle a-b-c-d (a-b and d-c are the eaves), ridge `height` above."""
        mid1 = ((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, a[2] + height)
        mid2 = ((b[0] + c[0]) / 2, (b[1] + c[1]) / 2, b[2] + height)
        V = [self.bm.verts.new(p) for p in (a, b, c, d, mid1, mid2)]
        for face in ((V[0], V[1], V[5], V[4]), (V[3], V[4], V[5], V[2]), (V[0], V[4], V[3]), (V[1], V[2], V[5])):
            self.bm.faces.new(face)
        self._m(V, m)

    def text(self, body, c, size, m, rz=0.0, depth=0.05):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = body; cu.size = size; cu.extrude = depth; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        cu.resolution_u = 2  # few points per curve: the letters stay light
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        ob.rotation_euler = (math.radians(90), 0, rz); ob.location = c
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        me.transform(ob.matrix_world)
        n0 = len(self.bm.verts)
        self.bm.from_mesh(me)
        self.bm.verts.ensure_lookup_table()
        self._m(self.bm.verts[n0:], m)
        bpy.data.objects.remove(ob)

    def build(self):
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me)
        ob = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(ob)
        for m in self.mats: me.materials.append(m)
        for p in me.polygons: p.use_smooth = False
        return ob


def obb(pts):
    """Oriented box of a footprint: center, unit axis along the length, half length, half width."""
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    best = None
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        ang = math.atan2(b[1] - a[1], b[0] - a[0]); ux, uy = math.cos(ang), math.sin(ang)
        us = [(p[0] - cx) * ux + (p[1] - cy) * uy for p in pts]; vs = [-(p[0] - cx) * uy + (p[1] - cy) * ux for p in pts]
        area = (max(us) - min(us)) * (max(vs) - min(vs))
        if not best or area < best[0]:
            mu, mv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
            best = (area, (cx + mu * ux - mv * uy, cy + mu * uy + mv * ux), (ux, uy), (max(us) - min(us)) / 2, (max(vs) - min(vs)) / 2)
    return best[1:]


def export_static(name, ob):
    for o in list(bpy.context.scene.objects):
        o.select_set(o == ob)
    path = os.path.join(OUT, name + '.glb')
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('Exportado: ' + path)


def look(ob, name, dist=70, height=30, angle=200):
    sc = bpy.context.scene
    out_dir = os.path.join(ROOT, 'tools', 'models', 'previews'); os.makedirs(out_dir, exist_ok=True)
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 640, 420
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
    a = math.radians(angle)
    cam.location = (math.sin(a) * dist, -math.cos(a) * dist, height)
    d = Vector((0, 0, 8)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    p = os.path.join(out_dir, name + '.png'); sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


# ---------------- The Catedral ----------------
def catedral():
    clear(); P = palette(); S = Static('catedral'); L = LM['catedral']
    fp = [B(p) for p in L['footprint']]
    (cx, cy), (ux, uy), hl, hw = obb(fp)
    to = B(L['toPlaza'])
    # The front: the short end that looks at the plaza.
    front = 1 if (to[0] - cx) * ux + (to[1] - cy) * uy > 0 else -1
    fx, fy = ux * front, uy * front              # out of the front
    vx, vy = -uy, ux                              # across
    H = 11.0
    S.prism(fp, 0, H, P['crema'])                 # the walls on the real footprint
    S.prism(fp, H, H + 0.6, P['crema2'])          # a cornice
    # The gabled roof along the nave, a little inside the footprint.
    e = 0.85
    pa = lambda s, t, z: (cx + ux * s * hl * e + vx * t * hw * e, cy + uy * s * hl * e + vy * t * hw * e, z)
    S.tri_prism(pa(-1, -1, H + 0.6), pa(1, -1, H + 0.6), pa(1, 1, H + 0.6), pa(-1, 1, H + 0.6), min(9, hw * 0.55), P['teja'])
    # The bell tower at the front, in the middle.
    tw = 6.5; tx, ty = cx + fx * (hl - tw / 2), cy + fy * (hl - tw / 2); rz = math.atan2(uy, ux)
    S.box((tx, ty, 14), (tw, tw, 28), P['crema'], rz)
    S.box((tx, ty, 28.4), (tw + 0.6, tw + 0.6, 0.8), P['crema2'], rz)
    for k in range(4):                            # the belfry's openings
        ang = rz + k * math.pi / 2
        ox, oy = math.cos(ang) * (tw / 2 + 0.02), math.sin(ang) * (tw / 2 + 0.02)
        S.box((tx + ox, ty + oy, 24.5), (0.1, 2.2, 3.4), P['oscuro'], ang)
    S.cyl((tx, ty, 28.8 + 4.5), tw * 0.68, 9, P['pizarra'], sides=4, r2=0.05, rot=(0, 0, rz + math.pi / 4))
    S.box((tx, ty, 39.4), (0.25, 0.25, 3.0), P['metal'], rz)              # the cross
    S.box((tx, ty, 40.2), (1.4, 0.25, 0.25), P['metal'], rz + math.pi / 2)
    # The facade: a big door with steps, a rose window over it (on the face of the tower).
    fxx, fyy = cx + fx * (hl + 0.03), cy + fy * (hl + 0.03)
    S.box((fxx, fyy, 2.4), (0.12, 3.0, 4.8), P['madera'], rz)
    S.box((fxx + fx * 1.2, fyy + fy * 1.2, 0.2), (2.4, 7, 0.4), P['piedra'], rz)
    S.cyl((fxx + fx * 0.05, fyy + fy * 0.05, 8.2), 1.6, 0.15, P['vidrio'], sides=16, rot=(math.pi / 2, 0, math.atan2(fy, fx) + math.pi / 2))
    # Tall windows along both sides of the nave.
    for side in (-1, 1):
        for k in range(-3, 4):
            s = k / 4.0
            wx, wy = cx + ux * s * hl * 0.8 + vx * side * (hw + 0.03), cy + uy * s * hl * 0.8 + vy * side * (hw + 0.03)
            S.box((wx, wy, 5.5), (1.4, 0.12, 4.2), P['vidrio'], rz)
    ob = S.build(); export_static('catedral', ob); look(ob, 'catedral')


# ---------------- The Municipalidad ----------------
def municipalidad():
    clear(); P = palette(); S = Static('municipalidad'); L = LM['municipalidad']
    fp = [B(p) for p in L['footprint']]
    floors = max(3, L['floors'] or 4); H = floors * 3.4
    S.prism(fp, 0, H, P['hormigon'])
    S.prism(fp, H, H + 1.0, P['crema2'])                                      # parapet
    cx = sum(p[0] for p in fp) / len(fp); cy = sum(p[1] for p in fp) / len(fp)
    # Window bands on every floor, on every side, a hair outside.
    n = len(fp); sgn = 1 if sum(fp[i][0] * fp[(i + 1) % n][1] - fp[(i + 1) % n][0] * fp[i][1] for i in range(n)) > 0 else -1
    to = B(L['toPlaza']); best, bd = 0, -1e9
    for i in range(n):
        a, b = fp[i], fp[(i + 1) % n]; ex, ey = b[0] - a[0], b[1] - a[1]; ln = math.hypot(ex, ey)
        if ln < 4: continue
        ox, oy = ey / ln * sgn, -ex / ln * sgn      # out
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        score = (to[0] - mx) * ox + (to[1] - my) * oy + ln * 0.3
        if score > bd: bd, best = score, i
        for f in range(floors):
            S.box((mx + ox * 0.06, my + oy * 0.06, f * 3.4 + 1.9), (ln * 0.94, 0.1, 1.4), P['vidrio'], math.atan2(ey, ex))
    # The entrance on the side toward the plaza: a canopy, the name and the flag.
    a, b = fp[best], fp[(best + 1) % n]; ex, ey = b[0] - a[0], b[1] - a[1]; ln = math.hypot(ex, ey)
    ox, oy = ey / ln * sgn, -ex / ln * sgn; mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; rz = math.atan2(ey, ex)
    S.box((mx + ox * 2.2, my + oy * 2.2, 3.6), (8, 4.4, 0.3), P['crema2'], rz)
    S.box((mx + ox * 0.1, my + oy * 0.1, 1.5), (5, 0.3, 3.0), P['vidrio'], rz)
    S.text('MUNICIPALIDAD DE SAN MIGUEL', (mx + ox * 0.25, my + oy * 0.25, H - 1.2), 1.1, P['blanco'], rz)
    fx, fy = mx + ox * 6 + ex / ln * 7, my + oy * 6 + ey / ln * 7
    S.cyl((fx, fy, 6), 0.08, 12, P['metal'])
    for k, col in enumerate(('celeste', 'blanco', 'celeste')):
        S.box((fx + ex / ln * 1.1, fy + ey / ln * 1.1, 11.4 - k * 0.45), (2.0, 0.05, 0.45), P[col], rz)
    S.cyl((fx + ex / ln * 1.1 + ox * 0.03, fy + ey / ln * 1.1 + oy * 0.03, 10.95), 0.12, 0.06, P['amarillo'], sides=10, rot=(math.pi / 2, 0, rz))
    ob = S.build(); export_static('municipalidad', ob); look(ob, 'municipalidad', dist=110, height=45)


# ---------------- The station ----------------
def estacion():
    clear(); P = palette(); S = Static('estacion'); L = LM['estacion']
    ang = -L['angle']                  # the track's direction, in Blender (y flipped)
    ux, uy = math.cos(ang), math.sin(ang); vx, vy = -uy, ux
    rz = ang
    plats = [[B(p) for p in pl] for pl in L['platforms']]
    def strip(line, w):
        # A line (an open platform in OpenStreetMap) into a polygon `w` meters wide.
        left, right = [], []
        for i, p in enumerate(line):
            a = line[max(0, i - 1)]; b = line[min(len(line) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy) or 1
            nx, ny = -dy / l * w / 2, dx / l * w / 2
            left.append((p[0] + nx, p[1] + ny)); right.append((p[0] - nx, p[1] - ny))
        return left + right[::-1]
    for pl in plats:
        closed = len(pl) >= 4 and abs(pl[0][0] - pl[-1][0]) < 0.01 and abs(pl[0][1] - pl[-1][1]) < 0.01
        pl = pl[:-1] if closed else strip(pl, 4.0)
        if len(pl) >= 3:
            S.prism(pl, 0, 1.0, P['hormigon'])
            S.prism(pl, 1.0, 1.05, P['piedra'])
            # A roof over the middle of the platform, on posts.
            (ccx, ccy), (au, av), hl, hw = obb(pl)
            r = math.atan2(av, au); L2 = min(hl, 45)
            S.box((ccx, ccy, 4.6), (2 * L2, max(2.5, 2 * hw - 0.6), 0.25), P['metal'], r)
            for k in range(-int(L2 // 8), int(L2 // 8) + 1):
                S.cyl((ccx + au * k * 8, ccy + av * k * 8, 2.8), 0.12, 3.6, P['metal'], sides=6)
            # The name, on two boards.
            for k in (-1, 1):
                bx, by = ccx + au * k * L2 * 0.6, ccy + av * k * L2 * 0.6
                S.cyl((bx, by, 2.2), 0.06, 2.4, P['metal'], sides=6)
                S.box((bx, by, 3.3), (3.4, 0.12, 0.8), P['azul'], r)
                S.text('SAN MIGUEL', (bx - av * 0.08, by + au * 0.08, 3.3), 0.42, P['blanco'], r)
                S.text('SAN MIGUEL', (bx + av * 0.08, by - au * 0.08, 3.3), 0.42, P['blanco'], r + math.pi)
    # A train on the track, through the station: a locomotive and four coaches.
    x0 = -55
    for k in range(5):
        length = 18 if k == 0 else 20; c = x0 + k * 21 + length / 2
        col = P['azul'] if k == 0 else P['metal']
        S.box((ux * c, uy * c, 2.3), (length, 3.0, 3.4), col, rz)
        S.box((ux * c, uy * c, 4.15), (length - 0.6, 2.6, 0.3), P['pizarra'], rz)
        for side in (-1, 1):
            for w in range(-3, 4):
                wx, wy = ux * (c + w * 2.4) + vx * side * 1.52, uy * (c + w * 2.4) + vy * side * 1.52
                S.box((wx, wy, 2.8), (1.4, 0.06, 0.9), P['vidrio'], rz)
        S.box((ux * c, uy * c, 0.5), (length - 2, 2.2, 0.6), P['negro'], rz)
    S.box((ux * (x0 - 0.2), uy * (x0 - 0.2), 2.6), (0.1, 2.4, 1.2), P['vidrio'], rz)   # the locomotive's windshield
    S.box((ux * (x0 + 1), uy * (x0 + 1), 1.4), (0.2, 2.6, 0.5), P['amarillo'], rz)
    ob = S.build(); export_static('estacion', ob); look(ob, 'estacion', dist=120, height=50, angle=150)


# ---------------- The plaza ----------------
def plaza():
    clear(); P = palette(); S = Static('plaza'); L = LM['plaza']
    out = [B(p) for p in L['outline']]
    # A monument in the middle: steps, a pedestal and a figure on top (generic: there are no photos).
    S.cyl((0, 0, 0.25), 4.5, 0.5, P['piedra'], sides=8)
    S.cyl((0, 0, 0.75), 3.2, 0.5, P['piedra'], sides=8)
    S.box((0, 0, 2.6), (1.8, 1.8, 3.2), P['crema2'])
    S.box((0, 0, 4.3), (2.2, 2.2, 0.3), P['piedra'])
    S.cyl((0, 0, 5.1), 0.35, 1.4, P['bronce'], sides=8)
    S.cyl((0, 0, 6.05), 0.22, 0.5, P['bronce'], sides=8)
    # Benches and lamps in rings around it.
    for k in range(12):
        a = k * math.pi / 6; r = 12
        S.box((math.cos(a) * r, math.sin(a) * r, 0.45), (1.8, 0.5, 0.1), P['madera'], a + math.pi / 2)
        S.box((math.cos(a) * (r + 0.3), math.sin(a) * (r + 0.3), 0.75), (1.8, 0.08, 0.5), P['madera'], a + math.pi / 2)
        for s in (-0.7, 0.7):
            S.box((math.cos(a) * r - math.sin(a) * s, math.sin(a) * r + math.cos(a) * s, 0.22), (0.08, 0.45, 0.45), P['negro'], a)
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8; r = 20
        S.cyl((math.cos(a) * r, math.sin(a) * r, 2.0), 0.08, 4.0, P['negro'], sides=6)
        S.cyl((math.cos(a) * r, math.sin(a) * r, 4.15), 0.28, 0.4, P['blanco'], sides=8)
    ob = S.build(); export_static('plaza', ob); look(ob, 'plaza', dist=45, height=25)


# The Catedral, the plaza and the station are remade from photos in tools/models/centro.py; this file keeps the
# Municipalidad and the shared helpers (centro.py imports them).
if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['municipalidad']
    for w in which:
        globals()[w]()
