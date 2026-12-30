/* Lo que se lee de las hojas de los fabricantes: marcas impresas y valores. Las hojas de prueba son inventadas. */
const test = require('node:test'), assert = require('node:assert/strict'), T = require('../js/hoja-tablas.js'), A = require('../tools/archivo.cjs'), D = require('../tools/datos-hojas.cjs'), F = require('../server/fabricante.cjs'), X = require('../server/componentes.cjs');
/* renglones: [y, [x, texto], …] */
const hoja = (...R) => [R.flatMap(([y, ...l]) => l.map(([x, s]) => { const w = s.length * 5; return { s, r: 0, x0: x, x1: x + w, y0: y - 8, y1: y, h: 8, cx: x + w / 2, cy: y - 4 }; }))], P = [{ n: 7, w: 600, h: 800 }];
test('marcas: por renglón y columna, con la marca antes o después del nombre', () => {
  const m = T.marcas(P, hoja([100, [40, 'Part Number'], [240, 'Part Marking'], [380, 'Package']], [115, [40, 'ZZ4412ES6#PBF'], [250, 'QTA2'], [380, '6-Lead Plastic TSOT-23']], [130, [40, 'OTRO99'], [250, 'QTB7'], [380, '6-Lead']]), ['ZZ4412xS6']);
  assert.deepEqual(m, [{ marca: 'QTA2', fab: false, orden: 'ZZ4412ES6#PBF', pines: 6, pag: 7 }], 'solo la pieza de esa hoja');
  assert.equal(T.marcas(P, hoja([100, [60, 'Device Marking'], [190, 'Device'], [300, 'Package']], [115, [80, '.4Q'], [190, 'ZZG1024NZ'], [300, 'SC-88']]), ['ZZG1024NZ'])[0].marca, '4Q');
  const f = T.marcas(P, hoja([100, [50, 'Type number'], [300, 'Marking code[1]']], [115, [50, 'ZZBT2222A'], [300, '%1Q']]), ['ZZBT2222A'])[0]; assert.equal(f.marca, '1Q'); assert.equal(f.fab, true, 'la primera letra es de la fábrica');
  assert.deepEqual(T.marcas(P, hoja([100, [40, 'Part Number'], [240, 'Marking']], [115, [40, 'ZZ4412'], [240, 'XXXX']]), ['ZZ4412']), [], 'un ejemplo no es una marca');
});
test('valores: mínimo, típico y máximo en su columna; lo dudoso se queda fuera', () => {
  const cab = [100, [40, 'Parameter'], [180, 'Conditions'], [300, 'Min'], [350, 'Typ'], [400, 'Max'], [450, 'Unit']], v = (...r) => T.valores(P, hoja([80, [40, 'Electrical Characteristics']], cab, ...r));
  const a = v([115, [40, 'Supply Voltage'], [300, '2.5'], [400, '28'], [452, 'V']], [130, [40, 'Quiescent Current'], [180, 'VIN = 3.6V'], [350, '11'], [400, '19'], [452, 'µA']]); assert.deepEqual([a[0].min, a[0].typ, a[0].max, a[0].u, a[0].t, a[0].pag], [2.5, null, 28, 'V', 'car', 7]); assert.deepEqual([a[1].typ, a[1].max, a[1].c], [11, 19, 'VIN = 3.6V']);
  assert.deepEqual(v([115, [40, 'Output Voltage'], [300, 'VIN'], [400, '28'], [452, 'V']]), [], 'si una columna trae otra cosa, no se guarda'); assert.deepEqual(v([115, [40, 'SOT-23'], [400, '28'], [452, 'V']]), [], 'un encapsulado no es un dato'); assert.deepEqual(v([115, [40, 'Supply Voltage'], [300, '28'], [400, '2.5'], [452, 'V']]), [], 'un mínimo mayor que el máximo no puede ser');
});
test('límites: rangos, más y menos, listas con puntos, y nunca un límite cortado', () => {
  const cab = [100, [40, 'Rating'], [300, 'Value'], [400, 'Unit']], v = (...r) => T.valores(P, hoja([80, [40, 'Absolute Maximum Ratings']], cab, ...r)); assert.deepEqual(v([115, [40, 'Input Voltage'], [290, '-0.3 to 36'], [402, 'V']]).map(x => [x.t, x.min, x.max]), [['max', -0.3, 36]]); assert.deepEqual(v([115, [40, 'Gate-Source Voltage'], [300, '± 20'], [402, 'V']]).map(x => [x.min, x.max]), [[-20, 20]]); assert.deepEqual(v([115, [40, 'Output Voltage'], [290, '-0.3 to VIN'], [402, 'V']]), []);
  const l = T.valores(P, hoja([80, [40, 'Absolute Maximum Ratings']], [100, [40, 'IN to GND ............ -0.3V to +36V']], [115, [40, 'OUT to GND ............ -0.3V to (VIN + 0.3V)']])); assert.deepEqual(l.map(x => [x.n, x.min, x.max]), [['IN to GND', -0.3, 36]]);
});
test('archivo: respeta robots.txt', () => { const l = A.reglas('User-agent: malo\nDisallow: /\n\nUser-agent: *\nDisallow: /lit/\nAllow: /lit/ds/\nDisallow: /*.zip$'); assert.ok(A.permite(l, '/lit/ds/a.pdf')); assert.ok(!A.permite(l, '/lit/b.pdf')); assert.ok(!A.permite(l, '/c.zip')); assert.ok(A.permite(l, '/d.pdf')); });
test('número de pedido: cuál pieza del catálogo es', () => { assert.equal(D.cual(D.base('LTC4412ES6#TRPBF'), ['LTC4412xS6', 'LTC4412']), 'LTC4412xS6'); assert.equal(D.cual('INA282AIDR', ['INA281', 'INA282']), 'INA282'); assert.equal(D.cual('ABC', ['INA281']), ''); });
test('LTA2 es el LTC4412: por búsqueda, por lo que lee la cámara, y nunca como seguro', () => {
  const m = F.marcas('LTA2', 6)[0]; assert.equal(m.name, 'LTC4412xS6'); assert.equal(m.pag, 2); assert.deepEqual(F.marcas('LTA2', 48), [], 'con otras patas no es'); const r = X.search('lta2', 6).items[0]; assert.equal(r.how, 'marca'); assert.equal(r.name, 'LTC4412xS6');
  assert.ok(F.marcas('p1P', 3).some(x => x.name === 'PMBT2222A'), 'la letra de la fábrica cambia'); assert.ok(X.get(r.id).valores.items.some(x => x.u === 'V' && x.max === 36 && x.t === 'max')); assert.equal(F.valores('https://ejemplo.mx/no.pdf'), null);
  const p = require('../server/reconocer.cjs').propone([{ l: [{ t: ['LTA2'], c: 1 }] }], 6); assert.equal(p[0].name, 'LTC4412xS6'); assert.equal(p[0].marca, 'LTA2'); assert.equal(p[0].seguro, false);
});
test('dos terminales: se lee su valor, no un número de parte', () => {
  const R = require('../server/rotulo.cjs'), L = (...t) => Array.from({ length: 4 }, () => ({ l: t.map(x => ({ t: [x], c: 1 })) })), v = (t, o) => { const r = R.valores(L(...t), { dos: true, ...o }); return r && r.l.map(x => x.tipo + ' ' + x.name); };
  assert.deepEqual(v(['330', '11200 d'], { franja: true }), ['capacitor 330 µF', 'bobina 33 µH', 'resistencia 33 Ω']); assert.equal(v(['330'])[0], 'bobina 33 µH'); assert.equal(v(['107'], { franja: true })[0], 'capacitor 100 µF'); assert.deepEqual(v(['22', '1E0D'], { franja: true }), ['capacitor 22 µF']);
  assert.deepEqual(v(['1004']), ['resistencia 1 MΩ']); assert.deepEqual(v(['R47']), ['bobina 0.47 µH', 'resistencia 470 mΩ']); assert.deepEqual(v(['4R7']), ['bobina 4.7 µH', 'resistencia 4.7 Ω']); assert.equal(v(['7149']), null); assert.deepEqual(v(['NEa', 'CN7']), ['capacitor 33 µF 16 V']);
});
test('piezas de taller: hoja y valores aunque el catálogo no las traiga, y nunca otra variante', () => {
  const x = F.extra('AON7408'); assert.equal(x.nombre, 'AON7408'); assert.ok(F.valores(x.url).items.length > 5); assert.equal(F.extra('BQ24725ARGRR').nombre, 'BQ24725A'); assert.equal(F.extra('AON7499'), null); assert.equal(F.extra('AO44'), null); assert.equal(F.extra('N106'), null);
  const i = require('../server/identidad.cjs').ficha(null, 'TPS51225').pn; assert.match(i.sheet.url, /^https:\/\/www\.ti\.com\//); assert.equal(i.what, 'Regulador conmutado');
});
test('renglones: se ofrecen todos y el que parece lote va al final', () => {
  const L = Array.from({ length: 4 }, () => ({ l: [{ t: ['N106'], c: 1 }, { t: ['PP4D'], c: 1 }] })); assert.deepEqual(require('../server/reconocer.cjs').renglones(L), [{ t: 'PP4D', lote: false }, { t: 'N106', lote: true }]);
});
test('µ y Ω escritos con otra letra: se corrigen si es seguro y si no, no se usan', () => {
  const it = (s, x, w, y = 10) => ({ s, x, y, w, h: 8, r: 0 }), t = P => P[0].items.map(i => i.s), pag = (...items) => [{ n: 1, w: 600, h: 800, items }];
  assert.deepEqual(t(T.letras(pag(it('=250', 0, 20), it('m', 20, 6), it('A, V', 26, 20), it('m', 90, 6, 40), it('W', 96, 8, 40)))), ['=250', 'µ', 'A, V', 'm', 'Ω']);
  assert.equal(t(T.letras(pag(it('=250', 0, 20), it('m', 20, 6), it('A, V', 26, 20))))[1], '¤', 'sin otra señal queda en duda'); assert.deepEqual(t(T.letras(pag(it('250 mA', 0, 30)))), ['250 mA']);
  assert.deepEqual(T.limpios([{ n: 'RDS(on)', s: '', c: '', u: 'mW' }, { n: 'Drain', s: '', c: 'ID=250¤A', u: 'V' }]), [{ n: 'Drain', s: '', c: '', u: 'V' }]);
  const v = F.valores(F.extra('AON7408').url).items; assert.ok(v.some(x => /250 ?µA/.test(x.c || ''))); assert.ok(!v.some(x => /250 ?mA/.test(x.c || '')));
});
