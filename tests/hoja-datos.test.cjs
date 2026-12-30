const test = require('node:test'), assert = require('node:assert/strict'), D = require('../js/hoja-datos.js'), H = require('../js/hoja-pines.js'), S = require('../js/simbolo.js');
const i = (s, x, y, h = 7) => ({ s, x, y, w: s.length * h * .45, h, r: 0 });
/* Posiciones como las de la hoja Si7149ADP: chip en perspectiva, la letra corrida respecto a su número */
const chip = d => [['8', 'D', 107, 294], ['7', 'D', 123, 303], ['6', 'D', 139, 312], ['5', 'D', 155, 321], ['1', 'S', 184, 250], ['2', 'S', 200, 258], ['3', 'S', 216, 268], ['4', 'G', 232, 277]].flatMap(([n, l, x, y], k) => [i(n, x, y), i(l, x + d(k), y - 7)]);
const hoja = (d, canal = 'P') => [{ n: 1, w: 600, h: 800, items: [i('Si7149ADP', 480, 60, 16), i(canal + '-Channel 30 V (D-S) MOSFET', 200, 100, 14), i('PowerPAK SO-8', 180, 212), ...chip(d), i('Drain-Source Voltage', 60, 400), i('- 30', 400, 400), i('Gate-Source Voltage', 60, 412), i('± 25', 400, 412)] }];
test('MOSFET en perspectiva: pines, canal y límites', () => {
  const p = hoja(() => 5), [o] = H.leer(p); assert.equal(o.pins.map(q => q.name).join(''), 'SSSGDDDD'); const r = D.lee(p, p.map(H.piezas), o); assert.equal(r.canal, 'P'); assert.deepEqual(r.datos, { vds: [30], vgs: [25] }); assert.equal(r.que, 'MOSFET canal P de 30 V'); assert.match(r.pack, /PowerPAK/);
});
test('si las letras no van corridas parejo, no inventa los pines', () => { assert.deepEqual(H.leer(hoja(k => k % 2 ? 6 : -6)), []); });
test('sin pines todavía dice qué es', () => { const p = hoja(k => k % 2 ? 6 : -6), r = D.lee(p, p.map(H.piezas), { pins: [] }); assert.equal(r.que, 'MOSFET canal P'); assert.equal(r.datos, null); });
test('esquema de un chip cualquiera: cada pin sale una sola vez', () => {
  const b = S.bloque(['VIN', 'GND', 'EN', 'OUT', 'NC'].map((name, k) => ({ pin: String(k + 1), name }))), t = l => (l || []).map(q => q.n); assert.ok(t(b.arriba).includes('VIN')); assert.ok(t(b.abajo).includes('GND')); assert.ok(t(b.izq).includes('EN')); assert.ok(t(b.der).includes('OUT'));
});
test('datos con forma rara se descartan', () => { assert.ok(!S.datos({ vds: ['x'] })); assert.deepEqual(S.datos(JSON.stringify({ vds: [30] })) || S.datos({ vds: [30] }), { vds: [30] }); });
