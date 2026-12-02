// The planner app: holds the plan and the selection, ties the 2D and 3D views together, and runs the panels
// (catalog, properties, totals, background photo), saving, files and keyboard shortcuts.
(function () {
  'use strict';
  const P = window.Planeta;
  const KEY = 'planeta.plan.v2', UIKEY = 'planeta.ui.v1';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = P.fmt;

  const app = {
    plan: null,
    selection: new Set(),
    history: new P.History(),
    tool: 'select',
    snap: true,
    snapStep: 0.5,
    showGrid: true,
    showRoofs: false,
    night: false,
    show3dLabels: true,
    bgMove: false,
    activeView: '2d',
    clip: null,
  };
  window.planetaApp = app;

  let index = new Map();
  const reindex = () => { index = new Map(app.plan.items.map((it) => [it.id, it])); };
  app.byId = (id) => index.get(id) || null;
  app.selectedItems = () => app.plan.items.filter((it) => app.selection.has(it.id));
  app.singleSelected = () => (app.selection.size === 1 ? app.byId([...app.selection][0]) : null);

  app.select = (ids, add) => {
    if (!add) app.selection.clear();
    for (const id of ids) app.selection.add(id);
    onSelection();
  };
  app.toggle = (id) => {
    if (app.selection.has(id)) app.selection.delete(id); else app.selection.add(id);
    onSelection();
  };

  // Something moved or changed. `live` means it is still being dragged.
  app.changed = (live) => {
    v2.redraw(); v3.refresh();
    if (live) updatePropValues(); else renderProps();
    renderSummary();
  };

  // A finished change: into the undo history and saved.
  app.commit = () => {
    reindex();
    for (const id of [...app.selection]) if (!index.has(id)) app.selection.delete(id);
    app.history.push(P.serialize(app.plan));
    save();
    v2.redraw(); v3.refresh();
    renderProps(); renderSummary(); renderBg();
  };

  app.addItem = (type, x, y) => {
    if (x == null) { x = v2.cam.x; y = v2.cam.y; }
    if (app.snap) { x = P.snap(x, app.snapStep); y = P.snap(y, app.snapStep); }
    const it = P.makeItem(app.plan, type, x, y);
    app.plan.items.push(it);
    reindex();
    app.select([it.id]);
    app.commit();
    toast(`Agregaste: ${P.typeOf(it).name}`);
  };

  app.focusLabel = () => { const el = $('#f_label'); if (el) { el.focus(); el.select(); } };
  app.onMeasure = () => renderBg();
  app.updateCamButtons = () => {
    const m = v3.mode === 'orbit' ? 'orbit' : v3.walk ? 'walk' : 'free';
    document.querySelectorAll('#camTools [data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === m));
    const hints = {
      orbit: 'Arrastrá para girar · clic derecho para deslizar · rueda para acercar · arrastrá algo para moverlo',
      free: 'Clic en la vista y después W A S D para moverte · E / Q subir y bajar · arrastrá para mirar · Shift rápido',
      walk: 'Clic en la vista y después W A S D para caminar · arrastrá para mirar alrededor',
    };
    $('#hint3d').textContent = hints[m];
  };

  // ---------- Saving ----------

  function save() {
    try { localStorage.setItem(KEY, P.serialize(app.plan)); }
    catch (e) { toast('No se pudo guardar en el navegador (¿la foto de fondo es muy grande?). Usá Archivo → Guardar archivo.', 5000); }
  }
  function saveUi() {
    const ui = { view: document.body.className, snap: app.snap, grid: app.showGrid, roofs: app.showRoofs, night: app.night, labels: app.show3dLabels };
    try { localStorage.setItem(UIKEY, JSON.stringify(ui)); } catch (e) { /* not important */ }
  }

  function load(plan, fit) {
    app.plan = plan;
    reindex();
    app.selection.clear();
    app.history.reset(P.serialize(plan));
    $('#planName').value = plan.name;
    save();
    v2.redraw(); v3.refresh();
    renderProps(); renderSummary(); renderBg();
    if (fit) { v2.fit(); v3.fit(); }
  }

  function restore(s) {
    if (!s) return;
    app.plan = P.parse(s);
    reindex();
    for (const id of [...app.selection]) if (!index.has(id)) app.selection.delete(id);
    $('#planName').value = app.plan.name;
    save();
    v2.redraw(); v3.refresh();
    renderProps(); renderSummary(); renderBg();
  }

  app.undo = () => { const s = app.history.undo(); if (s) { restore(s); toast('Deshecho'); } };
  app.redo = () => { const s = app.history.redo(); if (s) { restore(s); toast('Rehecho'); } };

  // ---------- Editing actions ----------

  function duplicate(items) {
    if (!items.length) return;
    const ids = [];
    for (const it of items) {
      const c = P.clone(it);
      c.id = P.newId();
      if (P.typeOf(it).row) {
        // a column of tablones is copied beside itself, one aisle away
        const [x, y] = P.toWorld(it, 0, 3.6);
        c.x = x; c.y = y;
      } else { c.x += 1; c.y += 1; }
      if (/^Mesa \d+$/.test(c.label || '')) c.label = 'Mesa ' + P.nextTableNumber(app.plan);
      delete c.locked;
      app.plan.items.push(c);
      ids.push(c.id);
    }
    reindex();
    app.select(ids);
    app.commit();
  }

  function remove(items) {
    const del = items.filter((it) => !it.locked);
    if (!del.length) { if (items.length) toast('Tiene candado: destrabalo para borrarlo'); return; }
    const ids = new Set(del.map((it) => it.id));
    app.plan.items = app.plan.items.filter((it) => !ids.has(it.id));
    app.selection.clear();
    app.commit();
    toast(del.length === 1 ? 'Borrado' : `Borraste ${del.length} cosas`);
  }

  function rotate(items, deg) {
    const mov = items.filter((it) => !it.locked);
    for (const it of mov) it.rot = (((it.rot + deg) % 360) + 360) % 360;
    if (mov.length) app.commit();
  }

  function nudge(items, dx, dy) {
    const mov = items.filter((it) => !it.locked);
    for (const it of mov) { it.x += dx; it.y += dy; }
    if (mov.length) { app.changed(true); clearTimeout(nudge.t); nudge.t = setTimeout(app.commit, 350); }
  }

  function align(items, axis) {
    const mov = items.filter((it) => !it.locked);
    if (mov.length < 2) return;
    const v = mov.reduce((s, it) => s + it[axis], 0) / mov.length;
    for (const it of mov) it[axis] = v;
    app.commit();
  }

  function spread(items, axis) {
    const mov = items.filter((it) => !it.locked).sort((a, b) => a[axis] - b[axis]);
    if (mov.length < 3) return;
    const a = mov[0][axis], b = mov[mov.length - 1][axis];
    mov.forEach((it, i) => { it[axis] = a + ((b - a) * i) / (mov.length - 1); });
    app.commit();
  }

  // ---------- Catalog ----------

  function renderCatalog() {
    const q = $('#search').value.trim().toLowerCase();
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const out = [];
    for (const [cat, title] of P.categories) {
      const list = P.catalog.filter((t) => t.cat === cat && (!q || norm(t.name).includes(norm(q))));
      if (!list.length) continue;
      out.push(`<h4>${esc(title)}</h4><div class="cat-items">${list.map((t) => `<button class="cat-item" draggable="true" data-type="${t.id}" title="${esc(t.name)} · ${fmt(t.w)} × ${fmt(t.d)} m"><canvas width="68" height="52" data-icon="${t.id}"></canvas>${esc(t.name)}</button>`).join('')}</div>`);
    }
    $('#catalog').innerHTML = out.join('') || '<p class="muted">No hay nada con ese nombre.</p>';
    document.querySelectorAll('canvas[data-icon]').forEach(drawIcon);
  }

  // A small picture of each thing, drawn with the same 2D code.
  function drawIcon(cv) {
    const t = P.catalogById[cv.dataset.icon];
    const it = { id: 'icon', type: t.id, x: 0, y: 0, w: t.w, d: t.d, h: t.h, rot: 0, label: '', seats: t.seats };
    if (t.row) Object.assign(it, { n: 3, tramos: 1, gap: 0, per: 8 }), P.fitRow(it);
    if (t.text) it.label = 'Abc';
    if (t.text) P.fitText(it);
    const pad = P.pad(it) + 0.1, size = Math.max(it.w + pad * 2, (it.d + pad * 2) * 1.3);
    const s = Math.min(cv.width / size, 60);
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const view = Object.create(P.View2D.prototype);
    view.app = { plan: { items: [it] }, selectedItems: () => [], singleSelected: () => null, showGrid: false };
    view.cur = { ctx, cam: { x: 0, y: 0, s }, W: cv.width, H: cv.height, dpr: 1 };
    ctx.save();
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.scale(s, s);
    if (t.shape === 'text') { ctx.restore(); view.text(it, 'Abc', 0, 0, 18 / s, '#333', {}); return; }
    view.drawItem(ctx, it);
    ctx.restore();
  }

  // ---------- Properties ----------

  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

  function renderProps() {
    const el = $('#props');
    const sel = app.selectedItems();
    if (!sel.length) {
      el.innerHTML = `<h3>Nada elegido</h3><p>Hacé clic en algo del plano para cambiarle el nombre, el tamaño, el color o anotar quiénes se sientan.</p><p>O agregá cosas desde el catálogo de la izquierda.</p>`;
      return;
    }
    if (sel.length > 1) {
      const seats = sel.reduce((s, it) => s + (it.seats || 0), 0);
      el.innerHTML = `<h3>${sel.length} cosas elegidas <small>${seats ? seats + ' lugares' : ''}</small></h3>
        <div class="btns" style="margin-bottom:8px">
          <button data-act="dup">Duplicar</button><button data-act="rot90">Girar 90°</button>
          <button data-act="lock">Ponerles candado</button><button data-act="unlock">Sacarles el candado</button>
        </div>
        <p>Acomodar:</p>
        <div class="btns" style="margin-bottom:8px">
          <button data-act="alignY" title="Todos a la misma altura">═ En fila</button>
          <button data-act="alignX" title="Todos en la misma columna">‖ En columna</button>
          <button data-act="spreadX" title="Misma distancia de izquierda a derecha">↔ Repartir</button>
          <button data-act="spreadY" title="Misma distancia de arriba a abajo">↕ Repartir</button>
        </div>
        <button data-act="del" class="danger">Borrar</button>`;
      return;
    }
    const it = sel[0], t = P.typeOf(it);
    const round = P.isRound(it), isText = t.shape === 'text';
    const f = [];
    f.push(`<label class="full">${t.table ? 'Nombre / responsable' : isText ? 'Texto' : 'Nombre'}<input id="f_label" data-k="label" value="${esc(it.label || '')}" placeholder="${esc(t.name)}"></label>`);
    if (t.row) {
      f.push(`<label>Tablones por tramo<input data-k="n" type="number" min="1" max="60" step="1" value="${it.n}"></label>`);
      f.push(`<label>Tramos<input data-k="tramos" type="number" min="1" max="20" step="1" value="${it.tramos}"></label>`);
      f.push(`<label>Corte entre tramos (m)<input data-k="gap" type="number" min="0" max="20" step="0.1" value="${fmt(it.gap).replace(',', '.')}"></label>`);
      f.push(`<label>Personas por tablón<input data-k="per" type="number" min="0" max="20" step="1" value="${it.per}"></label>`);
    } else if (isText) {
      f.push(`<label>Tamaño de letra (m)<input data-k="d" type="number" min="0.1" step="0.1" value="${r2(it.d)}"></label>`);
    } else if (round) {
      f.push(`<label>Diámetro (m)<input data-k="w" type="number" min="0.1" step="0.1" value="${r2(it.w)}"></label>`);
    } else {
      f.push(`<label>Ancho (m)<input data-k="w" type="number" min="0.1" step="0.1" value="${r2(it.w)}"></label>`);
      f.push(`<label>Largo (m)<input data-k="d" type="number" min="0.1" step="0.1" value="${r2(it.d)}"></label>`);
    }
    if (t.h > 0 || it.h > 0) f.push(`<label>Alto (m)<input data-k="h" type="number" min="0" step="0.1" value="${r2(it.h)}"></label>`);
    f.push(`<label>Giro (°)<input data-k="rot" type="number" step="15" value="${r2(it.rot)}"></label>`);
    if (t.seats != null && !t.row && t.shape !== 'chair') f.push(`<label>Lugares<input data-k="seats" type="number" min="0" max="60" step="1" value="${it.seats}"></label>`);
    f.push(`<label>X (m)<input data-k="x" type="number" step="0.5" value="${r2(it.x)}"></label>`);
    f.push(`<label>Y (m)<input data-k="y" type="number" step="0.5" value="${r2(it.y)}"></label>`);
    f.push(`<label>Color<input data-k="color" type="color" value="${it.color || t.color}"></label>`);
    const g = P.guests(it).length;
    f.push(`<label class="full">${t.table ? `Quiénes se sientan (uno por renglón) · ${g} de ${it.seats}` : 'Notas'}<textarea data-k="notes" placeholder="${t.table ? 'Familia Pérez\nJuan\n...' : 'Lo que haga falta recordar'}">${esc(it.notes || '')}</textarea></label>`);

    const size = t.row ? `${it.n * it.tramos} tablones · ${fmt(it.w)} m de largo · ${it.seats} personas` : round ? `⌀ ${fmt(it.w)} m` : `${fmt(it.w)} × ${fmt(it.d)} m`;
    el.innerHTML = `<h3>${esc(t.name)} <small>${it.locked ? '🔒 ' : ''}${size}</small></h3>
      <div class="field">${f.join('')}</div>
      <label class="check"><input type="checkbox" data-k="locked" ${it.locked ? 'checked' : ''}> Candado (que no se mueva sin querer)</label>
      <div class="btns">
        <button data-act="dup" title="Ctrl+D">Duplicar</button>
        <button data-act="rot90" title="Shift+R">Girar 90°</button>
        <button data-act="look" title="Acercar la vista 3D">Ver en 3D</button>
        ${it.color ? '<button data-act="nocolor">Color original</button>' : ''}
        <button data-act="del" class="danger" title="Supr">Borrar</button>
      </div>`;
  }

  function r2(v) { return Math.round(v * 100) / 100; }

  function updatePropValues() {
    const it = app.singleSelected();
    if (!it) return;
    document.querySelectorAll('#props [data-k]').forEach((el) => {
      if (el === document.activeElement || el.type === 'checkbox' || el.type === 'color' || el.tagName === 'TEXTAREA') return;
      const k = el.dataset.k;
      if (k === 'label') return;
      if (typeof it[k] === 'number') el.value = r2(it[k]);
    });
  }

  function applyField(el) {
    const it = app.singleSelected();
    if (!it) return false;
    const k = el.dataset.k, t = P.typeOf(it);
    if (k === 'locked') { if (el.checked) it.locked = true; else delete it.locked; return true; }
    if (k === 'label' || k === 'notes') {
      it[k] = el.value;
      if (k === 'notes' && !it.notes) delete it.notes;
      if (k === 'label' && t.text) P.fitText(it);
      return true;
    }
    if (k === 'color') { it.color = el.value; return true; }
    const v = num(el.value);
    if (v == null) return false;
    if (k === 'rot') it.rot = ((v % 360) + 360) % 360;
    else if (k === 'w' || k === 'd') {
      it[k] = Math.max(0.1, v);
      if (P.isRound(it)) { it.w = it.d = Math.max(0.1, v); }
      if (t.text) P.fitText(it);
    } else if (k === 'h') it.h = Math.max(0, v);
    else if (k === 'seats') it.seats = Math.max(0, Math.round(v));
    else if (k === 'x' || k === 'y') it[k] = v;
    else if (t.row && (k === 'n' || k === 'tramos' || k === 'gap' || k === 'per')) { it[k] = v; P.fitRow(it); }
    else return false;
    return true;
  }

  function bindProps() {
    const el = $('#props');
    el.addEventListener('input', (e) => {
      if (!e.target.dataset.k || e.target.type === 'checkbox') return;
      if (applyField(e.target)) {
        v2.redraw(); v3.refresh(); renderSummary();
        const h = $('#props h3 small'), it = app.singleSelected();
        if (h && it) {
          const t = P.typeOf(it);
          h.textContent = (it.locked ? '🔒 ' : '') + (t.row ? `${it.n * it.tramos} tablones · ${fmt(it.w)} m de largo · ${it.seats} personas` : P.isRound(it) ? `⌀ ${fmt(it.w)} m` : `${fmt(it.w)} × ${fmt(it.d)} m`);
        }
      }
    });
    el.addEventListener('change', (e) => {
      if (!e.target.dataset.k) return;
      applyField(e.target);
      app.commit();
    });
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const sel = app.selectedItems();
      switch (act.dataset.act) {
        case 'dup': duplicate(sel); break;
        case 'rot90': rotate(sel, 90); break;
        case 'del': remove(sel); break;
        case 'lock': sel.forEach((it) => { it.locked = true; }); app.commit(); break;
        case 'unlock': sel.forEach((it) => { delete it.locked; }); app.commit(); break;
        case 'alignX': align(sel, 'x'); break;
        case 'alignY': align(sel, 'y'); break;
        case 'spreadX': spread(sel, 'x'); break;
        case 'spreadY': spread(sel, 'y'); break;
        case 'nocolor': delete sel[0].color; app.commit(); break;
        case 'look':
          if (document.body.classList.contains('v-2d')) setView('both');
          v3.focusOn(sel[0]); app.updateCamButtons();
          break;
      }
    });
  }

  // ---------- Totals ----------

  function renderSummary() {
    const st = P.stats(app.plan);
    let tablones = 0, columns = 0, round = 0, gazebos = 0;
    for (const it of app.plan.items) {
      const t = P.typeOf(it);
      if (t.row) { tablones += it.n * it.tramos; if (it.seats) columns++; }
      else if (t.trestle) tablones++;
      else if (t.shape === 'roundTable') round++;
      if (t.modular) gazebos += P.modules(it);
    }
    const rows = [];
    rows.push(`<div class="stat big"><span>Lugares sentados</span><b>${st.seats}</b></div>`);
    if (columns) rows.push(`<div class="stat"><span>Columnas de mesas</span><b>${columns}</b></div>`);
    if (tablones) rows.push(`<div class="stat"><span>Tablones (2,44 × 1,22), todos</span><b>${tablones}</b></div>`);
    if (tablones) rows.push(`<div class="stat"><span>Caballetes</span><b>${tablones * 2}</b></div>`);
    if (round) rows.push(`<div class="stat"><span>Mesas redondas</span><b>${round}</b></div>`);
    rows.push(`<div class="stat"><span>Sillas negras de plástico</span><b>${st.seats}</b></div>`);
    if (gazebos) rows.push(`<div class="stat"><span>Gazebos verdes (3 × 3)</span><b>${gazebos}</b></div>`);
    if (st.guests) rows.push(`<div class="stat"><span>Ya anotados en mesas</span><b>${st.guests}</b></div>`);
    const per = app.plan.items.filter((it) => P.typeOf(it).row && it.label && it.seats);
    const list = per.length ? `<p class="muted" style="margin-top:8px">${per.map((it) => `<b>${esc(it.label)}</b>: ${it.seats}`).join(' · ')}</p>` : '';
    $('#summary').innerHTML = `<h3>Resumen</h3>${rows.join('')}${list}`;
  }

  // ---------- Background photo ----------

  function renderBg() {
    const bg = app.plan.bg, m = v2.measure;
    const mlen = m ? Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) : 0;
    let html = `<h3>Foto de fondo</h3>`;
    if (!bg) {
      html += `<p>Para calcar el predio real: sacá una captura de Google Maps (vista satélite) del Club Planeta, cargala y ajustá la escala con una medida que conozcas.</p>
        <button id="bgLoad">📷 Cargar foto</button>`;
    } else {
      html += `<div class="field">
          <label class="full">Transparencia<input id="bgOp" type="range" min="0.05" max="1" step="0.05" value="${bg.opacity}"></label>
          <label>Ancho de la foto (m)<input id="bgW" type="number" min="1" step="1" value="${r2(bg.w)}"></label>
        </div>
        <label class="check"><input type="checkbox" id="bgMove" ${app.bgMove ? 'checked' : ''}> Mover la foto (arrastrándola en el plano)</label>`;
      if (mlen > 0.05) {
        html += `<p>La línea azul mide <b>${fmt(mlen)} m</b> en el plano. ¿Cuánto mide de verdad?</p>
          <div class="field"><label>Medida real (m)<input id="bgReal" type="number" min="0.1" step="0.1" placeholder="ej. 20"></label>
          <label>&nbsp;<button id="bgScale">Ajustar la foto</button></label></div>`;
      } else {
        html += `<p class="muted">Para ajustar la escala: tocá 📏 Medir y trazá algo que conozcas en la foto (por ejemplo, la barra de escala de Google Maps o una cancha).</p>`;
      }
      html += `<div class="btns"><button id="bgLoad">Cambiar foto</button><button id="bgDel" class="danger">Quitar foto</button></div>`;
    }
    $('#bgPanel').innerHTML = html;
  }

  function bindBg() {
    const el = $('#bgPanel');
    el.addEventListener('click', (e) => {
      const id = e.target.id;
      if (id === 'bgLoad') $('#bgInput').click();
      if (id === 'bgDel') { app.plan.bg = null; app.bgMove = false; app.commit(); }
      if (id === 'bgScale') {
        const real = num($('#bgReal').value), m = v2.measure, bg = app.plan.bg;
        const mlen = m && Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
        if (!real || !mlen || !bg) { toast('Escribí la medida real en metros'); return; }
        const f = real / mlen, [ax, ay] = m.a;
        bg.x = ax + (bg.x - ax) * f; bg.y = ay + (bg.y - ay) * f; bg.w *= f;
        m.b = [ax + (m.b[0] - ax) * f, ay + (m.b[1] - ay) * f];
        app.commit();
        toast('Listo: la foto quedó a escala');
      }
    });
    el.addEventListener('input', (e) => {
      const bg = app.plan.bg;
      if (!bg) return;
      if (e.target.id === 'bgOp') { bg.opacity = +e.target.value; v2.redraw(); v3.refresh(); }
      if (e.target.id === 'bgW') { const v = num(e.target.value); if (v && v > 0) { bg.w = v; v2.redraw(); v3.refresh(); } }
    });
    el.addEventListener('change', (e) => {
      if (e.target.id === 'bgMove') { app.bgMove = e.target.checked; if (app.bgMove) setTool('select'); return; }
      if (e.target.id === 'bgOp' || e.target.id === 'bgW') app.commit();
    });
    $('#bgInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const img = new Image();
      img.onload = () => {
        const max = 2400, k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const src = cv.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(img.src);
        const b = P.bounds(app.plan.items), w = Math.max(20, (b.x1 - b.x0) * 1.2);
        const old = app.plan.bg;
        app.plan.bg = { src, x: old ? old.x : (b.x0 + b.x1) / 2 - w / 2, y: old ? old.y : (b.y0 + b.y1) / 2 - (w * cv.height / cv.width) / 2, w: old ? old.w : w, aspect: cv.height / cv.width, opacity: old ? old.opacity : 0.6 };
        app.commit();
        toast('Foto cargada. Ajustá la escala midiendo algo que conozcas.', 4000);
      };
      img.onerror = () => toast('No pude abrir esa imagen');
      img.src = URL.createObjectURL(file);
    });
  }

  // ---------- Top bar ----------

  function setView(v) {
    document.body.className = 'v-' + v;
    document.querySelectorAll('#viewSeg button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    saveUi();
  }

  function setTool(tool) {
    app.tool = tool;
    $('#measureBtn').classList.toggle('on', tool === 'measure');
    if (tool !== 'measure' && !app.plan.bg) v2.measure = null;
    v2.redraw();
    renderBg();
  }

  function download(name, data, type) {
    const a = document.createElement('a');
    a.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    if (!a.href.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const slug = () => (app.plan.name || 'plano').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plano';

  function bindTop() {
    $('#planName').addEventListener('input', (e) => { app.plan.name = e.target.value; });
    $('#planName').addEventListener('change', () => app.commit());
    document.querySelectorAll('#viewSeg button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
    $('#undoBtn').addEventListener('click', app.undo);
    $('#redoBtn').addEventListener('click', app.redo);
    $('#measureBtn').addEventListener('click', () => setTool(app.tool === 'measure' ? 'select' : 'measure'));
    $('#snapBtn').addEventListener('click', () => { app.snap = !app.snap; $('#snapBtn').classList.toggle('on', app.snap); saveUi(); });
    $('#gridBtn').addEventListener('click', () => { app.showGrid = !app.showGrid; $('#gridBtn').classList.toggle('on', app.showGrid); v2.redraw(); saveUi(); });
    $('#helpBtn').addEventListener('click', () => $('#help').showModal());
    const closeMenu = () => $('.menu').removeAttribute('open');
    $('#saveFile').addEventListener('click', () => { closeMenu(); download(slug() + '.json', JSON.stringify(app.plan, null, 1), 'application/json'); toast('Archivo guardado en Descargas'); });
    $('#openFile').addEventListener('click', () => { closeMenu(); $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try { load(P.parse(await f.text()), true); toast('Plano abierto: ' + app.plan.name); }
      catch (err) { toast('Ese archivo no es un plano'); }
    });
    $('#exportPng').addEventListener('click', () => { closeMenu(); download(slug() + '.png', v2.exportCanvas().toDataURL('image/png')); });
    $('#export3d').addEventListener('click', () => {
      closeMenu();
      if (document.body.classList.contains('v-2d')) { toast('Abrí la vista 3D primero'); return; }
      download(slug() + '-3d.png', v3.snapshot());
    });
    $('#printBtn').addEventListener('click', () => {
      closeMenu();
      const src = v2.exportCanvas(3500).toDataURL('image/png');
      const w = window.open('', '_blank');
      if (!w) { toast('El navegador bloqueó la ventana para imprimir'); return; }
      w.document.write(`<!doctype html><title>${esc(app.plan.name)}</title><style>body{margin:0}img{width:100%;display:block}@page{size:landscape;margin:8mm}</style><img src="${src}" onload="setTimeout(()=>print(),200)">`);
      w.document.close();
    });
    $('#loadSketch').addEventListener('click', () => {
      closeMenu();
      if (!confirm('¿Volver al croquis de este año? Se pierde lo que cambiaste (podés guardar un archivo antes).')) return;
      load(P.defaultPlan(), true);
    });
    $('#newEmpty').addEventListener('click', () => {
      closeMenu();
      if (!confirm('¿Empezar un plano vacío? Se pierde lo que cambiaste (podés guardar un archivo antes).')) return;
      const p = P.emptyPlan();
      p.items.push(P.makeItem(p, 'terreno', 30, 20, { locked: true }));
      load(p, true);
    });
    $('#fit2d').addEventListener('click', () => v2.fit());
    $('#fit3d').addEventListener('click', () => { v3.fit(); app.updateCamButtons(); });
    document.querySelectorAll('#camTools [data-cam]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.cam;
      if (m === 'walk') v3.eyeLevel(); else v3.setMode(m);
      app.updateCamButtons();
      $('#c3d').focus();
      app.activeView = '3d';
    }));
    const opt = (id, key) => $(id).addEventListener('change', (e) => { app[key] = e.target.checked; v3.refresh(); saveUi(); });
    opt('#roofs', 'showRoofs'); opt('#night', 'night'); opt('#labels3d', 'show3dLabels');
    $('#search').addEventListener('input', renderCatalog);
    const cat = $('#catalog');
    cat.addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (b) app.addItem(b.dataset.type); });
    cat.addEventListener('dragstart', (e) => { const b = e.target.closest('[data-type]'); if (b) { e.dataTransfer.setData('text/plain', b.dataset.type); e.dataTransfer.effectAllowed = 'copy'; } });
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenu(); });
  }

  // ---------- Keyboard ----------

  function bindKeys() {
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') e.target.blur();
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), sel = app.selectedItems();
      if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); app.undo(); return; }
      if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); app.redo(); return; }
      if (ctrl && k === 'd') { e.preventDefault(); duplicate(sel); return; }
      if (ctrl && k === 'c') { if (sel.length) { app.clip = sel.map(P.clone); toast(`Copiado (${sel.length})`); } return; }
      if (ctrl && k === 'v') {
        if (!app.clip) return;
        e.preventDefault();
        const ids = [];
        for (const c0 of app.clip) { const c = P.clone(c0); c.id = P.newId(); c.x += 1.5; c.y += 1.5; delete c.locked; app.plan.items.push(c); ids.push(c.id); }
        app.clip = app.clip.map((c) => ({ ...c, x: c.x + 1.5, y: c.y + 1.5 }));
        reindex(); app.select(ids); app.commit();
        return;
      }
      if (ctrl && k === 'a') { e.preventDefault(); app.select(app.plan.items.filter((it) => !it.locked).map((it) => it.id)); return; }
      if (ctrl) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(sel); return; }
      if (e.key === 'Escape') { if (app.tool === 'measure') setTool('select'); v2.measure = null; app.select([]); renderBg(); v2.redraw(); return; }
      if (k === 'r') { rotate(sel, e.shiftKey ? 90 : 15); return; }
      if (k === 'm') { setTool(app.tool === 'measure' ? 'select' : 'measure'); return; }
      if (k === 'f') { if (app.activeView === '3d') v3.fit(); else v2.fit(); app.updateCamButtons(); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key]) {
        e.preventDefault();
        const st = e.shiftKey ? 1 : 0.1, [dx, dy] = arrows[e.key];
        if (sel.length) nudge(sel, dx * st, dy * st);
        else { v2.cam.x += dx * 60 / v2.cam.s; v2.cam.y += dy * 60 / v2.cam.s; v2.redraw(); }
      }
    });
  }

  // ---------- Small things ----------

  let toastT = 0;
  function toast(msg, ms) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), ms || 1800);
  }

  function onSelection() {
    v2.redraw(); v3.refresh();
    renderProps();
  }

  // ---------- Start ----------

  const v2 = new P.View2D($('#c2d'), app);
  const v3 = new P.View3D($('#c3d'), app);
  app.v2 = v2; app.v3 = v3;

  let ui = {};
  try { ui = JSON.parse(localStorage.getItem(UIKEY) || '{}'); } catch (e) { ui = {}; }
  if (ui.snap === false) app.snap = false;
  if (ui.grid === false) app.showGrid = false;
  app.showRoofs = !!ui.roofs; app.night = !!ui.night; app.show3dLabels = ui.labels !== false;
  $('#snapBtn').classList.toggle('on', app.snap);
  $('#gridBtn').classList.toggle('on', app.showGrid);
  $('#roofs').checked = app.showRoofs; $('#night').checked = app.night; $('#labels3d').checked = app.show3dLabels;
  setView(/^v-(2d|3d|both)$/.test(ui.view || '') ? ui.view.slice(2) : 'both');

  bindTop(); bindProps(); bindBg(); bindKeys();
  renderCatalog();

  let start = null;
  try { const s = localStorage.getItem(KEY); if (s) start = P.parse(s); } catch (e) { start = null; }
  // wait a frame so the canvases have their size before fitting the view
  requestAnimationFrame(() => {
    load(start || P.defaultPlan(), true);
    app.updateCamButtons();
  });
})();
