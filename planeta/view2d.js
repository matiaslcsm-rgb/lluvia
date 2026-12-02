// The 2D view: the plan seen from above on a canvas. Pan, zoom, select, move, turn, resize, measure, and the
// background photo. Everything is drawn in meters through the camera (cam.x, cam.y = center, cam.s = pixels
// per meter).
(function (root) {
  'use strict';
  const P = root.Planeta;
  const RAD = Math.PI / 180;
  const ACCENT = '#d6332a';
  const HANDLE = 9;

  function View2D(canvas, app) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.app = app;
    this.cam = { x: 50, y: 35, s: 8 };
    this.W = 1; this.H = 1; this.dpr = 1;
    this.drag = null;
    this.box = null;
    this.measure = null;
    this.pointers = new Map();
    this.bgImg = null; this.bgSrc = null;
    this.dirty = true;
    this.bind();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.dirty && this.W > 2 && this.app.plan) { this.dirty = false; this.draw(); }
    };
    requestAnimationFrame(loop);
  }

  View2D.prototype.redraw = function () { this.dirty = true; };

  View2D.prototype.resize = function () {
    const r = this.c.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.c.width = Math.round(this.W * this.dpr); this.c.height = Math.round(this.H * this.dpr);
    this.dirty = true;
  };

  View2D.prototype.toWorld = function (sx, sy) {
    return [(sx - this.W / 2) / this.cam.s + this.cam.x, (sy - this.H / 2) / this.cam.s + this.cam.y];
  };
  View2D.prototype.toScreen = function (x, y, cam, W, H) {
    cam = cam || this.cam; W = W || this.W; H = H || this.H;
    return [(x - cam.x) * cam.s + W / 2, (y - cam.y) * cam.s + H / 2];
  };

  View2D.prototype.fit = function (b, margin) {
    b = b || P.bounds(this.app.plan.items);
    const m = margin == null ? 40 : margin;
    const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
    this.cam.x = (b.x0 + b.x1) / 2; this.cam.y = (b.y0 + b.y1) / 2;
    this.cam.s = Math.max(0.5, Math.min(200, Math.min((this.W - m * 2) / w, (this.H - m * 2) / h)));
    this.dirty = true;
  };

  // ---------- Drawing ----------

  View2D.prototype.draw = function () {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawScene(ctx, this.cam, this.W, this.H, this.dpr, true);
  };

  View2D.prototype.drawScene = function (ctx, cam, W, H, dpr, ui) {
    const app = this.app, plan = app.plan;
    this.cur = { ctx, cam, W, H, dpr };
    ctx.fillStyle = '#e9ece3';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.s, cam.s);
    ctx.translate(-cam.x, -cam.y);

    const list = P.ordered(plan);
    let bgDone = false;
    for (const it of list) {
      if (!bgDone && P.typeOf(it).layer > 0) { this.drawBg(ctx); this.drawGrid(ctx, cam, W, H); bgDone = true; }
      this.drawItem(ctx, it);
    }
    if (!bgDone) { this.drawBg(ctx); this.drawGrid(ctx, cam, W, H); }

    if (ui) this.drawUi(ctx);
    ctx.restore();
    if (ui) this.drawScaleBar(ctx, cam, W, H);
  };

  View2D.prototype.drawBg = function (ctx) {
    const bg = this.app.plan.bg;
    if (!bg) return;
    if (this.bgSrc !== bg.src) {
      this.bgSrc = bg.src;
      this.bgImg = new Image();
      this.bgImg.onload = () => { this.dirty = true; };
      this.bgImg.src = bg.src;
    }
    if (!this.bgImg.complete || !this.bgImg.naturalWidth) return;
    ctx.save();
    ctx.globalAlpha = bg.opacity;
    ctx.drawImage(this.bgImg, bg.x, bg.y, bg.w, bg.w * bg.aspect);
    ctx.restore();
  };

  View2D.prototype.drawGrid = function (ctx, cam, W, H) {
    if (!this.app.showGrid) return;
    const x0 = cam.x - W / 2 / cam.s, x1 = cam.x + W / 2 / cam.s, y0 = cam.y - H / 2 / cam.s, y1 = cam.y + H / 2 / cam.s;
    const steps = [[1, 'rgba(0,0,0,0.06)'], [5, 'rgba(0,0,0,0.10)'], [10, 'rgba(0,0,0,0.16)']];
    for (const [st, col] of steps) {
      if (st * cam.s < 7) continue;
      ctx.beginPath();
      for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
      for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
      ctx.strokeStyle = col;
      ctx.lineWidth = 1 / cam.s;
      ctx.stroke();
    }
  };

  View2D.prototype.drawScaleBar = function (ctx, cam, W, H) {
    const nice = [1, 2, 5, 10, 20, 50, 100, 200];
    let m = nice[0];
    for (const n of nice) if (n * cam.s <= 140) m = n;
    const px = m * cam.s, x = 16, y = H - 18;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x - 6, y - 20, px + 52, 30);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 6); ctx.stroke();
    ctx.fillStyle = '#222'; ctx.font = '12px system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(m + ' m', x + px + 6, y);
    ctx.restore();
  };

  // Text drawn in screen pixels so it stays sharp; (lx, ly) are in the item's frame, size in meters.
  View2D.prototype.text = function (it, str, lx, ly, sizeM, color, opt) {
    const cur = this.cur, px = sizeM * cur.cam.s;
    if (!str || px < 6) return;
    const [wx, wy] = P.toWorld(it, lx, ly);
    const [sx, sy] = this.toScreen(wx, wy, cur.cam, cur.W, cur.H);
    let a = ((it.rot % 360) + 360) % 360;
    if (a > 90 && a < 270) a += 180;
    const ctx = cur.ctx;
    ctx.save();
    ctx.setTransform(cur.dpr, 0, 0, cur.dpr, 0, 0);
    ctx.translate(sx, sy);
    ctx.rotate(a * RAD);
    ctx.font = `${opt && opt.bold === false ? '' : '600 '}${Math.min(px, 64).toFixed(1)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (opt && opt.halo) { ctx.lineWidth = Math.max(2, px * 0.22); ctx.strokeStyle = opt.halo; ctx.lineJoin = 'round'; ctx.strokeText(str, 0, 0); }
    ctx.fillStyle = color;
    ctx.fillText(str, 0, 0);
    ctx.restore();
  };

  // A name sized to fit inside w x d.
  View2D.prototype.name = function (it, str, w, d, max, color, ly, halo) {
    if (!str) return;
    const size = Math.max(0.12, Math.min(max, d * 0.42, (w * 1.7) / Math.max(3, str.length)));
    this.text(it, str, 0, ly || 0, size, color || '#2b2b2b', { halo: halo === undefined ? 'rgba(255,255,255,0.75)' : halo });
  };

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  P.shade = shade;

  View2D.prototype.drawItem = function (ctx, it) {
    const t = P.typeOf(it), col = it.color || t.color, w = it.w, d = it.d, hw = w / 2, hd = d / 2, s = this.cur.cam.s;
    const px = 1 / s;
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot * RAD);
    const label = it.label;
    switch (t.shape) {
      case 'zone': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.strokeStyle = shade(col, -0.18); ctx.lineWidth = px; ctx.strokeRect(-hw, -hd, w, d);
        ctx.restore();
        if (label) this.name(it, label, w, d, 2.2, '#3a3a3a');
        return;
      }
      case 'parking': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.1;
        if (d >= 9) {
          ctx.beginPath();
          for (let x = -hw; x <= hw + 0.01; x += 2.5) { ctx.moveTo(x, -hd); ctx.lineTo(x, -hd + 5); ctx.moveTo(x, hd); ctx.lineTo(x, hd - 5); }
          ctx.stroke();
        }
        ctx.restore();
        this.name(it, label || t.name, w, d * 0.4, 2, '#fff', 0, 'rgba(0,0,0,0.35)');
        return;
      }
      case 'field': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.12;
        const m = 0.6, gw = Math.min(5, w * 0.15), gh = d * 0.45;
        ctx.strokeRect(-hw + m, -hd + m, w - 2 * m, d - 2 * m);
        ctx.beginPath(); ctx.moveTo(0, -hd + m); ctx.lineTo(0, hd - m); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, Math.min(3, d * 0.15), 0, Math.PI * 2); ctx.stroke();
        ctx.strokeRect(-hw + m, -gh / 2, gw, gh); ctx.strokeRect(hw - m - gw, -gh / 2, gw, gh);
        ctx.restore();
        if (label) this.name(it, label, w, d, 2, '#fff', -d * 0.3, 'rgba(0,0,0,0.3)');
        return;
      }
      case 'pool': {
        ctx.fillStyle = '#e4e7e9'; ctx.fillRect(-hw, -hd, w, d);
        const m = Math.min(0.6, w * 0.08, d * 0.08);
        const g = ctx.createLinearGradient(-hw, 0, hw, 0);
        g.addColorStop(0, shade(col, 0.15)); g.addColorStop(1, shade(col, -0.15));
        ctx.fillStyle = g; ctx.fillRect(-hw + m, -hd + m, w - 2 * m, d - 2 * m);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.08;
        ctx.beginPath();
        for (let y = -hd + m + 2.5; y < hd - m; y += 2.5) { ctx.moveTo(-hw + m + 1, y); ctx.lineTo(hw - m - 1, y); }
        ctx.stroke();
        ctx.restore();
        this.name(it, label || t.name, w, d * 0.5, 1.6, '#fff', 0, 'rgba(0,60,90,0.4)');
        return;
      }
      case 'building': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        const th = 0.25, gap = Math.min(2.2, w * 0.4);
        ctx.strokeStyle = '#4a4440'; ctx.lineWidth = th; ctx.lineCap = 'butt';
        const a = hw - th / 2, b = hd - th / 2;
        ctx.beginPath();
        ctx.moveTo(-gap / 2, b); ctx.lineTo(-a, b); ctx.lineTo(-a, -b); ctx.lineTo(a, -b); ctx.lineTo(a, b); ctx.lineTo(gap / 2, b);
        ctx.stroke();
        // door swing
        ctx.strokeStyle = 'rgba(74,68,64,0.5)'; ctx.lineWidth = 0.05;
        ctx.beginPath(); ctx.arc(-gap / 2, b, gap, -Math.PI / 2, 0); ctx.moveTo(-gap / 2, b); ctx.lineTo(-gap / 2, b - gap); ctx.stroke();
        ctx.restore();
        this.text(it, label || t.name, 0, -hd + Math.min(1.4, d * 0.12), Math.min(1.2, d * 0.09, (w * 1.6) / Math.max(4, (label || t.name).length)), '#4a4440', {});
        return;
      }
      case 'roof': {
        ctx.fillStyle = 'rgba(181,101,29,0.12)'; ctx.fillRect(-hw, -hd, w, d);
        ctx.setLineDash([0.6, 0.4]); ctx.strokeStyle = col; ctx.lineWidth = 0.12; ctx.strokeRect(-hw, -hd, w, d); ctx.setLineDash([]);
        ctx.fillStyle = shade(col, -0.3);
        for (const [x, y] of posts(w, d)) ctx.fillRect(x - 0.15, y - 0.15, 0.3, 0.3);
        ctx.restore();
        this.text(it, label || t.name, 0, -hd + Math.min(1.2, d * 0.12), Math.min(1.1, d * 0.1, (w * 1.6) / Math.max(4, (label || t.name).length)), shade(col, -0.35), {});
        return;
      }
      case 'tent': {
        const k = P.modules(it), mw = w / k;
        ctx.globalAlpha = 0.35; ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d); ctx.globalAlpha = 1;
        ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = 0.06; ctx.strokeRect(-hw, -hd, w, d);
        ctx.setLineDash([0.3, 0.3]); ctx.beginPath();
        for (let i = 0; i < k; i++) {
          const x0 = -hw + i * mw, x1 = x0 + mw;
          ctx.moveTo(x0, -hd); ctx.lineTo(x1, hd); ctx.moveTo(x1, -hd); ctx.lineTo(x0, hd);
          if (i) { ctx.moveTo(x0, -hd); ctx.lineTo(x0, hd); }
        }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#555';
        for (const [x, y] of P.tentPosts(it)) ctx.fillRect(x - 0.08, y - 0.08, 0.16, 0.16);
        ctx.restore();
        const name = label || (t.modular ? '' : t.name);
        if (name) this.text(it, name, 0, -hd + Math.min(0.8, d * 0.15), Math.min(0.9, d * 0.12, (w * 1.6) / Math.max(4, name.length)), '#444', {});
        return;
      }
      case 'wall': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, Math.max(d, 1.5 * px));
        break;
      }
      case 'gate': {
        ctx.fillStyle = shade(col, 0.35); ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = col; ctx.fillRect(-hw - 0.2, -hd - 0.1, 0.4, d + 0.2); ctx.fillRect(hw - 0.2, -hd - 0.1, 0.4, d + 0.2);
        ctx.restore();
        this.text(it, label || 'Entrada', 0, hd + 0.9, 0.8, shade(col, -0.2), { halo: 'rgba(255,255,255,0.8)' });
        return;
      }
      case 'tree': {
        ctx.beginPath(); ctx.arc(0.25, 0.3, hw, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, hw, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 0.08; ctx.stroke();
        ctx.beginPath(); ctx.arc(-hw * 0.25, -hw * 0.25, hw * 0.45, 0, Math.PI * 2); ctx.fillStyle = shade(col, 0.15); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 0.18, 0, Math.PI * 2); ctx.fillStyle = '#6b4a2b'; ctx.fill();
        break;
      }
      case 'planter': {
        ctx.fillStyle = '#7a5a3a'; ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = col;
        const n = Math.max(1, Math.round(w / Math.max(0.3, d)));
        for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(-hw + (w * (i + 0.5)) / n, 0, Math.min(d, w / n) * 0.42, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'roundTable':
      case 'rectTable': {
        ctx.fillStyle = '#2b2b2b';
        for (const ch of P.chairs(it)) {
          ctx.save(); ctx.translate(ch.x, ch.y); ctx.rotate(ch.a + Math.PI / 2);
          ctx.fillRect(-0.21, -0.21, 0.42, 0.42);
          ctx.fillStyle = '#000000'; ctx.fillRect(-0.21, 0.13, 0.42, 0.08); ctx.fillStyle = '#2b2b2b';
          ctx.restore();
        }
        ctx.fillStyle = col; ctx.strokeStyle = '#8c8c8c'; ctx.lineWidth = Math.max(0.03, px);
        if (t.shape === 'roundTable') { ctx.beginPath(); ctx.arc(0, 0, hw, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else { ctx.fillRect(-hw, -hd, w, d); ctx.strokeRect(-hw, -hd, w, d); }
        ctx.restore();
        const m = /^Mesa (\d+)$/.exec(label || '');
        const main = m ? m[1] : label;
        const g = P.guests(it).length;
        const small = Math.min(w, d);
        if (main) this.text(it, main, 0, g ? -small * 0.14 : 0, Math.min(small * (m ? 0.42 : 0.22), (w * 1.5) / Math.max(1, main.length)), '#333', {});
        if (g) this.text(it, `${g}/${it.seats}`, 0, small * 0.22, small * 0.2, g > it.seats ? ACCENT : '#2c7a3f', { bold: false });
        return;
      }
      case 'tableRow': {
        if (s > 4) {
          ctx.fillStyle = '#2b2b2b';
          for (const ch of P.chairs(it)) {
            ctx.save(); ctx.translate(ch.x, ch.y); ctx.rotate(ch.a + Math.PI / 2);
            ctx.fillRect(-0.2, -0.2, 0.4, 0.4);
            ctx.restore();
          }
        } else {
          ctx.fillStyle = 'rgba(30,30,30,0.55)';
          ctx.fillRect(-hw, -hd - 0.6, w, 0.5); ctx.fillRect(-hw, hd + 0.1, w, 0.5);
        }
        ctx.fillStyle = col; ctx.strokeStyle = '#8c8c8c'; ctx.lineWidth = Math.max(0.03, px);
        for (const [x0, x1] of P.rowTablones(it)) { ctx.fillRect(x0, -hd, x1 - x0, d); ctx.strokeRect(x0, -hd, x1 - x0, d); }
        ctx.restore();
        const g = P.guests(it).length;
        if (label) this.text(it, label, 0, 0, Math.min(0.85, d * 0.7, (w * 1.4) / Math.max(3, label.length)), '#333', {});
        if (it.seats) this.text(it, `${g ? g + '/' : ''}${it.seats} personas`, 0, hd + 1.35, 0.6, g > it.seats ? ACCENT : '#2c5a8a', { bold: false, halo: 'rgba(255,255,255,0.8)' });
        return;
      }
      case 'chair': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = shade(col, -0.3); ctx.fillRect(-hw, hd - d * 0.2, w, d * 0.2);
        break;
      }
      case 'lounge': {
        ctx.fillStyle = shade(col, -0.25);
        ctx.fillRect(-hw, -hd, w, 0.7); ctx.fillRect(-hw, -hd, 0.7, d); ctx.fillRect(hw - 0.7, -hd, 0.7, d);
        ctx.fillStyle = col; ctx.fillRect(-hw + 0.7, -hd + 0.7, w - 1.4, 0.25);
        ctx.fillStyle = '#8a6a4a'; ctx.fillRect(-0.5, hd - 1.1, 1, 0.6);
        break;
      }
      case 'stage': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = shade(col, 0.25); ctx.fillRect(-hw, hd - 0.25, w, 0.25);
        ctx.restore();
        this.name(it, label || t.name, w, d, 1, '#fff', 0, 'rgba(0,0,0,0.3)');
        return;
      }
      case 'dance': {
        ctx.save();
        ctx.beginPath(); ctx.rect(-hw, -hd, w, d); ctx.clip();
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = shade(col, 0.18);
        for (let x = 0; x < Math.ceil(w); x++) for (let y = 0; y < Math.ceil(d); y++) if ((x + y) % 2) ctx.fillRect(-hw + x, -hd + y, 1, 1);
        ctx.restore();
        ctx.restore();
        this.name(it, label || 'Pista', w, d * 0.5, 1.2, '#fff', 0, 'rgba(0,0,0,0.4)');
        return;
      }
      case 'speaker': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.beginPath(); ctx.arc(0, hd * 0.2, Math.min(hw, hd) * 0.6, 0, Math.PI * 2); ctx.fillStyle = '#555'; ctx.fill();
        break;
      }
      case 'screen': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.fillStyle = '#7fd3ff'; ctx.fillRect(-hw + 0.05, hd - 0.08, w - 0.1, 0.08);
        ctx.restore();
        this.text(it, label || t.name, 0, -hd - 0.45, Math.min(0.45, (w * 1.5) / Math.max(4, (label || t.name).length)), '#333', { halo: 'rgba(255,255,255,0.8)' });
        return;
      }
      case 'lights': {
        ctx.strokeStyle = '#555'; ctx.lineWidth = 0.04;
        ctx.beginPath(); ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0); ctx.stroke();
        const step = Math.max(0.6, 6 / s);
        ctx.fillStyle = col;
        for (let x = -hw; x <= hw + 0.001; x += step) { ctx.beginPath(); ctx.arc(x, 0, Math.max(0.09, 2.2 * px), 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#555'; ctx.fillRect(-hw - 0.1, -0.1, 0.2, 0.2); ctx.fillRect(hw - 0.1, -0.1, 0.2, 0.2);
        break;
      }
      case 'grill': {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.strokeStyle = '#999'; ctx.lineWidth = 0.03; ctx.beginPath();
        for (let x = -hw + 0.15; x < hw; x += 0.15) { ctx.moveTo(x, -hd + 0.1); ctx.lineTo(x, hd - 0.1); }
        ctx.stroke();
        ctx.restore();
        this.text(it, label || t.name, 0, hd + 0.45, Math.min(0.45, w * 0.2), '#333', { halo: 'rgba(255,255,255,0.8)' });
        return;
      }
      case 'bin': {
        ctx.beginPath(); ctx.ellipse(0, 0, hw, hd, 0, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = 0.04; ctx.stroke();
        break;
      }
      case 'gifts': {
        ctx.fillStyle = '#f2efe8'; ctx.fillRect(-hw, -hd, w, d);
        const cols = ['#c0392b', '#2c7a3f', '#d4a017', '#2f6fb0'];
        const n = Math.max(1, Math.floor(w / 0.45));
        for (let i = 0; i < n; i++) { ctx.fillStyle = cols[i % 4]; ctx.fillRect(-hw + 0.08 + i * (w - 0.16) / n, -0.18, (w - 0.16) / n - 0.08, 0.36); }
        ctx.restore();
        this.text(it, label || t.name, 0, hd + 0.4, Math.min(0.4, w * 0.15), '#333', { halo: 'rgba(255,255,255,0.8)' });
        return;
      }
      case 'car': {
        rrect(ctx, -hw, -hd, w, d, Math.min(hd, 0.5)); ctx.fillStyle = col; ctx.fill();
        ctx.fillStyle = 'rgba(20,30,40,0.55)'; ctx.fillRect(hw * 0.15, -hd + 0.15, w * 0.18, d - 0.3); ctx.fillRect(-hw * 0.7, -hd + 0.2, w * 0.14, d - 0.4);
        break;
      }
      case 'xmas': {
        ctx.beginPath(); ctx.arc(0, 0, hw, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, hw * 0.62, 0, Math.PI * 2); ctx.fillStyle = shade(col, 0.15); ctx.fill();
        const cols = ['#e74c3c', '#f1c40f', '#3498db', '#ecf0f1'];
        for (let i = 0; i < 9; i++) { const a = i * 2.4; ctx.beginPath(); ctx.arc(Math.cos(a) * hw * 0.78, Math.sin(a) * hw * 0.78, hw * 0.08, 0, Math.PI * 2); ctx.fillStyle = cols[i % 4]; ctx.fill(); }
        star(ctx, 0, 0, hw * 0.3); ctx.fillStyle = '#ffd23f'; ctx.fill();
        break;
      }
      case 'text': {
        ctx.restore();
        this.text(it, label, 0, 0, d, col, { halo: 'rgba(255,255,255,0.7)' });
        return;
      }
      default: {
        ctx.fillStyle = col; ctx.fillRect(-hw, -hd, w, d);
        ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = Math.max(0.03, px); ctx.strokeRect(-hw, -hd, w, d);
        ctx.restore();
        const dark = lum(col) < 0.5;
        this.name(it, label || t.name, w, d, 0.6, dark ? '#fff' : '#222', 0, dark ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.6)');
        return;
      }
    }
    ctx.restore();
    if (label && !t.table) this.text(it, label, 0, hd + 0.5, 0.45, '#333', { halo: 'rgba(255,255,255,0.8)' });
  };

  function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function posts(w, d) {
    const out = [], nx = Math.max(1, Math.round(w / 5)), ny = Math.max(1, Math.round(d / 5)), m = 0.2;
    for (let i = 0; i <= nx; i++) { const x = -w / 2 + m + ((w - 2 * m) * i) / nx; out.push([x, -d / 2 + m], [x, d / 2 - m]); }
    for (let j = 1; j < ny; j++) { const y = -d / 2 + m + ((d - 2 * m) * j) / ny; out.push([-w / 2 + m, y], [w / 2 - m, y]); }
    return out;
  }
  P.posts = posts;
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
  }

  View2D.prototype.drawUi = function (ctx) {
    const app = this.app, s = this.cam.s;
    for (const it of app.selectedItems()) {
      const c = P.corners(it, P.pad(it) + 3 / s);
      ctx.beginPath(); c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.strokeStyle = it.locked ? '#888' : ACCENT; ctx.lineWidth = 2 / s; ctx.setLineDash(it.locked ? [6 / s, 4 / s] : []); ctx.stroke(); ctx.setLineDash([]);
    }
    const one = app.singleSelected();
    if (one && !one.locked) {
      const hs = this.handles(one);
      ctx.lineWidth = 1.5 / s;
      const [rx, ry] = hs.rot, [tx, ty] = P.toWorld(one, 0, -(one.d / 2 + P.pad(one)));
      ctx.strokeStyle = ACCENT; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.beginPath(); ctx.arc(rx, ry, (HANDLE / 2 + 1) / s, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      if (P.resizable(one)) for (const [x, y] of hs.corners) {
        ctx.fillStyle = '#fff'; ctx.fillRect(x - HANDLE / 2 / s, y - HANDLE / 2 / s, HANDLE / s, HANDLE / s);
        ctx.strokeRect(x - HANDLE / 2 / s, y - HANDLE / 2 / s, HANDLE / s, HANDLE / s);
      }
      // size tag
      if (P.typeOf(one).shape !== 'text') {
        const tag = P.isRound(one) ? `⌀ ${fmt(one.w)} m` : `${fmt(one.w)} × ${fmt(one.d)} m`;
        const [bx, by] = P.toWorld(one, 0, one.d / 2 + P.pad(one) + 14 / s);
        this.tag(bx, by, tag);
      }
    }
    if (this.box) {
      const b = this.box;
      ctx.fillStyle = 'rgba(214,51,42,0.08)'; ctx.strokeStyle = ACCENT; ctx.lineWidth = 1 / s; ctx.setLineDash([4 / s, 3 / s]);
      ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.setLineDash([]);
    }
    if (this.measure) {
      const m = this.measure, len = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
      ctx.strokeStyle = '#1d5fd1'; ctx.lineWidth = 2.5 / s;
      ctx.beginPath(); ctx.moveTo(m.a[0], m.a[1]); ctx.lineTo(m.b[0], m.b[1]); ctx.stroke();
      for (const p of [m.a, m.b]) { ctx.beginPath(); ctx.arc(p[0], p[1], 4 / s, 0, Math.PI * 2); ctx.fillStyle = '#1d5fd1'; ctx.fill(); }
      this.tag((m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2 - 14 / s, `${fmt(len)} m`, '#1d5fd1');
    }
  };

  View2D.prototype.tag = function (x, y, str, color) {
    const cur = this.cur, ctx = cur.ctx, [sx, sy] = this.toScreen(x, y, cur.cam, cur.W, cur.H);
    ctx.save();
    ctx.setTransform(cur.dpr, 0, 0, cur.dpr, 0, 0);
    ctx.font = '600 12px system-ui, sans-serif';
    const w = ctx.measureText(str).width + 12;
    ctx.fillStyle = color || ACCENT;
    rrect(ctx, sx - w / 2, sy - 10, w, 20, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, sx, sy + 0.5);
    ctx.restore();
  };

  function fmt(v) { return (Math.round(v * 100) / 100).toLocaleString('es-AR'); }
  P.fmt = fmt;

  View2D.prototype.handles = function (it) {
    const p = P.pad(it), hw = it.w / 2 + p, hd = it.d / 2 + p, s = this.cam.s;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => P.toWorld(it, sx * hw, sy * hd));
    return { corners, signs: [[-1, -1], [1, -1], [1, 1], [-1, 1]], rot: P.toWorld(it, 0, -hd - 26 / s) };
  };

  // ---------- Input ----------

  View2D.prototype.bind = function () {
    const c = this.c;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      this.zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)));
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      const [x, y] = this.eventWorld(e), hit = P.hitTest(this.app.plan, x, y);
      if (hit) { this.app.select([hit.id]); this.app.focusLabel(); }
    });
    c.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    c.addEventListener('drop', (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('text/plain');
      if (!P.catalogById[type]) return;
      const [x, y] = this.eventWorld(e);
      this.app.addItem(type, x, y);
    });
  };

  View2D.prototype.zoomAt = function (sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.cam.s = Math.max(0.5, Math.min(300, this.cam.s * f));
    this.cam.x = wx - (sx - this.W / 2) / this.cam.s;
    this.cam.y = wy - (sy - this.H / 2) / this.cam.s;
    this.dirty = true;
  };

  View2D.prototype.eventWorld = function (e) {
    const r = this.c.getBoundingClientRect();
    return this.toWorld(e.clientX - r.left, e.clientY - r.top);
  };

  View2D.prototype.down = function (e) {
    const app = this.app;
    app.activeView = '2d';
    this.c.focus();
    this.c.setPointerCapture(e.pointerId);
    const r = this.c.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    this.pointers.set(e.pointerId, [sx, sy]);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.drag = { mode: 'pinch', dist: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      return;
    }
    const [x, y] = this.toWorld(sx, sy);
    const start = { sx, sy, x, y, moved: false };

    if (e.button === 1 || e.button === 2) { this.drag = { mode: 'pan', ...start }; return; }

    if (app.tool === 'measure') { this.measure = { a: [x, y], b: [x, y] }; this.drag = { mode: 'measure', ...start }; this.dirty = true; app.onMeasure(); return; }

    if (app.bgMove && app.plan.bg) { this.drag = { mode: 'bg', ox: app.plan.bg.x, oy: app.plan.bg.y, ...start }; return; }

    const one = app.singleSelected();
    if (one && !one.locked) {
      const hs = this.handles(one);
      const near = (p) => { const [px, py] = this.toScreen(p[0], p[1]); return Math.hypot(px - sx, py - sy) <= HANDLE; };
      if (near(hs.rot)) { this.drag = { mode: 'rotate', id: one.id, orig: one.rot, ...start }; return; }
      for (let i = 0; P.resizable(one) && i < 4; i++) {
        if (near(hs.corners[i])) {
          const [sgx, sgy] = hs.signs[i], p = P.pad(one);
          this.drag = { mode: 'resize', id: one.id, sgx, sgy, anchor: P.toWorld(one, -sgx * (one.w / 2 + p), -sgy * (one.d / 2 + p)), ow: one.w, od: one.d, ...start };
          return;
        }
      }
    }

    const hit = P.hitTest(app.plan, x, y);
    if (hit) {
      if (e.shiftKey || e.ctrlKey || e.metaKey) app.toggle(hit.id);
      else if (!app.selection.has(hit.id)) app.select([hit.id]);
      const movable = app.selectedItems().filter((it) => !it.locked);
      if (!hit.locked && app.selection.has(hit.id) && movable.length) {
        this.drag = { mode: 'move', lead: hit.id, orig: movable.map((it) => [it, it.x, it.y]), ...start };
      } else {
        this.drag = { mode: 'pan', ...start };
      }
      return;
    }
    if (e.shiftKey) { this.drag = { mode: 'box', add: true, ...start }; return; }
    this.drag = { mode: 'pan', clear: true, ...start };
  };

  View2D.prototype.move = function (e) {
    const r = this.c.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [sx, sy]);
    const d = this.drag, app = this.app;
    if (!d) { this.hoverCursor(sx, sy); return; }
    if (d.mode === 'pinch') {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.cam.x -= (mid[0] - d.mid[0]) / this.cam.s; this.cam.y -= (mid[1] - d.mid[1]) / this.cam.s;
      this.zoomAt(mid[0], mid[1], dist / Math.max(1, d.dist));
      d.dist = dist; d.mid = mid;
      return;
    }
    if (!d.moved && Math.hypot(sx - d.sx, sy - d.sy) < 3) return;
    d.moved = true;
    const [x, y] = this.toWorld(sx, sy);
    const snapOn = app.snap && !e.altKey, step = app.snapStep;
    switch (d.mode) {
      case 'pan':
        this.cam.x -= (sx - (d.lx == null ? d.sx : d.lx)) / this.cam.s;
        this.cam.y -= (sy - (d.ly == null ? d.sy : d.ly)) / this.cam.s;
        d.lx = sx; d.ly = sy;
        this.dirty = true;
        return;
      case 'box':
        this.box = { x0: d.x, y0: d.y, x1: x, y1: y };
        this.dirty = true;
        return;
      case 'measure': {
        let bx = x, by = y;
        if (e.shiftKey) { if (Math.abs(x - d.x) > Math.abs(y - d.y)) by = d.y; else bx = d.x; }
        this.measure.b = [bx, by];
        this.dirty = true;
        app.onMeasure();
        return;
      }
      case 'bg':
        app.plan.bg.x = d.ox + (x - d.x); app.plan.bg.y = d.oy + (y - d.y);
        app.changed(true);
        return;
      case 'move': {
        const lead = d.orig.find((o) => o[0].id === d.lead);
        let dx = x - d.x, dy = y - d.y;
        if (lead && snapOn) { dx = P.snap(lead[1] + dx, step) - lead[1]; dy = P.snap(lead[2] + dy, step) - lead[2]; }
        for (const [it, ox, oy] of d.orig) { it.x = ox + dx; it.y = oy + dy; }
        app.changed(true);
        return;
      }
      case 'rotate': {
        const it = app.byId(d.id);
        let a = Math.atan2(y - it.y, x - it.x) / RAD + 90;
        if (!e.altKey) a = Math.round(a / 15) * 15;
        it.rot = ((a % 360) + 360) % 360;
        app.changed(true);
        return;
      }
      case 'resize': {
        const it = app.byId(d.id), p = P.pad(it);
        const a = -it.rot * RAD, vx = x - d.anchor[0], vy = y - d.anchor[1];
        const lx = vx * Math.cos(a) - vy * Math.sin(a), ly = vx * Math.sin(a) + vy * Math.cos(a);
        let w = Math.max(0.2, d.sgx * lx - 2 * p), dd = Math.max(0.1, d.sgy * ly - 2 * p);
        if (e.shiftKey || P.isRound(it) || P.typeOf(it).shape === 'text') {
          const f = Math.max(w / d.ow, dd / d.od);
          w = d.ow * f; dd = d.od * f;
        }
        if (snapOn && P.typeOf(it).shape !== 'text') { w = Math.max(0.1, P.snap(w, 0.1)); dd = Math.max(0.1, P.snap(dd, 0.1)); }
        it.w = w; it.d = dd;
        if (P.typeOf(it).shape === 'text') P.fitText(it);
        const ca = it.rot * RAD, ox = d.sgx * (it.w / 2 + p), oy = d.sgy * (it.d / 2 + p);
        it.x = d.anchor[0] + ox * Math.cos(ca) - oy * Math.sin(ca);
        it.y = d.anchor[1] + ox * Math.sin(ca) + oy * Math.cos(ca);
        app.changed(true);
        return;
      }
    }
  };

  View2D.prototype.up = function (e) {
    this.pointers.delete(e.pointerId);
    const d = this.drag, app = this.app;
    this.drag = null;
    if (!d) return;
    if (d.mode === 'pinch') return;
    if (d.mode === 'box') {
      const b = this.box; this.box = null;
      if (b) app.select(P.inBox(app.plan, b.x0, b.y0, b.x1, b.y1).map((it) => it.id), d.add);
      this.dirty = true;
      return;
    }
    if (d.mode === 'pan' && d.clear && !d.moved) app.select([]);
    if (d.moved && (d.mode === 'move' || d.mode === 'rotate' || d.mode === 'resize' || d.mode === 'bg')) app.commit();
  };

  View2D.prototype.hoverCursor = function (sx, sy) {
    const app = this.app;
    let cur = 'default';
    if (app.tool === 'measure') cur = 'crosshair';
    else if (app.bgMove && app.plan.bg) cur = 'move';
    else {
      const one = app.singleSelected();
      if (one && !one.locked) {
        const hs = this.handles(one);
        const near = (p) => { const [px, py] = this.toScreen(p[0], p[1]); return Math.hypot(px - sx, py - sy) <= HANDLE; };
        if (near(hs.rot)) cur = 'grab';
        else if (P.resizable(one) && hs.corners.some(near)) cur = 'nwse-resize';
      }
      if (cur === 'default') {
        const [x, y] = this.toWorld(sx, sy), hit = P.hitTest(app.plan, x, y);
        cur = hit && !hit.locked ? 'move' : 'default';
      }
    }
    this.c.style.cursor = cur;
  };

  // A picture of the whole plan, for printing or sharing.
  View2D.prototype.exportCanvas = function (maxPx) {
    const app = this.app, b = P.bounds(app.plan.items);
    const pad = 3, w = b.x1 - b.x0 + pad * 2, h = b.y1 - b.y0 + pad * 2;
    const s = Math.min(40, (maxPx || 6000) / Math.max(w, h));
    const head = 70, W = Math.ceil(w * s), H = Math.ceil(h * s) + head;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(0, head);
    const cam = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, s };
    const keep = this.cur;
    ctx.beginPath(); ctx.rect(0, 0, W, H - head); ctx.clip();
    // drawScene draws text in absolute pixels; shift it by the header with a wrapped context
    this.drawScene(shiftCtx(ctx, head), cam, W, H - head, 1, false);
    ctx.restore();
    this.cur = keep;
    this.drawScaleBar(ctx, cam, W, H);
    const st = P.stats(app.plan);
    ctx.fillStyle = '#222'; ctx.font = '700 26px system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText(app.plan.name, 18, 14);
    ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#555';
    ctx.fillText(`${st.tables} mesas · ${st.seats} lugares sentados${st.guests ? ` · ${st.guests} invitados anotados` : ''}`, 18, 46);
    return cv;
  };

  // The scene code resets the transform to draw sharp text; this wrapper keeps a vertical offset when it does.
  function shiftCtx(ctx, dy) {
    return new Proxy(ctx, {
      get(target, prop) {
        if (prop === 'setTransform') return (a, b, c, d, e, f) => target.setTransform(a, b, c, d, e, f + dy * d);
        const v = target[prop];
        return typeof v === 'function' ? v.bind(target) : v;
      },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  }

  P.View2D = View2D;
})(window);
