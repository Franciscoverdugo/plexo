const t = require('node:test'), assert = require('node:assert/strict'), D = require('../js/diario.js'), T = require('../js/taller.js');
t('multímetro completo: cada función entiende sus unidades y rechaza las ajenas', () => {
  for (const [raw, mode, v, out] of [['22 µF', 'F', 22e-6, '22 µF'], ['100n', 'F', 1e-7, '100 nF'], ['4.7uF', 'Fs', 4.7e-6, '4.7 µF'], ['33 pF', 'F', 33e-12, '33 pF'], ['1000 µF', 'F', 1e-3, '1000 µF'], ['120 mA', 'A', .12, '120 mA'], ['1.5', 'A', 1.5, '1.5 A'], ['80 µA', 'A', 8e-5, '80 µA'], ['32.768 kHz', 'Hz', 32768, '32.768 kHz'], ['24 MHz', 'Hz', 24e6, '24 MHz'], ['50 %', 'pct', 50, '50 %'], ['45 °C', 'C', 45, '45 °C'], ['12,5 V', 'Vca', 12.5, '12.5 V~'], ['0 mA', 'A', 0, '0 A']]) { const g = D.value(raw, mode); assert.ok(g, raw); assert.ok(Math.abs(g.value - v) <= Math.abs(v) * 1e-9, raw + ' ' + g.value); assert.equal(D.show(Object.assign({ mode }, g)), out); }
  for (const [raw, mode] of [['22', 'F'], ['5 V', 'F'], ['-3 µF', 'F'], ['120', 'pct'], ['5 µF', 'Hz'], ['hola', 'cont'], ['3 kA', 'A']]) assert.equal(D.value(raw, mode), null, raw);
  assert.equal(D.value('pita', 'cont').text, 'Pita'); assert.equal(D.value('OL', 'cont').text, 'No pita'); assert.equal(D.value('0.3', 'cont').value, .3);
});
t('comparar capacitancia, continuidad, corriente y temperatura', () => {
  const F = v => ({ value: v, text: '' }); assert.equal(D.judge('F', F(21e-6), F(22e-6)).level, 'igual'); assert.match(D.judge('Fs', F(2e-6), F(22e-6)).why, /posible capacitor/); assert.equal(D.judge('F', F(10e-12), F(33e-12)).level, 'distinta');
  assert.match(D.judge('cont', { value: null, text: 'Pita' }, { value: null, text: 'No pita' }).why, /posible corto/); assert.equal(D.judge('cont', F(.4), { value: null, text: 'Pita' }).level, 'igual'); assert.match(D.judge('A', F(.9), F(.12)).why, /posible fuga/);
  assert.ok(!T.agree('F', F(10e-12), F(47e-12))); assert.ok(T.agree('F', F(1e-7), F(1.05e-7))); assert.match(T.puntas('F'), /cada lado/);
});
t('lista pegada con todas las funciones', () => {
  const r = D.parse('C12 22 µF\nC13 capacitancia 100nF en la placa\nF1 pita\nY1 32.768 kHz\nPPBUS 12.6 V\nU2 45 °C\nR5 4.7k'); assert.deepEqual(r.errors, []); assert.deepEqual(r.items.map(i => i.mode), ['F', 'F', 'cont', 'Hz', 'V', 'C', 'ohm']);
});
