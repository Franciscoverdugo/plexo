/* Cuando el buscador falla: qué se buscó, qué propuso y, si la persona lo sabe, cuál era. Su respuesta le sirve a ella de inmediato;
   a los demás, cuando la da otra persona igual o la aprueba la administración. */
'use strict';
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs'), R = require('./rotulo.cjs'), P = require('../js/paquete.js'), B = require('../js/bloque.js'), { Fail } = A;
db.raw.exec(`CREATE TABLE IF NOT EXISTS fallos(id TEXT PRIMARY KEY, by_user TEXT NOT NULL, marca TEXT NOT NULL, k TEXT NOT NULL, pack TEXT NOT NULL, patas INTEGER NOT NULL, propuso TEXT NOT NULL, pieza TEXT NOT NULL, maker TEXT NOT NULL, tipo TEXT NOT NULL, hoja TEXT NOT NULL, estado TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS fallos_k ON fallos(k)`);
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n), admin = u => { if (u.role !== 'admin') throw new Fail(403, 'Solo administración'); };
function hojaOk(s) { s = str(s, 500); if (!s) return ''; let h; try { h = new URL(s); } catch { throw new Fail(400, 'El enlace de la hoja de datos no es válido'); } if (h.protocol !== 'https:' || h.username || !/\.[a-z]{2,}$/i.test(h.hostname)) throw new Fail(400, 'Usa el enlace https de la página del fabricante'); return h.href; }
function anota(u, b) {
  A.limit('fallo:' + u.id, 60, 36e5); const marca = str(b.q, 60), k = R.llave(marca); if (k.length < 2 || /[@]/.test(marca)) throw new Fail(400, 'Escribe lo que trae impreso'); const pieza = str(b.pieza, 40).toUpperCase(); if (pieza && (R.llave(pieza).length < 3 || !/\d/.test(pieza))) throw new Fail(400, 'Escribe el número de parte');
  const x = { pack: P.hay(b.pack) ? b.pack : '', patas: Math.min(3000, Math.max(0, parseInt(b.patas, 10) || 0)), propuso: JSON.stringify((Array.isArray(b.propuso) ? b.propuso : []).slice(0, 5).map(s => str(s, 40))), maker: str(b.maker, 40), tipo: B.tipos.includes(b.tipo) ? b.tipo : '', hoja: hojaOk(b.hoja) };
  const ya = db.get("SELECT id FROM fallos WHERE by_user=? AND k=? AND estado<>'aprobado'", u.id, k); if (ya) db.run('DELETE FROM fallos WHERE id=?', ya.id); const id = crypto.randomBytes(9).toString('hex');
  db.run('INSERT INTO fallos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, u.id, marca, k, x.pack, x.patas, x.propuso, pieza, x.maker, x.tipo, x.hoja, pieza ? 'propuesto' : 'abierto', Date.now()); return { ok: true, id };
}
/* Lo que se sabe de esas marcas: lo propio, lo aprobado, y lo que dijeron igual dos personas */
function sabe(u, ks) {
  const out = []; for (const k of ks) { const G = new Map(); for (const r of db.all("SELECT * FROM fallos WHERE k=? AND pieza<>'' AND estado<>'descartado' ORDER BY created DESC LIMIT 100", k)) { const e = G.get(R.llave(r.pieza)) || { r, us: new Set(), ok: false, mio: false }; e.us.add(r.by_user); if (r.estado === 'aprobado') { e.ok = true; e.r = r; } if (u && r.by_user === u.id) e.mio = true; if (!e.r.hoja && r.hoja && (e.ok || e.mio)) e.r = { ...e.r, hoja: r.hoja }; G.set(R.llave(r.pieza), e); }
    for (const e of G.values()) if (e.ok || e.mio || e.us.size >= 2) out.push({ name: e.r.pieza, maker: e.r.maker, desc: e.r.tipo, pack: e.r.pack, pines: e.r.patas, /* el enlace de otra persona se ve hasta que se aprueba */ url: e.ok || e.r.by_user === (u && u.id) ? e.r.hoja : '', marca: e.r.marca, t: k, s: e.ok ? 99 : e.us.size >= 2 ? 96 : 94, mia: !e.ok && e.us.size < 2 }); } return out;
}
const lista = u => { admin(u); return { items: db.all("SELECT id,marca,pack,patas,propuso,pieza,maker,tipo,hoja,estado,created FROM fallos WHERE estado IN ('abierto','propuesto') ORDER BY pieza='' ,created DESC LIMIT 200").map(r => ({ ...r, propuso: JSON.parse(r.propuso) })) }; };
function juzga(u, id, b) { admin(u); const r = db.get('SELECT * FROM fallos WHERE id=?', String(id)); if (!r) throw new Fail(404, 'No se encontró'); if (!['aprobado', 'descartado'].includes(b.estado) || b.estado === 'aprobado' && !r.pieza) throw new Fail(400, 'Falta decir qué pieza es'); db.run('UPDATE fallos SET estado=? WHERE id=?', b.estado, r.id); return { ok: true }; }
/* Al borrar la cuenta: se va lo suyo; lo ya aprobado queda sin su nombre */
const olvida = id => { db.run("DELETE FROM fallos WHERE by_user=? AND estado<>'aprobado'", id); db.run("UPDATE fallos SET by_user='' WHERE by_user=?", id); };
module.exports = { anota, sabe, lista, juzga, olvida };
