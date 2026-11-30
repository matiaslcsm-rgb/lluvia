// The walk, "Recorrer San Miguel" (js/walk.js, data/walk.js; the user: "vendelo como un mapa en 3D escala 1 a 1"):
// the city alone, with no game in it, and jumping to the places people know.

function walkGame(seed) {
  var L = Lluvia, city = L.cityHome(1);
  var g = L.createGame({ seed: seed, city: city, explore: true, noSpawn: true, gunsOnly: true, viewW: 1280, viewH: 720 });
  L.makeWalk(g);
  return g;
}

test('paseo: cada lugar está en el mapa y te deja en el piso libre, mirándolo', function () {
  var L = Lluvia, g = walkGame(81), places = L.walkPlaces(g.city), s = g.city.scale;
  assert.strictEqual(places.length, L.data.walk.places.length, 'faltan lugares');
  places.forEach(function (pl) {
    L.walkGo(g, pl);
    var p = g.player;
    assert.ok(!L.cityHouseAt(g.city, p.x, p.y), pl.name + ': quedaste adentro de un edificio');
    assert.ok(Math.hypot(p.x - pl.x, p.y - pl.y) < 12 * s, pl.name + ': quedaste lejos del lugar');
    var look = Math.atan2(pl.ly - p.y, pl.lx - p.x);
    assert.ok(Math.abs(Math.atan2(Math.sin(p.aim - look), Math.cos(p.aim - look))) < 0.01, pl.name + ': no lo mirás');
  });
});

test('paseo: no viene nadie, siempre es mediodía y no te pasa nada', function () {
  var L = Lluvia, g = walkGame(82), p = g.player, at = L.walkPlaces(g.city)[0];
  assert.ok(Math.hypot(p.x - at.x, p.y - at.y) < 12 * g.city.scale, 'no arrancás en la plaza');
  L.spawnEnemy(g, 'rastrero', p.x + 40, p.y);                 // someone shows up anyway
  for (var t = 0; t < 30; t += 1 / 15) L.update(g, 1 / 15, { x: 1, y: 0 });
  assert.strictEqual(g.enemies.length, 0, 'hay zombis');
  assert.ok(!g.people || g.people.length === 0, 'hay gente');
  var k = L.clockOf(g);
  assert.strictEqual(k.hh, L.data.walk.hour, 'no es mediodía');
  assert.strictEqual(p.hp, p.stats.maxHp);
  assert.ok(!g.over);
});
