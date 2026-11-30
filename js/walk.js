// The walk ("Recorrer San Miguel", data/walk.js): the city alone, to look around. No zombies, no people, no hunger
// or wounds, always midday; you can't get hurt and you can jump to the places people know.
(function (L) {
  'use strict';
  var W = function () { return L.data.walk; };

  // The places to jump to, in the city's own units: { id, name, x, y, lx, ly } (lx, ly: what you look at).
  L.walkPlaces = function (city) {
    var M = city.map, q = M && M.places.find(function (p) { return p[0] === W().from; });
    if (!q) return [];
    var s = city.scale, ox = q[2] * M.unit, oy = q[3] * M.unit;
    return W().places.map(function (p) {
      return { id: p.id, name: p.name, x: (ox + p.at[0]) * s, y: (oy + p.at[1]) * s, lx: (ox + p.look[0]) * s, ly: (oy + p.look[1]) * s };
    });
  };

  // Puts you at a place, on free ground, looking at it.
  L.walkGo = function (g, place) {
    var p = g.player, fr = L.cityFree(g.city, place.x, place.y);
    p.x = fr.x; p.y = fr.y; p.floor = 0; p.z = 0; p.house = null; p.stairOn = null;
    var dx = place.lx - p.x, dy = place.ly - p.y, d = Math.hypot(dx, dy) || 1;
    p.dirX = dx / d; p.dirY = dy / d; p.aim = Math.atan2(dy, dx);
  };

  function midday(g) {
    var K = L.data.clock;
    g.time = (W().hour - K.start) * K.hour; g.slept = 0;
  }

  // Makes a city game into a walk: call it right after creating the game.
  L.makeWalk = function (g) {
    g.walk = true; g.god = true; g.spawning = false;
    g.enemies.length = 0; g.chests.length = 0; g.people = [];
    midday(g);
    var first = L.walkPlaces(g.city)[0];
    if (first) L.walkGo(g, first);
  };

  // Every frame, after the game's own update: nobody comes, the light stays, you stay whole.
  L.updateWalk = function (g) {
    if (!g.walk) return;
    g.enemies.length = 0; g.enemyShots.length = 0; g.chests.length = 0;
    if (g.people && g.people.length) g.people = [];
    midday(g);
    g.player.hp = g.player.stats.maxHp; g.respawn = 0;
  };
})(this.Lluvia = this.Lluvia || {});
