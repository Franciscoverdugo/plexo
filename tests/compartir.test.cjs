const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'placalab-corto-')); const db = require('../server/db.cjs'), S = require('../server/compartir.cjs');
const board = (id, pub, conf) => db.run('INSERT INTO boards VALUES(?,?,?,?,?,?,?,?,?)', id, 'o', 'u', id, pub, conf, null, JSON.stringify({ name: 'Placa "' + id + '" <b>', part: id }), 1);
test.before(() => {
  db.run("INSERT INTO orgs(id,name,created) VALUES('o','Taller',1)"); board('abierta1', 1, 0); board('privada1', 0, 0); board('secreta1', 1, 1);
  for (const [id, b] of [['aaaaaaaaaa11', 'abierta1'], ['bbbbbbbbbb22', 'privada1'], ['cccccccccc33', 'secreta1'], ['dddddddddd44', 'abierta1'], ['dddddddddd55', 'abierta1']]) db.run('INSERT INTO temas(id,board,by_user,kind,title,comp,solved,created) VALUES(?,?,?,?,?,?,0,1)', id, b, 'u', 'pide', 'TITULO-' + id + ' <script>', 'C1');
});
const ver = (...a) => S.pagina(...a).toString();
test('un hilo público lleva título, placa y destino, sin HTML ajeno', () => { const p = ver('h', 'aaaaaaaaaa', '', 'placalab.test'); assert.match(p, /TITULO-aaaaaaaaaa11/); assert.match(p, /comunidad\/hilo\/aaaaaaaaaa11/); assert.ok(!/<script>|<b>/.test(p)); });
test('de una placa privada o confidencial no se dice nada', () => { for (const c of ['bbbbbbbbbb', 'cccccccccc']) { const p = ver('h', c, '', 'x'); assert.ok(!/TITULO|privada1|secreta1/.test(p)); assert.equal(S.foto('h', c), null); } assert.ok(!/Placa/.test(ver('f', 'privada1', '', 'x').replace(/Plexo Electronics/g, ''))); });
test('un código ambiguo o desconocido abre Comunidad', () => { for (const c of ['dddddddddd', 'zzzzzzzzzz']) assert.match(ver('h', c, '', 'x'), /url=\/#\/comunidad"/); });
test('un encabezado Host raro no llega a la página', () => assert.ok(!/malo/.test(ver('f', 'abierta1', '', 'malo.test"><x'))));
