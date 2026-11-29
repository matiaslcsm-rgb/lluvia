// Puts OpenStreetMap's street detail into the baked map, data/map-sanmiguel.js, without baking it again (as
// tools/apply-heights.js): real trees, traffic lights and house numbers (the user's list, 2026-11-28: "más detalle
// de OSM: árboles, faroles, números, negocios"). Reads tools/raw/sm-detail.json, fetched with:
//   node tools/fetch/overpass.js tools/raw/sm-detail.json "[out:json][timeout:180][bbox:S,W,N,E];(node[natural=tree];
//   way[natural=tree_row];node[highway=street_lamp];node[highway=traffic_signals];node["addr:housenumber"];
//   way["addr:housenumber"];);out center tags;"
// Adds to the map (in half meters, inside the partido): trees [x, y, ...], signals [x, y, ...] and
// addrs [[x, y, number, street], ...]. (Street lamps: OpenStreetMap has almost none here; the game keeps its own.)
// Usage: node tools/apply-detail.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const F = require('./fetch/frame.js');
const FILE = path.join(__dirname, '..', 'data', 'map-sanmiguel.js');
const text = fs.readFileSync(FILE, 'utf8'), ctx = { Lluvia: {} };
vm.runInNewContext(text, ctx);
const M = ctx.Lluvia.data.maps.sanmiguel, U = M.unit;
const border = []; for (let i = 0; i + 1 < M.border.length; i += 2) border.push([M.border[i], M.border[i + 1]]);
function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw', 'sm-detail.json'), 'utf8'));
const trees = [], signals = [], addrs = [];
J.elements.forEach((e) => {
  const t = e.tags || {}, lat = e.lat !== undefined ? e.lat : e.center && e.center.lat, lon = e.lon !== undefined ? e.lon : e.center && e.center.lon;
  if (lat === undefined) return;
  const m = F.toM(lon, lat), x = Math.round(m[0] / U), y = Math.round(m[1] / U);
  if (!inside(border, x, y)) return;
  if (t.natural === 'tree' || t.natural === 'tree_row') trees.push(x, y);
  else if (t.highway === 'traffic_signals') signals.push(x, y);
  if (t['addr:housenumber'] && t['addr:street']) addrs.push([x, y, String(t['addr:housenumber']).slice(0, 12), String(t['addr:street']).slice(0, 60)]);
});
M.trees = trees; M.signals = signals; M.addrs = addrs;
// Railways, platforms and stations (tools/raw/sm-rail-osm.json, from OpenStreetMap; the baked rail missed the San
// Martín line through San Miguel): rail replaces the map's rail, [kind, name, flat]; platforms [flat, ...];
// stations [[x, y, name], ...]. Fetched with:
//   node tools/fetch/overpass.js tools/raw/sm-rail-osm.json "[out:json][timeout:120][bbox:S,W,N,E];(way[railway~"^(rail|platform)$"];
//   way[public_transport=platform][train=yes];node[railway=station];);out geom tags;"
const RF = path.join(__dirname, 'raw', 'sm-rail-osm.json');
if (fs.existsSync(RF)) {
  const R = JSON.parse(fs.readFileSync(RF, 'utf8')), rail = [], platforms = [], stations = [];
  const toU = (g) => { const m = F.toM(g.lon, g.lat); return [Math.round(m[0] / U), Math.round(m[1] / U)]; };
  R.elements.forEach((e) => {
    const t = e.tags || {};
    if (e.type === 'node' && t.railway === 'station') { const p = toU(e); stations.push([p[0], p[1], t.name || '']); return; }
    if (!e.geometry) return;
    const flatPts = []; e.geometry.forEach((g) => { const p = toU(g); flatPts.push(p[0], p[1]); });
    if (t.railway === 'rail') rail.push([t.usage || 'rail', t.name || '', flatPts]);
    else platforms.push(flatPts);
  });
  M.rail = rail; M.platforms = platforms; M.stations = stations;
  console.log('Vías ' + rail.length + ', andenes ' + platforms.length + ', estaciones ' + stations.length + '.');
}
const start = text.indexOf('L.data.maps.sanmiguel = '), end = text.indexOf('};', start) + 2;
fs.writeFileSync(FILE, text.slice(0, start) + 'L.data.maps.sanmiguel = ' + JSON.stringify(M) + ';' + text.slice(end));
console.log('Árboles ' + trees.length / 2 + ', semáforos ' + signals.length / 2 + ', números de casa ' + addrs.length + ' (dentro del partido).');
