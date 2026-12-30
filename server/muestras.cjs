/* Lo que alimenta el reconocimiento: las fotos que se buscan en Componentes, qué pieza resultó ser y los números que nos piden y no tenemos.
   La foto se guarda solo si la persona lo deja marcado; se va con su cuenta. Los números que faltan se guardan sin decir quién los buscó. */
'use strict';
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), RE = require('./reconocer.cjs'), R = require('./rotulo.cjs'), { Fail } = A, { save, drop, read, str } = P.util;
db.raw.exec(`CREATE TABLE IF NOT EXISTS fotos_piezas(id TEXT PRIMARY KEY, by_user TEXT NOT NULL, file TEXT NOT NULL, dice TEXT NOT NULL, pieza TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS pedidos(k TEXT PRIMARY KEY, nombre TEXT NOT NULL, n INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT`);
const TOPE = 2000, admin = u => { if (u.role !== 'admin') throw new Fail(403, 'Solo para administradores'); };
/* Parece número de parte: letras y números, sin espacios de más ni correos */
const parte = t => { t = str(t, 40).trim(); const k = R.llave(t); return k.length >= 3 && k.length <= 24 && (k.match(/\d/g) || []).length >= 1 && /[A-Z]/.test(k) && !/[@:]|\s\S+\s/.test(t) ? { k, t: t.toUpperCase() } : null; };
function falta(t) { const p = parte(t); if (!p) return; const n = Date.now(); db.run('INSERT INTO pedidos VALUES(?,?,1,?,?) ON CONFLICT(k) DO UPDATE SET n=n+1,updated=excluded.updated', p.k, p.t, n, n); }
async function foto(u, b) {
  const r = await RE.reconocer(u, b); if (b.guarda === true && !u.visita && r.activo && db.get('SELECT count(*) AS n FROM fotos_piezas WHERE by_user=?', u.id).n < TOPE) {
    const buf = Buffer.from(String(b.foto).split(',')[1], 'base64'); if (buf[0] === 0xff && buf[1] === 0xd8) { db.run('INSERT INTO fotos_piezas VALUES(?,?,?,?,?,?)', r.id, u.id, save(u.org, buf, '.jpg'), JSON.stringify((r.lineas || []).map(x => x.t)), '', Date.now()); r.guardada = true; }
  }
  if (r.activo && !r.items.length && r.dice) falta(r.dice); return r;
}
/* La persona dijo cuál era: la foto ya tiene respuesta */
function es(u, id, b) { const m = db.get('SELECT * FROM fotos_piezas WHERE id=? AND by_user=?', String(id), u.id); if (!m) throw new Fail(404, 'No se encontró'); db.run('UPDATE fotos_piezas SET pieza=? WHERE id=?', str(b.pieza, 60), m.id); return { ok: true }; }
/* Lo impreso, escrito a mano: todo o una parte. Lo que no tenemos queda anotado, sin decir quién lo buscó */
function escrita(o, u) { const r = require('./busca-pieza.cjs').busca(o, u); if (o.anota && !r.items.length && !r.valor) String(o.q || '').slice(0, 160).split(/[\n,;]+/).slice(0, 6).forEach(falta); return r; }
function resumen(u) {
  admin(u); const n = q => db.get(q).n; return { fotos: n('SELECT count(*) AS n FROM fotos_piezas'), conPieza: n("SELECT count(*) AS n FROM fotos_piezas WHERE pieza<>''"), marcas: n('SELECT count(DISTINCT texto) AS n FROM rotulos'), piezas: n('SELECT count(DISTINCT comp) AS n FROM rotulos'),
    sinPieza: db.all("SELECT id,dice,created FROM fotos_piezas WHERE pieza='' ORDER BY created DESC LIMIT 60").map(m => ({ id: m.id, dice: JSON.parse(m.dice), created: m.created })), pedidos: db.all('SELECT nombre,n,updated FROM pedidos ORDER BY n DESC,updated DESC LIMIT 100') };
}
function pone(u, id, b) { admin(u); if (!db.get('SELECT 1 FROM fotos_piezas WHERE id=?', String(id))) throw new Fail(404, 'No se encontró'); const t = str(b.pieza, 60); if (!t) throw new Fail(400, 'Escribe qué pieza es'); db.run('UPDATE fotos_piezas SET pieza=? WHERE id=?', t, String(id)); return { ok: true }; }
function borra(u, id) { admin(u); const m = db.get('SELECT * FROM fotos_piezas WHERE id=?', String(id)); if (!m) throw new Fail(404, 'No se encontró'); db.run('DELETE FROM fotos_piezas WHERE id=?', m.id); drop(m.file); return { ok: true }; }
function archivo(u, id) { admin(u); const m = db.get('SELECT * FROM fotos_piezas WHERE id=?', String(id)); if (!m) throw new Fail(404, 'No se encontró'); return read(m.file); }
/* Al borrar la cuenta. Devuelve los archivos para quitarlos al terminar */
const olvida = id => { const l = db.all('SELECT file FROM fotos_piezas WHERE by_user=?', id).map(m => m.file); db.run('DELETE FROM fotos_piezas WHERE by_user=?', id); return l; };
module.exports = { foto, es, escrita, falta, resumen, pone, borra, archivo, olvida };
