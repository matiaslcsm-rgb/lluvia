// The vertical promo reel (TikTok, 9:16, 720x1280) of "San Miguel Virtual": shots of the 3D view with titles, and an
// ending on the whole map of the partido (the user: "sumar una vista aérea del mapa total, cuando se habla de toda la
// ciudad"). Only the city: the 3D view's cinema mode hides zombies and people.
// How: start `node tools/capture-server.js` (port 8771), open the game, press Empezar, paste this file in the console
// and run `await Reel.record()`. Frames go to tools/capture/reel-0000.png...; then
//   python tools/models/musica.py 28.5 4,8.5,13,16.5,20.5,23 tools/capture/musica-reel.wav
//   blender -b -P tools/models/video.py -- reel- san-miguel-virtual-reel.mp4 30 tools/capture/musica-reel.wav
(function () {
  'use strict';
  const L = Lluvia, g = L.currentGame(), p = g.player, s = g.city.scale, V = L.view3d, W = 720, H = 1280, FPS = 30;
  g.toasts.length = 0; g.spawning = false; g.enemies.length = 0; g.god = true;
  if (!V.on) V.toggle();
  V.cinema = true;
  L.debug.groups[2].actions[1].run(g);                                         // midday light (the debug menu's "Mediodía")
  const center = (x, z) => { p.x = x * s; p.y = z * s; p.floor = 0; p.house = null; };
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), lerp = (a, b, t) => a + (b - a) * t;
  const lm = (id) => L.data.landmarks.find((l) => l.id === id), pl = lm('plaza'), cat = lm('catedral'), st = lm('estacion');
  const mid = [pl.anchor[0] - 8.6, pl.anchor[1] - 6.8];                        // the plaza's middle (its ring of paths)
  const C = [(pl.anchor[0] + cat.anchor[0]) / 2, (pl.anchor[1] + cat.anchor[1]) / 2];
  const af = Math.atan2(pl.anchor[1] - cat.anchor[1], pl.anchor[0] - cat.anchor[0]);
  const front = [cat.anchor[0] - 25.9, cat.anchor[1] + 0.3], out = [-0.752, -0.659];   // the cathedral's front, its facing

  // Titles: the name at the top, a caption under it (out of the way of the app's buttons, which are at the bottom).
  function overlay(x, cap) {
    x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 10;
    x.font = '800 34px "Arial Narrow", Impact, sans-serif'; x.fillStyle = '#ffffff'; x.fillText('SAN MIGUEL VIRTUAL', W / 2, 120);
    x.fillStyle = '#e8c66a'; x.font = '800 26px "Arial Narrow", Impact, sans-serif'; x.fillText('MAPA 3D · ESCALA REAL 1:1', W / 2, 154);
    x.shadowBlur = 0;
    if (!cap || cap.a <= 0) return;
    x.globalAlpha = Math.min(1, cap.a);
    const lines = cap.t.split('\n'), lh = 64, y0 = cap.y || 300;
    x.font = '800 52px "Segoe UI", Arial, sans-serif';
    lines.forEach((ln, i) => {
      const w = x.measureText(ln).width;
      x.fillStyle = 'rgba(15,17,22,0.72)'; x.fillRect(W / 2 - w / 2 - 18, y0 + i * lh - 48, w + 36, lh);
      x.fillStyle = cap.gold && i === 0 ? '#e8c66a' : '#ffffff'; x.fillText(ln, W / 2, y0 + i * lh);
    });
    if (cap.s) {
      x.font = '500 30px "Segoe UI", Arial, sans-serif'; const yy = y0 + lines.length * lh + 10, w = x.measureText(cap.s).width;
      x.fillStyle = 'rgba(15,17,22,0.72)'; x.fillRect(W / 2 - w / 2 - 14, yy - 34, w + 28, 46); x.fillStyle = '#e9e5da'; x.fillText(cap.s, W / 2, yy);
    }
    x.globalAlpha = 1;
  }
  async function post(c, name) {
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/frame?name=' + name, { method: 'POST', body: blob });
  }
  async function shot3d(name, cap) {
    V.render(g, W, H);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.drawImage(document.getElementById('world3d'), 0, 0, W, H); overlay(x, cap); await post(c, name);
  }

  // The whole map, drawn flat: parks, streets, buildings lighter the taller, the railway, a pin on the plaza.
  const M = L.data.maps.sanmiguel, U = M.unit;
  function path(f, close) {
    const P = new Path2D(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < f.length; i += 2) {
      const x = f[i] * U, y = f[i + 1] * U; if (i === 0) P.moveTo(x, y); else P.lineTo(x, y);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (close) P.closePath(); return { P, b: [x0, y0, x1, y1] };
  }
  const MB = M.buildings.map((r) => Object.assign(path(r[0], true), { f: r[2] || 1 }));
  const MR = M.roads.map((r) => Object.assign(path(r[2], false), { k: r[0] }));
  const MP = M.parks.map((r) => path(r[2], true)), MRail = (M.rail || []).map((r) => path(r[2], false));
  const MAJOR = /^(primary|secondary|tertiary|motorway|trunk)/, WALK = /^(footway|path|steps|cycleway|corridor)$/;
  function mapFrame(cx, cy, wm, cap, pulse) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#121418'; x.fillRect(0, 0, W, H);
    const k = W / wm, ox = W / 2 - cx * k, oy = 820 - cy * k, px = 1 / k;
    const v = [-ox / k, -oy / k, (W - ox) / k, (H - oy) / k], vis = (b) => b[2] >= v[0] && b[0] <= v[2] && b[3] >= v[1] && b[1] <= v[3];
    x.save(); x.setTransform(k, 0, 0, k, ox, oy);
    x.fillStyle = '#1b1e24'; x.fillRect(0, 0, M.w, M.h);
    x.fillStyle = '#2c4a2c'; MP.forEach((o) => { if (vis(o.b)) x.fill(o.P); });
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = '#3d4149'; x.lineWidth = Math.max(7, 1.1 * px); MR.forEach((o) => { if (!MAJOR.test(o.k) && !WALK.test(o.k) && vis(o.b)) x.stroke(o.P); });
    x.strokeStyle = '#7a7f89'; x.lineWidth = Math.max(12, 1.8 * px); MR.forEach((o) => { if (MAJOR.test(o.k) && vis(o.b)) x.stroke(o.P); });
    ['#bdb39c', '#d9ceb2', '#ece1c3', '#fff4d6'].forEach((col, q) => {
      x.fillStyle = col; MB.forEach((o) => { const lv = o.f <= 1 ? 0 : o.f <= 2 ? 1 : o.f <= 4 ? 2 : 3; if (lv === q && vis(o.b)) x.fill(o.P); });
    });
    x.strokeStyle = '#b0503e'; x.lineWidth = Math.max(5, 1.6 * px); x.setLineDash([Math.max(10, 6 * px), Math.max(8, 4 * px)]);
    MRail.forEach((o) => { if (vis(o.b)) x.stroke(o.P); }); x.setLineDash([]);
    x.restore();
    const sx = ox + mid[0] * k, sy = oy + mid[1] * k, ph = pulse || 0;
    x.strokeStyle = 'rgba(232,198,106,' + (1 - ph) + ')'; x.lineWidth = 4; x.beginPath(); x.arc(sx, sy, 14 + ph * 40, 0, 7); x.stroke();
    x.fillStyle = '#e8c66a'; x.beginPath(); x.arc(sx, sy, 11, 0, 7); x.fill(); x.fillStyle = '#121418'; x.beginPath(); x.arc(sx, sy, 4.5, 0, 7); x.fill();
    x.font = '600 26px "Segoe UI", Arial, sans-serif'; x.textAlign = 'left'; x.fillStyle = '#e8c66a';
    x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 6; x.fillText('Plaza San Miguel', sx + 20, sy + 9); x.shadowBlur = 0;
    overlay(x, cap); return c;
  }

  // The shots: seconds, where the city is built around, the camera over time (0..1), the caption.
  const fade = (cap, sec, dur) => cap && Object.assign({}, cap, { a: Math.min(1, sec / 0.35, (dur - sec) / 0.35) });
  const SHOTS = [
    [4, C, (t) => { const a = af - 0.9 + t * 0.7, r = lerp(130, 100, t); return { pos: [C[0] + Math.cos(a) * r, lerp(105, 80, t), C[1] + Math.sin(a) * r], look: [C[0], 0, C[1]], fov: 70 }; },
      { t: 'Estoy armando\nSan Miguel en 3D', s: 'a escala real, calle por calle', gold: true }],
    [4.5, mid, (t) => { const a = af - 2.2 + t * 0.8; return { pos: [mid[0] + Math.cos(a) * 14, lerp(7.5, 5.5, t), mid[1] + Math.sin(a) * 14], look: [mid[0], 6.2, mid[1]], fov: 72 }; },
      { t: 'La plaza y el\nmonumento a Sarmiento', s: 'con su cantero en estrella', y: 260 }],
    [4.5, front, (t) => { const u = ease(t), d = lerp(21, 15, u); return { pos: [front[0] + out[0] * d, lerp(4, 3.2, u), front[1] + out[1] * d], look: [front[0], lerp(11, 19, u), front[1]], fov: lerp(76, 82, u) }; },
      { t: 'La Catedral,\nsobre su planta real', y: 260 }],
    [3.5, [6190, 4705], (t) => ({ pos: [6186, 6.5, 4676.5], look: [lerp(6203, 6207, t), 5, 4710], fov: lerp(72, 62, t) }),
      { t: 'Belgrano y Perón', s: 'los vecinos marcaron el local de la esquina', y: 260 }],
    [4, st.anchor, (t) => { const a = -2.3 + t * 0.5; return { pos: [st.anchor[0] + Math.cos(a) * 62, lerp(34, 26, t), st.anchor[1] + Math.sin(a) * 62], look: [st.anchor[0] + 8, 2, st.anchor[1]], fov: 70 }; },
      { t: 'La estación\nSan Miguel', s: 'con las vías de la San Martín', y: 260 }],
    [2.5, C, (t) => { const a = af + 2.0 + t * 0.3, r = lerp(90, 135, t); return { pos: [C[0] + Math.cos(a) * r, lerp(45, 95, t), C[1] + Math.sin(a) * r], look: [C[0], 0, C[1]], fov: 70 }; },
      { t: 'Un proyecto de\ntodos los vecinos', s: 'de nuestra ciudad', gold: true }],
  ];
  const MAPDUR = 5.5;

  async function record() {
    let n = 0; const name = () => 'reel-' + String(n++).padStart(4, '0') + '.png';
    for (const [dur, cen, cam, cap] of SHOTS) {
      center(cen[0], cen[1]); V.cam = cam(0);
      for (let i = 0; i < 3; i++) { V.render(g, W, H); await new Promise((r) => setTimeout(r, 300)); }
      const N = Math.round(dur * FPS);
      for (let i = 0; i < N; i++) { const t = i / (N - 1); V.cam = cam(t); await shot3d(name(), fade(cap, t * dur, dur)); }
    }
    // The whole map: from the plaza out to all of the partido, then the question of the week.
    const N = Math.round(MAPDUR * FPS), Z = 3.2, w0 = 650, w1 = M.w * 0.78, w2 = M.w * 0.84, c1 = [M.w * 0.37, M.h * 0.49];
    for (let i = 0; i < N; i++) {
      const sec = i / FPS; let wm, cx, cy;
      if (sec < Z) { const u = ease(sec / Z); wm = Math.exp(lerp(Math.log(w0), Math.log(w1), u)); const f = (wm - w0) / (w1 - w0); cx = lerp(mid[0], c1[0], f); cy = lerp(mid[1], c1[1], f); }
      else { wm = lerp(w1, w2, (sec - Z) / (MAPDUR - Z)); cx = c1[0]; cy = c1[1]; }
      const cap = sec < 2.6
        ? { t: '118.532 edificios\nen su lugar', s: 'todo el partido, a escala real', gold: true, a: Math.min(1, sec / 0.3, (2.6 - sec) / 0.3) }
        : { t: '¿Qué lugar de San Miguel\nhacemos la semana\nque viene?', s: 'comentalo: el más votado se suma', gold: true, y: 250, a: (sec - 2.6) / 0.3 };
      await post(mapFrame(cx, cy, wm, cap, (sec % 1.2) / 1.2), name());
    }
    return n;
  }
  window.Reel = { record, shots: SHOTS, mapFrame, shot3d, center };
})();
