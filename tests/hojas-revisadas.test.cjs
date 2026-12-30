const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-rev-'));
const C = require('../server/componentes.cjs'), S = require('../js/simbolo.js'), { igual } = require('../tools/hojas.cjs'), { DatabaseSync } = require('node:sqlite'), P = JSON.parse(fs.readFileSync(path.join(__dirname, '../fuentes/hojas-revisadas.json'), 'utf8')).piezas;
const db = new DatabaseSync(path.join(__dirname, '../fuentes/componentes/componentes.db'), { readOnly: true }), id = n => db.prepare('SELECT id FROM parts WHERE name=?').get(n)?.id;
test('cada pieza revisada existe y sus datos son completos', () => {
  const l = Object.entries(P); assert.ok(l.length > 1000); for (const [n, x] of l) { assert.ok(id(n), n); assert.ok(!x.p || (Number.isInteger(x.p) && x.p > 0), n); assert.ok(!x.a || ['quitada', 'otra', 'orden'].includes(x.a), n); if (x.d) { const c = C.get(id(n)); assert.ok(c.datos, n); assert.ok(c.canal, n); assert.ok((x.d.vds || []).every(v => v >= 5 && v <= 2000) && (x.d.vth || []).every(([a, b]) => a <= b && b < 12), n + JSON.stringify(x.d)); } }
});
test('una hoja quitada o de otra pieza no se enlaza', () => {
  const de = a => Object.entries(P).find(x => x[1].a === a)[0]; for (const a of ['quitada', 'otra']) { const c = C.get(id(de(a))); assert.equal(c.sheet, ''); assert.equal(c.aviso, a); assert.equal(c.pagHoja, 0); } assert.equal(C.get(id('UCC3808N')).aviso, 'orden');
});
test('dos nombres del mismo pin se reconocen, y uno ajeno no', () => { for (const [a, b] of [['V+', 'VCC'], ['~{EN}', 'EN'], ['+', 'IN+'], ['GND', 'VSS']]) assert.ok(igual(a, b), a + b); for (const [a, b] of [['+', 'IN-'], ['VIN', 'GND'], ['G', 'D'], ['REF', 'K']]) assert.ok(!igual(a, b), a + b); });
test('lo que la hoja contradice queda corregido, también al buscar', () => { const c = C.get(id('2N7000')); assert.match(c.desc, /60V Vds/); assert.deepEqual(c.datos.vds, [60]); assert.match(C.search('2N7000').items.find(x => x.name === '2N7000').desc, /60V/); });
test('el encapsulado no se confunde con el fabricante', () => { const E = require('../js/encapsulado.js'); assert.equal(E.codigo('Package_DFN_QFN:Texas_RGE0024H_VQFN-24-1EP_4x4mm'), 'VQFN-24-1EP'); assert.equal(E.codigo('Package_SO:SOIC-8_3.9x4.9mm_P1.27mm'), 'SOIC-8'); for (const { name } of db.prepare('SELECT name FROM forms').all()) assert.ok(E.codigo(name), name); });
