/* Arma fuentes/fabricante/datos.db con lo que dicen las hojas del archivo: la marca impresa de cada pieza y sus valores, siempre con su página.
   node tools/datos-hojas.cjs CARPETA    (la misma de tools/archivo.cjs)
   Son datos sueltos con el enlace del fabricante; los PDF no salen del disco. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), R = path.join(__dirname, '..'), { DatabaseSync } = require('node:sqlite'), A = require('./archivo.cjs'), H = require('../js/hoja-pines.js'), T = require('../js/hoja-tablas.js'), M = require('../server/fabricante.cjs');
/* Cuál pieza del catálogo es «LTC4412ES6#TRPBF»: la «x» del catálogo es cualquier letra; gana la que más letras fija */
function cual(orden, nombres) { const o = orden.toUpperCase(); let m = '', g = 0; for (const n of nombres) { const re = new RegExp('^' + n.replace(/[.+?^${}()|[\]\\*]/g, '\\$&').replace(/x+/g, '[A-Z0-9]*?').toUpperCase().replace(/\[A-Z0-9\]\*\?/g, '[A-Z0-9]*?')); const f = n.replace(/x/g, '').length; if (re.test(o) && f > g) { g = f; m = n; } } return m; }
const base = o => o.replace(/#.*$/, '').replace(/\/(NOPB|NO|PBF|TR|3K|2K5|250)?(\..)?$/i, '').replace(/\.[AB]$/, '').replace(/[+-]T(&R)?$|\+$/i, '');
function arma(dir) {
  const db = A.abre(dir), sale = path.join(R, 'fuentes/fabricante'), f = path.join(sale, 'datos.db'), tmp = f + '.nuevo'; fs.mkdirSync(sale, { recursive: true }); if (fs.existsSync(tmp)) fs.unlinkSync(tmp); const o = new DatabaseSync(tmp);
  o.exec(`PRAGMA journal_mode=OFF; CREATE TABLE hojas(id INTEGER PRIMARY KEY, clave TEXT NOT NULL UNIQUE, url TEXT NOT NULL, piezas INTEGER NOT NULL, n INTEGER NOT NULL, valores BLOB);
    CREATE TABLE marcas(k TEXT NOT NULL, marca TEXT NOT NULL, pieza TEXT NOT NULL, orden TEXT NOT NULL, pines INTEGER NOT NULL, hoja INTEGER NOT NULL REFERENCES hojas(id), pag INTEGER NOT NULL, fab INTEGER NOT NULL, PRIMARY KEY(k,orden)) WITHOUT ROWID; CREATE TABLE extra(k TEXT PRIMARY KEY, nombre TEXT NOT NULL, maker TEXT NOT NULL, que TEXT NOT NULL, pines INTEGER NOT NULL, url TEXT NOT NULL) WITHOUT ROWID; CREATE TABLE info(k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
  const ih = o.prepare('INSERT INTO hojas(clave,url,piezas,n,valores) VALUES(?,?,?,?,?)'), im = o.prepare('INSERT OR IGNORE INTO marcas VALUES(?,?,?,?,?,?,?,?)'), q = db.prepare('SELECT nombre FROM piezas WHERE hoja=?'), n = { hojas: 0, conValores: 0, valores: 0, conMarca: 0, marcas: 0, 'no nombra la pieza': 0, fallan: 0 }, REP = new Map(JSON.parse(fs.readFileSync(path.join(R, 'fuentes/reparacion.json'), 'utf8')).map(x => [x.name, x])), ie = o.prepare('INSERT OR IGNORE INTO extra VALUES(?,?,?,?,?,?)'), patas = new Map(new DatabaseSync(path.join(R, 'fuentes/componentes/componentes.db'), { readOnly: true }).prepare('SELECT p.name,n.n FROM parts p JOIN pins n ON n.id=p.pins').all().map(x => [x.name, x.n])); o.exec('BEGIN');
  for (const h of db.prepare("SELECT id,url FROM hojas WHERE estado='pdf' ORDER BY id").all()) {
    if (!fs.existsSync(path.join(dir, 'texto', h.id + '.json.gz'))) continue; n.hojas++; const nombres = q.all(h.id).map(x => x.nombre); let P, z, m, v; try { P = T.letras(A.abreTexto(dir, h.id)); z = P.map(H.piezas); m = T.marcas(P, z, nombres); v = T.limpios(T.valores(P, z)); } catch { n.fallan++; continue; }
    /* Si el enlace abre la hoja de otra pieza, sus datos no son de esta */
    if (!nombres.some(x => H.nombra(P, x)) && !m.length) { n['no nombra la pieza']++; continue; } for (const x of nombres) { const e = REP.get(x); if (e && H.nombra(P, x)) { const c = m.find(y => y.pines); n.reparacion = (n.reparacion || 0) + ie.run(T.llave(x), x, e.maker, e.what, c ? c.pines : 0, h.url).changes; } } if (!m.length && !v.length) continue;
    const l = v.map(x => [x.t, x.n, x.s, x.c, x.min, x.typ, x.max, x.u, x.pag]), id = ih.run(M.clave(h.url), h.url, nombres.length, l.length, l.length ? zlib.deflateRawSync(JSON.stringify(l), { level: 9 }) : null).lastInsertRowid; n.valores += l.length; n.conValores += !!l.length; n.conMarca += !!m.length;
    for (const x of m) { const b = base(x.orden), c = cual(b, nombres); n.marcas += im.run(T.llave(x.marca), x.marca, c, b, x.pines || patas.get(c) || 0, id, x.pag, x.fab ? 1 : 0).changes; }
  }
  const pon = o.prepare('INSERT INTO info VALUES(?,?)'); pon.run('armado', new Date().toISOString().slice(0, 10)); pon.run('cuentas', JSON.stringify(n)); o.exec('COMMIT; VACUUM;'); o.close(); fs.renameSync(tmp, f); console.log(n, (fs.statSync(f).size / 1e6).toFixed(1) + ' MB');
}
module.exports = { cual, base };
if (require.main === module) { if (!process.argv[2]) { console.error('node tools/datos-hojas.cjs CARPETA'); process.exit(1); } arma(process.argv[2]); }
