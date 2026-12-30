const test = require('node:test'), assert = require('node:assert'), F = require('../js/ficha.js');
const pt = { id: 'p1' }; let t = 0;
const read = (by, value, x = {}) => ({ kind: 'lectura', status: 'publicado', by, created: ++t, payload: { pointId: 'p1', state: 'buena', value }, ...x });
test('el mismo PN escrito distinto encuentra la ficha existente', () => {
  const bs = [{ id: 'a', part: '0 261 200 081', public: true }, { id: 'b', part: 'X-1', public: false }];
  assert.equal(F.findDuplicate(bs, '0261-200.081').id, 'a'); assert.equal(F.findDuplicate(bs, '0261200081', 'a'), null); assert.equal(F.findDuplicate(bs, 'x1'), null); assert.equal(F.findDuplicate(bs, ''), null);
});
test('consenso: mediana, una lectura por persona, solo aportes publicados', () => {
  const l = [read('ana', 9), read('ana', 5), read('beto', 5.1), read('caro', 4.9), read('x', 50, { status: 'revision' })], c = F.consensus(pt, l);
  assert.deepEqual([c.people, c.median, c.label], [3, 5, 'Confirmada']); assert.equal(F.consensus(pt, []).label, 'Sin lecturas'); assert.equal(F.consensus(pt, [read('a', 5), read('b', 12)]).label, 'Lecturas distintas');
});
test('control de calidad antes de publicar', () => {
  const b = { id: 'a', part: 'ABC-1', maker: 'Acme', photo: 'x', origin: 'propia', declared: true, points: [1, 2, 3, 4, 5].map(i => ({ id: 'p' + i })) };
  assert.ok(F.ready(F.checks({ kind: 'placa' }, b, []))); assert.ok(!F.ready(F.checks({ kind: 'placa' }, { ...b, declared: false }, []))); assert.ok(!F.ready(F.checks({ kind: 'placa' }, b, [{ id: 'z', part: 'abc1', public: true }])));
  assert.ok(F.ready(F.checks({ kind: 'lectura', payload: { pointId: 'p1', value: 5, state: 'buena' } }, b))); assert.ok(!F.ready(F.checks({ kind: 'lectura', payload: { pointId: 'no', value: 5, state: 'buena' } }, b)));
});
test('la revisión exige motivo al devolver y no se repite', () => {
  assert.throws(() => F.review({ status: 'revision' }, 'devuelto', '', 1)); assert.equal(F.review({ status: 'revision' }, 'publicado', '', 1).status, 'publicado'); assert.throws(() => F.review({ status: 'publicado' }, 'publicado', '', 1));
});
test('reparto: suma exacta y repetir lecturas no aumenta la ganancia', () => {
  const l = [{ kind: 'placa', status: 'publicado', by: 'ana', created: 0, payload: {} }, read('beto', 5), read('beto', 5), read('beto', 5)];
  assert.deepEqual(F.weights(l), { ana: 40, beto: 1 });
  const s = F.splitSale(5, .6, 'caro', l), sum = Object.values(s.people).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 3) < 1e-9); assert.equal(s.platform, 2); assert.ok(s.people.caro >= 2.1 && s.people.ana > .8);
  assert.deepEqual(F.splitSale(5, .6, 'caro', []).people, { caro: 3 });
});
test('una placa confidencial nunca pasa a publicación, sin importar el tipo de aporte', () => {
  const M = require('../js/model.js'), b = { id: 'a', part: 'ABC-1', maker: 'Acme', photo: 'x', origin: 'propia', declared: true, confidential: true, public: true, points: [1, 2, 3, 4, 5].map(i => ({ id: 'p' + i })) };
  assert.equal(M.rights(b).ok, false);
  for (const kind of Object.keys(F.KINDS)) assert.equal(F.ready(F.checks({ kind, note: 'una mejora bien explicada', payload: { pointId: 'p1', value: 5, state: 'buena', declared: true } }, b, [])), false, kind);
  assert.equal(F.findDuplicate([b], 'ABC1'), null);
});
