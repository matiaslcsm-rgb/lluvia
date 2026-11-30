// Boots the game in the browser: canvas size, frame loop, menus and keys.
(function (L) {
  'use strict';
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var match = null, paused = false, last = 0, reward = null;

  // Your Cuaderno, kept in this browser.
  L.profile = L.newProfile();
  try {
    var saved = JSON.parse(localStorage.getItem('lluvia.profile') || 'null');
    if (saved) { var base = L.newProfile(); for (var k in base) if (saved[k] !== undefined) base[k] = saved[k]; L.profile = base; }
  } catch (e) { /* storage blocked or broken: start a fresh notebook */ }
  L.saveProfile = function () { try { localStorage.setItem('lluvia.profile', JSON.stringify(L.profile)); } catch (e) { /* not saved */ } };

  // Where the saved game is kept (js/save.js): this browser.
  try { L.store = window.localStorage; } catch (e) { L.store = null; }

  function game() { return match && match.human.game; }
  L.currentGame = game; // for looking at the running game from the browser console

  function resize() {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    if (match) { game().view.w = canvas.width; game().view.h = canvas.height; }
  }

  var daily = false;
  // After picking a character you start in San Miguel (baked into the game: no internet needed).
  // (L.ui.mapPick + L.loadCity can still download any other place; they are not on the menu for now.)
  // Building the whole city takes about a second: it is built once and kept for the next matches.
  var homeCity = null;
  function start(characterId, isDaily, save, walk) {
    daily = !!isDaily;
    var seed = save ? save.seed : daily ? L.dailySeed(new Date()) : (Date.now() >>> 0) || 1;
    if (homeCity) { begin(characterId, seed, homeCity, null, save, walk); return; }
    L.ui.loading('Armando San Miguel...');
    setTimeout(function () {
      homeCity = L.cityHome(seed);
      // The real map's trees, crosswalks and terrain are worked out here too, not on the first frame.
      if (homeCity.map) { L.mapdraw.prepare(homeCity.map); L.mapdraw.terrain(homeCity.map); }
      begin(characterId, seed, homeCity, null, save, walk);
    }, 30);
  }

  // Movement plus the gun: aim at the mouse (the camera keeps you in the middle), hold the button to shoot.
  function playerInput() {
    var v = L.input.vector(), g = game(), mouse = L.input.mouse, V3 = L.view3d;
    // The walk (js/walk.js): in first person you go where you look; behind you, Q / E turn the camera and WASD go
    // the way the screen shows (up is ahead).
    if (g && g.walk) {
      if (V3 && V3.on && V3.fp) V3.fpInput(g, v);
      else if (V3 && V3.on && V3.around !== undefined) {
        var turn = 1.6 * (L.frameDt || 0);
        if (L.input.key('KeyQ')) V3.around -= turn;
        if (L.input.key('KeyE')) V3.around += turn;
        var r = V3.around + Math.PI / 2, c = Math.cos(r), sn = Math.sin(r), vx = v.x || 0, vy = v.y || 0;
        v.x = vx * c - vy * sn; v.y = vx * sn + vy * c;
      }
      return v;
    }
    if (g && g.player.gun) {
      v.aimX = g.player.x - canvas.width / 2 + mouse.x;
      v.aimY = g.player.y - canvas.height / 2 + mouse.y;
      // In 3D (js/view/world3d.js) the mouse points at the floor through the camera.
      var at3 = L.view3d && L.view3d.on && g.city ? L.view3d.pick(g, mouse.x, mouse.y, canvas.width, canvas.height) : null;
      if (at3) { v.aimX = at3.x; v.aimY = at3.y; }
      if (L.view3d && L.view3d.on && L.view3d.fp && g.city) L.view3d.fpInput(g, v); // first person: move and aim where you look
      v.fire = mouse.down;
      v.aiming = mouse.right; // right button: aim, standing still
      v.slot1 = L.input.key('Digit1'); // the gun
      v.slot2 = L.input.key('Digit2'); // the hand weapon (again: the next one in the backpack)
      v.throwIt = L.input.key('KeyG');   // throw a molotov
      v.run = L.input.key('ShiftLeft') || L.input.key('ShiftRight'); // run
      v.block = L.input.key('Space'); // cover yourself
      v.reload = L.input.key('KeyR');
      v.light = L.input.key('KeyF'); // the flashlight
      v.use = L.input.key('KeyE');   // search a piece of furniture; at a door or window, nail a plank (js/barricade.js)
      v.pry = L.input.key('KeyX');   // at a door or window: pry a plank off, move the furniture back
      v.heal = L.input.key('KeyH');  // a bandage
      v.sleep = L.input.key('KeyZ'); // sleep or wake up (js/rest.js)
    }
    return v;
  }

  // The walk, "Recorrer San Miguel" (js/walk.js): the map alone, in 3D, with its panel (js/view/paseo.js).
  function walk() { start(L.data.characters[0].id, false, null, true); }

  function begin(characterId, seed, city, msg, save, walk) {
    L.fx.clear();
    var mode = walk ? { solo: true, explore: true, gunsOnly: true } : L.data.mode || {};
    match = L.createMatch({ seed: seed, characterId: characterId, viewW: canvas.width, viewH: canvas.height, profile: L.profile, storm: !daily && !!L.ui.storm && L.isUnlocked(L.profile, 'tormenta'),
      pacts: daily ? [] : (L.ui.pacts || []).filter(function (id) { return L.isUnlocked(L.profile, id); }), city: city,
      solo: mode.solo, gunsOnly: mode.gunsOnly, gun: mode.startGun, explore: mode.explore, night: mode.night });
    var g = game();
    g.lootMenu = !!g.night; // searching a piece opens its window (js/loot.js)
    var sp = city.start || { x: city.size / 2, y: city.size / 2 }, fr = L.cityFree(city, sp.x, sp.y);
    if (!g.refuge) { g.player.x = fr.x; g.player.y = fr.y; } // the real game starts in the refuge (js/refuge.js)
    if (msg) L.toast(g, msg, '#ff9a7a');
    // Continuar: back where you lay down in a bed (js/save.js).
    if (save && L.applySave(g, save)) L.toast(g, 'Seguís donde te acostaste en la cama.', '#b9ad86');
    else if (city.name && !g.refuge) L.toast(g, g.night ? 'Arrancás en la plaza de ' + city.name + '. De día hay pocos zombis; de noche salen todos. F prende la linterna.'
      : g.explore ? 'Arrancás en la plaza de ' + city.name + '. Recorré el mapa: por ahora no hay nadie más.'
      : 'Arrancás en la plaza de ' + city.name + '. El Sol Amarillo volvió loca a la gente: no te dejes agarrar.', '#ffd23f');
    if (walk) {
      L.makeWalk(g); g.toasts.length = 0;   // the panel says what to do (js/view/paseo.js)
      if (L.view3d && !L.view3d.on) L.view3d.toggle();
      if (L.view3d) { L.view3d.dist = 30; L.view3d.tilt = 48; L.view3d.around = g.player.aim; } // above the roofs and the trees, facing the place
      if (L.paseo) L.paseo.show(g);
    } else {
      if (L.paseo) L.paseo.hide();
      if (L.view3d) L.view3d.around = undefined; // the game's camera: always from the south
    }
    reward = null;
    paused = false;
    L.ui.hide();
  }

  function pick(i) {
    if (match && L.choose(game(), i)) L.ui.hide();
  }

  // I: your inventory. The game waits while it is open.
  function toggleInventory() {
    if (!match || match.over || game().choice || !game().pack) return;
    if (L.ui.current === 'inventory') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.inventory(game(), toggleInventory);
  }

  // The window of a searched piece (js/loot.js): E or Esc closes it. The game waits while it is open.
  function closePiece() {
    if (match) L.closePiece(game());
    paused = false; L.ui.hide();
  }

  // Talking to a survivor (js/people.js): E or Esc ends it.
  function closeTalk() {
    if (match) L.stopTalking(game());
    paused = false; L.ui.hide();
  }

  // J: the journal (js/story.js). The game waits while it is open.
  function toggleJournal() {
    if (!match || match.over || !game().refuge || !L.ui.journal) return;
    if (L.ui.current === 'journal') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.journal(game(), toggleJournal);
  }

  // Tab: what you can make (js/craft.js). The game waits while the list is open.
  function toggleCraft() {
    if (!match || match.over || game().choice || !game().pack) return;
    if (L.ui.current === 'craft') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.craft(game(), toggleCraft);
  }

  // K: your body's status (js/health.js). The game waits while it is open.
  function toggleStatus() {
    if (!match || match.over || game().choice || !game().pack || !L.ui.status) return;
    if (L.ui.current === 'status') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.status(game(), toggleStatus);
  }

  // M: the big map, what you have seen of the city (js/explored.js). The game waits while it is open.
  function toggleMap() {
    if (!match || match.over || game().choice) return;
    if (L.ui.current === 'map') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.bigMap(game(), toggleMap);
  }

  // F2: the test menu (js/debug.js). The game waits while it is open.
  function toggleDebug() {
    if (!match || match.over || !game().city) return;
    if (L.ui.current === 'debug') { paused = false; L.ui.hide(); return; }
    if (paused) return;
    paused = true;
    L.ui.debug(game(), toggleDebug);
  }

  function togglePause() {
    if (L.ui.current === 'journal') { toggleJournal(); return; }
    if (L.ui.current === 'piece') { closePiece(); return; }
    if (L.ui.current === 'talk') { closeTalk(); return; }
    if (L.ui.current === 'debug') { toggleDebug(); return; }
    if (L.ui.current === 'map') { toggleMap(); return; }
    if (L.ui.current === 'status') { toggleStatus(); return; }
    if (L.ui.current === 'craft') { toggleCraft(); return; }
    if (L.ui.current === 'inventory') { toggleInventory(); return; }
    if (!match || match.over || game().choice || game().walk) return; // the walk has no pause: nothing happens in it
    paused = !paused;
    if (paused) L.ui.pause(togglePause); else L.ui.hide();
  }

  // Space: your ulti toward the mouse, in your arena or in the duel.
  function ulti() {
    var mouse = L.input.mouse;
    if (match.duel && match.human.inDuel) {
      var v = L.duelView, i = match.duel.players.indexOf(match.human);
      if (v) L.castDuelUlti(match.duel, i, (mouse.x - v.ox) / v.scale, (mouse.y - v.oy) / v.scale);
      return;
    }
    var g = game();
    if (g.choice || match.final || !g.player.ulti) return;
    // The camera keeps you in the middle of the screen.
    L.castUlti(g, g.player.x - canvas.width / 2 + mouse.x, g.player.y - canvas.height / 2 + mouse.y);
  }

  // Q / E: bet a slice of your limit on the first or second fighter.
  function bet(side) {
    var mine = match.betting.byPlayer[match.human.index];
    if (!mine) return;
    if (L.placeBet(match, match.human, side, Math.max(1, Math.floor(mine.cap * L.data.bets.pressShare))) || mine.side === side) L.sound.play('bet');
  }

  // The start screen; you play the first character (the old character select stays in the code, off the menu).
  function menu() {
    match = null;
    if (L.paseo) L.paseo.hide();
    var save = L.readSave();
    L.ui.title(function () { start(L.data.characters[0].id); }, save ? function () { start(L.data.characters[0].id, false, L.readSave()); } : null, walk);
  }
  function endless() { if (L.startEndless(match)) { seen.over = false; L.ui.hide(); } }

  addEventListener('keydown', function (e) {
    var n = /^(Digit|Numpad)[1-8]$/.test(e.code) ? Number(e.code.slice(-1)) - 1 : undefined;
    if (L.ui.current === 'title' && e.code === 'Enter') start(L.data.characters[0].id, false, L.readSave()); // Enter: Continuar if there is a saved game
    else if (L.ui.current === 'select' && n !== undefined && L.data.characters[n] && L.isUnlocked(L.profile, L.data.characters[n].id)) start(L.data.characters[n].id);
    else if (L.ui.current === 'daily' && n !== undefined && L.data.characters[n]) start(L.data.characters[n].id, true);
    else if (L.ui.current === 'choice' && n !== undefined) pick(n);
    else if (L.ui.current === 'over' && e.code === 'Enter') menu();
    else if (L.ui.current === 'talk') { if ((e.code === 'KeyE' && !e.repeat) || e.code === 'Escape') closeTalk(); }
    else if (L.ui.current === 'piece') { if ((e.code === 'KeyE' && !e.repeat) || e.code === 'Escape') closePiece(); } // held E (it opened the window) repeats: ignore
    else if (e.code === 'Tab') { e.preventDefault(); if (L.ui.current !== 'inventory') toggleCraft(); }
    else if (e.code === 'KeyI' && L.ui.current !== 'craft' && L.ui.current !== 'status') toggleInventory();
    else if (e.code === 'KeyK' && L.ui.current !== 'craft' && L.ui.current !== 'inventory') toggleStatus();
    else if (L.ui.current === 'craft' && n !== undefined) L.ui.craftPick(n);
    else if (e.code === 'F2') { e.preventDefault(); toggleDebug(); }
    else if (e.code === 'KeyV' && match && game().city && !L.ui.current && L.view3d) L.view3d.toggle(); // the 3D trial
    else if (e.code === 'KeyC' && match && game().city && !L.ui.current && L.view3d) L.view3d.toggleFp(game()); // first person (trial)
    else if (e.code === 'KeyJ' && (!L.ui.current || L.ui.current === 'journal')) toggleJournal();
    else if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    else if ((e.code === 'KeyQ' || e.code === 'KeyE') && match && match.betting && !paused) bet(e.code === 'KeyQ' ? 0 : 1);
    else if (e.code === 'KeyR' && match && !paused && !match.solo) send();
    else if (e.code === 'Space' && match && !paused && !match.over) { e.preventDefault(); if (!game().night) ulti(); } // in the city Space covers you
    else if (e.code === 'KeyM' && match && game().explored && L.ui.current !== 'craft' && L.ui.current !== 'inventory' && L.ui.current !== 'status') toggleMap();
    else if (e.code === 'KeyO' || e.code === 'KeyM' && !(match && game().explored)) L.ui.flash(L.sound.toggle() ? 'Sonido apagado (O)' : 'Sonido prendido (O)');
  });

  // Sounds for what happens in the match itself (duels, bets, the end), comparing with the last frame.
  var seen = { duel: null, betting: null, over: false };
  function matchSounds() {
    if (match.duel && match.duel !== seen.duel) L.sound.play('duel');
    if (match.over && !seen.over) L.sound.play(match.winner === match.human ? 'win' : 'lose');
    seen.duel = match.duel; seen.over = match.over;
  }

  // Gamepad: Start pauses, A casts the ulti the way you walk (or picks), LB/RB bet, D-pad moves between options.
  var padPick = 0;
  function gamepad() {
    L.input.padPresses().forEach(function (b) {
      if (b === 'start' && match && !match.over) togglePause();
      else if (L.ui.current) {
        // Any menu: the D-pad moves between its buttons and A presses the one in focus.
        var items = [].slice.call(document.querySelectorAll('#overlay button:not([disabled])'));
        if (!items.length) return;
        var cur = items.indexOf(document.activeElement);
        if (b === 'left' || b === 'up') padPick = cur < 0 ? 0 : (cur + items.length - 1) % items.length;
        else if (b === 'right' || b === 'down') padPick = cur < 0 ? 0 : (cur + 1) % items.length;
        else if (b === 'a') { if (cur >= 0) items[cur].click(); else items[0].focus(); return; }
        else return;
        items[padPick].focus();
      } else if (match && !paused && !match.over) {
        if (b === 'a') padUlti();
        else if ((b === 'lb' || b === 'rb') && match.betting) bet(b === 'lb' ? 0 : 1);
        else if (b === 'y') send();
      }
    });
  }

  function send() {
    if (L.sendAnegados(match, match.human)) L.sound.play('bet');
    else L.ui.flash('Mandar Anegados: ' + L.cantSend(match, match.human));
  }

  function padUlti() {
    var v = L.input.vector();
    if (match.duel && match.human.inDuel) {
      var i = match.duel.players.indexOf(match.human), f = match.duel.fighters[i], foe = match.duel.fighters[1 - i];
      L.castDuelUlti(match.duel, i, foe.x, foe.y); // on a gamepad, the duel ulti aims at the other one
      return;
    }
    var g = game(), p = g.player, dx = v.x || p.dirX, dy = v.y || p.dirY;
    if (!g.choice && !match.final) L.castUlti(g, p.x + dx * 300, p.y + dy * 300);
  }

  // Touch taps: on the betting panel they bet on that side; anywhere else they cast the ulti toward that point.
  L.input.onTap = function (x, y) {
    if (!match || paused || match.over) return;
    var W = canvas.width, H = canvas.height;
    if (match.betting && match.betting.byPlayer[match.human.index] && y > H - 150 && y < H - 54) { bet(x < W / 2 ? 0 : 1); return; }
    var sb = L.sendBadgeRect;
    if (sb && x >= sb.x && x <= sb.x + sb.w && y >= sb.y && y <= sb.y + sb.h) { send(); return; }
    var mouse = L.input.mouse;
    mouse.x = x; mouse.y = y;
    ulti();
  };

  function frame(t) {
    var dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    gamepad();
    L.frameDt = paused ? 0 : dt;
    if (match && !paused) {
      L.updateMatch(match, dt, playerInput());
      L.fx.consume(game().events);
      if (match.duel && match.duel.events) L.fx.consume(match.duel.events);
      matchSounds();
      if (!game().walk) L.tips.check(match); // the game's tips: not on the walk
      var g = game();
      if (!match.over && g.choice && L.ui.current !== 'choice') L.ui.choice(g.choice, pick, g);
      if (g.openPiece && L.ui.current !== 'piece') { paused = true; L.ui.piece(g, closePiece); }
      if (g.talking && L.ui.current !== 'talk') { paused = true; L.ui.talk(g, closeTalk); }
      if (match.over && L.ui.current !== 'over') {
        if (!reward) {
          reward = L.settleMatch(L.profile, match);
          if (daily) reward.dailyRecord = L.recordDaily(L.profile, L.dailyKey(new Date()), match.human.place || 1, game().kills);
          L.saveProfile();
        }
        if (match.endless && !match.endless.settled) { L.settleEndless(L.profile, match); L.saveProfile(); }
        L.ui.result(match, menu, reward, endless);
      }
    }
    if (match && !paused && game().night) citySteps(game(), dt);
    if (match && match.duel && match.human.inDuel) L.renderDuel(match.duel, ctx, canvas.width, canvas.height, match.duel.players.indexOf(match.human));
    else {
      if (L.view3d && L.view3d.on && match && game().city) L.view3d.render(game(), canvas.width, canvas.height); // the 3D trial (V)
      L.render(game(), ctx, canvas.width, canvas.height, match);
    }
    if (match && !match.over && !game().walk) L.tips.draw(ctx, canvas.width, paused ? 0 : dt);
    requestAnimationFrame(frame);
  }

  // Footsteps in the city: yours every 70 cm walked (louder running), and now and then the shuffle of the nearest
  // zombie walking within 9 m (quieter the farther). No rain is heard until the weather comes.
  var stepAt = null, stepLen = 0, zstepT = 0;
  function citySteps(g, dt) {
    var p = g.player, s = g.city.scale;
    L.sound.rain(L.wx ? L.wx(g, 'rain') * 1.8 : 0); // the black rain (js/weather.js)
    if (stepAt) stepLen += Math.hypot(p.x - stepAt.x, p.y - stepAt.y);
    stepAt = { x: p.x, y: p.y };
    if (stepLen > 0.7 * s) { stepLen = 0; L.sound.play('step', p.running ? 1 : 0.6); }
    zstepT -= dt;
    if (zstepT <= 0) {
      zstepT = 0.35;
      var best = null, bd = 9 * s;
      g.enemies.forEach(function (e) {
        if (e.dead || (e.floor || 0) !== (p.floor || 0) || e.stun > 0) return;
        var d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bd) { bd = d; best = e; }
      });
      if (best) L.sound.play('zstep', 1 - bd / (9 * s), L.soundPlace ? L.soundPlace(g, best.x, best.y).pan : 0); // from its side
    }
  }

  addEventListener('resize', resize);
  resize();
  // ?paseo in the address opens the walk straight away (the link to share: San Miguel Virtual).
  if (/[?&](paseo|mapa)(=|&|$)/.test(location.search)) walk(); else menu();
  requestAnimationFrame(function (t) { last = t; frame(t); });
})(this.Lluvia = this.Lluvia || {});
