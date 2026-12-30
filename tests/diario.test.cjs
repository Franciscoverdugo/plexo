const test = require('node:test'), assert = require('node:assert'), D = require('../js/diario.js');
const r = (name, mode, value, o = {}) => Object.assign({ name, mode, value: value === 'OL' ? null : value, text: value === 'OL' ? 'OL' : '' }, o);
test('valores escritos a mano', () => {
  for (const [t, m, v] of [['4.7k', 'ohm', 4700], ['4,7 kΩ', 'ohm', 4700], ['452 mV', 'diodo', 0.452], ['452', 'diodo', 0.452], ['0.452', 'diodo', 0.452], ['3,3', 'V', 3.3], ['1.2M', 'ohm', 1.2e6], ['12 V', 'V', 12], ['-0.3', 'V', -0.3], ['.5', 'V', 0.5]]) assert.equal(D.value(t, m).value, v, t);
  assert.equal(D.value('ol', 'diodo').text, 'OL'); assert.equal(D.value('hola', 'V'), null); assert.equal(D.value('', 'V'), null); assert.equal(D.value('cuadrada 5 V', 'onda').text, 'cuadrada 5 V');
});
test('lista pegada: varios formatos y renglones que no se entienden', () => {
  const p = D.parse('PP3V3_G3H diodo 0.452\nR200 pin 1\tohm\t4.7k\tsin batería\nPPBUS;V;12,55\nVBUS 5.1V\nPP1V8 OL\n\nesto no es una medición', 'diodo');
  assert.deepEqual(p.items.map(i => [i.name, i.mode, i.value, i.text, i.condition]), [['PP3V3_G3H', 'diodo', 0.452, '', ''], ['R200 pin 1', 'ohm', 4700, '', 'sin batería'], ['PPBUS', 'V', 12.55, '', ''], ['VBUS', 'diodo', 5.1, '', ''], ['PP1V8', 'diodo', null, 'OL', '']]);
  assert.deepEqual(p.errors.map(e => e.line), [7]);
});
test('compara mala contra buena y ordena lo importante primero', () => {
  const bad = [r('A', 'V', 0.02), r('B', 'V', 3.31), r('C', 'diodo', 0.002), r('D', 'ohm', 1.2), r('E', 'diodo', 'OL'), r('F', 'V', 3.1), r('G', 'V', 5)], good = [r('a', 'V', 3.3), r('B', 'V', 3.3), r('C', 'diodo', 0.45), r('D', 'ohm', 4700), r('E', 'diodo', 0.5), r('F', 'V', 3.3), r('H', 'V', 1)];
  const c = D.compare(bad, good), by = Object.fromEntries(c.rows.map(x => [x.name, x])); assert.deepEqual([c.count.distinta, c.count.dudosa, c.count.igual, c.count.sinReferencia, c.count.sinMedir], [4, 1, 1, 1, 1]);
  assert.match(by.A.why, /Falta esta tensión/); assert.match(by.C.why, /posible corto/); assert.match(by.D.why, /posible corto/); assert.match(by.E.why, /Abierto/); assert.ok(c.rows.slice(0, 4).every(x => x.level === 'distinta')); assert.equal(by.A.pct, -99.4);
});
test('no compara condiciones ni tipos distintos, usa la última lectura y no falla con cero', () => {
  let c = D.compare([r('A', 'V', 0, { condition: 'Apagada' })], [r('A', 'V', 5, { condition: 'Encendida' })]); assert.equal(c.rows.length, 1); assert.equal(c.rows[0].level, 'condicion');
  c = D.compare([r('A', 'V', 5)], [r('A', 'diodo', 0.5)]); assert.deepEqual([c.count.sinReferencia, c.count.sinMedir], [1, 1]);
  c = D.compare([r('A', 'V', 0, { created: 1 }), r('A', 'V', 5, { created: 2 })], [r('A', 'V', 5)]); assert.equal(c.count.igual, 1);
  c = D.compare([r('A', 'V', 0.5)], [r('A', 'V', 0)]); assert.equal(c.rows[0].level, 'distinta'); assert.equal(c.rows[0].pct, null);
  c = D.compare([r('x', 'V', 1, { ref: 'C1', pin: '1' })], [r('otro nombre', 'V', 1, { ref: 'c1', pin: '1' })]); assert.equal(c.count.igual, 1);
});
test('nombres parecidos: reconoce el mismo punto y no confunde uno con otro', () => {
  const D = require('../js/diario.js'), l = [{ name: 'HDMI pin 1 · D2+', ref: 'HDMI', pin: '1', mode: 'diodo' }, { name: 'HDMI pin 11', ref: 'HDMI', pin: '11', mode: 'diodo' }, { name: 'U15 pin 3', ref: 'U15', pin: '3', mode: 'diodo' }, { name: 'PP3V3_S5', mode: 'diodo' }], p = (n, m = 'diodo') => (D.parecido({ name: n, mode: m }, l) || {}).name;
  assert.equal(p('HDMI 1'), 'HDMI pin 1 · D2+'); assert.equal(p('hdmi terminal 1'), 'HDMI pin 1 · D2+'); assert.equal(p('HDMI 11'), 'HDMI pin 11'); assert.equal(p('U153'), undefined); assert.equal(p('HDMI'), undefined); assert.equal(p('pp3v3 s5'), 'PP3V3_S5'); assert.equal(p('HDMI 1', 'V'), undefined);
  const r = D.compare([{ name: 'HDMI 1', mode: 'diodo', value: .4 }], [Object.assign({ value: .4 }, l[0])]); assert.equal(r.rows.length, 1); assert.equal(r.rows[0].level, 'igual');
});
