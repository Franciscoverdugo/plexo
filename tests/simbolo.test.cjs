const test = require('node:test'), assert = require('node:assert/strict'), M = require('../js/simbolo.js'), H = require('../js/hoja-pines.js');
const P = (...l) => l.map((name, i) => ({ pin: String(i + 1), name })), t = (s, cx, cy) => ({ s, cx, cy });
test('dos MOSFET en un SO-8: cada terminal con todos sus pines', () => {
  const [a, b] = M.de(P('S1', 'G1', 'S2', 'G2', 'D2', 'D2', 'D1', 'D1')); assert.deepEqual([a.G, a.S, a.D], [['2'], ['1'], ['7', '8']]); assert.deepEqual([b.G, b.S, b.D], [['4'], ['3'], ['5', '6']]); assert.equal(b.n.D, 'D2');
});
test('uno solo, nombres completos, drenaje compartido y pines unidos por dentro', () => {
  assert.deepEqual(M.de(P('S', 'S', 'S', 'G', 'D', 'D', 'D', 'D'))[0].S, ['1', '2', '3']); assert.equal(M.de(P('Gate', 'Source', 'Drain')).length, 1); assert.deepEqual(M.de(P('S1', 'G1', 'S2', 'G2', 'D')).map(x => x.D), [['5'], ['5']]);
  const [a, b] = M.de(P('G1', 'D1', 'S1/D2', 'G2', 'S2')); assert.deepEqual([a.S, b.D], [['3'], ['3']]);
});
test('lo que no es un MOSFET no se dibuja', () => { for (const l of [['D', 'Q', 'CLK', 'GND'], ['D1', 'D2', 'D3'], ['S', 'D', 'G', 'VCC'], ['', ''], ['G', 'S']]) assert.deepEqual(M.de(P(...l)), [], l.join()); });
test('canal según la descripción; si dice los dos, no adivina', () => { assert.equal(M.deTexto('MOSFET canal P de 20 V', 1), 'P'); assert.equal(M.deTexto('Dual N-Channel MOSFET', 2), 'NN'); assert.equal(M.deTexto('MOSFET canal N y P', 2), ''); assert.equal(M.deTexto('Regulador', 1), ''); });
/* Posiciones reales de la primera página de la hoja Si4564DY */
const hoja = [t('N- and P-Channel 40 V (D-S) MOSFET', 311, 90), t('N-Channel', 83, 174), t('P-Channel', 83, 201), t('S1', 118, 270), t('G1', 118, 284), t('S2', 118, 299), t('G2', 118, 313), t('D1', 226, 270), t('D1', 226, 284), t('D2', 226, 299), t('D2', 226, 313), t('G1', 378, 296), t('D1', 421, 246), t('S1', 421, 339), t('N-Channel MOSFET', 422, 352), t('G2', 480, 286), t('S2', 523, 246), t('D2', 524, 339), t('P-Channel MOSFET', 522, 352)];
test('canal según el rótulo junto al dibujo de la hoja', () => {
  const T = M.de(P('S1', 'G1', 'S2', 'G2', 'D2', 'D2', 'D1', 'D1')); assert.equal(M.canales([hoja], T), 'NP'); assert.equal(M.canales([hoja.filter(i => !/MOSFET$/.test(i.s) || i.cy < 100)], T), '', 'sin rótulo junto al dibujo no adivina');
  assert.equal(M.canales([[t('Dual N-Channel MOSFET', 1, 1)]], T), 'NN'); assert.equal(M.canales([[t('Datos', 1, 1)]], T), '');
});
test('el diodo interno se prueba al revés en canal P', () => { const [a, b] = M.de(P('S1', 'G1', 'S2', 'G2', 'D2', 'D2', 'D1', 'D1')); assert.deepEqual(M.prueba(a, 'N'), { roja: 'S1', negra: 'D1' }); assert.deepEqual(M.prueba(b, 'P'), { roja: 'D2', negra: 'S2' }); assert.equal(M.prueba(a, ''), null); });
test('número de parte: lo más grande de la primera página que parece uno', () => {
  const i = (s, y, h) => ({ s, x: 50, y, w: s.length * h * .5, h, r: 0 }), pag = l => [{ n: 1, w: 600, h: 800, items: l }];
  assert.equal(H.parte(pag([i('Vishay Siliconix', 90, 14), i('Si4564DY', 65, 16), i('IEC 61249-2-21', 200, 9), i('Si4564DY-T1-GE3', 480, 7)])), 'Si4564DY'); assert.equal(H.parte(pag([i('General description', 60, 20), i('2002/95/EC', 90, 9)])), '');
});
