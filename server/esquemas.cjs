/* Agrega los esquemáticos abiertos de fuentes/esquemas a su placa. Cada carpeta lleva el id de la ficha; la licencia y la fuente son las de la placa. */
const fs = require('fs'), path = require('path'), db = require('./db.cjs'), Q = require('../js/esquema.js'), M = require('../js/model.js'); require('./planos.cjs');
const RAIZ = path.join(__dirname, '../fuentes/esquemas'), dir = path.join(db.DIR, 'archivos/sistema'); let n = 0;
fs.mkdirSync(dir, { recursive: true });
for (const id of fs.existsSync(RAIZ) ? fs.readdirSync(RAIZ) : []) {
  const b = db.get("SELECT * FROM boards WHERE id=? AND org='sistema'", id), d = path.join(RAIZ, id); if (!b || !fs.statSync(d).isDirectory()) continue; const m = JSON.parse(b.body), r = M.rights({ origin: 'abierta', license: m.license, source: m.source }); if (!r.ok) throw new Error(id + ': ' + r.why);
  const fs1 = fs.readdirSync(d).sort(), pdf = fs1.find(f => f.endsWith('.pdf')), info = { license: m.license, source: m.source, credit: m.credit, origin: 'abierta' }; let buf, fmt;
  if (pdf) { buf = fs.readFileSync(path.join(d, pdf)); fmt = 'pdf'; } else { const x = Q.leer(fs1.map(name => ({ name, text: fs.readFileSync(path.join(d, name), 'utf8') }))); buf = JSON.stringify({ kind: 'sch', data: x }); fmt = 'sch'; info.piezas = new Set(x.hojas.flatMap(h => h.partes.map(p => p.ref))).size; info.redes = x.nets.length - 1; info.hojas = x.hojas.length; }
  const pid = 'esq-' + id, file = 'sistema/' + pid + (pdf ? '.pdf' : '.json'); fs.writeFileSync(path.join(db.DIR, 'archivos', file), buf, { mode: 0o600 });
  db.run("INSERT INTO planos VALUES(?,?,'sistema','sistema','sch',?,?,?,'publicado',?,?) ON CONFLICT(id) DO UPDATE SET fmt=excluded.fmt,name=excluded.name,file=excluded.file,info=excluded.info", pid, id, fmt, 'Esquemático de ' + (m.name || m.part), file, JSON.stringify(info), Date.now()); n++;
}
console.log('Esquemáticos:', n);
