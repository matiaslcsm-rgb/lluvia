// The plan model: items on the ground, geometry helpers, chairs around tables, totals, undo history, saving,
// and the example layout. No screen code here, so the tests can run it in node.
// Coordinates in meters: x to the right, y down (south on the plan). Items are centered on (x, y) and turned
// `rot` degrees clockwise.
(function (root) {
  'use strict';
  const P = root.Planeta = root.Planeta || {};
  const RAD = Math.PI / 180;
  P.VERSION = 1;

  let seq = 0;
  P.newId = () => 'i' + Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  P.typeOf = (it) => P.catalogById[it.type];

  P.emptyPlan = () => ({ version: P.VERSION, name: 'Plano nuevo', items: [], bg: null });

  P.nextTableNumber = function (plan) {
    let n = 0;
    for (const it of plan.items) {
      const m = /^Mesa (\d+)$/.exec(it.label || '');
      if (m) n = Math.max(n, +m[1]);
    }
    return n + 1;
  };

  P.makeItem = function (plan, typeId, x, y, extra) {
    const t = P.catalogById[typeId];
    if (!t) throw new Error('unknown type ' + typeId);
    const it = { id: P.newId(), type: typeId, x: x || 0, y: y || 0, w: t.w, d: t.d, h: t.h, rot: 0, label: '' };
    if (t.seats != null) it.seats = t.seats;
    if (t.row) Object.assign(it, { n: 6, tramos: 2, gap: 1.5, per: 8 });
    if (t.table && !t.row && !t.noNumber) it.label = 'Mesa ' + P.nextTableNumber(plan);
    if (t.text) it.label = 'Texto';
    if (extra) Object.assign(it, extra);
    if (t.text) P.fitText(it);
    if (t.row) P.fitRow(it);
    return it;
  };

  // A row of tablones: its length and its seats come from how many tablones and stretches it has.
  P.TABLON = 2.44;
  P.fitRow = function (it) {
    it.n = Math.max(1, Math.min(60, Math.round(it.n || 1)));
    it.tramos = Math.max(1, Math.min(20, Math.round(it.tramos || 1)));
    it.gap = Math.max(0, Math.min(20, +it.gap || 0));
    it.per = Math.max(0, Math.min(20, Math.round(it.per == null ? 8 : it.per)));
    it.w = it.tramos * it.n * P.TABLON + (it.tramos - 1) * it.gap;
    it.d = 1.22;
    it.seats = it.per * it.n * it.tramos;
  };
  // Where each tablón of a row sits, in the row's own frame: [x0, x1] along its length.
  P.rowTablones = function (it) {
    const out = [];
    let x = -it.w / 2;
    for (let s = 0; s < it.tramos; s++) {
      for (let i = 0; i < it.n; i++) { out.push([x, x + P.TABLON]); x += P.TABLON; }
      x += it.gap;
    }
    return out;
  };
  P.resizable = (it) => !P.typeOf(it).row;

  // A row of gazebos: one 3 x 3 roof per module along its length.
  P.modules = (it) => (P.typeOf(it).modular ? Math.max(1, Math.round(it.w / Math.max(0.5, it.d))) : 1);
  // Where the posts of a tent go, in its own frame.
  P.tentPosts = function (it) {
    const k = P.modules(it), m = 0.1, out = [];
    if (k === 1) {
      const nx = Math.max(1, Math.round(it.w / 5)), ny = Math.max(1, Math.round(it.d / 5));
      for (let i = 0; i <= nx; i++) { const x = -it.w / 2 + m + ((it.w - 2 * m) * i) / nx; out.push([x, -it.d / 2 + m], [x, it.d / 2 - m]); }
      for (let j = 1; j < ny; j++) { const y = -it.d / 2 + m + ((it.d - 2 * m) * j) / ny; out.push([-it.w / 2 + m, y], [it.w / 2 - m, y]); }
      return out;
    }
    for (let i = 0; i <= k; i++) { const x = -it.w / 2 + m + ((it.w - 2 * m) * i) / k; out.push([x, -it.d / 2 + m], [x, it.d / 2 - m]); }
    return out;
  };

  // Free text has no width of its own: it follows the words.
  P.fitText = function (it) { it.w = Math.max(1, (it.label || ' ').length * it.d * 0.56); };

  P.isRound = (it) => { const s = P.typeOf(it).shape; return s === 'roundTable' || s === 'tree' || s === 'xmas' || s === 'bin'; };

  P.toLocal = function (it, x, y) {
    const a = -it.rot * RAD, dx = x - it.x, dy = y - it.y;
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  };
  P.toWorld = function (it, lx, ly) {
    const a = it.rot * RAD;
    return [it.x + lx * Math.cos(a) - ly * Math.sin(a), it.y + lx * Math.sin(a) + ly * Math.cos(a)];
  };

  // Extra margin around tables so a click on a chair picks the table.
  P.pad = (it) => (P.typeOf(it).table ? 0.65 : 0);

  P.contains = function (it, x, y) {
    const [lx, ly] = P.toLocal(it, x, y);
    const p = P.pad(it), hw = it.w / 2 + p, hd = it.d / 2 + p;
    if (P.isRound(it)) return (lx * lx) / (hw * hw) + (ly * ly) / (hd * hd) <= 1;
    return Math.abs(lx) <= hw && Math.abs(ly) <= hd;
  };

  P.corners = function (it, pad) {
    const p = pad || 0, hw = it.w / 2 + p, hd = it.d / 2 + p;
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, ly]) => P.toWorld(it, lx, ly));
  };

  P.bounds = function (items) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of items) {
      for (const [x, y] of P.corners(it, P.pad(it))) {
        if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
    }
    if (x0 === Infinity) return { x0: -10, y0: -10, x1: 10, y1: 10 };
    return { x0, y0, x1, y1 };
  };

  // Items in drawing order: by layer, then as they were added.
  P.ordered = function (plan) {
    return plan.items.map((it, i) => [it, i]).sort((a, b) => (P.typeOf(a[0]).layer - P.typeOf(b[0]).layer) || (a[1] - b[1])).map((p) => p[0]);
  };

  // The topmost item under a point.
  P.hitTest = function (plan, x, y) {
    const list = P.ordered(plan);
    for (let i = list.length - 1; i >= 0; i--) if (P.contains(list[i], x, y)) return list[i];
    return null;
  };

  // Items whose center falls inside a box (for selecting with a drag). Locked ones are left out.
  P.inBox = function (plan, x0, y0, x1, y1) {
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    return plan.items.filter((it) => !it.locked && it.x >= ax && it.x <= bx && it.y >= ay && it.y <= by);
  };

  // Chairs around a table, in the table's own frame: [{x, y, a}] where `a` is where the chair faces (radians).
  P.chairs = function (it) {
    const t = P.typeOf(it), n = Math.max(0, Math.round(it.seats || 0)), out = [];
    if (!n || !t.table) return out;
    if (t.row) {
      // per tablón, half the people on each long side
      const k1 = Math.ceil((it.per || 0) / 2), k2 = Math.floor((it.per || 0) / 2);
      for (const [x0] of P.rowTablones(it)) {
        for (const [k, s] of [[k1, -1], [k2, 1]]) {
          for (let i = 0; i < k; i++) out.push({ x: x0 + (P.TABLON * (i + 0.5)) / k, y: s * (it.d / 2 + 0.35), a: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
        }
      }
      return out;
    }
    if (t.shape === 'roundTable') {
      const r = it.w / 2 + 0.38;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, a: a + Math.PI });
      }
      return out;
    }
    // Long tables: chairs along both long sides, or only the back side for the head table.
    const sides = t.oneSide ? [[n, -1]] : [[Math.ceil(n / 2), -1], [Math.floor(n / 2), 1]];
    for (const [k, s] of sides) {
      for (let i = 0; i < k; i++) {
        out.push({ x: -it.w / 2 + (it.w * (i + 0.5)) / k, y: s * (it.d / 2 + 0.35), a: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
      }
    }
    return out;
  };

  // Guests written in a table's notes, one per line.
  P.guests = (it) => (it.notes || '').split('\n').map((s) => s.trim()).filter(Boolean);

  P.stats = function (plan) {
    const s = { tables: 0, seats: 0, guests: 0, count: {} };
    for (const it of plan.items) {
      const t = P.typeOf(it);
      s.count[it.type] = (s.count[it.type] || 0) + 1;
      if (t.table) { s.tables++; s.guests += P.guests(it).length; }
      if (t.seats != null) s.seats += Math.max(0, Math.round(it.seats || 0));
    }
    return s;
  };

  P.snap = (v, step) => (step > 0 ? Math.round(v / step) * step : v);

  P.clone = (o) => JSON.parse(JSON.stringify(o));

  // Undo history: a stack of saved plans.
  P.History = function (limit) { this.stack = []; this.i = -1; this.limit = limit || 300; };
  P.History.prototype.push = function (s) {
    if (this.stack[this.i] === s) return false;
    this.stack.length = this.i + 1;
    this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.i = this.stack.length - 1;
    return true;
  };
  P.History.prototype.undo = function () { return this.i > 0 ? this.stack[--this.i] : null; };
  P.History.prototype.redo = function () { return this.i < this.stack.length - 1 ? this.stack[++this.i] : null; };
  P.History.prototype.reset = function (s) { this.stack = [s]; this.i = 0; };

  P.serialize = (plan) => JSON.stringify(plan);

  // Reads a saved plan, dropping anything it does not know.
  P.parse = function (text) {
    const raw = typeof text === 'string' ? JSON.parse(text) : text;
    if (!raw || !Array.isArray(raw.items)) throw new Error('No es un plano');
    const num = (v, def) => (Number.isFinite(+v) ? +v : def);
    const plan = { version: P.VERSION, name: String(raw.name || 'Plano'), items: [], bg: null };
    const ids = new Set();
    for (const r of raw.items) {
      const t = r && P.catalogById[r.type];
      if (!t) continue;
      let id = String(r.id || P.newId());
      if (ids.has(id)) id = P.newId();
      ids.add(id);
      const it = {
        id, type: r.type, x: num(r.x, 0), y: num(r.y, 0), w: Math.max(0.1, num(r.w, t.w)), d: Math.max(0.1, num(r.d, t.d)),
        h: Math.max(0, num(r.h, t.h)), rot: num(r.rot, 0), label: String(r.label || ''),
      };
      if (t.seats != null) it.seats = Math.max(0, Math.round(num(r.seats, t.seats)));
      if (r.notes) it.notes = String(r.notes);
      if (r.color && /^#[0-9a-f]{6}$/i.test(r.color)) it.color = r.color;
      if (r.locked) it.locked = true;
      if (t.row) { Object.assign(it, { n: num(r.n, 6), tramos: num(r.tramos, 2), gap: num(r.gap, 1.5), per: num(r.per, 8) }); P.fitRow(it); }
      if (t.text) P.fitText(it);
      plan.items.push(it);
    }
    const b = raw.bg;
    if (b && typeof b.src === 'string' && b.src.startsWith('data:image/')) {
      plan.bg = { src: b.src, x: num(b.x, 0), y: num(b.y, 0), w: Math.max(1, num(b.w, 100)), aspect: Math.max(0.01, num(b.aspect, 1)), opacity: Math.min(1, Math.max(0, num(b.opacity, 0.6))) };
    }
    return plan;
  };

  // This year's layout, drawn from the hand sketch (2026-12-02) with the real tablones (2,44 x 1,22 m, 8 people,
  // columns of 6 tablones, a cut, and 6 more). The size of the ground is a guess until we have the real Club
  // Planeta: the stage is at the bottom (south), the entrance on the left.
  P.defaultPlan = function () {
    const plan = { version: P.VERSION, name: 'Cena navideña 2026 · Club Planeta', items: [], bg: null };
    const add = (type, x, y, extra) => { const it = P.makeItem(plan, type, x, y, extra); plan.items.push(it); return it; };

    add('terreno', 30, 45, { w: 60, d: 90, locked: true });

    // Grills along the top edge under green gazebos, with the tables to put the food together in front.
    add('gazebo', 43.5, 1.6, { w: 33, label: 'Parrilla' });
    add('parrilla', 36, 1.3, { w: 6 });
    add('parrilla', 51, 1.3, { w: 6 });
    add('gazebo', 43.5, 4.6, { w: 33 });
    for (const x of [31, 34, 37, 50, 53, 56]) add('armado', x, 4.6);

    // Drink and food stations: tablones on trestles (no chairs) under rows of green gazebos.
    const station = (x, y, n, label) => {
      add('gazebo', x, y, { w: Math.ceil((n * P.TABLON) / 3) * 3 });
      add('columna', x, y, { n, tramos: 1, gap: 0, per: 0, label });
    };
    station(45, 19, 11, 'Despacho (cadetes)');
    station(45, 29, 11, 'Despacho de comida');
    station(18, 19.5, 5, 'Bebidas (Yiyo)');
    station(19, 30, 5, 'Despacho de bebida (Laura / Ailu)');

    // Five columns of tablones, one per person in charge; Mauro runs them all.
    ['Melo', 'Thomas', 'Romi', 'Checho', 'Nicol'].forEach((name, i) => add('columna', 34 + (i - 2) * 3.6, 53, { rot: 90, label: name }));
    add('texto', 34, 72, { label: 'Mauro: coordina las mesas', d: 1.1 });

    // Stage at the bottom, with the musician and the sound desk at the sides.
    add('escenario', 34, 86.5, { w: 12, d: 6, label: 'Escenario (Toto / Sofi / Fame)' });
    add('pantalla', 34, 89.4, { w: 6, h: 4.5, rot: 180 });
    add('parlante', 27, 83);
    add('parlante', 41, 83);
    add('escenario', 21.5, 87, { w: 5, d: 4, h: 0.4, label: 'Músico (Choco)' });
    add('dj', 47, 87.5, { w: 3, d: 2, label: 'Sonido' });

    // The entrance on the left side, with reception tables opened like a fan.
    add('porton', 0, 59.6, { w: 10, rot: 90 });
    add('tablon', 5, 52, { rot: 315, seats: 0, label: 'Recepción' });
    add('tablon', 6.5, 57.6, { seats: 0, label: 'Recepción' });
    add('tablon', 5, 65.4, { rot: 45, seats: 0, label: 'Recepción' });
    add('texto', -2.6, 59.6, { label: 'Ingreso (Marto / Lucho)', d: 1, rot: 270 });

    add('texto', 30, 93, { label: 'Club Planeta: medidas del terreno a confirmar', d: 1.2 });
    return plan;
  };
})(typeof window !== 'undefined' ? window : globalThis);
