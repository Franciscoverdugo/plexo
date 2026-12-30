const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-chips-'));
const db = require('../server/db.cjs'), P = require('../server/partes.cjs'), E = require('../js/encapsulado.js'), C = require('../server/componentes.cjs'), L = JSON.parse(fs.readFileSync(path.join(__dirname, '../fuentes/chips-hojas.json'), 'utf8'));
test('cada chip trae todas sus terminales, su hoja y un dibujo que existe', () => {
  for (const x of L) { assert.deepEqual(x.pins.map(p => p[0]), Array.from({ length: x.num }, (_, i) => String(i + 1)), x.name); assert.ok(x.pins.every(p => p[1])); assert.match(x.sheet, /^https:/); assert.ok(x.pag > 0); assert.ok(!x.fam || E.FAMILIAS[x.fam] || C.esForma(x.fam.slice(2)), x.fam); }
});
test('entran por validar y nunca encima de lo que ya existe', () => {
  const n = Date.now(); db.run("INSERT OR IGNORE INTO orgs(id,name,created) VALUES('sistema','Plexo Electronics',?)", n);
  assert.equal(P.siembra(L), L.length); assert.equal(P.siembra(L), 0); const v = P.view(P.key('TPS51125'), { id: 'x' }); assert.equal(v.pins.length, 24); assert.ok(v.pins.every(p => p.voz.estado !== 'publicado')); assert.notEqual(v.voz.estado, 'publicado');
  db.run("UPDATE pn SET maker='Otro' WHERE key='SI7137'"); P.siembra(L); assert.equal(P.view('SI7137', { id: 'x' }).maker, 'Otro');
});
test('MOSFET: un canal y un juego de límites por transistor', () => {
  const S = require('../js/simbolo.js'); for (const x of L.filter(x => x.canal)) { const t = S.de(x.pins.map(p => ({ pin: p[0], name: p[1] }))); assert.equal(t.length, x.canal.length, x.name); assert.deepEqual(S.datos(x.datos, t.length), x.datos, x.name); }
});
test('a lo sembrado antes solo se le suma canal y datos', () => {
  db.run("UPDATE pn SET canal='',datos='' WHERE key='SI4564DY'"); P.siembra(L); const v = P.view('SI4564DY', { id: 'x' }); assert.equal(v.canal, 'NP'); assert.deepEqual(v.datos.vds, [40, 40]); assert.equal(v.forma.l, 'SO-8'); assert.equal(v.forma.nums.length, 8);
  db.run("UPDATE pn SET canal='',datos='',by_user='ana' WHERE key='SI4564DY'"); P.siembra(L); assert.equal(P.view('SI4564DY', { id: 'x' }).canal, '');
});
test('el rótulo de una foto de cerca lleva a su número de parte', () => {
  const A = JSON.parse(fs.readFileSync(path.join(__dirname, '../fuentes/chips-fotos.json'), 'utf8')); for (const [t, n] of Object.entries(A)) { assert.ok(L.some(x => x.name === n), n); assert.equal(P.deFoto(t), P.key(n)); assert.notEqual(P.key(t), '', t); } assert.equal(P.deFoto('ABC123'), 'ABC123');
});
