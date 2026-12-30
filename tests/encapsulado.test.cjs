const test = require('node:test'), assert = require('node:assert'), E = require('../js/encapsulado.js'), T = require('../js/taller.js');
const X = require('../server/componentes.cjs');
test('numeración en contra del reloj desde la esquina del 1', () => {
  const s = Object.fromEntries(E.pins('lados', 8).map(p => [p[0], p])); assert.ok(s[1][1] < 0 && s[1][2] < 0); assert.ok(s[4][1] < 0 && s[4][2] > 0); assert.ok(s[5][1] > 0 && s[5][2] > 0); assert.ok(s[8][1] > 0 && s[8][2] < 0);
  const q = Object.fromEntries(E.pins('cuatro', 16).map(p => [p[0], p])); assert.equal(Object.keys(q).length, 16); assert.ok(q[5][2] > .4 && q[5][1] < 0); assert.ok(q[9][1] > .4 && q[9][2] > 0); assert.ok(q[13][2] < -.4 && q[13][1] > 0);
});
test('girar y volver da el mismo punto', () => { for (const rot of [0, 1, 2, 3]) { const m = { at: [200, 100], w: 80, h: 40, rot }, at = E.poner(m, ['1', .3, -.2]), b = E.quitar(m, at); assert.ok(Math.abs(b[0] - .3) < .002 && Math.abs(b[1] + .2) < .002); } const g = E.poner({ at: [0, 0], w: 10, h: 10, rot: 1 }, ['1', -.5, -.5]); assert.deepEqual(g, [5, -5]); });
test('valores solo de fuente confiable', () => {
  const id = n => X.search(n).items.find(x => x.name === n).id, c = X.get(id('AMS1117-3.3')); assert.equal(X.values(c.id, c.name).pins['2'].value, 3.3); assert.deepEqual(X.values(id('LM358'), 'LM358').pins, {}); assert.deepEqual(X.values(id('AZ1117-5.0'), 'AZ1117-5.0').pins, {}, 'texto dudoso: no se inventa'); assert.equal(X.values(null, 'TPS51125RGER').pins['17'].max, 5.25);
  const g = E.deCatalogo(c); assert.equal(g.pins.length, 4); assert.ok(g.pins.every(p => Math.abs(p[1]) <= .5 && Math.abs(p[2]) <= .5)); assert.equal(g.pins.find(p => p[0] === '1')[3], 'GND');
});
test('tierra por nombre y punta que le toca', () => { for (const n of ['GND', '/GND', 'AGND', 'PGND', 'GND_AUDIO', 'VSS', 'VSSA']) assert.ok(T.esTierra(n), n); for (const n of ['PP3V3', 'VO', 'GNDX_EN?', 'VSSON', '']) assert.ok(!T.esTierra(n), n); assert.match(T.puntas('V'), /negra a tierra/); assert.match(T.puntas('diodo'), /roja a tierra/); });
test('un dibujo a mano queda parejo y encuentra su encapsulado', () => {
  const f = X.porPatas(2, 8).items.find(x => /^SO/.test(x.g + x.n)), H = 200, at = [500, 400], azar = [3, -4, 2, -3, 4, -2, 3, -3], m = { at, w: 200 * f.r, h: H, rot: 0 };
  m.terms = f.p.filter(p => !p[5]).slice(0, 8).map((p, i) => [String(p[0]), p[1] + azar[i] / 900, p[2] - azar[7 - i] / 900, '', p[3] * (1 + azar[i] / 40), p[4] * (1 - azar[i] / 40)]);
  const l = E.parejo(m); assert.equal(l.length, 8); assert.equal(new Set(l.map(p => p.w.toFixed(3) + 'x' + p.h.toFixed(3))).size, 1, 'todas del mismo tamaño'); assert.equal(new Set(l.map(p => p.x.toFixed(2))).size, 2, 'dos columnas derechas');
  const z = E.encajar(E.trazos(m), f, { at, w: m.w, h: m.h }); assert.ok(z && z.e < .5); assert.ok(Math.hypot(z.at[0] - at[0], z.at[1] - at[1]) < 8, 'queda sobre el dibujo'); assert.equal(E.encajar(E.trazos(m).slice(0, 6), f, null), null, 'con otras patas no se ofrece');
});
test('buscar un encapsulado contando patas', () => {
  const r = X.porPatas(2, 8); assert.ok(r.items.length > 5); assert.ok(r.items.every(f => { const a = E.acomodo(f); return a.lados === 2 && a.n === 8; })); assert.ok(r.cuentas[8] === r.total); assert.match(E.describe(r.items[0]), /^8 patas en 2 lados/); assert.equal(X.porPatas(2, 997).items.length, 0);
  assert.ok(E.sinIdentificar(E.POR_VER)); assert.ok(!E.sinIdentificar('SOIC-8'));
});
test('cambiar el pin 1: los demás siguen en contra del reloj', () => {
  const l = (m, f, n) => E.pins(f, n).map(p => { const [x, y] = E.poner(m, p); return { k: p[0], x, y, w: 3, h: 3 }; }), m = { at: [50, 50], w: 100, h: 100, rot: 0 }, pon = (a, k) => { const r = E.moverUno(a, k); return [a.map(p => ({ ...p, k: r.a.get(p.k) || p.k })), r.raro]; }, en = a => a.map(p => p.k).join();
  const s8 = l(m, 'lados', 8), [b, r] = pon(s8, '5'); assert.equal(en(b), '5,6,7,8,1,2,3,4', 'media vuelta'); assert.equal(r, false); assert.equal(E.otroUno(s8), '5'); assert.equal(E.otroUno(b), '5');
  const [c, rc] = pon(s8, '4'); assert.equal(en(c), '4,3,2,1,8,7,6,5'); assert.ok(rc, 'al revés: se avisa'); assert.equal(en(pon(c, '4')[0]), en(s8), 'y se puede regresar');
  const q = l(m, 'cuatro', 16), [d, rd] = pon(q, '5'); assert.equal(d[4].k, '1'); assert.equal(d[5].k, '2'); assert.equal(d[3].k, '16'); assert.equal(rd, false); assert.equal(E.otroUno(q), '5');
  const ep = [...q, { k: '17', x: 50, y: 50, w: 40, h: 40 }]; assert.equal(pon(ep, '9')[0].at(-1).k, '17', 'la de abajo no cambia');
  assert.equal(en(pon(l(m, 'dos', 2), '2')[0]), '2,1'); assert.equal(en(pon(l(m, 'sot', 3), '2')[0]), '2,1,3');
  assert.equal(E.moverUno([['A1', 0, 0], ['A2', 9, 0], ['B1', 0, 9], ['B2', 9, 9]].map(([k, x, y]) => ({ k, x, y, w: 2, h: 2 })), 'A2'), null);
});
