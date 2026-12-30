const test = require('node:test'), assert = require('node:assert/strict'), H = require('../js/hoja-pines.js'), { publica, enlace } = require('../server/hojas.cjs');
const t = (s, x, y, w = s.length * 5, h = 9) => ({ s, x, y, w, h, r: 0 });
/* Dibujo de 8 pines: números junto al cuerpo y nombres afuera, como en una hoja real */
const dibujo = (izq, der, y = 170) => [...izq.flatMap((n, i) => [t(String(i + 1), 413, y + i * 12, 3), t(n, 405 - n.length * 5, y + i * 12)]), ...der.flatMap((n, i) => [t(String(8 - i), 459, y + i * 12, 3), t(n, 476, y + i * 12)])];
const pag = items => ({ n: 7, w: 600, h: 800, items });
test('lee los pines del dibujo y completa para qué sirven con la tabla de símbolos', () => {
  const tabla = [t('SYMBOL', 58, 447), t('DESCRIPTION', 105, 447), t('CS#', 70, 463), t('Chip Select', 105, 463), t('SCLK', 67, 476), t('Clock Input', 105, 476), t('GND', 69, 489), t('Ground', 105, 489)];
  const [o] = H.leer([pag([t('8-PIN SOP (200mil)', 400, 127), ...dibujo(['CS#', 'SO/SIO1', 'WP#', 'GND'], ['VCC', 'HOLD#', 'SCLK', 'SI/SIO0']), ...tabla])], { n: 8 });
  assert.deepEqual(o.pins.map(p => p.name), ['CS#', 'SO/SIO1', 'WP#', 'GND', 'SI/SIO0', 'SCLK', 'HOLD#', 'VCC']); assert.equal(o.pins[0].desc, 'Chip Select'); assert.equal(o.pins[5].desc, 'Clock Input'); assert.equal(o.pag, 7); assert.match(o.titulo, /SOP/);
});
test('lee una tabla con número, nombre y función, y una lista escrita', () => {
  const filas = [['1', 'BST', 'Supply rail for the top gate driver'], ['2', 'TG', 'Top gate MOSFET driver pin'], ['3', 'GND', 'IC ground reference'], ['4', 'IN', 'Supply rail for the internal circuit']];
  const [o] = H.leer([pag([t('Pin No.', 60, 100), t('Symbol', 120, 100), t('Description', 200, 100), ...filas.flatMap(([a, b, c], i) => [t(a, 70, 120 + i * 20), t(b, 120, 120 + i * 20), t(c, 200, 120 + i * 20)])])]); assert.deepEqual(o.pins.map(p => p.pin + p.name), ['1BST', '2TG', '3GND', '4IN']); assert.equal(o.pins[1].desc, 'Top gate MOSFET driver pin');
  const [l] = H.leer([pag([t('1- Ground/Adjust', 50, 667), t('2- VOUT', 50, 679), t('3- VIN', 50, 691), t('otro texto', 300, 300)])], { n: 3 }); assert.deepEqual(l.pins.map(p => p.name), ['Ground/Adjust', 'VOUT', 'VIN']);
});
test('sin lista de pines no inventa', () => assert.deepEqual(H.leer([pag([t('General description', 50, 100), t('The device is a memory', 50, 120), t('3.3', 50, 140), t('5', 50, 160), t('Figure 2', 50, 180)])]), []));
test('la descarga de hojas no llega a direcciones internas', () => {
  for (const i of ['127.0.0.1', '10.0.0.1', '192.168.1.169', '172.16.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', '64:ff9b::7f00:1', '2002:7f00:1::', '0.0.0.0']) assert.equal(publica(i), false, i); assert.ok(publica('8.8.8.8') && publica('2606:4700::1'));
  for (const u of ['http://ti.com/a.pdf', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://ti.com:8443/a', 'https://u:p@ti.com/a', 'file:///etc/passwd', 'x']) assert.throws(() => enlace(u), undefined, u); assert.ok(enlace('https://ti.com/a.pdf')); assert.throws(() => enlace('http://10.0.0.1/', 'https://ti.com/a'));
});
test('una tabla partida en dos columnas sale completa y sin descripciones de la otra', () => {
  const col = (x, a, b) => [t('Pin No.', x, 100), t('Name', x + 60, 100), t('Description', x + 120, 100), ...Array.from({ length: b - a + 1 }, (_, i) => [t(String(a + i), x + 10, 120 + i * 20), t('PA' + (a + i), x + 60, 120 + i * 20), t('Analog input', x + 120, 120 + i * 20)]).flat()];
  const [o] = H.leer([pag([...col(40, 1, 6), ...col(320, 7, 12)])], { n: 12 }); assert.deepEqual(o.pins.map(p => p.name), Array.from({ length: 12 }, (_, i) => 'PA' + (i + 1))); o.pins.forEach(p => assert.ok(p.desc === '' || p.desc === 'Analog input', p.desc));
});
test('MOSFET de 8 terminales dibujado en perspectiva; si falta una, no adivina', () => {
  const l = ['S', 'S', 'S', 'G', 'D', 'D', 'D', 'D'].flatMap((s, i) => { const x = i < 4 ? 260 - i * 10 : 165 + (i - 4) * 11, y = i < 4 ? 190 + i * 8 : 156 - (i - 4) * 7; return [t(String(i + 1), x, y, 4, 7), t(s, x, y + (i < 4 ? 8 : -8), 4, 7)]; });
  assert.equal(H.leer([pag(l)], { n: 8 })[0].pins.map(p => p.name).join(''), 'SSSGDDDD'); assert.deepEqual(H.leer([pag(l.slice(0, -2))], { n: 8 }), []);
});
test('la hoja debe decir el número completo de la pieza', () => {
  const P = t => [{ n: 1, w: 600, h: 800, items: t.map((s, i) => ({ s, x: 10, y: 20 + i * 20, w: 50, h: 9, r: 0 })) }]; assert.ok(!H.nombra(P(['BQ24725A', 'SMBus charger']), 'BQ24727')); assert.ok(H.nombra(P(['BQ24727']), 'bq24727RGRR')); assert.ok(H.nombra(P(['LP3963 LDO']), 'LP3963-2.5')); assert.ok(H.nombra(P(['Si4564DY']), 'Siliconix 4564')); assert.ok(H.nombra(P(['EMC2103-1', 'EMC2103-2']), 'SMSC 2103-2')); assert.ok(!H.nombra(P(['LM3171']), 'LM317')); assert.ok(!H.nombra(P(['hola']), 'chip'));
});
test('el pad de abajo toma el nombre que dice la hoja', () => {
  const it = (s, x, y) => ({ s, x, y, w: s.length * 5, h: 8, r: 0 }), izq = ['VIN', 'GND', 'EN', 'FB'], der = ['SW', 'BST', 'PG', 'SS'], items = [it('EXPOSED PAD (PIN 9) IS GND, MUST BE SOLDERED TO PCB', 60, 300), it('8-LEAD DFN', 120, 280), it('9', 160, 150)]; izq.forEach((n, i) => items.push(it(n, 60, 100 + i * 20), it(String(i + 1), 100, 100 + i * 20))); der.forEach((n, i) => items.push(it(n, 230, 100 + i * 20), it(String(8 - i), 215, 100 + i * 20)));
  const o = H.leer([{ n: 1, w: 600, h: 800, items }], { n: 9 })[0], q = o.pins.find(p => p.pin === '9'); assert.equal(o.pins.find(p => p.pin === '1').name, 'VIN'); assert.ok(!q || q.name === 'GND', JSON.stringify(q)); assert.ok(o.pins.length < 9 || q.name === 'GND');
});
test('fechas y tablas de medidas no son pines', () => {
  const it = (s, x, y) => ({ s, x, y, w: s.length * 5, h: 8, r: 0 }), f = l => H.leer([{ n: 1, w: 600, h: 800, items: [it('Pin', 50, 80), it('Name', 100, 80), ...l.flatMap((s, i) => [it(String(i + 1), 50, 100 + i * 20), it(s, 100, 100 + i * 20)])] }]); assert.equal(f(['01-Jul-2013', '02-Aug-2014', '05-Sep-2015']).length, 0); assert.equal(f(['A', 'B', 'C']).length, 0); assert.equal(f(['VIN', 'GND', 'OUT']).length, 1);
});
