const test = require('node:test'), assert = require('node:assert');
const C = require('../js/community.js'), M = require('../js/model.js');
const D = 864e5, now = 1e12, rep = x => Object.assign({ id: 'r', caseId: 'a', type: 'seguridad', status: 'abierto', created: now, text: 'La salida mide 3.3 V, no 5 V' }, x);
const good = n => Array.from({ length: n }, () => ({ caseId: 'a', worked: true }));
test('flujo: autor corrige y quien reportó confirma', () => {
  let r = C.move(rep({ type: 'medicion' }), 'corregido', 'autor', 'Corregí el valor del paso 2', now); assert.equal(r.status, 'corregido');
  r = C.move(r, 'confirmado', 'usuario', '', now); assert.equal(C.pending(r), false); assert.equal(r.log.length, 2);
});
test('el autor no puede cerrar su propio reporte ni responder sin explicación', () => {
  assert.throws(() => C.move(rep(), 'confirmado', 'autor', 'listo, ya quedó', now)); assert.throws(() => C.move(rep(), 'descartado', 'autor', 'no estoy de acuerdo', now)); assert.throws(() => C.move(rep(), 'corregido', 'autor', '', now));
});
test('derechos y seguridad requieren revisor', () => {
  for (const type of ['derechos', 'seguridad']) { const r = rep({ type, status: 'corregido' }); assert.equal(C.canMove(r, 'confirmado', 'usuario'), false); assert.equal(C.canMove(r, 'confirmado', 'revisor'), true); }
});
test('la corrección conserva historial y no permite cambiar precio ni autor', () => {
  const c = { id: 'a', title: 'Viejo', price: 5, author: 'X' }, n = C.correct(c, { title: 'Nuevo', price: 50, author: 'Y' }, 'Título más claro', now);
  assert.deepEqual([n.title, n.price, n.author, n.version, n.history[0].before.title], ['Nuevo', 5, 'X', 2, 'Viejo']); assert.equal(c.title, 'Viejo');
  assert.throws(() => C.correct(c, { title: 'Viejo' }, 'Sin cambio alguno', now));
});
test('reporte grave retiene; sin respuesta en 7 días pausa; reabrir reinicia el plazo', () => {
  const q = (r, t = now) => C.quality({ id: 'a' }, good(12), r, t);
  assert.equal(q([]).share, .7); assert.equal(q([rep()]).share, .6); assert.equal(q([rep()]).hold, true); assert.equal(q([rep()]).paused, false);
  assert.equal(q([rep()], now + 8 * D).paused, true); assert.equal(q([rep({ type: 'falta' })], now + 8 * D).paused, false);
  assert.equal(q([rep({ status: 'abierto', opened: now + 7 * D })], now + 8 * D).paused, false);
});
test('pago: retención por reporte, 70% destacado y fondo sin exceder el monto', () => {
  assert.deepEqual(M.split(5, .7), { author: 3.5, platform: 1.5 });
  const s = [{ caseId: 'a', author: 3, platform: 2, date: now - 30 * D }]; assert.equal(M.balance(s, now, ['a']).held, 3); assert.equal(M.balance(s, now).ready, 3);
  const p = C.pool(100, [{ caseId: 'a', worked: 10, share: .7 }, { caseId: 'b', worked: 10, share: .6 }, { caseId: 'c', worked: 99, hold: true }]);
  assert.equal(p[2].usd, 0); assert.ok(p[0].usd > p[1].usd); assert.ok(p.reduce((a, x) => a + x.usd, 0) <= 100);
});
