const test = require('node:test'), assert = require('node:assert'), X = require('../server/componentes.cjs');
const first = q => X.search(q).items[0], pins = q => X.get(first(q).id).pins, type = (q, n) => pins(q).find(p => p.num === n).type;
test('catálogo: cantidad y búsqueda por marca', () => {
  assert.ok(X.search('').total > 20000); assert.equal(first('ap2112k 3.3').name, 'AP2112K-3.3'); assert.equal(first('STM32F103C8T6 991KA').name, 'STM32F103C8Tx'); assert.equal(first('SN74LVC1G08DBVR').name, '74LVC1G08');
  assert.ok(first('reguladores 3.3V')); assert.equal(X.search('TPS51125').items.length, 0, 'no propone un chip con otra función'); for (const q of ['"', '*', "' OR 1=1 --", 'NEAR(', '((', 'a"b*']) X.search(q);
});
test('terminales contra valores conocidos', () => {
  assert.deepEqual(pins('AP2112K-3.3').map(p => p.name + ':' + p.type), ['VIN:pwr', 'GND:gnd', 'EN:in', 'NC:nc', 'VOUT:pout']);
  assert.deepEqual(pins('LM358').map(p => p.type), ['out', 'in', 'in', 'pwr', 'in', 'in', 'out', 'pwr']); assert.equal(type('STM32F103C8Tx', '35'), 'gnd'); assert.equal(type('STM32F103C8Tx', '48'), 'pwr'); assert.equal(type('STM32F103C8Tx', '7'), 'in');
  for (const n of ['1', '15', '38', '39']) assert.equal(type('ESP32-WROOM-32E', n), 'gnd', 'tierra ' + n);
});
test('toda forma con dibujo tiene al menos una terminal que coincide', () => {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(require('path').join(__dirname, '../fuentes/componentes/componentes.db'), { readOnly: true }); let bad = 0, total = 0, part = 0;
  for (const r of db.prepare('SELECT n.body a,f.body b FROM parts p JOIN pins n ON n.id=p.pins JOIN forms f ON f.id=p.form').iterate()) { const s = new Set(JSON.parse(r.a).map(x => x[0])), pads = [...new Set(JSON.parse(r.b).pads.map(x => x[0]))], ok = pads.filter(x => s.has(x)).length; total++; if (!ok) bad++; else if (ok < pads.length * 0.9) part++; }
  console.log({ total, sinCoincidencia: bad, incompletas: part }); assert.ok(bad / total < 0.01);
});
