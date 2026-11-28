// Real building heights for the map (the user, 2026-11-28: "alturas reales de edificios"), from Google's Open
// Buildings 2.5D Temporal (CC BY 4.0; https://sites.research.google/gr/open-buildings/temporal): rasters of building
// presence and height, about 4 m per pixel, year 2023. The tiles are 1.5 GB each, so this reads only the part over
// San Miguel and only the 4 m level, straight from Google's storage (a few tens of MB).
// Writes tools/raw/ob25d/heights.bin (Float32, one value per 4 m cell of the map's frame: the height in meters
// where there is a building, else 0) and heights.json (cell, cols, rows). tools/bake-map.js reads them.
// Usage (from tools/geo, after npm install): node heights.mjs
import { fromUrl } from 'geotiff';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const F = require('../fetch/frame.js');
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..', 'raw', 'ob25d');
const CELL = 4, LEVEL = 12; // 4 m in the map; image 12 of each tile is 3125 px over 12.5 km (4 m)
const BASE = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/';
// The tiles over San Miguel (from the manifests of UTM zone 21S, 2023): name and their UTM box.
const TILES = [
  ['95bcc_2023_06_30/tile_72ioQZjxhMo.tif', 329128, 6175780],
  ['95bcc_2023_06_30/tile_crMiNVT63Oo.tif', 341628, 6163280],
  ['95bcc_2023_06_30/tile_t-g5JzjGgak.tif', 341628, 6175780],
  ['95bcc_2023_06_30/tile_y0_a22mSwSY.tif', 329128, 6163280]
].map(([u, x0, y0]) => ({ u, x0, y0, x1: x0 + 12500, y1: y0 + 12500 }));

// Latitude / longitude → UTM zone 21 south (meters).
function utm(lat, lon) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), k0 = 0.9996, lon0 = (21 - 1) * 6 - 180 + 3;
  const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180, l0 = lon0 * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, ep2 = e2 / (1 - e2), C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - l0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi) +
    (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const y = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720)) + 10000000;
  return [x, y];
}

const cols = Math.ceil(F.w / CELL), rows = Math.ceil(F.h / CELL), out = new Float32Array(cols * rows);
// Where each map cell falls in UTM.
const ux = new Float64Array(cols * rows), uy = new Float64Array(cols * rows);
let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const [lat, lon] = F.toLatLon((c + 0.5) * CELL, (r + 0.5) * CELL), [x, y] = utm(lat, lon), k = r * cols + c;
  ux[k] = x; uy[k] = y;
  bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
}
let bytes = 0, filled = 0;
for (const t of TILES) {
  const ix0 = Math.max(bx0, t.x0), ix1 = Math.min(bx1, t.x1), iy0 = Math.max(by0, t.y0), iy1 = Math.min(by1, t.y1);
  if (ix0 >= ix1 || iy0 >= iy1) continue;
  const tif = await fromUrl(BASE + t.u), im = await tif.getImage(LEVEL), px = 12500 / im.getWidth();
  // The window in pixels (row 0 at the top, the north).
  const wx0 = Math.max(0, Math.floor((ix0 - t.x0) / px) - 1), wx1 = Math.min(im.getWidth(), Math.ceil((ix1 - t.x0) / px) + 1);
  const wy0 = Math.max(0, Math.floor((t.y1 - iy1) / px) - 1), wy1 = Math.min(im.getHeight(), Math.ceil((t.y1 - iy0) / px) + 1);
  const [, hgt, pres] = await im.readRasters({ window: [wx0, wy0, wx1, wy1], samples: [0, 1, 2] }); // bands: fractional count, height (m), presence (0-1)
  const ww = wx1 - wx0;
  bytes += ww * (wy1 - wy0) * 12;
  for (let k = 0; k < out.length; k++) {
    const x = ux[k], y = uy[k];
    if (x < t.x0 || x >= t.x1 || y <= t.y0 || y > t.y1) continue;
    const pxi = Math.floor((x - t.x0) / px) - wx0, pyi = Math.floor((t.y1 - y) / px) - wy0;
    if (pxi < 0 || pyi < 0 || pxi >= ww || pyi >= wy1 - wy0) continue;
    const j = pyi * ww + pxi, p = pres[j], h = hgt[j];
    if (p > 0.5 && h > 0 && h < 300) { out[k] = h; filled++; }
  }
  console.log(t.u + ': ' + ww + ' x ' + (wy1 - wy0) + ' px leídos');
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'heights.bin'), Buffer.from(out.buffer));
fs.writeFileSync(path.join(OUT, 'heights.json'), JSON.stringify({ cell: CELL, cols, rows, source: 'Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0)' }));
console.log('Listo: ' + cols + ' x ' + rows + ' celdas de ' + CELL + ' m, ' + filled + ' con edificio; ~' + Math.round(bytes / 1e6) + ' MB de datos sin comprimir.');
