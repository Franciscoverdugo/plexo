/* Lo que la Mac encuentra: el sitio le dice qué piezas se buscaron y no están, y ella devuelve la hoja del fabricante y lo que leyó de ella.
   Entra con la misma clave del lector. Solo datos sueltos con su página y su enlace; el PDF no sube. */
'use strict';
const db = require('./db.cjs'), A = require('./auth.cjs'), R = require('./rotulo.cjs'), { Fail } = A, CADA = 864e5 * 14;
db.raw.exec(`CREATE TABLE IF NOT EXISTS hallazgos(k TEXT PRIMARY KEY, nombre TEXT NOT NULL, maker TEXT NOT NULL, que TEXT NOT NULL, pines INTEGER NOT NULL, hoja TEXT NOT NULL, marcas TEXT NOT NULL, valores TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sin_hallar(k TEXT PRIMARY KEY, cuando INTEGER NOT NULL) STRICT`);
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n); let L = null;
function hoja(s) { let h; try { h = new URL(String(s)); } catch { throw new Fail(400, 'Enlace no válido'); } if (h.protocol !== 'https:' || h.username || h.port || !/\.[a-z]{2,}$/i.test(h.hostname)) throw new Fail(400, 'Enlace no válido'); return h.href.slice(0, 500); }
/* Piezas que alguien dijo a mano, luego las más buscadas; sin decir quién */
function faltan(n = 20) {
  const t = Date.now() - CADA, no = k => db.get('SELECT 1 FROM hallazgos WHERE k=?', k) || db.get('SELECT 1 FROM sin_hallar WHERE k=? AND cuando>?', k, t), out = new Map();
  /* Y las que ya están señaladas en alguna placa y no tienen hoja */
  const sinHoja = require('./reconocer.cjs').indice().lista.filter(p => !p.hoja && !p.cat && /^[A-Za-z]{2,}[\w-]*\d{3}/.test(p.name)).map(p => ({ nombre: p.name }));
  for (const r of db.all("SELECT pieza AS nombre FROM fallos WHERE pieza<>'' AND estado<>'descartado' ORDER BY created DESC LIMIT 300").concat(db.all('SELECT nombre FROM pedidos ORDER BY n DESC,updated DESC LIMIT 600'), sinHoja)) { const k = R.llave(r.nombre); if (k.length >= 5 && /^[A-Z]/.test(k) && !out.has(k) && !no(k)) out.set(k, r.nombre); if (out.size >= n) break; } return [...out].map(([k, nombre]) => ({ k, nombre }));
}
function recibe(x) {
  const k = R.llave(str(x.nombre, 40)); if (k.length < 5) throw new Fail(400, 'Falta la pieza'); if (x.nada) { db.run('INSERT OR REPLACE INTO sin_hallar VALUES(?,?)', k, Date.now()); return; }
  const num = v => v == null || v === '' ? null : str(v, 16), val = (Array.isArray(x.valores) ? x.valores : []).slice(0, 80).map(v => ({ t: str(v.t, 12), n: str(v.n, 80), s: str(v.s, 24), c: str(v.c, 120), min: num(v.min), typ: num(v.typ), max: num(v.max), u: str(v.u, 10), pag: Number(v.pag) || 0 })), mar = (Array.isArray(x.marcas) ? x.marcas : []).slice(0, 12).map(m => str(m, 16)).filter(m => R.llave(m).length >= 2);
  db.run('INSERT OR REPLACE INTO hallazgos VALUES(?,?,?,?,?,?,?,?,?)', k, str(x.nombre, 40).toUpperCase(), str(x.maker, 40), str(x.que, 80), Math.min(3000, Math.max(0, parseInt(x.pines, 10) || 0)), hoja(x.hoja), JSON.stringify(mar), JSON.stringify(val), Date.now()); L = null;
}
function turno(cab, b, ip) { require('./reconocer.cjs').permiso(cab, ip); (Array.isArray(b.hechos) ? b.hechos : []).slice(0, 20).forEach(recibe); return { faltan: faltan() }; }
const todas = () => L || (L = db.all('SELECT * FROM hallazgos').map(r => ({ k: r.k, name: r.nombre, maker: r.maker, desc: r.que, pins: r.pines, url: r.hoja, marcas: JSON.parse(r.marcas), valores: JSON.parse(r.valores) })));
const valores = url => { const x = todas().find(h => h.url === url); return x && x.valores.length ? { url, piezas: 1, marcas: x.marcas, items: x.valores } : null; };
const buscada = n => !!db.get('SELECT 1 FROM sin_hallar WHERE k=?', R.llave(n));
module.exports = { buscada, turno, faltan, recibe, todas, valores };
