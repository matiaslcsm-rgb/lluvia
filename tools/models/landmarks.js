// The places people recognize (the user, 2026-11-29: "que se parezca a San Miguel, para promocionarlo"): takes their
// real footprints from the map and writes tools/models/landmarks.json for the Blender scripts, which build each one
// on its own footprint. Coordinates in meters, relative to each place's anchor (its footprint's centroid, or the
// station's point on the railway), with x east and y south as in the map.
// Usage: node tools/models/landmarks.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { Lluvia: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'map-sanmiguel.js'), 'utf8'), ctx);
const M = ctx.Lluvia.data.maps.sanmiguel, U = M.unit;
const flat = (f) => { const o = []; for (let i = 0; i + 1 < f.length; i += 2) o.push([f[i] * U, f[i + 1] * U]); return o; };
const centroid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const rel = (p, o) => p.map((q) => [+(q[0] - o[0]).toFixed(2), +(q[1] - o[1]).toFixed(2)]);
const place = (name) => M.places.find((q) => q[0] === name);
const out = {};

function building(id, name) {
  const q = place(name), i = q[4], pts = flat(M.buildings[i][0]), c = centroid(pts);
  out[id] = { name, building: i, anchor: c.map((v) => +v.toFixed(2)), floors: M.buildings[i][2], footprint: rel(pts, c) };
}
building('catedral', 'Catedral de San Miguel');
// The church's grounds go on in the block beside it (another "iglesia" touching it): the model covers both.
{
  const c = out.catedral, k = M.buildings[c.building][1], fp = flat(M.buildings[c.building][0]);
  const box = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
  const b0 = box(fp), near = (p) => p.some((q) => fp.some((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) < 2));
  c.also = []; c.alsoIdx = [];
  M.buildings.forEach((row, i) => {
    if (i === c.building || row[1] !== k) return;
    const p = flat(row[0]), b1 = box(p);
    if (b1[0] > b0[2] + 2 || b1[2] < b0[0] - 2 || b1[1] > b0[3] + 2 || b1[3] < b0[1] - 2 || !near(p)) return;
    c.also.push(rel(p, c.anchor)); c.alsoIdx.push(i);
  });
}
building('municipalidad', 'Municipalidad de San Miguel');

// The main plaza: the park that holds "Plaza de San Miguel".
{
  const q = place('Plaza de San Miguel'), x = q[2] * U, y = q[3] * U;
  let best = null, bd = Infinity;
  M.parks.forEach((pk, k) => {
    const pts = flat(pk[2]), c = centroid(pts), d = inside(pts, x, y) ? -1 : Math.hypot(c[0] - x, c[1] - y);
    if (d < bd) { bd = d; best = { k, pts, c }; }
  });
  // The cathedral's direction from the plaza (its facade looks at the plaza).
  out.plaza = { name: 'Plaza de San Miguel', park: best.k, anchor: best.c.map((v) => +v.toFixed(2)), outline: rel(best.pts, best.c) };
  // The middle: the smallest closed ring of paths inside it (the paving and the monument go in it).
  let ring = null, ra = Infinity;
  M.roads.forEach((r) => {
    if (r[0] !== 'footway' && r[0] !== 'pedestrian' && r[0] !== 'path') return;
    const p = flat(r[2]), a = p[0], z = p[p.length - 1];
    if (p.length < 5 || Math.hypot(a[0] - z[0], a[1] - z[1]) > 0.6 || !p.every((q) => inside(best.pts, q[0], q[1]))) return;
    let ar = 0; for (let i = 1; i < p.length; i++) ar += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1];
    if (Math.abs(ar / 2) < ra) { ra = Math.abs(ar / 2); ring = p; }
  });
  if (ring) out.plaza.ring = rel(ring.slice(0, -1), best.c);
}

// The station: the point on the railway nearest to "Estación San Miguel", the direction of the tracks there.
{
  const st = (M.stations || []).find((s) => s[2] === 'San Miguel'), q = place('Estación San Miguel'), x = (st ? st[0] : q[2]) * U, y = (st ? st[1] : q[3]) * U;
  let best = null, bd = Infinity;
  M.rail.forEach((r) => {
    const p = flat(r[2]);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), px = a[0] + dx * t, py = a[1] + dy * t, d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = { px, py, ang: Math.atan2(dy, dx) }; }
    }
  });
  // Its platforms (OpenStreetMap), relative to the anchor.
  const plats = (M.platforms || []).map(flat).filter((p) => p.some((v) => Math.hypot(v[0] - best.px, v[1] - best.py) < 150)).map((p) => rel(p, [best.px, best.py]));
  out.estacion = { name: 'Estación San Miguel', anchor: [+best.px.toFixed(2), +best.py.toFixed(2)], angle: +best.ang.toFixed(4), off: +bd.toFixed(1), platforms: plats };
}
// Which side of each building faces the plaza (for the facades): the plaza's anchor, relative to each building.
['catedral', 'municipalidad'].forEach((id) => { out[id].toPlaza = rel([out.plaza.anchor], out[id].anchor)[0]; });
fs.writeFileSync(path.join(__dirname, 'landmarks.json'), JSON.stringify(out, null, 1));
// For the game (js/view/world3d.js): where each model goes and which building it replaces.
const game = Object.keys(out).map((id) => ({ id, name: out[id].name, model: id, anchor: out[id].anchor, building: out[id].building !== undefined ? out[id].building : -1, park: out[id].park !== undefined ? out[id].park : -1, also: out[id].alsoIdx || [] }));
const head = ['// The places people recognize, modeled in Blender on their real footprints (tools/models/landmarks.js and',
  '// tools/models/lugares.py write this): the model in models/<model>.glb goes at `anchor` (map meters) and replaces',
  '// the plain block of `building` (-1: none) and of the buildings in `also` in the 3D view.', '(function (L) {', "  'use strict';", '  L.data = L.data || {};',
  '  L.data.landmarks = ' + JSON.stringify(game) + ';', '})(this.Lluvia = this.Lluvia || {});', ''];
fs.writeFileSync(path.join(__dirname, '..', '..', 'data', 'landmarks.js'), head.join('\n'));
Object.keys(out).forEach((k) => console.log(k, JSON.stringify(out[k]).slice(0, 160)));
