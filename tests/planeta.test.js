// The Club Planeta planner model (planeta/plan.js).

test('planeta: a column of tablones is 6 + cut + 6 with 8 people each', () => {
  const P = Planeta, plan = P.emptyPlan();
  const c = P.makeItem(plan, 'columna', 0, 0);
  assert.strictEqual(c.n, 6);
  assert.strictEqual(c.tramos, 2);
  assert.strictEqual(c.seats, 96);
  assert.ok(Math.abs(c.w - (12 * 2.44 + 1.5)) < 1e-9);
  assert.strictEqual(P.rowTablones(c).length, 12);
  assert.strictEqual(P.chairs(c).length, 96);
  c.n = 5; c.tramos = 3; c.gap = 2; P.fitRow(c);
  assert.strictEqual(c.seats, 120);
  assert.ok(Math.abs(c.w - (15 * 2.44 + 4)) < 1e-9);
  // the cut leaves room: no tablón crosses into it
  const t = P.rowTablones(c);
  assert.ok(Math.abs(t[5][0] - t[4][1] - 2) < 1e-9);
});

test('planeta: chairs go around round tables and along long ones', () => {
  const P = Planeta, plan = P.emptyPlan();
  const r = P.makeItem(plan, 'mesa10', 0, 0);
  assert.strictEqual(P.chairs(r).length, 10);
  for (const ch of P.chairs(r)) assert.ok(Math.abs(Math.hypot(ch.x, ch.y) - (r.w / 2 + 0.38)) < 1e-9);
  const t = P.makeItem(plan, 'tablon', 0, 0);
  const ch = P.chairs(t);
  assert.strictEqual(ch.length, 8);
  assert.strictEqual(ch.filter((c) => c.y < 0).length, 4);
  const head = P.makeItem(plan, 'principal', 0, 0);
  assert.ok(P.chairs(head).every((c) => c.y < 0), 'the head table only has chairs on one side');
});

test('planeta: tables are numbered and clicks find the right thing, turned or not', () => {
  const P = Planeta, plan = P.emptyPlan();
  plan.items.push(P.makeItem(plan, 'terreno', 0, 0, { w: 50, d: 50 }));
  const a = P.makeItem(plan, 'mesa10', 0, 0); plan.items.push(a);
  const b = P.makeItem(plan, 'mesa10', 5, 0); plan.items.push(b);
  assert.strictEqual(a.label, 'Mesa 1');
  assert.strictEqual(b.label, 'Mesa 2');
  assert.strictEqual(P.hitTest(plan, 0, 0).id, a.id, 'furniture is above the ground');
  assert.strictEqual(P.hitTest(plan, 20, 20).type, 'terreno');
  const bar = P.makeItem(plan, 'barra', 10, 10, { rot: 90 }); plan.items.push(bar);
  assert.strictEqual(P.hitTest(plan, 10, 11.8).id, bar.id, 'turned 90°, it runs along y');
  assert.notStrictEqual(P.hitTest(plan, 11.8, 10).id, bar.id);
});

test('planeta: a long green gazebo is a row of 3 x 3 roofs', () => {
  const P = Planeta, plan = P.emptyPlan();
  const g = P.makeItem(plan, 'gazebo', 0, 0, { w: 12 });
  assert.strictEqual(P.modules(g), 4);
  assert.strictEqual(P.tentPosts(g).length, 10, 'posts at both sides of each joint');
  assert.strictEqual(P.modules(P.makeItem(plan, 'carpagrande', 0, 0)), 1, 'a big tent is one roof');
});

test('planeta: undo and redo walk the saved plans', () => {
  const P = Planeta, h = new P.History();
  h.reset('a'); h.push('b'); h.push('c');
  assert.strictEqual(h.undo(), 'b');
  assert.strictEqual(h.undo(), 'a');
  assert.strictEqual(h.undo(), null);
  assert.strictEqual(h.redo(), 'b');
  h.push('d');
  assert.strictEqual(h.redo(), null, 'a new change drops what was undone');
  assert.strictEqual(h.undo(), 'b');
});

test('planeta: a saved plan reads back the same and junk is dropped', () => {
  const P = Planeta, plan = P.defaultPlan();
  const back = P.parse(P.serialize(plan));
  assert.deepStrictEqual(back.items, plan.items);
  const odd = P.parse({ name: 'x', items: [{ type: 'nada' }, { type: 'mesa8', x: 'no', seats: -3 }], bg: { src: 'javascript:alert(1)' } });
  assert.strictEqual(odd.items.length, 1);
  assert.strictEqual(odd.items[0].x, 0);
  assert.strictEqual(odd.items[0].seats, 0);
  assert.strictEqual(odd.bg, null);
});

test("planeta: this year's sketch has five columns of 96 and the stage at the bottom", () => {
  const P = Planeta, plan = P.defaultPlan(), st = P.stats(plan);
  const cols = plan.items.filter((it) => it.type === 'columna' && it.seats > 0);
  // the stations are tablones without chairs, each under its row of gazebos
  const stations = plan.items.filter((it) => it.type === 'columna' && !it.seats);
  assert.strictEqual(stations.length, 4);
  for (const s of stations) {
    const roof = plan.items.find((g) => g.type === 'gazebo' && g.x === s.x && g.y === s.y);
    assert.ok(roof && roof.w >= s.w, `${s.label} is under its gazebos`);
  }
  assert.deepStrictEqual(cols.map((c) => c.label), ['Melo', 'Thomas', 'Romi', 'Checho', 'Nicol']);
  assert.strictEqual(st.seats, 480);
  const stage = plan.items.find((it) => it.type === 'escenario' && /Escenario/.test(it.label));
  for (const c of cols) assert.ok(P.bounds([c]).y1 < P.bounds([stage]).y0, 'tables end before the stage');
  // columns do not touch each other, chairs included
  for (let i = 1; i < cols.length; i++) assert.ok(P.bounds([cols[i]]).x0 > P.bounds([cols[i - 1]]).x1);
  for (const it of plan.items) if (it.type !== 'texto' && it.type !== 'porton') {
    const b = P.bounds([it]);
    assert.ok(b.x0 >= -0.01 && b.x1 <= 60.01 && b.y0 >= -0.01 && b.y1 <= 90.01, `${it.label || it.type} is inside the ground`);
  }
});
