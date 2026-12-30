const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const K = require('../js/kicad.js'), M = require('../js/model.js');
const b = K.parseBoard(fs.readFileSync(path.join(__dirname, '../fuentes/speeduino-dropbear/DropBear.kicad_pcb'), 'utf8'));
const part = r => b.parts.find(p => p.ref === r), net = (r, n) => b.nets[part(r).pads.find(p => p.n === n).net];

test('la ruta de alimentación usada en los casos existe en el diseño', () => {
  assert.equal(net('J2', 'A1'), '12V-SW'); assert.equal(net('D40', '2'), '12V-SW'); assert.equal(net('D40', '1'), '12V-PROT');
  assert.equal(net('D39', '1'), '12V-PROT'); assert.equal(net('U15', '1'), '12V-PROT'); assert.equal(net('U15', '3'), '+5V');
  assert.equal(net('F2', '1'), '+5V'); assert.equal(net('F2', '2'), 'VDDA'); assert.equal(net('J2', 'A3'), 'VDDA');
});
test('la ruta de encendido del cilindro 1 existe', () => {
  assert.equal(net('U7', '3'), net('U5', '4')); assert.equal(net('U5', '5'), 'IGN1'); assert.equal(net('J1', 'B1'), 'IGN1'); assert.equal(net('U5', '6'), 'IGN_V+');
});
test('geometría: los pines girados coinciden con pistas de su misma red', () => {
  let ok = 0, bad = 0;
  for (const p of b.parts) for (const q of p.pads) {
    if (!q.net) continue;
    const r = Math.max(...q.s) / 2 + .01;
    const ends = b.tracks.flatMap(t => [[t[0], t[1], t[6]], [t[2], t[3], t[6]]]).filter(e => Math.hypot(e[0] - q.p[0], e[1] - q.p[1]) < Math.min(...q.s) / 2);
    if (!ends.length || !r) continue;
    ends.some(e => e[2] === q.net) ? ok++ : bad++;
  }
  assert.ok(ok > 400, 'coincidencias: ' + ok); assert.equal(bad, 0);
});
test('rechaza archivos que no son placas', () => { assert.throws(() => K.parseBoard('hola')); assert.throws(() => K.parseBoard('(kicad_sch (version 1))')); assert.throws(() => K.parseBoard('(kicad_pcb (net 1 "A")')); });
test('sin derechos comprobados no se publica', () => {
  assert.equal(M.rights({ origin: 'desconocido' }).ok, false); assert.equal(M.rights({ origin: 'propia' }).ok, false); assert.equal(M.rights({ origin: 'abierta', license: 'X', source: 'javascript:1' }).ok, false);
  assert.equal(M.rights({ origin: 'propia', declared: true }).ok, true); assert.equal(M.rights({ origin: 'abierta', license: 'CERN-OHL-S-2.0', source: 'https://x.y' }).ok, true);
});
test('reparto, retención y reembolso', () => {
  assert.deepEqual(M.split(5), { author: 3, platform: 2 });
  const now = 1e12, d = 864e5, s = x => Object.assign({ author: 3, platform: 2 }, x);
  assert.deepEqual(M.balance([s({ date: now }), s({ date: now - 21 * d }), s({ date: now, refunded: true })], now), { held: 3, ready: 3, refunded: 3, platform: 4 });
});
test('proyección: las cuentas cuadran cada mes', () => {
  let cash = 0;
  for (const r of M.project({}).rows) { cash += r.profit; assert.ok(Math.abs(r.revenue - r.fees - r.authors - r.costs - r.profit) < 1e-6); assert.ok(Math.abs(cash - r.cash) < 1e-6); }
});
test('todos los pasos de ejemplo apuntan a un pin que existe', async () => {
  const saved = []; global.window = { }; global.Store = { get: () => null, put: async (t, r) => { saved.push([t, r]); } };
  require('../js/seed.js'); await global.window.Seed.ensure();
  const cs = saved.filter(x => x[0] === 'cases').map(x => x[1]), board = saved.find(x => x[0] === 'boards')[1];
  assert.equal(cs.length, 3);
  for (const c of cs) { assert.deepEqual(M.caseIssues(c, board), []); for (const s of c.steps) assert.ok(part(s.ref) && part(s.ref).pads.some(p => p.n === s.pin), c.id + ' ' + s.ref + '.' + s.pin); }
});
