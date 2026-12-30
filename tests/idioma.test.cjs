const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { motor } = require('../js/idioma.js'), frente = require('../server/frente.cjs');
test('idioma: exacto, con valores, por partes, y lo que falta se queda igual', () => {
  const t = motor({ Guardar: 'Save', 'Medir {}': 'Measure {}', '{} mediciones en {} piezas': '{} measurements on {} parts', 'En corto': 'Shorted', Procesador: 'Processor', Red: 'Net', '1 medición': '1 measurement', 'Quitar el punto {}': 'Remove point {}' });
  assert.equal(t(' Guardar '), ' Save '); assert.equal(t('Medir Procesador'), 'Measure Processor'); assert.equal(t('12 mediciones en 3 piezas'), '12 measurements on 3 parts'); assert.equal(t('A8 · En corto'), 'A8 · Shorted'); assert.equal(t('1 medición'), '1 measurement');
  assert.equal(t('Sin traducir'), 'Sin traducir'); assert.equal(t('U15'), 'U15'); assert.equal(t(''), ''); assert.equal(t('red'), 'red', 'distingue mayúsculas: «Red» no es «red»'); assert.equal(t('Quitar el punto a.b(c)'), 'Remove point a.b(c)');
});
test('idioma: los nombres que puso la gente se quedan y no salen frases a medias', () => {
  const g = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../js/en.js'), 'utf8'))(g); const t = motor(g.IDIOMA_EN); t.deja('iPhone de Luis');
  assert.equal(t('iPhone de Luis'), 'iPhone de Luis'); assert.equal(t(' en iPhone de Luis'), ' on iPhone de Luis'); assert.equal(t('ana: guardó una medición'), 'ana: saved a measurement'); assert.equal(t('Placa: Con falla → Reparada'), 'Board: Faulty → Repaired'); assert.equal(t('2 hilos abiertos'), '2 open threads'); assert.equal(t('Punta negra'), 'Black probe');
});
test('idioma: el diccionario conserva los huecos y no deja textos vacíos', () => {
  const g = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../js/en.js'), 'utf8'))(g); const d = Object.entries(g.IDIOMA_EN); assert.ok(d.length > 3000);
  for (const [es, en] of d) { assert.equal(typeof en, 'string', es); assert.ok(en.trim(), es); assert.equal(en.split('{}').length, es.split('{}').length, es + ' → ' + en); assert.ok(!/<\w/.test(en) || /<\w/.test(es), es); }
});
test('fotos: el frente va primero y lo demás conserva su orden', () => {
  const f = (id, label) => ({ id, credit: label ? JSON.stringify({ label }) : null }), ids = l => frente(l).map(x => x.id).join('');
  assert.equal(ids([f('a', 'Reverso'), f('b', 'Frente')]), 'ba'); assert.equal(ids([f('a'), f('b'), f('c', 'Cara B'), f('d', 'Cara A')]), 'abdc'); assert.equal(ids([{ id: 'x', credit: 'roto' }, f('y', 'Reverso')]), 'xy');
});
