// The walk's panel on screen ("Recorrer San Miguel", js/walk.js): the name, the places to jump to, 2D / 3D / first
// person, and a photo of what you see. Plain buttons over the game; they give the keyboard back after a click.
(function (L) {
  'use strict';
  var box = null;

  function button(text, fn, cls) {
    var b = document.createElement('button');
    b.className = cls || 'pbtn'; b.textContent = text;
    b.addEventListener('click', function () { fn(); b.blur(); });
    return b;
  }

  // A picture of the screen as it is (3D or 2D), with the name in a corner, saved to your computer.
  function photo(g) {
    var V = L.view3d, src = document.getElementById('game'), w = src.width, h = src.height;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    if (V && V.on) { V.render(g, w, h); x.drawImage(document.getElementById('world3d'), 0, 0, w, h); }
    else x.drawImage(src, 0, 0);
    var fs = Math.max(16, Math.round(h / 34));
    x.font = '800 ' + fs + 'px "Arial Narrow", Impact, sans-serif'; x.textAlign = 'right';
    x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = 8; x.fillStyle = '#ffffff';
    x.fillText('SAN MIGUEL VIRTUAL', w - 20, h - 20 - fs * 0.9);
    x.fillStyle = '#e8c66a'; x.font = '700 ' + Math.round(fs * 0.7) + 'px "Arial Narrow", Impact, sans-serif';
    x.fillText('MAPA 3D · ESCALA REAL 1:1', w - 20, h - 20);
    c.toBlob(function (blob) {
      var a = document.createElement('a'), d = new Date();
      a.href = URL.createObjectURL(blob);
      a.download = 'san-miguel-virtual-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2) + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      L.ui.flash('Foto guardada');
    }, 'image/png');
  }

  L.paseo = {
    show: function (g) {
      L.paseo.hide();
      var V = L.view3d;
      box = document.createElement('div'); box.className = 'paseo';
      var head = document.createElement('div'); head.className = 'phead';
      head.innerHTML = '<b>SAN MIGUEL VIRTUAL</b><span>Mapa 3D · escala real 1:1</span>';
      box.appendChild(head);
      var places = document.createElement('div'); places.className = 'prow';
      L.walkPlaces(g.city).forEach(function (pl) { places.appendChild(button(pl.name, function () { L.walkGo(g, pl); if (V) V.around = g.player.aim; })); });
      box.appendChild(places);
      var views = document.createElement('div'); views.className = 'prow';
      var v3 = button(V && V.on ? 'Ver en 2D' : 'Ver en 3D', function () { if (V.fp) V.toggleFp(g); V.toggle(); v3.textContent = V.on ? 'Ver en 2D' : 'Ver en 3D'; }, 'pbtn alt');
      views.appendChild(v3);
      views.appendChild(button('Primera persona', function () { if (!V.on) { V.toggle(); v3.textContent = 'Ver en 2D'; } V.toggleFp(g); }, 'pbtn alt'));
      views.appendChild(button('📷 Foto', function () { photo(g); }, 'pbtn gold'));
      box.appendChild(views);
      var hint = document.createElement('div'); hint.className = 'phint';
      hint.textContent = 'WASD o arrastrá con el dedo: caminar · Q / E: girar · rueda: acercar · C: primera persona · V: 2D / 3D';
      box.appendChild(hint);
      document.body.appendChild(box);
    },
    hide: function () { if (box) { box.remove(); box = null; } },
    photo: photo
  };
})(this.Lluvia = this.Lluvia || {});
