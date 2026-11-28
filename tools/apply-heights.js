// Puts the real building heights (tools/geo/heights.mjs: Google Open Buildings 2.5D, 2023, CC BY 4.0) into the
// baked map, data/map-sanmiguel.js, without baking it again (the full bake needs tools/raw/ as it was on the PC
// that made it). Only buildings whose floors were estimated change: the median height of the building's 4 m cells
// that have a building, divided by 3 m a floor (one-room kinds, like sheds and churches, stay one floor). A house
// of 3 floors or more becomes an apartment building. Run it again after any new bake.
// Usage: node tools/apply-heights.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), FILE = path.join(ROOT, 'data', 'map-sanmiguel.js'), RAW = path.join(__dirname, 'raw', 'ob25d');
const text = fs.readFileSync(FILE, 'utf8'), ctx = { Lluvia: {} };
vm.runInNewContext(text, ctx);
const M = ctx.Lluvia.data.maps.sanmiguel, U = M.unit;
const meta = JSON.parse(fs.readFileSync(path.join(RAW, 'heights.json'), 'utf8')), buf = fs.readFileSync(path.join(RAW, 'heights.bin'));
const HG = new Float32Array(buf.buffer, buf.byteOffset, meta.cols * meta.rows), C = meta.cell, FLOOR_M = 3;
const ONE = ['galpon', 'garage', 'industria', 'iglesia', 'estacion'];
function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function measured(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const hs = []; let n = 0;
  for (let gy = Math.floor(y0 / C); gy <= Math.floor(y1 / C); gy++) for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) {
    if (gx < 0 || gy < 0 || gx >= meta.cols || gy >= meta.rows || !inside(pts, (gx + 0.5) * C, (gy + 0.5) * C)) continue;
    n++;
    const v = HG[gy * meta.cols + gx];
    if (v > 0) hs.push(v);
  }
  if (!n) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const gx = Math.floor(cx / C), gy = Math.floor(cy / C), v = gx >= 0 && gy >= 0 && gx < meta.cols && gy < meta.rows ? HG[gy * meta.cols + gx] : 0;
    return v > 0 ? v : 0;
  }
  if (hs.length < Math.max(1, n * 0.3)) return 0;
  hs.sort((a, b) => a - b);
  return hs[Math.floor(hs.length / 2)];
}
const kEdificio = M.kinds.indexOf('edificio'), kCasa = M.kinds.indexOf('casa');
let changed = 0, est = 0, before = {}, after = {};
const bucket = (f) => (f >= 6 ? '6+' : String(f));
M.buildings.forEach((r) => {
  before[bucket(r[2])] = (before[bucket(r[2])] || 0) + 1;
  if (r[5]) {
    est++;
    const raw = r[0], pts = [];
    for (let j = 0; j + 1 < raw.length; j += 2) pts.push([raw[j] * U, raw[j + 1] * U]);
    const h = measured(pts);
    if (h > 0) {
      const kind = M.kinds[r[1]];
      r[2] = ONE.indexOf(kind) >= 0 ? 1 : Math.min(30, Math.max(1, Math.round(h / FLOOR_M)));
      if (r[2] >= 3 && r[1] === kCasa && kEdificio >= 0) r[1] = kEdificio;
      r[5] = 0;
      changed++;
    }
  }
  after[bucket(r[2])] = (after[bucket(r[2])] || 0) + 1;
});
// Write it back the same way: the header comment, then the data.
const head = text.slice(0, text.indexOf('L.data.maps.sanmiguel = ')), tail = text.slice(text.indexOf('};', text.indexOf('L.data.maps.sanmiguel = ')) + 2);
const credit = head.indexOf('Open Buildings 2.5D') >= 0 ? head : head.replace(/(\/\/ CC BY 4\.0[^\n]*)/, '$1') .replace(/(\(function \(L\) \{)/, '// Building heights: Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0), tools/apply-heights.js.\n$1');
fs.writeFileSync(FILE, credit + 'L.data.maps.sanmiguel = ' + JSON.stringify(M) + ';' + tail);
console.log('Edificios: ' + M.buildings.length + '. Estimados antes: ' + est + '. Con altura medida ahora: ' + changed + '. Siguen estimados: ' + (est - changed) + '.');
console.log('Pisos antes:', JSON.stringify(before));
console.log('Pisos ahora:', JSON.stringify(after));
