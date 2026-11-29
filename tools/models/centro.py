# Downtown San Miguel remade from photos (Wikimedia Commons, tools/fetch/commons.py, credits in
# tools/raw/fotos/creditos.json; the user, 2026-11-29: "algo similar pero correcto"):
#   - the Catedral: the cream facade with its low gable and arched corbel table, the central tower with its clock,
#     the belfry with two arched openings a side, the corner pinnacles and the tall slate spire with light edges, the
#     three arched portals with columns and pointed gablets, the tall arched window over the main one, and the
#     semicircular apse at the back (the interior photos show it);
#   - the plaza: the Sarmiento monument (bronze, hand on the chin, long coat) on its dark granite pedestal with a red
#     band and a bronze plaque, in a low red-edged planter with tall grasses; Canary palms; white lamp posts with
#     globes; benches;
#   - the station: two side platforms with the yellow line, the station building with its red and cream louvered
#     front and long canopy on one side, the flat concrete canopy on piers on the other, the footbridge, the dark
#     "San Miguel" signs on green posts.
# Sizes come from the proportions in the photos (a door is about 3 m wide) on the real footprints of the map.
#   blender -b -P tools/models/centro.py [-- catedral plaza estacion]
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from lugares import *
from mathutils import Matrix


def colors():
    P = palette()
    P.update({k: material(k, hexrgb(v)) for k, v in {
        'fachada': '#e3d4b2', 'moldura': '#efe3c6', 'sombra': '#cdbb94', 'aguja': '#3a3d44', 'arista': '#e8e4da',
        'reloj': '#f1ede2', 'granito': '#3a3a3e', 'franja': '#7a2a24', 'bronce2': '#4f5a4c', 'cantero': '#8a4a3a',
        'tierra': '#4a3426', 'pasto': '#b8a46a', 'palmera': '#7a6a52', 'fronda': '#5a7a3a', 'seca': '#8a7448',
        'baldosa': '#8a5a48', 'farol': '#ece8dc', 'globo': '#f6f2e0', 'rojoest': '#9a2e26', 'listones': '#d9cfb8',
        'cartel': '#2a221c', 'poste': '#2f5a3a', 'amarilla': '#e2b83a', 'andenes': '#b0aca2', 'losa': '#a9a59a',
        'cesped': '#5a8a3a', 'flor': '#c94a5a', 'flor2': '#e2c24a'}.items()})
    return P


class Shapes(Static):
    """Static plus boxes and cylinders along any axes."""

    def obox(self, c, size, ex, ey, ez, m):
        v = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
        M = Matrix(((ex[0] * size[0], ey[0] * size[1], ez[0] * size[2], c[0]),
                    (ex[1] * size[0], ey[1] * size[1], ez[1] * size[2], c[1]),
                    (ex[2] * size[0], ey[2] * size[1], ez[2] * size[2], c[2]), (0, 0, 0, 1)))
        bmesh.ops.transform(self.bm, matrix=M, verts=v)
        self._m(v, m)

    def ocyl(self, c, r, h, axis, m, sides=16, r2=None):
        v = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=h)['verts']
        q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized())
        bmesh.ops.rotate(self.bm, cent=Vector((0, 0, 0)), matrix=q.to_matrix(), verts=v)
        bmesh.ops.translate(self.bm, vec=Vector(c), verts=v)
        self._m(v, m)

    def seg(self, a, b, w, d, m):
        """A bar from point a to point b, w wide (horizontal) and d deep."""
        a, b = Vector(a), Vector(b); e1 = (b - a); L = e1.length; e1 /= L
        up = Vector((0, 0, 1)); e2 = up.cross(e1)
        if e2.length < 1e-4: e2 = Vector((1, 0, 0))
        e2.normalize(); e3 = e1.cross(e2)
        self.obox((a + b) / 2, (L, w, d), e1, e2, e3, m)

    def section(self, pts, a0, a1, m):
        """A prism: the polygon `pts` (world points, one plane) pushed from offset a0 to a1 along its normal."""
        vb = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vb)
        f.normal_update()
        n = f.normal
        bmesh.ops.translate(self.bm, vec=n * a0, verts=vb)
        r = bmesh.ops.extrude_face_region(self.bm, geom=[f])
        top = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(self.bm, vec=n * (a1 - a0), verts=top)
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self._m(vb + top, m)


# ---------------- The Catedral ----------------
def catedral():
    clear(); P = colors(); S = Shapes('catedral'); Lm = LM['catedral']
    fp = [B(p) for p in Lm['footprint']]
    (cx, cy), (ux, uy), hl, hw = obb(fp)
    to = B(Lm['toPlaza'])
    if (to[0] - cx) * ux + (to[1] - cy) * uy < 0: ux, uy = -ux, -uy        # u points out of the facade
    F = Vector((ux, uy, 0)); A = Vector((-uy, ux, 0)); Z = Vector((0, 0, 1))
    # The church's grounds on the map are two blocks (this footprint and the one beside it, landmarks.json `also`) that
    # take in the neighbors too. Along Belgrano, from the corner with Perón (the user: "al lado de la catedral hay un
    # edificio de 2 pisos y al lado en la esquina un local de electrónica"; and "la catedral está muy en la esquina"):
    # the shop on the corner, the two-floor building, the church, and the parish house to the end of the grounds.
    # Lots of 10 and 8.7 m, the usual ones downtown. q = how far toward Perón (the -A side), from the footprint's middle.
    W = 13.8
    C0 = Vector((cx, cy, 0))
    allp = fp + [B(p) for o in Lm.get('also', []) for p in o]
    qs = [-(Vector((p[0], p[1], 0)) - C0).dot(A) for p in allp]; us = [(Vector((p[0], p[1], 0)) - C0).dot(F) for p in allp]
    PER, GE, BEL = max(qs), min(qs), max(us)                                 # Perón's and Belgrano's building lines
    SHOP, TWO = 10.0, 8.7
    qc = PER - SHOP - TWO - 0.5 - W / 2                                      # the church's middle
    O = C0 - A * qc
    P3 = lambda u, v, z: O + F * u + A * v + Z * z                          # local (u along, v across, z up)
    front = hl
    EAVE, RIDGE = 10.5, 15.0
    rz = math.atan2(uy, ux)
    def box(u, v, z, su, sv, sz, m): S.obox(P3(u, v, z), (su, sv, sz), F, A, Z, m)
    def cyl_u(u, v, z, r, depth, m, sides=18): S.ocyl(P3(u, v, z), r, depth, F, m, sides)   # axis along u (facing out)
    def arch(u, v, z0, w, h, depth, m):
        """An arched opening on the facade plane at u: a rectangle up to z0+h and a half circle on top."""
        box(u, v, z0 + h / 2, depth, w, h, m); cyl_u(u, v, z0 + h, w / 2, depth, m)

    # Nave: walls, the gabled roof, the gable on the front. Apse at the back.
    apseR = W * 0.32; back = -hl + apseR
    box((front + back) / 2, 0, EAVE / 2, front - back, W, EAVE, P['fachada'])
    S.tri_prism(tuple(P3(back, -W / 2 - 0.3, EAVE)), tuple(P3(front - 0.2, -W / 2 - 0.3, EAVE)), tuple(P3(front - 0.2, W / 2 + 0.3, EAVE)),
                tuple(P3(back, W / 2 + 0.3, EAVE)), RIDGE - EAVE, P['teja'])
    S.section([tuple(P3(front, -W / 2, EAVE)), tuple(P3(front, W / 2, EAVE)), tuple(P3(front, 0, RIDGE + 0.6))], 0, 0.4, P['fachada'])
    S.ocyl(P3(back, 0, EAVE * 0.48), apseR, EAVE * 0.96, Z, P['fachada'], 20)
    S.ocyl(P3(back, 0, EAVE * 0.96 + 1.6), apseR + 0.2, 3.2, Z, P['teja'], 20, r2=0.3)
    # The raking cornices with their arched corbel table (the little arches under the gable's edges).
    for side in (-1, 1):
        a = P3(front + 0.45, side * W / 2, EAVE); b = P3(front + 0.45, side * W * 0.15, RIDGE - 0.4)
        S.seg(a, b, 0.35, 0.5, P['moldura'])
        n = 9
        for k in range(n):
            t = (k + 0.5) / n; p = a + (b - a) * t - Z * 0.55
            S.ocyl(p + F * 0.05, 0.22, 0.3, F, P['sombra'], 10)
    # Central bay, slightly forward, up to where the tower starts; pilasters between the bays.
    cb = W * 0.3; TOP = 16.5
    box(front + 0.35, 0, TOP / 2, 0.7, cb, TOP, P['fachada'])
    box(front + 0.75, 0, TOP - 0.4, 0.3, cb + 0.6, 0.8, P['moldura'])               # the cornice under the tower
    for k in range(6):                                                             # its arched band
        S.ocyl(P3(front + 0.72, -cb / 2 + (k + 0.5) * cb / 6, TOP - 1.25), 0.24, 0.2, F, P['sombra'], 10)
    for v in (-cb / 2, cb / 2, -W / 2 + 0.3, W / 2 - 0.3):
        top = TOP if abs(v) < W * 0.2 else EAVE + 0.5
        box(front + 0.55, v, top / 2, 0.4, 0.7, top, P['moldura'])
    # The main portal: columns, the arched door, the archivolt and the pointed gablet over it.
    box(front + 0.95, 0, 0.25, 3.4, 9.0, 0.5, P['piedra']); box(front + 1.6, 0, 0.12, 2.2, 7.0, 0.24, P['piedra'])  # steps
    cyl_u(front + 0.72, 0, 4.0, 2.25, 0.3, P['moldura']); box(front + 0.72, 0, 2.0, 0.3, 4.5, 4.0, P['moldura'])
    arch(front + 0.8, 0, 0.0, 3.0, 4.0, 0.3, P['madera'])
    for v in (-1.95, -1.6, 1.6, 1.95):
        S.ocyl(P3(front + 1.0, v, 2.1), 0.17, 4.2, Z, P['moldura'], 10)
    S.section([tuple(P3(front + 0.75, -2.7, 6.1)), tuple(P3(front + 0.75, 2.7, 6.1)), tuple(P3(front + 0.75, 0, 8.9))], 0, 0.5, P['moldura'])
    # The tall arched window over it, with its leading.
    cyl_u(front + 0.72, 0, 13.4, 1.45, 0.25, P['moldura']); box(front + 0.72, 0, 11.4, 0.25, 2.9, 4.0, P['moldura'])
    arch(front + 0.8, 0, 9.4, 2.2, 4.0, 0.25, P['vidrio'])
    for v in (-0.55, 0.0, 0.55): box(front + 0.95, v, 11.9, 0.06, 0.06, 5.0, P['moldura'])
    for z in (10.6, 11.8, 13.0): box(front + 0.95, 0, z, 0.06, 2.2, 0.06, P['moldura'])
    # The side portals with their gablets, and pairs of blind arches above them.
    for side in (-1, 1):
        v0 = side * W * 0.33
        cyl_u(front + 0.32, v0, 3.3, 1.55, 0.2, P['moldura']); box(front + 0.32, v0, 1.65, 0.2, 3.1, 3.3, P['moldura'])
        arch(front + 0.4, v0, 0.0, 2.2, 3.3, 0.2, P['madera'])
        for dv in (-1.35, 1.35): S.ocyl(P3(front + 0.5, v0 + dv, 1.7), 0.14, 3.4, Z, P['moldura'], 10)
        S.section([tuple(P3(front + 0.3, v0 - 1.9, 4.9)), tuple(P3(front + 0.3, v0 + 1.9, 4.9)), tuple(P3(front + 0.3, v0, 6.9))], 0, 0.4, P['moldura'])
        for dv in (-0.9, 0.9): arch(front + 0.2, v0 + dv, 7.2, 1.2, 1.2, 0.08, P['sombra'])
    # The tower: clock stage, belfry with two arched openings a side, cornice, pinnacles and the tall spire.
    tw = max(4.6, W * 0.22); tu = front + 0.7 - tw / 2
    def tbox(z, h, wid, m): box(tu, 0, z + h / 2, wid, wid, h, m)
    tbox(TOP, 4.6, tw, P['fachada']); tbox(TOP + 4.6, 0.45, tw + 0.4, P['moldura'])
    for k in range(4):                                     # a clock on each face
        ang = k * math.pi / 2; d = Vector((math.cos(ang), math.sin(ang), 0)); dW = F * d.x + A * d.y
        c = P3(tu, 0, TOP + 2.4) + dW * (tw / 2)
        S.ocyl(c + dW * 0.06, 1.15, 0.12, dW, P['moldura'], 20)
        S.ocyl(c + dW * 0.14, 0.9, 0.06, dW, P['reloj'], 20)
        S.seg(c + dW * 0.19, c + dW * 0.19 + Z * 0.62, 0.07, 0.03, P['negro'])
        S.seg(c + dW * 0.19, c + dW * 0.19 + (A * d.x - F * d.y) * 0.5, 0.07, 0.03, P['negro'])
    tbox(TOP + 5.05, 5.2, tw - 0.2, P['fachada'])
    for k in range(4):                                     # the belfry's openings
        ang = k * math.pi / 2; d = Vector((math.cos(ang), math.sin(ang), 0)); dW = F * d.x + A * d.y; sW = A * d.x - F * d.y
        for s in (-0.62, 0.62):
            c = P3(tu, 0, TOP + 6.2) + dW * (tw / 2 - 0.1 + 0.02) + sW * s
            S.obox(c + Z * 1.0, (0.12, 0.95, 2.0), dW, sW, Z, P['oscuro'])
            S.ocyl(c + Z * 2.0, 0.475, 0.12, dW, P['oscuro'], 14)
        S.seg(P3(tu, 0, TOP + 5.3) + dW * (tw / 2 - 0.05), P3(tu, 0, TOP + 9.5) + dW * (tw / 2 - 0.05), 0.18, 0.15, P['moldura'])
    tbox(TOP + 10.25, 0.9, tw + 0.6, P['moldura'])
    for su in (-1, 1):
        for sv in (-1, 1):
            box(tu + su * (tw / 2 + 0.1), sv * (tw / 2 + 0.1), TOP + 11.6, 0.6, 0.6, 1.1, P['moldura'])
    zs, zt = TOP + 11.15, TOP + 23.5
    S.ocyl(P3(tu, 0, (zs + zt) / 2), tw * 0.5, zt - zs, Z, P['aguja'], 8, r2=0.06)
    for k in range(8):                                     # its light edges
        ang = k * math.pi / 4 + math.pi / 8; d = F * math.cos(ang) + A * math.sin(ang)
        S.seg(P3(tu, 0, zs) + d * tw * 0.47, P3(tu, 0, zt - 0.2), 0.07, 0.07, P['arista'])
    S.ocyl(P3(tu, 0, zt + 0.5), 0.05, 1.2, Z, P['metal'], 6)
    S.seg(P3(tu, 0, zt + 0.75) - A * 0.35, P3(tu, 0, zt + 0.75) + A * 0.35, 0.06, 0.06, P['metal'])
    # The side walls: tall arched windows and pilasters.
    for side in (-1, 1):
        for k in range(6):
            u = back + 2.5 + k * (front - back - 5) / 5
            vv = side * (W / 2 + 0.02)
            S.obox(P3(u, vv, 5.0), (1.2, 0.1, 3.2), F, A, Z, P['vidrio']); S.ocyl(P3(u, vv, 6.6), 0.6, 0.1, A, P['vidrio'], 12)
            if k < 5:
                uu = u + (front - back - 5) / 10
                box(uu, side * (W / 2 + 0.15), EAVE / 2, 0.6, 0.3, EAVE, P['moldura'])
    vecinos(S, P, lambda u, q, z: C0 + F * u - A * q + Z * z, F, -A, Z, A, BEL, PER, GE, -hl, SHOP, TWO, qc + W / 2)
    ob = S.build(); export_static('catedral', ob)
    look(ob, 'catedral2', dist=60, height=18, angle=math.degrees(rz) - 90 + 25)


def vecinos(S, P, R3, F, A, Z, Abox, BEL, PER, GE, BACK, SHOP, TWO, QCH):
    """The cathedral's neighbors along Belgrano (the street its front faces): the electronics shop on the corner with
    Perón, the two-floor building, a plain low one behind them along Perón, and the parish house on the church's
    other side to the end of the grounds. R3(u, q, z): u out of the cathedral's front, q toward Perón. BEL and PER:
    the building lines on Belgrano and Perón; GE: the grounds' far side; BACK: their back; QCH: the church's side toward Perón."""
    # (boxes keep a right-handed frame, Abox; a box is the same either way round)
    def box(u0, u1, v0, v1, z0, z1, m): S.obox(R3((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2), (u1 - u0, v1 - v0, z1 - z0), F, Abox, Z, m)
    def rz_of(n): return math.atan2(n.y, n.x) + math.pi / 2     # text turned to be read from the side n points to
    DEEP = 20.0                                                # how deep the shop and the two-floor building go
    # The corner shop: one tall floor with the corner cut off (the ochava), glass all along, the sign band on top.
    u0, v2, ch, H = BEL - DEEP, PER - SHOP, 2.6, 4.6
    pts = [(u0, v2), (BEL, v2), (BEL, PER - ch), (BEL - ch, PER), (u0, PER)]
    ring = [tuple(R3(u, v, 0)) for u, v in pts]
    if sum(ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1] for i in range(len(ring))) < 0: ring.reverse()
    S.section(ring, 0, H, P['blanco'])
    S.section([(x, y, H) for x, y, _ in ring], 0, 0.35, P['moldura'])           # its parapet
    blue, white = P['azul'], P['blanco']
    # Belgrano side: the shop window with its frames, the roll-up shutter box, the sign.
    box(BEL, BEL + 0.08, v2 + 0.4, PER - ch - 0.3, 0.3, 2.8, P['vidrio'])
    for k in range(4):
        vv = v2 + 0.4 + k * (PER - ch - 0.7 - v2) / 3
        box(BEL, BEL + 0.12, vv - 0.06, vv + 0.06, 0.3, 2.8, P['metal'])
    box(BEL, BEL + 0.2, v2 + 0.4, PER - ch - 0.3, 2.8, 3.0, P['metal'])
    box(BEL, BEL + 0.15, v2 + 0.2, PER - ch, 3.05, 4.2, blue)
    S.text('ELECTRÓNICA', tuple(R3(BEL + 0.23, (v2 + PER - ch) / 2, 3.62)), 0.75, white, rz_of(F))
    # The cut corner: the glass door, and the sign over it.
    N = (F + A).normalized(); cc = R3(BEL - ch / 2, PER - ch / 2, 0); T = Z.cross(N); w = ch * math.sqrt(2)
    S.obox(cc + N * 0.05 + Z * 1.4, (0.1, w - 0.6, 2.8), N, T, Z, P['vidrio'])
    S.obox(cc + N * 0.08 + Z * 3.55, (0.12, w, 1.1), N, T, Z, blue)
    S.text('ELECTRÓNICA', tuple(cc + N * 0.16 + Z * 3.55), 0.42, white, rz_of(N))
    # Perón side: the long shop window, the shutter box, the big sign.
    box(u0 + 1.0, BEL - ch - 0.2, PER, PER + 0.08, 0.3, 2.8, P['vidrio'])
    for k in range(6):
        uu = u0 + 1.0 + k * (BEL - ch - 1.2 - u0) / 5
        box(uu - 0.06, uu + 0.06, PER, PER + 0.12, 0.3, 2.8, P['metal'])
    box(u0 + 1.0, BEL - ch - 0.2, PER, PER + 0.2, 2.8, 3.0, P['metal'])
    box(u0 + 0.5, BEL - ch, PER, PER + 0.15, 3.05, 4.2, blue)
    S.text('ELECTRÓNICA', tuple(R3((u0 + BEL - ch) / 2, PER + 0.23, 3.62)), 0.8, white, rz_of(A))
    # The two-floor building: plastered front, a shop and its door below, a balcony with French doors above.
    v0, v1 = v2 - TWO, v2
    box(u0, BEL, v0, v1, 0, 7.2, P['crema2'])
    box(BEL, BEL + 0.25, v0, v1, 6.7, 7.5, P['moldura'])                        # cornice and parapet
    box(BEL, BEL + 0.15, v0, v1, 3.45, 3.7, P['moldura'])                       # the band between floors
    box(BEL, BEL + 0.08, v0 + 0.5, v0 + 5.0, 0.4, 2.9, P['vidrio'])             # shop window
    box(BEL, BEL + 0.1, v0 + 5.6, v0 + 6.9, 0.0, 2.6, P['madera'])              # its door
    box(BEL, BEL + 0.1, v1 - 1.5, v1 - 0.3, 0.0, 2.6, P['madera'])              # the door to the upstairs
    box(BEL, BEL + 0.75, v0 + 0.8, v1 - 0.8, 3.75, 3.9, P['hormigon'])          # balcony
    box(BEL + 0.68, BEL + 0.75, v0 + 0.8, v1 - 0.8, 3.9, 4.85, P['negro'])      # its railing
    for vv in (v0 + 2.2, v1 - 2.2):                                             # French doors
        box(BEL, BEL + 0.06, vv - 0.7, vv + 0.7, 4.0, 6.3, P['vidrio'])
    # Behind them along Perón: a plain one-floor house with a door and windows with shutters.
    box(BACK, u0, v0, PER, 0, 3.8, P['crema'])
    box(BACK, u0, PER, PER + 0.2, 3.5, 4.1, P['moldura'])
    box(u0 - 9.0, u0 - 7.8, PER, PER + 0.1, 0, 2.3, P['madera'])
    for uu in (u0 - 15.0, u0 - 3.0):
        box(uu - 0.7, uu + 0.7, PER, PER + 0.1, 0.9, 2.5, P['verde'])
    # Between the low house and the church, the gap closes with a wall.
    box(BACK, u0, QCH, v0, 0, 3.0, P['crema2'])
    # The parish house, on the church's far side to the end of the grounds: two floors, a door and windows.
    q0, q1 = GE, QCH - 13.8 - 0.5
    if q1 - q0 > 2.0:
        box(BACK, BEL - 1.0, q0, q1, 0, 7.0, P['crema'])
        box(BEL - 1.0, BEL - 0.8, q0, q1, 6.6, 7.3, P['moldura'])
        box(BEL - 1.0, BEL - 0.9, (q0 + q1) / 2 - 0.7, (q0 + q1) / 2 + 0.7, 0, 2.6, P['madera'])
        for k in range(int((q1 - q0) // 2.6)):
            vv = q0 + 1.3 + k * 2.6
            if abs(vv - (q0 + q1) / 2) < 1.2: continue
            box(BEL - 1.0, BEL - 0.92, vv - 0.55, vv + 0.55, 0.9, 2.4, P['vidrio'])
        for k in range(int((q1 - q0) // 2.6)):
            vv = q0 + 1.3 + k * 2.6
            box(BEL - 1.0, BEL - 0.92, vv - 0.55, vv + 0.55, 4.2, 5.9, P['vidrio'])


# ---------------- The plaza ----------------
def plaza():
    clear(); P = colors(); S = Shapes('plaza'); Lm = LM['plaza']
    Z = Vector((0, 0, 1))
    # Everything around the monument is built at the origin and then moved to the middle of the ring of paths.
    # The pedestal: steps, the dark granite block, its red band, the shaft, the plaque.
    S.box((0, 0, 0.3), (4.2, 4.2, 0.6), P['granito'])                   # the base, from the ground up through the grass
    S.box((0, 0, 0.75), (3.6, 3.6, 0.3), P['granito']); S.box((0, 0, 1.55), (3.0, 3.0, 1.3), P['granito'])
    S.box((0, 0, 2.95), (2.0, 2.0, 1.5), P['granito']); S.box((0, 0, 3.85), (2.3, 2.3, 0.3), P['franja'])
    S.box((0, 0, 4.1), (2.1, 2.1, 0.2), P['granito']); S.box((0, 0, 4.3), (1.5, 1.5, 0.2), P['granito'])
    S.box((0, -1.01, 2.9), (0.9, 0.04, 1.1), P['bronce'])
    S.text('SARMIENTO', (0, -1.05, 3.25), 0.16, P['oscuro'])
    # Sarmiento in bronze: the long coat, the head bowed a little, the right hand at the chin.
    b = P['bronce2']; z0 = 4.4
    S.ocyl((0, 0, z0 + 0.75), 0.36, 1.5, Z, b, 10, r2=0.3)          # coat
    S.ocyl((0.12, -0.05, z0 + 0.1), 0.12, 0.2, Z, b, 8); S.ocyl((-0.12, -0.05, z0 + 0.1), 0.12, 0.2, Z, b, 8)   # shoes
    S.ocyl((0, 0, z0 + 1.75), 0.3, 0.55, Z, b, 10, r2=0.26)         # chest
    S.ocyl((0, -0.02, z0 + 2.2), 0.13, 0.2, Z, b, 8)                # neck
    S.ball((0, -0.04, z0 + 2.42), 0.17, None, b) if False else S.ocyl((0, -0.04, z0 + 2.42), 0.16, 0.34, Z, b, 10, r2=0.13)
    S.seg((0.27, 0, z0 + 1.95), (0.18, -0.25, z0 + 1.6), 0.13, 0.13, b)   # upper arm down
    S.seg((0.18, -0.25, z0 + 1.6), (0.05, -0.2, z0 + 2.3), 0.12, 0.12, b)  # forearm up to the chin
    S.seg((-0.27, 0, z0 + 1.95), (-0.22, 0.2, z0 + 1.45), 0.13, 0.13, b)  # the other arm, behind
    # Canary palms around it.
    for k, (a, r) in enumerate([(0.3, 16), (1.4, 21), (2.5, 17), (3.6, 23), (4.6, 15), (5.6, 20)]):
        x, y = math.cos(a) * r, math.sin(a) * r; h = 9 + (k % 3) * 1.5
        S.ocyl((x, y, h / 2), 0.42, h, Z, P['palmera'], 10, r2=0.34)
        S.ocyl((x, y, h - 0.2), 0.55, 0.9, Z, P['palmera'], 10, r2=0.45)
        for f in range(16):
            fa = f * math.pi * 2 / 16 + k; d = Vector((math.cos(fa), math.sin(fa), 0))
            tip = Vector((x, y, h)) + d * 3.4 - Z * (0.6 + (f % 3) * 0.5)
            S.seg((x, y, h + 0.2), tip, 0.55, 0.05, P['fronda'] if f % 5 else P['seca'])
    # White lamp posts with three globes.
    for k in range(10):
        a = k * math.pi / 5 + 0.2; r = 18                       # on the paths around the middle
        x, y = math.cos(a) * r, math.sin(a) * r
        S.ocyl((x, y, 1.8), 0.08, 3.6, Z, P['farol'], 8)
        for g in range(3):
            ga = g * 2.094; gx, gy = x + math.cos(ga) * 0.35, y + math.sin(ga) * 0.35
            S.seg((x, y, 3.4), (gx, gy, 3.6), 0.04, 0.04, P['farol'])
            S.ocyl((gx, gy, 3.85), 0.2, 0.42, Z, P['globo'], 10)
    # The middle of the plaza: the ring of paths. Inside it, a low red planter with the ring's star shape and grass
    # with plants around the monument (the user: "lo delimita una cantera con la forma de estrella y en el centro hay
    # césped con plantas"; no benches there).
    ring = [B(p) for p in Lm.get('ring', [])]
    mid = Vector((sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring), 0)) if ring else Vector((0, 0, 0))
    bmesh.ops.translate(S.bm, vec=mid, verts=list(S.bm.verts))
    if not ring:
        ring = [(mid.x + math.cos(k * math.pi / 8) * 14, mid.y + math.sin(k * math.pi / 8) * 14) for k in range(16)]
    # The planter's edge: the ring pulled in by half a path (the ring is the paths' middle line).
    star = []
    for p in ring:
        d = Vector((p[0], p[1], 0)) - mid
        star.append(mid + d * max(0.2, 1 - 1.4 / d.length))
    # The grass inside: one flat face facing up (the star is not convex, so no extrusion).
    vb = [S.bm.verts.new((p.x, p.y, 0.3)) for p in star]
    fc = S.bm.faces.new(vb); fc.normal_update()
    if fc.normal.z < 0: fc.normal_flip()
    S._m(vb, P['cesped'])
    # The low red wall along it.
    for i in range(len(star)):
        a, b2 = star[i - 1], star[i]
        S.seg((a.x, a.y, 0.2), (b2.x, b2.y, 0.2), 0.3, 0.42, P['cantero'])
        S.ocyl((b2.x, b2.y, 0.2), 0.15, 0.42, Z, P['cantero'], 8)
    # Plants on the grass: low shrubs, tall grasses and a few flowers, leaving the monument's base clear.
    def in_star(x, y):
        c = False
        for i in range(len(star)):
            a, b2 = star[i], star[i - 1]
            if (a.y > y) != (b2.y > y) and x < (b2.x - a.x) * (y - a.y) / (b2.y - a.y) + a.x: c = not c
        return c
    for k in range(140):
        a = k * 2.39996; r = 2.6 + math.sqrt(k / 140) * 12.5
        x, y = mid.x + math.cos(a) * r, mid.y + math.sin(a) * r
        if not in_star(x, y) or not in_star(x + math.cos(a) * 0.9, y + math.sin(a) * 0.9): continue
        kind = k % 5
        if kind in (0, 3):      # a round shrub
            rr = 0.45 + (k % 3) * 0.12
            S.ocyl((x, y, 0.3 + rr * 0.55), rr, rr * 1.1, Z, P['verde'] if k % 2 else P['fronda'], 7, r2=rr * 0.45)
        elif kind in (1, 4):    # tall grass
            S.ocyl((x, y, 0.3 + 0.38), 0.24, 0.76, Z, P['pasto'], 5, r2=0.02)
        else:                   # a flowering plant
            S.ocyl((x, y, 0.3 + 0.2), 0.3, 0.4, Z, P['fronda'], 6, r2=0.22)
            S.ocyl((x, y, 0.3 + 0.45), 0.2, 0.12, Z, P['flor'] if k % 2 else P['flor2'], 6)
    # Plane trees (plátanos) along the plaza's edge, inside its real outline.
    out = [B(p) for p in Lm['outline']]
    def inside(x, y):
        c = False
        for i in range(len(out)):
            a, b2 = out[i], out[i - 1]
            if (a[1] > y) != (b2[1] > y) and x < (b2[0] - a[0]) * (y - a[1]) / (b2[1] - a[1]) + a[0]: c = not c
        return c
    for k in range(48):
        a = k * 2 * math.pi / 48; r = 30 + (k % 4) * 6
        x, y = math.cos(a) * r, math.sin(a) * r
        if not inside(x, y) or not inside(x * 1.12, y * 1.12): continue
        h = 6 + (k % 3)
        S.ocyl((x, y, h / 2), 0.32, h, Z, P['palmera'], 8, r2=0.24)
        for j, (dx, dy, dz, rr) in enumerate([(0, 0, h + 1.2, 3.4), (1.4, 0.6, h + 0.4, 2.4), (-1.2, -0.9, h + 0.6, 2.6), (0.3, -1.5, h + 2.2, 2.2)]):
            S.ocyl((x + dx, y + dy, dz), rr, rr * 1.1, Z, P['verde'] if j % 2 else P['fronda'], 9, r2=rr * 0.55)
    ob = S.build(); export_static('plaza', ob); look(ob, 'plaza2', dist=30, height=10, angle=200)


# ---------------- The station ----------------
def estacion():
    clear(); P = colors(); S = Shapes('estacion'); Lm = LM['estacion']
    ang = -Lm['angle']; T = Vector((math.cos(ang), math.sin(ang), 0)); N = Vector((-T.y, T.x, 0)); Z = Vector((0, 0, 1))
    pl = B(LM['plaza']['anchor']); st = B(Lm['anchor'])
    town = 1 if (pl[0] - st[0]) * N.x + (pl[1] - st[1]) * N.y > 0 else -1     # the side toward the plaza
    def strip(line, w):
        left, right = [], []
        for i, p in enumerate(line):
            a = line[max(0, i - 1)]; b = line[min(len(line) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy) or 1
            nx, ny = -dy / l * w / 2, dx / l * w / 2
            left.append((p[0] + nx, p[1] + ny)); right.append((p[0] - nx, p[1] - ny))
        return left + right[::-1]
    done = {1: False, -1: False}
    for line in [[B(p) for p in q] for q in Lm['platforms']]:
        closed = len(line) >= 4 and abs(line[0][0] - line[-1][0]) < 0.01 and abs(line[0][1] - line[-1][1]) < 0.01
        poly = line[:-1] if closed else strip(line, 5.0)
        if len(poly) < 3: continue
        S.prism(poly, 0, 1.0, P['andenes'])
        # Which side of the tracks, how far along, how long.
        cxp = sum(p[0] for p in poly) / len(poly); cyp = sum(p[1] for p in poly) / len(poly)
        side = 1 if cxp * N.x + cyp * N.y > 0 else -1
        us = [p[0] * T.x + p[1] * T.y for p in poly]; vs = [p[0] * N.x + p[1] * N.y for p in poly]
        u0, u1 = min(us), max(us); vin = min(vs, key=abs); vout = max(vs, key=abs)
        if u1 - u0 < 30 or abs(vin) > 20: continue
        mid = (u0 + u1) / 2; L2 = min(u1 - u0, 160) / 2
        at = lambda u, v, z: Vector((0, 0, 0)) + T * u + N * v + Z * z
        S.obox(at(mid, vin + side * 0.35, 1.01), (2 * L2, 0.15, 0.02), T, N, Z, P['amarilla'])       # the yellow line
        if side == town and not done[side]:
            done[side] = True
            # The station building: red frame, cream louvers, a long canopy over the platform, kiosks.
            bu = mid; bl = min(70, 2 * L2 * 0.6); vb = vout + side * 4
            S.obox(at(bu, vb, 1.0 + 2.2), (bl, 7, 4.4), T, N, Z, P['listones'])
            S.obox(at(bu, vb - side * 3.52, 1.0 + 4.0), (bl, 0.1, 0.8), T, N, Z, P['rojoest'])
            for k in range(int(bl / 3)):
                S.obox(at(bu - bl / 2 + 1.5 + k * 3, vb - side * 3.53, 1.0 + 2.0), (0.25, 0.12, 4.0), T, N, Z, P['rojoest'])
                for z in range(6):
                    S.obox(at(bu - bl / 2 + 3 + k * 3, vb - side * 3.56, 1.6 + z * 0.55), (2.6, 0.06, 0.12), T, N, Z, P['moldura'])
            S.obox(at(bu, (vin + vout) / 2 + side * 1.0, 1.0 + 3.7), (bl + 10, abs(vout - vin) + 1.5, 0.25), T, N, Z, P['metal'])
            S.obox(at(bu, vin + side * 0.6, 1.0 + 3.45), (bl + 10, 0.2, 0.35), T, N, Z, P['rojoest'])
            for k in range(3):
                S.obox(at(bu - bl / 3 + k * bl / 3, vout - side * 1.5, 1.0 + 1.2), (2.2, 1.8, 2.4), T, N, Z, P['rojoest'])
        elif not done[side]:
            done[side] = True
            # The flat concrete canopy on piers.
            S.obox(at(mid, (vin + vout) / 2, 1.0 + 3.4), (2 * L2 * 0.6, abs(vout - vin) + 0.6, 0.35), T, N, Z, P['losa'])
            n = int(2 * L2 * 0.6 / 7)
            for k in range(n + 1):
                S.obox(at(mid - L2 * 0.6 + k * 2 * L2 * 0.6 / max(1, n), vout - side * 1.2, 1.0 + 1.6), (0.35, 0.6, 3.2), T, N, Z, P['losa'])
        # The signs: dark boards with "San Miguel" in white, on green posts.
        for k in (-0.35, 0.35):
            c = at(mid + k * 2 * L2, (vin + vout) / 2, 0)
            for s in (-1.4, 1.4):
                S.ocyl(c + T * s + Z * 2.2, 0.06, 2.4, Z, P['poste'], 8)
            S.obox(c + Z * 3.0, (3.4, 0.1, 0.8), T, N, Z, P['cartel'])
            for d in (1, -1):
                S.text('San Miguel', tuple(c + Z * 3.03 + N * 0.07 * d), 0.5, P['blanco'], ang + (0 if d > 0 else math.pi))
    # The footbridge at one end: a deck over the tracks and stair blocks on each side.
    ub = 75; at = lambda u, v, z: T * u + N * v + Z * z
    S.obox(at(ub, 0, 6.6), (3.0, 26, 0.4), T, N, Z, P['losa'])
    for s in (-1, 1):
        S.obox(at(ub, s * 12.5, 7.4), (3.0, 0.08, 1.2), T, N, Z, P['metal'])
        S.obox(at(ub + 0.0, s * 13, 3.3), (3.0, 3.0, 6.6), T, N, Z, P['hormigon'])
    # A train through the station: a locomotive and four coaches.
    x0 = -55
    for k in range(5):
        length = 18 if k == 0 else 20; c = x0 + k * 21 + length / 2
        col = P['azul'] if k == 0 else P['metal']
        S.obox(at(c, 0, 2.3), (length, 3.0, 3.4), T, N, Z, col)
        S.obox(at(c, 0, 4.15), (length - 0.6, 2.6, 0.3), T, N, Z, P['pizarra'])
        for side in (-1, 1):
            for w in range(-3, 4):
                S.obox(at(c + w * 2.4, side * 1.52, 2.8), (1.4, 0.06, 0.9), T, N, Z, P['vidrio'])
        S.obox(at(c, 0, 0.5), (length - 2, 2.2, 0.6), T, N, Z, P['negro'])
    S.obox(at(x0 - 0.2, 0, 2.6), (0.1, 2.4, 1.2), T, N, Z, P['vidrio'])
    ob = S.build(); export_static('estacion', ob); look(ob, 'estacion2', dist=110, height=40, angle=150)


if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['catedral', 'plaza', 'estacion']
    for w in which:
        globals()[w]()
