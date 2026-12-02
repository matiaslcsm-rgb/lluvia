// The 3D view of the plan, with three.js (lib/three.min.js, r147). Two cameras: "orbit" turns around a point
// (drag to turn, right drag to slide, wheel to zoom) and "free" flies or walks (WASD, mouse to look). Items can be
// picked and dragged on the ground here too. Plan (x, y) maps to 3D (x, z); y is up.
(function (root) {
  'use strict';
  const P = root.Planeta, T = root.THREE;
  const RAD = Math.PI / 180;
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

  const geo = {};
  function geos() {
    if (geo.box) return geo;
    geo.box = new T.BoxGeometry(1, 1, 1);
    geo.cyl = new T.CylinderGeometry(0.5, 0.5, 1, 28);
    geo.post = new T.CylinderGeometry(0.5, 0.5, 1, 8);
    geo.sphere = new T.SphereGeometry(0.5, 16, 12);
    geo.cone = new T.ConeGeometry(0.5, 1, 18);
    geo.pyr = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true); geo.pyr.rotateY(Math.PI / 4);
    geo.star = new T.OctahedronGeometry(0.5);
    geo.bulb = new T.SphereGeometry(0.06, 8, 6);
    geo.edges = new T.EdgesGeometry(geo.box);
    return geo;
  }

  const mats = new Map();
  function mat(color, opt) {
    const key = color + (opt ? JSON.stringify(opt) : '');
    let m = mats.get(key);
    if (m) return m;
    if (opt && opt.basic) m = new T.MeshBasicMaterial({ color });
    else m = new T.MeshLambertMaterial({ color });
    if (opt && opt.emissive) { m.emissive = new T.Color(opt.emissive); m.emissiveIntensity = opt.ei || 1; }
    if (opt && opt.opacity != null) { m.transparent = true; m.opacity = opt.opacity; m.depthWrite = opt.opacity > 0.6; }
    if (opt && opt.side) m.side = T.DoubleSide;
    mats.set(key, m);
    return m;
  }

  function View3D(canvas, app) {
    geos();
    this.c = canvas;
    this.app = app;
    this.r = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: true });
    this.r.outputEncoding = T.sRGBEncoding;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(55, 1, 0.1, 5000);

    this.hemi = new T.HemisphereLight(0xe8f2ff, 0x5d6f3c, 0.8);
    this.sun = new T.DirectionalLight(0xffffff, 0.85);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    const ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshLambertMaterial({ color: '#8aa96a' }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;

    this.items = new T.Group(); this.scene.add(this.items);
    this.sel = new T.Group(); this.scene.add(this.sel);
    this.lamps = new T.Group(); this.scene.add(this.lamps);
    this.groups = new Map();
    this.env = '';
    this.bgMesh = null; this.bgSrc = null;

    this.mode = 'orbit';
    this.orbit = { tx: 50, tz: 35, dist: 95, yaw: 0.5, pitch: 0.75 };
    this.free = { x: 50, y: 1.65, z: 80, yaw: 0, pitch: -0.1 };
    this.walk = false;
    this.keys = new Set();
    this.drag = null;
    this.ray = new T.Raycaster();
    this.needSync = true;
    this.lastT = 0;

    this.bind();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (t) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (t - this.lastT) / 1000));
      this.lastT = t;
      if (!this.visible() || !this.app.plan) return;
      if (this.needSync) { this.needSync = false; this.sync(); }
      this.step(dt);
      this.applyCamera();
      this.r.render(this.scene, this.cam);
    };
    requestAnimationFrame(loop);
  }

  View3D.prototype.visible = function () { return this.c.offsetParent !== null && this.c.clientWidth > 2; };
  View3D.prototype.refresh = function () { this.needSync = true; };

  View3D.prototype.resize = function () {
    const w = Math.max(1, this.c.clientWidth), h = Math.max(1, this.c.clientHeight);
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  };

  // ---------- Building the scene ----------

  function add(g, geom, color, opt, sx, sy, sz, x, y, z) {
    const m = new T.Mesh(geom, mat(color, opt));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = !(opt && opt.noShadow);
    m.receiveShadow = true;
    g.add(m);
    return m;
  }
  // A box standing on `y` (bottom), centered on (x, z) in the item's frame.
  function box(g, w, h, d, x, y, z, color, opt) { return add(g, geo.box, color, opt, w, h, d, x, y + h / 2, z); }
  const flat = { noShadow: true };

  function canvasTex(draw, w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const tx = new T.CanvasTexture(cv);
    tx.encoding = T.sRGBEncoding;
    tx.anisotropy = 4;
    return tx;
  }

  View3D.prototype.label = function (g, text, y, size) {
    const tx = canvasTex((ctx, w, h) => {
      ctx.font = '600 56px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineJoin = 'round';
      ctx.strokeText(text, w / 2, h / 2); ctx.fillStyle = '#fff'; ctx.fillText(text, w / 2, h / 2);
    }, 512, 96);
    const m = new T.SpriteMaterial({ map: tx, depthTest: false, transparent: true });
    const sp = new T.Sprite(m);
    sp.scale.set(size * 5.33, size, 1);
    sp.position.set(0, y, 0);
    sp.renderOrder = 10;
    sp.userData.noPick = true;
    g.add(sp);
    g.userData.dispose.push(tx, m);
  };

  // Parts drawn many times (chairs, trestles) go in instanced meshes: one draw for all of them.
  function instanced(g, color, parts) {
    if (!parts.length) return;
    const im = new T.InstancedMesh(geo.box, mat(color), parts.length);
    const m = new T.Matrix4();
    parts.forEach(([pos, q, scale], i) => { m.compose(pos, q, scale); im.setMatrixAt(i, m); });
    im.castShadow = true; im.receiveShadow = true;
    g.add(im);
    g.userData.dispose.push(im);
  }

  // Black plastic patio chairs: seat, a back leaning a little, four legs. The back is away from the table.
  function chairsInstanced(g, chairs, color) {
    if (!chairs.length) return;
    const up = new T.Vector3(0, 1, 0), side = new T.Vector3(1, 0, 0);
    const seats = [], backs = [], legs = [];
    const at = (ch, q, x, y, z) => new T.Vector3(x, y, z).applyQuaternion(q).add(new T.Vector3(ch.x, 0, ch.y));
    for (const ch of chairs) {
      const q = new T.Quaternion().setFromAxisAngle(up, -(ch.a + Math.PI / 2));
      seats.push([at(ch, q, 0, 0.44, 0), q, new T.Vector3(0.44, 0.035, 0.42)]);
      const qb = q.clone().multiply(new T.Quaternion().setFromAxisAngle(side, 0.16));
      backs.push([at(ch, q, 0, 0.67, 0.22), qb, new T.Vector3(0.42, 0.42, 0.035)]);
      for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) legs.push([at(ch, q, lx, 0.22, lz), q, new T.Vector3(0.035, 0.44, 0.035)]);
    }
    instanced(g, color, seats);
    instanced(g, color, backs);
    instanced(g, P.shade(color, 0.08), legs);
  }

  // Tablones on trestles: a board on top and, under each end, a caballete opened like an A.
  function trestles(g, segs, d, color) {
    const q0 = new T.Quaternion(), side = new T.Vector3(1, 0, 0);
    const boards = [], legs = [], bars = [];
    for (const [x0, x1] of segs) {
      const len = x1 - x0 - 0.02, cx = (x0 + x1) / 2;
      boards.push([new T.Vector3(cx, 0.73, 0), q0, new T.Vector3(len, 0.035, d)]);
      for (const ex of [x0 + 0.35, x1 - 0.35]) {
        bars.push([new T.Vector3(ex, 0.69, 0), q0, new T.Vector3(0.07, 0.05, d * 0.9)]);
        for (const s of [-1, 1]) {
          const q = new T.Quaternion().setFromAxisAngle(side, s * 0.2);
          legs.push([new T.Vector3(ex, 0.34, s * d * 0.32), q, new T.Vector3(0.05, 0.7, 0.05)]);
        }
      }
    }
    instanced(g, color, boards);
    instanced(g, '#6b5640', bars);
    instanced(g, '#6b5640', legs);
  }

  View3D.prototype.build = function (it) {
    const t = P.typeOf(it), app = this.app;
    const g = new T.Group();
    g.userData = { id: it.id, dispose: [] };
    const col = it.color || t.color, w = it.w, d = it.d, h = it.h, hw = w / 2, hd = d / 2;
    const zy = t.layer === 0 ? 0.005 : t.layer * 0.02;
    const roofOpt = (base) => (app.showRoofs ? base : { ...base, opacity: 0.18, noShadow: true });
    switch (t.shape) {
      case 'zone': box(g, w, 0.02, d, 0, zy - 0.02, 0, col, flat); break;
      case 'parking': {
        box(g, w, 0.02, d, 0, zy - 0.02, 0, col, flat);
        if (d >= 9) for (let x = -hw; x <= hw + 0.01; x += 2.5) { box(g, 0.1, 0.004, 5, x, zy, -hd + 2.5, '#f4f4f4', flat); box(g, 0.1, 0.004, 5, x, zy, hd - 2.5, '#f4f4f4', flat); }
        break;
      }
      case 'field': {
        box(g, w, 0.02, d, 0, zy - 0.02, 0, col, flat);
        const m = 0.6, lw = 0.12, white = '#f6f6f6';
        box(g, w - 2 * m, 0.004, lw, 0, zy, -hd + m, white, flat); box(g, w - 2 * m, 0.004, lw, 0, zy, hd - m, white, flat);
        box(g, lw, 0.004, d - 2 * m, -hw + m, zy, 0, white, flat); box(g, lw, 0.004, d - 2 * m, hw - m, zy, 0, white, flat);
        box(g, lw, 0.004, d - 2 * m, 0, zy, 0, white, flat);
        const r = Math.min(3, d * 0.15), ring = new T.RingGeometry(r - lw / 2, r + lw / 2, 48);
        const rm = new T.Mesh(ring, mat(white, flat)); rm.rotation.x = -Math.PI / 2; rm.position.y = zy + 0.004; g.add(rm); g.userData.dispose.push(ring);
        // goals
        for (const s of [-1, 1]) {
          const gx = s * (hw - m);
          for (const z of [-1.5, 1.5]) add(g, geo.post, '#ffffff', null, 0.08, 2, 0.08, gx, 1, z);
          add(g, geo.box, '#ffffff', null, 0.08, 0.08, 3.08, gx, 2, 0);
        }
        break;
      }
      case 'pool': {
        const m = Math.min(0.6, w * 0.08, d * 0.08), rim = '#e4e7e9';
        box(g, w, 0.25, m, 0, 0, -hd + m / 2, rim); box(g, w, 0.25, m, 0, 0, hd - m / 2, rim);
        box(g, m, 0.25, d - 2 * m, -hw + m / 2, 0, 0, rim); box(g, m, 0.25, d - 2 * m, hw - m / 2, 0, 0, rim);
        box(g, w - 2 * m, 0.02, d - 2 * m, 0, 0.01, 0, P.shade(col, -0.35), flat);
        box(g, w - 2 * m, 0.02, d - 2 * m, 0, 0.16, 0, col, { noShadow: true, opacity: 0.75 });
        break;
      }
      case 'building': {
        const th = 0.25, gap = Math.min(2.2, w * 0.4), wall = col, door = Math.min(2.3, h * 0.8);
        box(g, w, 0.02, d, 0, zy - 0.02, 0, P.shade(col, -0.12), flat);
        box(g, w, h, th, 0, 0, -hd + th / 2, wall);
        box(g, th, h, d, -hw + th / 2, 0, 0, wall);
        box(g, th, h, d, hw - th / 2, 0, 0, wall);
        const L = (w - gap) / 2;
        box(g, L, h, th, -(gap / 2 + L / 2), 0, hd - th / 2, wall);
        box(g, L, h, th, gap / 2 + L / 2, 0, hd - th / 2, wall);
        if (h > door + 0.1) box(g, gap, h - door, th, 0, door, hd - th / 2, wall);
        if (app.showRoofs) box(g, w + 0.4, 0.25, d + 0.4, 0, h, 0, '#9b4a3c');
        break;
      }
      case 'roof': {
        box(g, w, 0.02, d, 0, zy - 0.02, 0, '#d8c3a5', flat);
        for (const [x, z] of P.posts(w, d)) add(g, geo.post, P.shade(col, -0.3), null, 0.24, h, 0.24, x, h / 2, z);
        box(g, w + 0.8, 0.2, d + 0.8, 0, h, 0, col, roofOpt({}));
        break;
      }
      case 'tent': {
        const k = P.modules(it), mw = w / k, rh = h * 0.28;
        // without roofs a tent still shows, see-through, so its color reads from above
        const roofOpt = (base) => (app.showRoofs ? base : { ...base, opacity: 0.45, noShadow: true });
        for (const [x, z] of P.tentPosts(it)) add(g, geo.post, '#9a9a9a', null, 0.1, h * 0.72, 0.1, x, h * 0.36, z);
        for (let i = 0; i < k; i++) add(g, geo.pyr, col, roofOpt({ side: true }), mw, rh, d, -hw + mw * (i + 0.5), h * 0.72 + rh / 2, 0);
        box(g, w, 0.3, 0.02, 0, h * 0.72 - 0.3, -hd, col, roofOpt({ side: true })); box(g, w, 0.3, 0.02, 0, h * 0.72 - 0.3, hd, col, roofOpt({ side: true }));
        box(g, 0.02, 0.3, d, -hw, h * 0.72 - 0.3, 0, col, roofOpt({ side: true })); box(g, 0.02, 0.3, d, hw, h * 0.72 - 0.3, 0, col, roofOpt({ side: true }));
        break;
      }
      case 'wall': box(g, w, h, d, 0, 0, 0, col); break;
      case 'gate': {
        box(g, 0.4, h + 0.3, Math.max(0.4, d), -hw, 0, 0, col); box(g, 0.4, h + 0.3, Math.max(0.4, d), hw, 0, 0, col);
        const n = Math.max(2, Math.round(w / 0.15));
        for (let i = 1; i < n; i++) box(g, 0.03, h * 0.9, 0.03, -hw + (w * i) / n, 0.05, 0, '#2a2a2a');
        box(g, w, 0.06, 0.05, 0, h * 0.9, 0, '#2a2a2a'); box(g, w, 0.06, 0.05, 0, 0.15, 0, '#2a2a2a');
        break;
      }
      case 'tree': {
        add(g, geo.cyl, '#6b4a2b', null, 0.36, h * 0.45, 0.36, 0, h * 0.225, 0);
        add(g, geo.sphere, col, null, w, h * 0.65, d, 0, h * 0.62, 0);
        add(g, geo.sphere, P.shade(col, 0.1), null, w * 0.6, h * 0.4, d * 0.6, w * 0.15, h * 0.82, -d * 0.1);
        break;
      }
      case 'planter': {
        box(g, w, h, d, 0, 0, 0, '#7a5a3a');
        const n = Math.max(1, Math.round(w / Math.max(0.3, d)));
        for (let i = 0; i < n; i++) add(g, geo.sphere, col, null, Math.min(d, w / n) * 0.9, 0.6, Math.min(d, w / n) * 0.9, -hw + (w * (i + 0.5)) / n, h + 0.2, 0);
        break;
      }
      case 'roundTable':
      case 'rectTable': {
        if (t.shape === 'roundTable') {
          add(g, geo.cyl, col, null, w, 0.74, d, 0, 0.37, 0);
          add(g, geo.cyl, P.shade(col, -0.06), null, w + 0.04, 0.02, d + 0.04, 0, 0.75, 0);
        } else if (t.trestle) {
          trestles(g, [[-hw, hw]], d, col);
        } else {
          box(g, w, 0.74, d, 0, 0, 0, col);
        }
        if (!t.trestle) {
          // a small red centerpiece with a candle
          add(g, geo.cyl, '#b3202a', null, 0.22, 0.08, 0.22, 0, 0.8, 0);
          add(g, geo.cyl, '#fff3c4', app.night ? { emissive: '#ffb347', ei: 1.5 } : null, 0.05, 0.16, 0.05, 0, 0.92, 0);
        }
        chairsInstanced(g, P.chairs(it), '#1e1e1e');
        if (app.show3dLabels && it.label) this.label(g, (/^Mesa (\d+)$/.exec(it.label) || [])[1] || it.label, 1.7, 0.45);
        break;
      }
      case 'tableRow': {
        trestles(g, P.rowTablones(it), d, col);
        chairsInstanced(g, P.chairs(it), '#1e1e1e');
        if (app.show3dLabels && it.label) this.label(g, it.label, 2, 0.8);
        break;
      }
      case 'chair': chairsInstanced(g, [{ x: 0, y: 0, a: -Math.PI / 2 }], col); break;
      case 'lounge': {
        const dk = P.shade(col, -0.2);
        box(g, w, 0.45, 0.8, 0, 0, -hd + 0.4, col); box(g, w, 0.4, 0.2, 0, 0.45, -hd + 0.1, dk);
        box(g, 0.8, 0.45, d - 0.8, -hw + 0.4, 0, 0.4, col); box(g, 0.8, 0.45, d - 0.8, hw - 0.4, 0, 0.4, col);
        box(g, 1, 0.4, 0.6, 0, 0, hd - 0.8, '#8a6a4a');
        break;
      }
      case 'stage': {
        box(g, w, h, d, 0, 0, 0, col);
        box(g, w, 0.02, d, 0, h, 0, P.shade(col, 0.2), flat);
        if (h > 0.3) box(g, Math.min(1.6, w * 0.3), h / 2, 0.4, hw * 0.6, 0, hd + 0.2, P.shade(col, 0.1));
        break;
      }
      case 'dance': {
        const tx = canvasTex((ctx, cw, ch) => {
          ctx.fillStyle = col; ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = P.shade(col, 0.2); ctx.fillRect(0, 0, cw / 2, ch / 2); ctx.fillRect(cw / 2, ch / 2, cw / 2, ch / 2);
        }, 64, 64);
        tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(w / 2, d / 2); tx.magFilter = T.NearestFilter;
        const m = new T.MeshLambertMaterial({ map: tx });
        if (app.night) { m.emissive = new T.Color('#3a2a60'); m.emissiveIntensity = 0.6; }
        const mesh = new T.Mesh(geo.box, m); mesh.scale.set(w, 0.02, d); mesh.position.y = zy; mesh.receiveShadow = true; g.add(mesh);
        g.userData.dispose.push(tx, m);
        break;
      }
      case 'speaker': {
        box(g, w, h, d, 0, 0, 0, col);
        add(g, geo.cyl, '#444', flat, Math.min(w, h) * 0.6, 0.02, Math.min(w, h) * 0.6, 0, h * 0.35, d / 2 + 0.01).rotation.x = Math.PI / 2;
        break;
      }
      case 'screen': {
        add(g, geo.post, '#333', null, 0.08, h, 0.08, -hw + 0.1, h / 2, 0); add(g, geo.post, '#333', null, 0.08, h, 0.08, hw - 0.1, h / 2, 0);
        const sh = Math.max(0.5, h - 1.1);
        box(g, w, sh, 0.08, 0, h - sh, 0, '#1b1b1b');
        box(g, w - 0.12, sh - 0.12, 0.02, 0, h - sh + 0.06, 0.05, '#3a7bd5', { emissive: '#2a6ab8', ei: app.night ? 1 : 0.35, noShadow: true });
        break;
      }
      case 'lights': {
        const sag = Math.min(0.8, w * 0.04), y0 = h;
        add(g, geo.post, '#555', null, 0.1, h + 0.2, 0.1, -hw, (h + 0.2) / 2, 0); add(g, geo.post, '#555', null, 0.1, h + 0.2, 0.1, hw, (h + 0.2) / 2, 0);
        const n = Math.max(2, Math.min(300, Math.round(w / 0.5)));
        const pts = [], bulbs = new T.InstancedMesh(geo.bulb, mat(col, { basic: true }), n + 1), m = new T.Matrix4();
        for (let i = 0; i <= n; i++) {
          const x = -hw + (w * i) / n, u = (2 * x) / w, y = y0 - sag * (1 - u * u);
          pts.push(new T.Vector3(x, y, 0));
          m.makeTranslation(x, y - 0.08, 0); bulbs.setMatrixAt(i, m);
        }
        const lg = new T.BufferGeometry().setFromPoints(pts);
        const line = new T.Line(lg, new T.LineBasicMaterial({ color: '#333' }));
        g.add(line, bulbs);
        g.userData.dispose.push(lg, line.material, bulbs);
        break;
      }
      case 'grill': {
        box(g, w, h * 0.85, d, 0, 0, 0, col);
        box(g, w * 0.96, 0.02, d * 0.9, 0, h * 0.85, 0, '#888', flat);
        box(g, Math.min(0.8, w * 0.3), 1.6, Math.min(0.6, d * 0.6), -hw + 0.4, h * 0.85, -hd * 0.5, '#5a5a5a');
        break;
      }
      case 'bin': add(g, geo.cyl, col, null, w, h, d, 0, h / 2, 0); break;
      case 'gifts': {
        box(g, w, h, d, 0, 0, 0, '#f2efe8');
        const cols = ['#c0392b', '#2c7a3f', '#d4a017', '#2f6fb0'], n = Math.max(1, Math.floor(w / 0.45));
        for (let i = 0; i < n; i++) { const s = 0.28 + (i % 3) * 0.06; box(g, s, s, s, -hw + 0.08 + ((i + 0.5) * (w - 0.16)) / n, h, 0, cols[i % 4]); }
        break;
      }
      case 'car': {
        box(g, w, h * 0.5, d, 0, 0.2, 0, col);
        box(g, w * 0.5, h * 0.35, d * 0.88, -w * 0.05, 0.2 + h * 0.5, 0, P.shade(col, -0.35));
        for (const [x, z] of [[-hw * 0.65, -hd], [hw * 0.65, -hd], [-hw * 0.65, hd], [hw * 0.65, hd]]) add(g, geo.cyl, '#1a1a1a', null, 0.6, 0.22, 0.6, x, 0.3, z).rotation.x = Math.PI / 2;
        break;
      }
      case 'xmas': {
        add(g, geo.cyl, '#6b4a2b', null, 0.2, 0.4, 0.2, 0, 0.2, 0);
        add(g, geo.cone, col, null, w, h * 0.45, d, 0, 0.3 + h * 0.225, 0);
        add(g, geo.cone, P.shade(col, 0.08), null, w * 0.76, h * 0.38, d * 0.76, 0, h * 0.42 + h * 0.19, 0);
        add(g, geo.cone, P.shade(col, 0.16), null, w * 0.5, h * 0.3, d * 0.5, 0, h * 0.64 + h * 0.15, 0);
        add(g, geo.star, '#ffd23f', { emissive: '#ffb000', ei: app.night ? 1.2 : 0.4 }, 0.35, 0.35, 0.12, 0, h + 0.12, 0);
        const cols = ['#e74c3c', '#f1c40f', '#3498db', '#ecf0f1'];
        for (let i = 0; i < 18; i++) {
          const a = i * 2.39, f = (i % 6) / 6, y = 0.45 + f * h * 0.8, r = (w / 2) * (1 - f * 0.85) * 0.9;
          add(g, geo.sphere, cols[i % 4], { emissive: cols[i % 4], ei: app.night ? 0.9 : 0.1 }, 0.12, 0.12, 0.12, Math.cos(a) * r, y, Math.sin(a) * r);
        }
        break;
      }
      case 'text': {
        const str = it.label || ' ';
        const tx = canvasTex((ctx, cw, ch) => {
          ctx.font = '700 80px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineJoin = 'round'; ctx.strokeText(str, cw / 2, ch / 2);
          ctx.fillStyle = col; ctx.fillText(str, cw / 2, ch / 2);
        }, Math.min(4096, Math.max(128, Math.ceil(str.length * 48 + 40))), 120);
        const m = new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false });
        const pg = new T.PlaneGeometry(1, 1);
        const mesh = new T.Mesh(pg, m);
        mesh.scale.set(Math.max(1, str.length * 48 + 40) / 120 * d * 0.85, d * 1.3, 1);
        mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.09;
        g.add(mesh);
        g.userData.dispose.push(tx, m, pg);
        break;
      }
      default: box(g, w, Math.max(0.05, h), d, 0, 0, 0, col);
    }
    if (app.show3dLabels && !t.table && it.label && t.shape !== 'text') {
      const top = t.shape === 'building' || t.shape === 'roof' || t.shape === 'tent' ? h + 1.5 : Math.max(h, 0.2) + 0.8;
      this.label(g, it.label, top, t.layer <= 2 ? 1 : 0.45);
    }
    g.traverse((o) => { o.userData.id = it.id; });
    return g;
  };

  View3D.prototype.place = function (g, it) {
    g.position.set(it.x, 0, it.y);
    g.rotation.y = -it.rot * RAD;
  };

  View3D.prototype.drop = function (entry) {
    this.items.remove(entry.g);
    for (const d of entry.g.userData.dispose) d.dispose();
  };

  View3D.prototype.sync = function () {
    const app = this.app, plan = app.plan;
    const env = `${app.showRoofs}|${app.night}|${app.show3dLabels}`;
    if (env !== this.env) {
      for (const e of this.groups.values()) this.drop(e);
      this.groups.clear();
      this.env = env;
    }
    const seen = new Set();
    for (const it of plan.items) {
      seen.add(it.id);
      const { x, y, rot, ...rest } = it;
      const sig = JSON.stringify(rest);
      let e = this.groups.get(it.id);
      if (e && e.sig !== sig) { this.drop(e); e = null; }
      if (!e) {
        e = { g: this.build(it), sig };
        this.items.add(e.g);
        this.groups.set(it.id, e);
      }
      this.place(e.g, it);
    }
    for (const [id, e] of this.groups) if (!seen.has(id)) { this.drop(e); this.groups.delete(id); }
    this.syncBg();
    this.syncLight();
    this.syncSelection();
  };

  View3D.prototype.syncBg = function () {
    const bg = this.app.plan.bg;
    if (!bg) { if (this.bgMesh) { this.scene.remove(this.bgMesh); this.bgMesh.material.map.dispose(); this.bgMesh.material.dispose(); this.bgMesh = null; this.bgSrc = null; } return; }
    if (this.bgSrc !== bg.src) {
      if (this.bgMesh) { this.scene.remove(this.bgMesh); this.bgMesh.material.map.dispose(); this.bgMesh.material.dispose(); }
      const tx = new T.TextureLoader().load(bg.src);
      tx.encoding = T.sRGBEncoding; tx.anisotropy = 8;
      const m = new T.MeshLambertMaterial({ map: tx, transparent: true, depthWrite: false });
      this.bgMesh = new T.Mesh(new T.PlaneGeometry(1, 1), m);
      this.bgMesh.rotation.x = -Math.PI / 2;
      this.bgMesh.receiveShadow = true;
      this.bgMesh.renderOrder = -1;
      this.scene.add(this.bgMesh);
      this.bgSrc = bg.src;
    }
    const h = bg.w * bg.aspect;
    this.bgMesh.scale.set(bg.w, h, 1);
    this.bgMesh.position.set(bg.x + bg.w / 2, 0.018, bg.y + h / 2);
    this.bgMesh.material.opacity = bg.opacity;
  };

  View3D.prototype.syncLight = function () {
    const app = this.app, b = P.bounds(app.plan.items);
    const cx = (b.x0 + b.x1) / 2, cz = (b.y0 + b.y1) / 2, ext = Math.max(20, Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10);
    this.sun.position.set(cx - ext * 0.5, ext * 1.2, cz - ext * 0.8);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = ext * 4;
    sc.updateProjectionMatrix();

    const night = app.night;
    this.scene.background = new T.Color(night ? '#0a1430' : '#bcd9ef');
    this.scene.fog = new T.Fog(night ? '#0a1430' : '#bcd9ef', ext * 3, ext * 9);
    this.hemi.intensity = night ? 0.28 : 0.55;
    this.hemi.color.set(night ? '#8fa6ff' : '#e8f2ff');
    this.sun.intensity = night ? 0.18 : 0.7;
    this.sun.color.set(night ? '#9fb4ff' : '#ffffff');

    // At night: warm lamps under the garlands and inside buildings and roofs (a few, they are costly).
    while (this.lamps.children.length) this.lamps.remove(this.lamps.children[0]);
    if (night) {
      const spots = [];
      for (const it of app.plan.items) {
        const s = P.typeOf(it).shape;
        if (s === 'lights') spots.push([it, it.h - 0.6, Math.max(14, it.w * 0.9), 1.1]);
        else if (s === 'building' || s === 'roof' || s === 'tent') spots.push([it, Math.max(2, it.h - 0.4), Math.max(10, Math.max(it.w, it.d) * 0.9), 0.9]);
        else if (s === 'stage') spots.push([it, 4, 14, 1.2]);
      }
      for (const [it, y, dist, int] of spots.slice(0, 8)) {
        const l = new T.PointLight('#ffd59a', int, dist, 1.4);
        l.position.set(it.x, y, it.y);
        this.lamps.add(l);
      }
    }
  };

  View3D.prototype.syncSelection = function () {
    while (this.sel.children.length) this.sel.remove(this.sel.children[0]);
    for (const it of this.app.selectedItems()) {
      const p = P.pad(it), h = Math.max(0.15, it.h) + 0.06;
      const ls = new T.LineSegments(geo.edges, new T.LineBasicMaterial({ color: it.locked ? '#999999' : '#ff3b30', depthTest: false, transparent: true }));
      ls.scale.set(it.w + 2 * p + 0.1, h, it.d + 2 * p + 0.1);
      ls.position.set(it.x, h / 2, it.y);
      ls.rotation.y = -it.rot * RAD;
      ls.renderOrder = 20;
      this.sel.add(ls);
    }
  };

  // ---------- Camera ----------

  View3D.prototype.forward = function () {
    const f = this.free;
    return new T.Vector3(-Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), -Math.cos(f.yaw) * Math.cos(f.pitch));
  };

  View3D.prototype.applyCamera = function () {
    if (this.mode === 'orbit') {
      const o = this.orbit, cp = Math.cos(o.pitch);
      this.cam.position.set(o.tx + Math.sin(o.yaw) * cp * o.dist, Math.sin(o.pitch) * o.dist, o.tz + Math.cos(o.yaw) * cp * o.dist);
      this.cam.lookAt(o.tx, 0, o.tz);
    } else {
      const f = this.free;
      this.cam.position.set(f.x, f.y, f.z);
      const fw = this.forward();
      this.cam.lookAt(f.x + fw.x, f.y + fw.y, f.z + fw.z);
    }
  };

  View3D.prototype.setMode = function (mode, walk) {
    if (mode === 'free' && this.mode === 'orbit') {
      this.applyCamera();
      const o = this.orbit;
      Object.assign(this.free, { x: this.cam.position.x, y: this.cam.position.y, z: this.cam.position.z, yaw: o.yaw, pitch: -o.pitch });
    } else if (mode === 'orbit' && this.mode === 'free') {
      const f = this.free, fw = this.forward();
      let t = fw.y < -0.05 ? -f.y / fw.y : 25;
      t = Math.max(4, Math.min(300, t));
      Object.assign(this.orbit, { tx: f.x + fw.x * t, tz: f.z + fw.z * t, dist: Math.max(4, t), yaw: f.yaw, pitch: Math.max(0.08, Math.min(1.5, -f.pitch || 0.5)) });
    }
    this.mode = mode;
    this.walk = mode === 'free' && !!walk;
    if (this.walk) { this.free.y = 1.65; this.free.pitch = Math.max(-0.4, Math.min(0.3, this.free.pitch)); }
    if (this.walk && this.free.y > 2) this.free.y = 1.65;
  };

  // Stand at eye level near the middle of what is selected, or of the plan, looking at it.
  View3D.prototype.eyeLevel = function () {
    const sel = this.app.selectedItems();
    const b = P.bounds(sel.length ? sel : this.app.plan.items);
    const cx = (b.x0 + b.x1) / 2, cz = (b.y0 + b.y1) / 2;
    if (this.mode === 'free') this.setMode('orbit');
    const o = this.orbit;
    o.tx = cx; o.tz = cz;
    this.setMode('free', true);
    // stand just outside what we look at, not in the middle of it
    const back = Math.max(6, Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 3);
    Object.assign(this.free, { x: cx + Math.sin(o.yaw) * back, z: cz + Math.cos(o.yaw) * back, y: 1.65, yaw: o.yaw, pitch: -0.08 });
  };

  View3D.prototype.fit = function () {
    const sel = this.app.selectedItems();
    const b = P.bounds(sel.length ? sel : this.app.plan.items);
    if (this.mode !== 'orbit') this.setMode('orbit');
    const o = this.orbit;
    o.tx = (b.x0 + b.x1) / 2; o.tz = (b.y0 + b.y1) / 2;
    o.dist = Math.max(8, Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 0.95);
    o.pitch = Math.max(0.5, o.pitch);
  };

  View3D.prototype.focusOn = function (it) {
    if (this.mode !== 'orbit') this.setMode('orbit');
    this.orbit.tx = it.x; this.orbit.tz = it.y;
    this.orbit.dist = Math.max(6, Math.max(it.w, it.d) * 2.2);
  };

  View3D.prototype.step = function (dt) {
    const k = this.keys;
    if (!k.size) return;
    const fast = k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1;
    let fx = 0, fz = 0, up = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) fz += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
    if (k.has('KeyE') || k.has('Space')) up += 1;
    if (k.has('KeyQ') || k.has('KeyC')) up -= 1;
    if (this.mode === 'orbit') {
      const o = this.orbit, sp = o.dist * 0.8 * fast * dt;
      const sy = Math.sin(o.yaw), cy = Math.cos(o.yaw);
      o.tx += (-sy * fz + cy * fx) * sp;
      o.tz += (-cy * fz - sy * fx) * sp;
      if (up) o.dist = Math.max(2, Math.min(1500, o.dist * Math.exp(-up * dt * 1.5)));
      return;
    }
    const f = this.free, sp = (this.walk ? 2.2 : 9) * fast * dt;
    const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw);
    if (this.walk) {
      f.x += (-sy * fz + cy * fx) * sp; f.z += (-cy * fz - sy * fx) * sp;
    } else {
      const fw = this.forward();
      f.x += (fw.x * fz + cy * fx) * sp; f.y += fw.y * fz * sp; f.z += (fw.z * fz - sy * fx) * sp;
      f.y += up * sp;
      f.y = Math.max(0.3, f.y);
    }
  };

  // ---------- Input ----------

  View3D.prototype.ndc = function (e) {
    const r = this.c.getBoundingClientRect();
    return new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };

  View3D.prototype.pick = function (e) {
    this.ray.setFromCamera(this.ndc(e), this.cam);
    const hits = this.ray.intersectObjects(this.items.children, true);
    for (const h of hits) {
      if (h.object.userData.noPick) continue;
      const it = this.app.byId(h.object.userData.id);
      if (!it) continue;
      if (P.typeOf(it).layer === 0) continue; // the land itself is not picked here
      return it;
    }
    return null;
  };

  View3D.prototype.groundAt = function (e) {
    this.ray.setFromCamera(this.ndc(e), this.cam);
    const p = new T.Vector3();
    return this.ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p) ? p : null;
  };

  View3D.prototype.bind = function () {
    const c = this.c, app = this.app;
    c.tabIndex = 0;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      app.activeView = '3d';
      c.focus();
      c.setPointerCapture(e.pointerId);
      const start = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button };
      if (e.button === 0) {
        const it = this.pick(e);
        if (it) {
          if (e.shiftKey || e.ctrlKey) app.toggle(it.id);
          else if (!app.selection.has(it.id)) app.select([it.id]);
          const movable = app.selectedItems().filter((s) => !s.locked);
          const g = this.groundAt(e);
          if (!it.locked && app.selection.has(it.id) && movable.length && g) {
            this.drag = { mode: 'move', g0: g, lead: it.id, orig: movable.map((s) => [s, s.x, s.y]), ...start };
            return;
          }
        }
        this.drag = { mode: 'look', clear: !it, ...start };
      } else {
        this.drag = { mode: e.button === 2 && this.mode === 'orbit' ? 'pan' : 'look', ...start };
      }
    });
    c.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.lx, dy = e.clientY - d.ly;
      d.lx = e.clientX; d.ly = e.clientY;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
      d.moved = true;
      if (d.mode === 'move') {
        const g = this.groundAt(e);
        if (!g) return;
        let mx = g.x - d.g0.x, mz = g.z - d.g0.z;
        const lead = d.orig.find((o) => o[0].id === d.lead);
        if (lead && app.snap && !e.altKey) { mx = P.snap(lead[1] + mx, app.snapStep) - lead[1]; mz = P.snap(lead[2] + mz, app.snapStep) - lead[2]; }
        for (const [s, ox, oy] of d.orig) { s.x = ox + mx; s.y = oy + mz; }
        app.changed(true);
        return;
      }
      if (d.mode === 'pan') {
        const o = this.orbit, k = o.dist * 0.0016, sy = Math.sin(o.yaw), cy = Math.cos(o.yaw);
        o.tx += (-cy * dx - sy * dy) * k;
        o.tz += (sy * dx - cy * dy) * k;
        return;
      }
      if (this.mode === 'orbit') {
        const o = this.orbit;
        o.yaw -= dx * 0.006;
        o.pitch = Math.max(0.03, Math.min(1.55, o.pitch + dy * 0.005));
      } else {
        const f = this.free;
        f.yaw -= dx * 0.004;
        f.pitch = Math.max(-1.5, Math.min(1.5, f.pitch - dy * 0.004));
      }
    });
    const end = (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (d.mode === 'move' && d.moved) app.commit();
      if (d.clear && !d.moved) app.select([]);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode ? 30 : 1);
      if (this.mode === 'orbit') this.orbit.dist = Math.max(2, Math.min(1500, this.orbit.dist * Math.exp(dy * 0.0012)));
      else {
        const fw = this.forward(), f = this.free, s = -dy * 0.01;
        f.x += fw.x * s; f.z += fw.z * s;
        if (!this.walk) f.y = Math.max(0.3, f.y + fw.y * s);
      }
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      const it = this.pick(e);
      if (it) { app.select([it.id]); this.focusOn(it); app.updateCamButtons(); }
    });
    c.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    c.addEventListener('drop', (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('text/plain');
      const g = P.catalogById[type] && this.groundAt(e);
      if (g) app.addItem(type, g.x, g.z);
    });
    c.addEventListener('keydown', (e) => {
      if (MOVE_KEYS.has(e.code) && !e.ctrlKey && !e.metaKey) { this.keys.add(e.code); e.preventDefault(); e.stopPropagation(); }
    });
    c.addEventListener('keyup', (e) => this.keys.delete(e.code));
    c.addEventListener('blur', () => this.keys.clear());
  };

  View3D.prototype.snapshot = function () {
    this.applyCamera();
    this.r.render(this.scene, this.cam);
    return this.c.toDataURL('image/png');
  };

  P.View3D = View3D;
})(window);
