const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), K = require('../js/kicad.js');
const R = path.join(__dirname, '../fuentes'), list = JSON.parse(fs.readFileSync(R + '/placas.json', 'utf8'));
for (const x of list) test('placa interactiva: ' + x.part, () => {
  const b = K.parseBoard(fs.readFileSync(path.join(R, x.dir, x.file), 'utf8')), withPads = b.parts.filter(p => p.pads.length).length; let ok = 0, bad = 0;
  assert.ok(withPads / b.parts.length > .6, `${withPads} de ${b.parts.length} con pines`); assert.ok(b.tracks.some(t => t[5] === 'F.Cu') && b.tracks.some(t => t[5] === 'B.Cu'));
  const grid = new Map(); b.tracks.forEach(t => [[t[0], t[1]], [t[2], t[3]]].forEach(e => { const k = Math.round(e[0] * 20) + ',' + Math.round(e[1] * 20); if (!grid.has(k)) grid.set(k, new Set()); grid.get(k).add(t[6]); }));
  b.parts.forEach(p => p.pads.forEach(q => { const n = q.net && grid.get(Math.round(q.p[0] * 20) + ',' + Math.round(q.p[1] * 20)); if (n) n.has(q.net) ? ok++ : bad++; }));
  assert.ok(ok > 5, 'coincidencias ' + ok); assert.ok(bad <= ok * .02, `${bad} pines no coinciden con su pista, ${ok} sí`);
  assert.ok(fs.readdirSync(path.join(R, x.dir)).some(f => /^(LICENCIA|README)/.test(f)));
});
