// The 3D view (a trial, the user's answer a, 2026-11-27: "pasar el juego a 3D"): V turns it on and off. The game is
// the same (js/ doesn't change); this draws it with three.js (lib/three.min.js) instead of the 2D canvas, which then
// draws only the HUD on top. Meters in 3D: x = px / scale, z = py / scale, y up. The city around you (buildings with
// their real floors, streets, plazas) is built in one piece and rebuilt when you walk far; the house you are in is
// drawn inside (walls, furniture, doors) on your floor; people and zombies are simple figures.
(function (L) {
  'use strict';

  // fp: first person (C; the user's list, 2026-11-28: "una prueba de primera persona, entrar a una casa y caminar una
  // cuadra"): the camera at your eyes, the mouse looks (yaw: where you face, as the aim; pitch: up and down).
  var V = L.view3d = { on: false, dist: 26, tilt: 58, fp: false, yaw: 0, pitch: 0 };
  var T = null, R = null, scene, cam, cv, sun, hemi, flash, ground, cityMesh = null, cityAt = null, houseMesh = null, ceilMesh = null, houseKey = '';
  var EYE = 1.6, LOOK = 0.0022; // meters; radians per pixel of mouse
  var bgrid = null, figures = new Map(), seen = new Set();
  // Models made in Blender (tools/models/, models/*.glb): loaded once; the figures use them when they are ready.
  var MODELS = {}, lastT = 0;
  function loadModel(name) {
    if (MODELS[name] || !T.GLTFLoader) return;
    MODELS[name] = { ready: false };
    var tag = document.querySelector('script[src*="world3d.js"]'), v = tag && tag.src.split('?v=')[1];
    new T.GLTFLoader().load('models/' + name + '.glb' + (v ? '?v=' + v : ''), function (gl) {
      gl.scene.traverse(function (o) { if (o.isMesh) { o.frustumCulled = false; } });
      MODELS[name] = { ready: true, scene: gl.scene, clips: gl.animations };
      if (name === 'zombi') { figures.forEach(function (f) { scene.remove(f); }); figures.clear(); } // redo the figures with the model
    }, undefined, function () { MODELS[name] = { ready: false, failed: true }; });
  }
  // A figure from a model: its own copy of the skeleton, an animation player and its clips by name.
  function modelFigure(name) {
    var md = MODELS[name];
    if (!md || !md.ready || !T.SkeletonUtils) return null;
    var gr = T.SkeletonUtils.clone(md.scene), mixer = new T.AnimationMixer(gr), acts = {};
    md.clips.forEach(function (c) { acts[c.name] = mixer.clipAction(c); });
    var first = acts.quieto || acts[Object.keys(acts)[0]];
    if (first) first.play();
    gr.userData = { model: true, mixer: mixer, acts: acts, cur: first ? first._clip.name : '', phase: Math.random() * 6, lx: null, lz: null };
    if (first) first.time = Math.random() * first._clip.duration; // not all in step
    scene.add(gr);
    return gr;
  }
  // The places people recognize (data/landmarks.js, models in Blender): one copy each, on their anchor.
  var marks = {};
  function landmarks(g, px, pz, here) {
    (L.data.landmarks || []).forEach(function (lm) {
      var near = Math.hypot(lm.anchor[0] - px, lm.anchor[1] - pz) < 700;
      if (near) loadModel(lm.model);
      var md = MODELS[lm.model], inst = marks[lm.id];
      if (!inst && near && md && md.ready) {
        inst = marks[lm.id] = md.scene.clone(true);
        inst.position.set(lm.anchor[0], 0, lm.anchor[1]);
        scene.add(inst);
      }
      if (inst) inst.visible = near && !(here && here.index === lm.building); // inside it, its rooms show instead
    });
  }
  function landmarkBuildings() { var o = {}; (L.data.landmarks || []).forEach(function (lm) { if (lm.building >= 0) o[lm.building] = true; (lm.also || []).forEach(function (i) { o[i] = true; }); }); return o; }

  function play(f, name) {
    var u = f.userData, next = u.acts[name];
    if (!next || u.cur === name) return;
    var prev = u.acts[u.cur];
    next.reset().play();
    if (prev) prev.crossFadeTo(next, 0.25, false);
    u.cur = name;
  }
  var FLOOR = 3; // meters per floor

  function init() {
    if (R) return true;
    T = window.THREE;
    if (!T) return false;
    cv = document.createElement('canvas'); cv.id = 'world3d';
    document.body.insertBefore(cv, document.getElementById('game'));
    R = new T.WebGLRenderer({ canvas: cv, antialias: true });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new T.Scene();
    scene.background = new T.Color(0x14161c);
    scene.fog = new T.Fog(0x14161c, 45, 160);
    cam = new T.PerspectiveCamera(50, 1, 0.5, 500);
    hemi = new T.HemisphereLight(0xdfe6ee, 0x3a3428, 0.6); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff1d8, 0.8); scene.add(sun); scene.add(sun.target);
    flash = new T.SpotLight(0xfff3d0, 0, 32, 0.42, 0.45, 1.3); scene.add(flash); scene.add(flash.target);
    ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshLambertMaterial({ color: 0x3b4a2e }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; scene.add(ground);
    addEventListener('wheel', function (ev) { if (V.on && !L.ui.current) V.dist = Math.max(10, Math.min(70, V.dist * (ev.deltaY < 0 ? 0.9 : 1.1))); });
    return true;
  }

  V.toggle = function () {
    if (!init()) { L.ui.flash && L.ui.flash('No se pudo cargar el 3D.'); return false; }
    V.on = !V.on;
    if (!V.on) { V.fp = false; unlock(); }
    cv.style.display = V.on ? 'block' : 'none';
    if (L.ui.flash) L.ui.flash(V.on ? 'Vista 3D (V para volver al 2D, C: primera persona) · rueda: acercar' : 'Vista 2D');
    return V.on;
  };
  // C: first person on and off (it turns the 3D on if it was off).
  function game() { return document.getElementById('game'); }
  // The browser may refuse to hold the mouse (no click yet, the tab in the back): then a click on the game does it.
  function lock() { var c = game(); if (c && c.requestPointerLock && document.pointerLockElement !== c) try { var pr = c.requestPointerLock(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
  function unlock() { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }
  V.toggleFp = function (g) {
    if (!init()) return false;
    if (!V.on) { V.on = true; cv.style.display = 'block'; }
    V.fp = !V.fp;
    if (V.fp) { var p = g.player; V.yaw = p.aim !== undefined ? p.aim : 0; V.pitch = 0; lock(); }
    else unlock();
    if (L.ui.flash) L.ui.flash(V.fp ? 'Primera persona: el mouse mira, WASD camina, clic dispara (C para salir, Esc suelta el mouse)' : 'Vista 3D desde arriba');
    return V.fp;
  };
  addEventListener('mousemove', function (e) {
    if (!V.fp || document.pointerLockElement !== game()) return;
    V.yaw += e.movementX * LOOK;
    V.pitch = Math.max(-1.2, Math.min(1.2, V.pitch - e.movementY * LOOK));
  });
  addEventListener('mousedown', function (e) { if (V.fp && e.target === game() && document.pointerLockElement !== game()) lock(); });
  // First person: WASD moves where you look, and you aim straight ahead (js/view/main.js calls this).
  V.fpInput = function (g, v) {
    var p = g.player, s = g.city.scale, a = V.yaw, fw = -(v.y || 0), st = v.x || 0;
    v.x = fw * Math.cos(a) - st * Math.sin(a);
    v.y = fw * Math.sin(a) + st * Math.cos(a);
    v.aimX = p.x + Math.cos(a) * 10 * s; v.aimY = p.y + Math.sin(a) * 10 * s;
    return v;
  };

  // ---- Building one piece of geometry from many shapes ----
  function Builder() { this.p = []; this.c = []; }
  Builder.prototype.tri = function (a, b, c, col) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (var i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  };
  Builder.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  // A box from (x0, z0) to (x1, z1) along a segment, `w` thick, from height y0 to y1.
  Builder.prototype.wall = function (x0, z0, x1, z1, w, y0, y1, col) {
    var dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
    var a = [x0 + nx, z0 + nz], b = [x1 + nx, z1 + nz], c = [x1 - nx, z1 - nz], d = [x0 - nx, z0 - nz];
    var P = function (q, y) { return [q[0], y, q[1]]; };
    this.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), col);
    this.quad(P(c, y0), P(d, y0), P(d, y1), P(c, y1), col);
    this.quad(P(b, y0), P(c, y0), P(c, y1), P(b, y1), col);
    this.quad(P(d, y0), P(a, y0), P(a, y1), P(d, y1), col);
    this.quad(P(a, y1), P(b, y1), P(c, y1), P(d, y1), col);
  };
  // A flat polygon ([[x, z], ...]) at height y.
  // A tree's crown at (x, z): eight sides, narrow at the bottom, widest a third up, closing to a point at the top.
  Builder.prototype.crown = function (x, z, r, y0, y1, col, col2) {
    var rings = [[0.55, y0], [1, y0 + (y1 - y0) * 0.35], [0.8, y0 + (y1 - y0) * 0.75], [0, y1]], n = 8, self = this;
    var at = function (k, i) { var a = i * Math.PI * 2 / n + (k % 2) * 0.2, rr = rings[k][0] * r; return [x + Math.cos(a) * rr, rings[k][1], z + Math.sin(a) * rr]; };
    for (var k = 0; k + 1 < rings.length; k++) for (var i = 0; i < n; i++) {
      var a0 = at(k, i), a1 = at(k, i + 1), b0 = at(k + 1, i), b1 = at(k + 1, i + 1), c = (i + k) % 2 ? col : col2;
      self.quad(a0, a1, b1, b0, c);
    }
    var mid = [x, y0, z];
    for (var j = 0; j < n; j++) self.tri(at(0, j + 1), at(0, j), mid, col);
  };
  Builder.prototype.flat = function (pts, y, col) {
    if (pts.length < 3) return;
    var v = pts.map(function (q) { return new T.Vector2(q[0], q[1]); });
    if (T.ShapeUtils.isClockWise(v)) { v.reverse(); pts = pts.slice().reverse(); }
    var tris = T.ShapeUtils.triangulateShape(v, []), self = this;
    tris.forEach(function (t) { self.tri([pts[t[0]][0], y, pts[t[0]][1]], [pts[t[2]][0], y, pts[t[2]][1]], [pts[t[1]][0], y, pts[t[1]][1]], col); });
  };
  Builder.prototype.mesh = function () {
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    geo.computeVertexNormals();
    return new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  };
  var C = function (hex) { return new T.Color(hex); };

  // ---- The city around you ----
  function buildingsNear(city, x, y, r) {
    var M = city.map, cell = 60;
    if (!bgrid || bgrid.city !== city) {
      bgrid = { city: city, m: new Map() };
      for (var i = 0; i < M.buildings.length; i++) {
        var b = M.buildings[i][0], k = Math.floor(b[0] * M.unit / cell) + ',' + Math.floor(b[1] * M.unit / cell);
        (bgrid.m.get(k) || bgrid.m.set(k, []).get(k)).push(i);
      }
    }
    var out = [], n = Math.ceil(r / cell), cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (var gx = cx - n; gx <= cx + n; gx++) for (var gy = cy - n; gy <= cy + n; gy++) { var l = bgrid.m.get(gx + ',' + gy); if (l) out = out.concat(l); }
    return out;
  }
  var ROOF = { tejas: 0x8a4a3a, chapa: 0x7d8288, terraza: 0xb9b2a4 };
  function buildCity(g, mx, mz, skip) {
    var city = g.city, M = city.map, s = city.scale, U = M.unit, B = new Builder(), r = 230;
    var roadC = C(0x44464c), walkC = C(0x7a7872), curbC = C(0x9a9890), parkC = C(0x456b38), glassC = C(0x2a3540), frameC = C(0xb9b2a4), doorC = C(0x4e3a28);
    var FACADE = [0xa89f90, 0x9a9184, 0xb5ab98, 0x8f8a80, 0xc2b8a3, 0x9c8e7c, 0xa3a6a0, 0xb0a08a];
    // The streets' and plazas' boxes (the 2D view makes them on its first frame; the 3D may come first).
    var bb = function (pts) { var b = [Infinity, Infinity, -Infinity, -Infinity]; pts.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; };
    city.roads.forEach(function (rd) { if (!rd.box) rd.box = bb(rd.pts); });
    city.parks.forEach(function (pk) { if (!pk.box) pk.box = bb(pk.pts); });
    // Plazas and streets.
    city.parks.forEach(function (pk) {
      var b = pk.box; if (b[2] / s < mx - r || b[0] / s > mx + r || b[3] / s < mz - r || b[1] / s > mz + r) return;
      B.flat(pk.pts.map(function (q) { return [q[0] / s, q[1] / s]; }), 0.01, parkC);
    });
    city.roads.forEach(function (rd) {
      var b = rd.box; if (b[2] / s < mx - r || b[0] / s > mx + r || b[3] / s < mz - r || b[1] / s > mz + r) return;
      for (var i = 1; i < rd.pts.length; i++) {
        var a = rd.pts[i - 1], c = rd.pts[i];
        var ax = a[0] / s, az = a[1] / s, cx = c[0] / s, cz = c[1] / s, dl = Math.hypot(cx - ax, cz - az) || 1, nx = -(cz - az) / dl, nz = (cx - ax) / dl;
        var walk = L.cityStreet ? L.cityStreet(rd.kind)[1] : 1.5, half = rd.w / s / 2;
        B.wall(ax, az, cx, cz, rd.w / s + 0.4, 0, 0.03, roadC); // the carriageway
        if (walk > 0.2) [1, -1].forEach(function (sd) { // a sidewalk on each side, 15 cm up, with its curb
          var o = sd * (half + walk / 2);
          B.wall(ax + nx * o, az + nz * o, cx + nx * o, cz + nz * o, walk, 0, 0.15, walkC);
          B.wall(ax + nx * sd * half, az + nz * sd * half, cx + nx * sd * half, cz + nz * sd * half, 0.18, 0, 0.16, curbC);
        });
      }
    });
    // Railways (OpenStreetMap): ballast and two rails.
    var ballastC = C(0x5a5248), railC = C(0x8a8c90);
    (M.rail || []).forEach(function (rl) {
      var f = rl[2];
      for (var i = 2; i + 1 < f.length; i += 2) {
        var ax = f[i - 2] * U, az = f[i - 1] * U, bx = f[i] * U, bz = f[i + 1] * U;
        if (Math.min(Math.abs(ax - mx), Math.abs(bx - mx)) > r || Math.min(Math.abs(az - mz), Math.abs(bz - mz)) > r) continue;
        var dl = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / dl, nz = (bx - ax) / dl;
        B.wall(ax, az, bx, bz, 3.2, 0, 0.12, ballastC);
        [-0.72, 0.72].forEach(function (o) { B.wall(ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o, 0.08, 0.12, 0.28, railC); });
      }
    });
    // Trees (the real ones and the street and park trees the 2D map adds) and traffic lights.
    var P = L.mapdraw && L.mapdraw.prepare ? L.mapdraw.prepare(M) : null, trunkC = C(0x4a3a2a), leafA = C(0x2f5527), leafB = C(0x3a6a2c), poleC = C(0x26282c);
    if (P) {
      P.trees.forEach(function (tr) {
        if (Math.abs(tr.x - mx) > r || Math.abs(tr.y - mz) > r) return;
        // A trunk, and a rounded crown (an eight-sided body that widens and closes again), above your head.
        B.wall(tr.x - 0.15, tr.y, tr.x + 0.15, tr.y, 0.3, 0, 3.4, trunkC);
        var cr = tr.r * 0.7, lc = tr.s < 0.5 ? leafA : leafB, lc2 = lc.clone().multiplyScalar(1.12);
        B.crown(tr.x, tr.y, cr, 2.9, 2.9 + cr * 1.7, lc, lc2);
      });
      P.signals.forEach(function (sg) {
        if (Math.abs(sg.x - mx) > r || Math.abs(sg.y - mz) > r) return;
        B.wall(sg.x - 0.06, sg.y, sg.x + 0.06, sg.y, 0.12, 0, 3.2, poleC);
        B.wall(sg.x - 0.18, sg.y, sg.x + 0.18, sg.y, 0.3, 3.2, 4.1, poleC);
      });
    }
    // Buildings: walls up to their floors, the roof on top.
    var LMB = landmarkBuildings();
    buildingsNear(city, mx, mz, r).forEach(function (i) {
      if (i === skip || LMB[i]) return; // the landmarks are their own models
      var row = M.buildings[i], raw = row[0], pts = [];
      for (var j = 0; j + 1 < raw.length; j += 2) pts.push([raw[j] * U, raw[j + 1] * U]);
      if (Math.hypot(pts[0][0] - mx, pts[0][1] - mz) > r) return;
      var floors = Math.max(1, row[2] || 1), h = floors * FLOOR, roofC = C(ROOF[M.roofs[row[3]]] || 0x8a8276), kind = M.kinds[row[1]];
      var hh = ((i + 1) * 2654435761) >>> 0, base = C(FACADE[hh % FACADE.length]), shade = base.clone().multiplyScalar(0.82);
      // Which way is out: the sign of the footprint's area.
      var area2 = 0; for (var q = 0; q < pts.length; q++) { var p0 = pts[q], p1 = pts[(q + 1) % pts.length]; area2 += p0[0] * p1[1] - p1[0] * p0[1]; }
      var out = area2 > 0 ? -1 : 1, longest = -1, ll = 0;
      for (var k = 0; k < pts.length; k++) { var e0 = pts[k], e1 = pts[(k + 1) % pts.length], el = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]); if (el > ll) { ll = el; longest = k; } }
      var plainWall = kind === 'galpon' || kind === 'garage' || kind === 'industria';
      for (var k = 0; k < pts.length; k++) {
        var a = pts[k], b = pts[(k + 1) % pts.length], ex = b[0] - a[0], ez = b[1] - a[1], len = Math.hypot(ex, ez);
        B.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], k % 2 ? base : shade);
        if (len < 2.5 || plainWall) continue;
        // Windows every ~3 m on each floor, a hair out of the wall; a door in the middle of the longest side.
        var ux = ex / len, uz = ez / len, nx = -uz * out * 0.04, nz = ux * out * 0.04, n = Math.max(1, Math.floor(len / 3.2));
        for (var f = 0; f < floors; f++) for (var w = 0; w < n; w++) {
          var t = (w + 0.5) / n * len, door = f === 0 && k === longest && w === Math.floor(n / 2);
          var hw = door ? 0.5 : 0.6, y0 = f * FLOOR + (door ? 0.02 : 1.0), y1 = f * FLOOR + (door ? 2.1 : 2.2);
          var c0 = [a[0] + ux * (t - hw) + nx, a[1] + uz * (t - hw) + nz], c1 = [a[0] + ux * (t + hw) + nx, a[1] + uz * (t + hw) + nz];
          B.quad([c0[0], y0 - 0.06, c0[1]], [c1[0], y0 - 0.06, c1[1]], [c1[0], y1 + 0.06, c1[1]], [c0[0], y1 + 0.06, c0[1]], frameC);
          var d0 = [c0[0] + ux * 0.07 + nx * 0.5, c0[1] + uz * 0.07 + nz * 0.5], d1 = [c1[0] - ux * 0.07 + nx * 0.5, c1[1] - uz * 0.07 + nz * 0.5];
          B.quad([d0[0], y0, d0[1]], [d1[0], y0, d1[1]], [d1[0], y1, d1[1]], [d0[0], y1, d0[1]], door ? doorC : glassC);
        }
      }
      B.flat(pts, h, roofC);
    });
    if (cityMesh) { scene.remove(cityMesh); cityMesh.geometry.dispose(); }
    cityMesh = B.mesh(); scene.add(cityMesh);
  }

  // ---- Street signs at the corners (the real names, OpenStreetMap) ----
  // Where two named streets meet: a post on the corner with a plate along each street. The plates are drawn
  // once per name (a small picture) and shared.
  var signGroup = null, plates = {}, SIGN = null;
  function plateMat(name) {
    if (plates[name]) return plates[name];
    var c = document.createElement('canvas'); c.width = 256; c.height = 48;
    var x = c.getContext('2d');
    x.fillStyle = '#1f3d6b'; x.fillRect(0, 0, 256, 48);
    x.strokeStyle = '#e8e4da'; x.lineWidth = 3; x.strokeRect(3, 3, 250, 42);
    var t = name.replace(/^(Avenida|Av\.)\s+/i, 'Av. ').toUpperCase(), fs = 26;
    x.font = '700 ' + fs + 'px system-ui, sans-serif';
    while (x.measureText(t).width > 236 && fs > 12) { fs--; x.font = '700 ' + fs + 'px system-ui, sans-serif'; }
    x.fillStyle = '#f2efe6'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 128, 26);
    var tex = new T.CanvasTexture(c); tex.anisotropy = 4;
    return (plates[name] = new T.MeshLambertMaterial({ map: tex })); // one side: the sign has a face each way
  }
  function buildSigns(g, mx, mz) {
    var city = g.city, s = city.scale, r = 160, nodes = new Map();
    if (!SIGN) SIGN = { post: new T.CylinderGeometry(0.04, 0.04, 3.1, 6), plate: new T.PlaneGeometry(1.5, 0.28), postMat: new T.MeshLambertMaterial({ color: 0x2a2c30 }) };
    // The street segments near you, then where two segments of different names meet (or end within 1.5 m of each
    // other: the baked map simplified the lines, so crossings don't always share a point).
    var segs = [];
    city.roads.forEach(function (rd) {
      if (!rd.name) return;
      var b = rd.box || [0, 0, 0, 0];
      if (b[2] / s < mx - r || b[0] / s > mx + r || b[3] / s < mz - r || b[1] / s > mz + r) return;
      for (var k = 1; k < rd.pts.length; k++) {
        var ax = rd.pts[k - 1][0] / s, az = rd.pts[k - 1][1] / s, bx = rd.pts[k][0] / s, bz = rd.pts[k][1] / s;
        if (Math.min(Math.abs(ax - mx), Math.abs(bx - mx)) > r || Math.min(Math.abs(az - mz), Math.abs(bz - mz)) > r) continue;
        segs.push({ name: rd.name, ax: ax, az: az, bx: bx, bz: bz, w: rd.w / s });
      }
    });
    var meet = function (p, q) {
      var rx = p.bx - p.ax, rz = p.bz - p.az, sx = q.bx - q.ax, sz = q.bz - q.az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-6) return null;
      var t = ((q.ax - p.ax) * sz - (q.az - p.az) * sx) / den, u = ((q.ax - p.ax) * rz - (q.az - p.az) * rx) / den;
      var lp = Math.hypot(rx, rz) || 1, lq = Math.hypot(sx, sz) || 1, et = 1.5 / lp, eu = 1.5 / lq;
      if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) return null;
      return [p.ax + rx * t, p.az + rz * t];
    };
    // Only segments whose boxes touch (a 25 m grid keeps it quick).
    var grid = new Map(), G = 25, pairs = new Set();
    segs.forEach(function (sg, i) {
      for (var gx = Math.floor((Math.min(sg.ax, sg.bx) - 2) / G); gx <= Math.floor((Math.max(sg.ax, sg.bx) + 2) / G); gx++)
        for (var gz = Math.floor((Math.min(sg.az, sg.bz) - 2) / G); gz <= Math.floor((Math.max(sg.az, sg.bz) + 2) / G); gz++) {
          var gk = gx + ',' + gz, cell = grid.get(gk) || grid.set(gk, []).get(gk);
          cell.forEach(function (j) { pairs.add(j * 100000 + i); });
          cell.push(i);
        }
    });
    pairs.forEach(function (pk) {
      var p = segs[Math.floor(pk / 100000)], q = segs[pk % 100000];
      if (p.name === q.name) return;
      var at = meet(p, q);
      if (!at) return;
      var key = Math.round(at[0] / 4) + ',' + Math.round(at[1] / 4); // one sign per corner (4 m)
      if (nodes.has(key)) return;
      nodes.set(key, { x: at[0], z: at[1], ways: [{ name: p.name, dx: p.bx - p.ax, dz: p.bz - p.az, w: p.w }, { name: q.name, dx: q.bx - q.ax, dz: q.bz - q.az, w: q.w }] });
    });
    if (signGroup) { scene.remove(signGroup); }
    signGroup = new T.Group();
    nodes.forEach(function (n) {
      if (n.ways.length < 2) return;
      var a = n.ways[0], b = n.ways[1], la = Math.hypot(a.dx, a.dz) || 1, lb = Math.hypot(b.dx, b.dz) || 1;
      // On the corner between the two streets, on the sidewalk.
      var ox = -(a.dx / la + b.dx / lb), oz = -(a.dz / la + b.dz / lb), ol = Math.hypot(ox, oz) || 1, d = Math.max(a.w, b.w) / 2 + 1.2;
      var px = n.x + ox / ol * d, pz = n.z + oz / ol * d;
      var post = new T.Mesh(SIGN.post, SIGN.postMat); post.position.set(px, 1.55, pz); signGroup.add(post);
      [a, b].forEach(function (w, i) {
        // Two faces back to back, so it reads right from both sides of the street.
        [0, Math.PI].forEach(function (turn) {
          var pl = new T.Mesh(SIGN.plate, plateMat(w.name));
          pl.position.set(px, 2.75 + i * 0.32, pz);
          pl.rotation.y = -Math.atan2(w.dz, w.dx) + turn; // along its street
          signGroup.add(pl);
        });
      });
    });
    scene.add(signGroup);
    V.signs = signGroup.children.length; // how many pieces (for checking)
    V.signAt = signGroup.children.filter(function (o) { return o.geometry === SIGN.post; }).map(function (o) { return [o.position.x, o.position.z]; });
  }

  // ---- The house you are in, inside, on your floor ----
  function buildHouse(g, plan, fl) {
    var s = plan.scale, B = new Builder(), y0 = fl * FLOOR, level = L.planLevel(plan, fl), bar = g.barricades || {};
    var floorC = C(0x8a7d66), wallC = C(0xc9c0ae), outC = C(0x9a9184), woodC = C(0x7a5a3a), tallC = C(0x6e5a44), lowC = C(0x8f7a5c), doorC = C(0x5e432a);
    B.flat(plan.outline.map(function (q) { return [q[0] / s, q[1] / s]; }), y0 + 0.03, floorC);
    // Inner walls.
    var walls = fl ? (level.wallsPx || []) : plan.wallsPx;
    walls.forEach(function (w) { B.wall(w[0] / s, w[1] / s, w[2] / s, w[3] / s, 0.14, y0, y0 + 2.6, wallC); });
    // The outer wall, with gaps where its doorways are.
    var gaps = fl ? [] : plan.exitSegsPx.map(function (q) { return q.map(function (v) { return v / s; }); });
    var o = plan.outline.map(function (q) { return [q[0] / s, q[1] / s]; });
    for (var k = 0; k < o.length; k++) {
      var a = o[k], b = o[(k + 1) % o.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1, cut = [];
      gaps.forEach(function (q) {
        var t0 = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (len * len), t1 = ((q[2] - a[0]) * dx + (q[3] - a[1]) * dz) / (len * len);
        var off = Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / len;
        if (off < 0.5) cut.push([Math.min(t0, t1), Math.max(t0, t1)]);
      });
      cut.sort(function (p, q) { return p[0] - q[0]; });
      var t = 0;
      cut.concat([[1, 1]]).forEach(function (c) {
        if (c[0] > t) B.wall(a[0] + dx * t, a[1] + dz * t, a[0] + dx * c[0], a[1] + dz * c[0], 0.22, y0, y0 + 2.8, outC);
        t = Math.max(t, c[1]);
      });
    }
    // Furniture: tall pieces taller.
    var tall = L.data.sight ? L.data.sight.tall : [];
    (level.solidPx || []).forEach(function (q, k) {
      if (!fl && bar[plan.index + ':f:' + k]) return;
      var t = level.furniture[k].t, h = tall.indexOf(t) >= 0 ? 1.9 : t === 'cama' ? 0.55 : 0.85, ux = q.ax, uz = q.ay;
      var x0 = q.x / s - ux * q.hw / s, z0 = q.y / s - uz * q.hw / s, x1 = q.x / s + ux * q.hw / s, z1 = q.y / s + uz * q.hw / s;
      B.wall(x0, z0, x1, z1, 2 * q.hd / s, y0, y0 + h, tall.indexOf(t) >= 0 ? tallC : t === 'cama' ? C(0x8a8fa8) : lowC);
    });
    // Closed doors and planks (js/doors.js, js/barricade.js).
    if (!fl && L.planOpenings) L.planOpenings(plan).forEach(function (op) {
      var q = op.seg.map(function (v) { return v / s; }), st = L.doorState ? L.doorState(g, op) : null, b = bar[op.key];
      if (st && st.closed) B.wall(q[0], q[1], q[2], q[3], 0.08, y0, y0 + 2.1, doorC);
      if (b && b.planks > 0) for (var j = 0; j < b.planks; j++) B.wall(q[0], q[1], q[2], q[3], 0.05, y0 + 0.5 + j * 0.45, y0 + 0.7 + j * 0.45, woodC);
    });
    if (houseMesh) { scene.remove(houseMesh); houseMesh.geometry.dispose(); }
    houseMesh = B.mesh(); scene.add(houseMesh);
    // A ceiling, seen only in first person.
    var Cb = new Builder();
    Cb.flat(plan.outline.map(function (q) { return [q[0] / s, q[1] / s]; }), y0 + 2.75, C(0xcfc6b4));
    if (ceilMesh) { scene.remove(ceilMesh); ceilMesh.geometry.dispose(); }
    ceilMesh = Cb.mesh(); scene.add(ceilMesh);
  }

  // ---- People and zombies ----
  // A figure: torso, head, two arms and two legs hung from the shoulders and hips (they swing when it walks).
  // A zombie leans forward with its arms out. Simple shapes until the Blender models.
  var GEO = null;
  function limb(geo, mat, x, y) {
    var pivot = new T.Group(), m = new T.Mesh(geo, mat);
    m.position.y = -geo.parameters.height / 2; pivot.add(m); pivot.position.set(x, y, 0);
    return pivot;
  }
  function figure(color, zombie) {
    if (!GEO) GEO = { torso: new T.BoxGeometry(0.42, 0.6, 0.24), head: new T.SphereGeometry(0.15, 12, 10), arm: new T.BoxGeometry(0.11, 0.6, 0.11),
      leg: new T.BoxGeometry(0.15, 0.8, 0.15), nose: new T.BoxGeometry(0.06, 0.05, 0.1) };
    var gr = new T.Group(), body = new T.Group(), mat = new T.MeshLambertMaterial({ color: color }), skin = new T.MeshLambertMaterial({ color: zombie ? 0x8a9a6a : 0xc99b7a });
    var pants = new T.MeshLambertMaterial({ color: zombie ? 0x3a3530 : 0x2e3238 });
    var torso = new T.Mesh(GEO.torso, mat); torso.position.y = 1.1; body.add(torso);
    var head = new T.Mesh(GEO.head, skin); head.position.y = 1.56; body.add(head);
    var nose = new T.Mesh(GEO.nose, skin); nose.position.set(0, 1.56, 0.15); body.add(nose); // which way it faces
    var armL = limb(GEO.arm, mat, -0.27, 1.38), armR = limb(GEO.arm, mat, 0.27, 1.38);
    var legL = limb(GEO.leg, pants, -0.1, 0.8), legR = limb(GEO.leg, pants, 0.1, 0.8);
    body.add(armL, armR); gr.add(body, legL, legR);
    if (zombie) { body.rotation.x = 0.3; armL.rotation.x = armR.rotation.x = -1.3; }
    gr.userData = { mat: mat, armL: armL, armR: armR, legL: legL, legR: legR, zombie: zombie, phase: Math.random() * 6, lx: null, lz: null };
    scene.add(gr);
    return gr;
  }
  // Walking: legs and arms swing as far as it moved since the last frame.
  function stride(f, x, z, near, dt) {
    var u = f.userData, d = u.lx === null ? 0 : Math.hypot(x - u.lx, z - u.lz);
    u.lx = x; u.lz = z;
    if (u.model) { play(f, near ? 'golpe' : d > 0.003 ? 'caminar' : 'quieto'); u.mixer.update(dt); return; }
    u.phase += Math.min(d, 0.5) * 4.5;
    var moving = d > 0.005, sw = moving ? Math.sin(u.phase) * 0.6 : 0;
    u.legL.rotation.x = sw; u.legR.rotation.x = -sw;
    if (!u.zombie) { u.armL.rotation.x = -sw * 0.8; u.armR.rotation.x = sw * 0.8; }
    else { u.armL.rotation.x = -1.3 + sw * 0.15; u.armR.rotation.x = -1.3 - sw * 0.15; }
  }
  function place(obj, key, color, zombie, x, z, y, face, dim, near, dt) {
    var f = figures.get(obj);
    if (!f) { f = (zombie && modelFigure('zombi')) || figure(color, zombie); figures.set(obj, f); }
    f.position.set(x, y, z); f.rotation.y = -face + Math.PI / 2;
    stride(f, x, z, near, dt);
    f.visible = true;
    if (f.userData.mat) { f.userData.mat.opacity = dim ? 0.35 : 1; f.userData.mat.transparent = !!dim; }
    seen.add(obj);
  }

  // ---- Each frame ----
  V.render = function (g, W, H) {
    if (!V.on || !init() || !g || !g.city) return;
    var city = g.city, s = city.scale, p = g.player, px = p.x / s, pz = p.y / s, py = (p.z || p.floor || 0) * FLOOR;
    if (cv.width !== W || cv.height !== H) { R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    // The house you are in (drawn inside) and the city around (rebuilt when you walk far or go in or out).
    // V.cinema (promo shots and videos): no house opened up inside, and you aren't in the picture.
    var here = L.planHere && !V.cinema ? L.planHere(city, p) : null, fl = p.floor || 0, hk = here ? here.index + ':' + fl + ':' + JSON.stringify(g.barricades || {}).length : '';
    if (!cityAt || Math.hypot(px - cityAt.x, pz - cityAt.z) > 90 || cityAt.skip !== (here ? here.index : -1)) { buildCity(g, px, pz, here ? here.index : -1); buildSigns(g, px, pz); cityAt = { x: px, z: pz, skip: here ? here.index : -1 }; }
    if (hk !== houseKey) { houseKey = hk; if (here) buildHouse(g, here, fl); else { if (houseMesh) { scene.remove(houseMesh); houseMesh = null; } if (ceilMesh) { scene.remove(ceilMesh); ceilMesh = null; } } }
    if (ceilMesh) ceilMesh.visible = V.fp;
    landmarks(g, px, pz, here);
    if (L.ui.current && V.fp) unlock(); // a window open: the mouse is yours
    // People, zombies, you.
    loadModel('zombi');
    var now = performance.now(), fdt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 1 / 60; lastT = now;
    seen.clear();
    var aim = V.fp ? V.yaw : p.aim !== undefined ? p.aim : Math.atan2(p.dirY || 0, p.dirX || 1);
    place(p, 'p', 0x4d5646, false, px, pz, py, aim, false, false, fdt);
    if (V.fp || V.cinema) figures.get(p).visible = false; // you don't see yourself
    // Only what you see (as in 2D: your cone, nothing in between, as far as the light lets you; js/sight.js).
    var reach = L.sightReach ? L.sightReach(g) : Infinity;
    var sees = L.canSee && L.data.sight ? function (x, y, f) { return L.canSee(city, p, aim, x, y, f) && (Math.hypot(x - p.x, y - p.y) <= reach || (L.lightAt && L.lightAt(g, x, y, f) > 0.35)); } : function () { return true; };
    // The promo shots show only the city: no zombies and no people (the user: "vendelo como un mapa en 3D").
    (V.cinema ? [] : g.enemies).forEach(function (e) {
      if (e.dead) return;
      if (Math.hypot(e.x / s - px, e.y / s - pz) > 70 || !sees(e.x, e.y, e.floor || 0)) return;
      var hit = Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r + 0.3 * s && (e.floor || 0) === fl; // touching you: it swipes
      place(e, 'e', 0x5a3a3a, true, e.x / s, e.y / s, (e.floor || 0) * FLOOR, e.face !== undefined ? e.face : Math.atan2(p.y - e.y, p.x - e.x), (e.floor || 0) !== fl, hit, fdt);
    });
    (V.cinema ? [] : g.people || []).forEach(function (q) {
      if (q.dead || q.mode === 'travel' || Math.hypot(q.x / s - px, q.y / s - pz) > 70 || !sees(q.x, q.y, q.floor || 0)) return;
      place(q, 'q', parseInt((q.coat || '#6a5a48').slice(1), 16), false, q.x / s, q.y / s, (q.floor || 0) * FLOOR, Math.atan2(q.dirY || 0, q.dirX || 1), (q.floor || 0) !== fl, false, fdt);
    });
    figures.forEach(function (f, obj) { if (!seen.has(obj)) { if (obj.dead || obj.gone || obj.mode === 'travel') { scene.remove(f); figures.delete(obj); } else f.visible = false; } });
    // Light: day and night, the flashlight.
    var k = L.clockOf(g), light = k.light, night = new T.Color(0x05060a), day = new T.Color(0x8d98a2);
    var sky = night.clone().lerp(day, light);
    scene.background = sky; scene.fog.color = sky;
    scene.fog.near = V.cinema ? 70 : 45; scene.fog.far = V.cinema ? 225 : 160; // the promo shots see farther (as far as the city is built)
    hemi.intensity = 0.12 + 0.6 * light; sun.intensity = 0.85 * light;
    sun.position.set(px + 30, 70, pz + 20); sun.target.position.set(px, 0, pz);
    var fon = p.flashlight && p.flashlight.on;
    flash.intensity = fon ? 2.2 : 0;
    flash.position.set(px, py + 1.4, pz);
    flash.target.position.set(px + Math.cos(aim) * 10, py + (V.fp ? EYE + Math.sin(V.pitch) * 10 : 0.2), pz + Math.sin(aim) * 10);
    // The camera: behind and above, looking north, as the 2D one (WASD moves the same way).
    if (V.cam) {
      // A camera placed by hand (the promo video, tools/capture-server.js): { pos: [x, y, z], look: [x, y, z], fov }.
      if (cam.fov !== (V.cam.fov || 55)) { cam.fov = V.cam.fov || 55; cam.updateProjectionMatrix(); }
      cam.position.set(V.cam.pos[0], V.cam.pos[1], V.cam.pos[2]);
      cam.lookAt(V.cam.look[0], V.cam.look[1], V.cam.look[2]);
    } else if (V.fp) {
      // At your eyes, looking where you face.
      if (cam.fov !== 72) { cam.fov = 72; cam.updateProjectionMatrix(); }
      cam.position.set(px, py + EYE, pz);
      cam.lookAt(px + Math.cos(V.yaw) * Math.cos(V.pitch), py + EYE + Math.sin(V.pitch), pz + Math.sin(V.yaw) * Math.cos(V.pitch));
    } else {
      if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
      var tl = V.tilt * Math.PI / 180;
      if (V.around !== undefined) {
        // Turned (the walk, js/view/paseo.js): behind you, looking the way V.around points, a little ahead of you.
        var ca = Math.cos(V.around), sa = Math.sin(V.around), back = V.dist * Math.cos(tl);
        cam.position.set(px - ca * back, py + V.dist * Math.sin(tl), pz - sa * back);
        cam.lookAt(px + ca * 6, py + 0.8, pz + sa * 6);
      } else {
        cam.position.set(px, py + V.dist * Math.sin(tl), pz + V.dist * Math.cos(tl));
        cam.lookAt(px, py + 0.8, pz);
      }
    }
    R.render(scene, cam);
  };

  // Where the mouse points, on the floor you stand on: { x, y } in px of the world (for aiming).
  var ray = null;
  V.pick = function (g, mx, my, W, H) {
    if (!R || !cam) return null;
    var p = g.player, s = g.city.scale, py = (p.z || p.floor || 0) * FLOOR + 1.0;
    ray = ray || new T.Raycaster();
    ray.setFromCamera(new T.Vector2(mx / W * 2 - 1, -(my / H) * 2 + 1), cam);
    var o = ray.ray.origin, d = ray.ray.direction;
    if (Math.abs(d.y) < 1e-6) return null;
    var t = (py - o.y) / d.y;
    if (t < 0) return null;
    return { x: (o.x + d.x * t) * s, y: (o.z + d.z * t) * s };
  };
})(this.Lluvia = this.Lluvia || {});
