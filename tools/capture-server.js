// A small local server to record the game for the promo material (the user, 2026-11-29: "una página con capturas y
// un video"): serves the game like the normal one, and saves the pictures the page sends it.
//   POST /frame?name=shot-01.png   (body: a PNG)  -> tools/capture/shot-01.png
// Then Blender joins a numbered sequence into an MP4 (tools/models/video.py). Only for this PC: it listens on
// localhost and writes inside tools/capture/.
// Usage: node tools/capture-server.js [port=8771]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'capture'), PORT = +(process.argv[2] || 8771);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4' };
fs.mkdirSync(OUT, { recursive: true });
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && url.pathname === '/frame') {
    const name = path.basename(url.searchParams.get('name') || 'frame.png').replace(/[^\w.-]/g, '_');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { fs.writeFileSync(path.join(OUT, name), Buffer.concat(chunks)); res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); });
    return;
  }
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log('Captura en http://localhost:' + PORT));
