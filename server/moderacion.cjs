/* Moderación: denuncias, señales de mal uso y sanciones (aviso, pausa y bloqueo).
   Las señales solo ordenan qué mirar: ninguna cuenta se sanciona sola. Todo lo que se retira se puede devolver. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), J = JSON.parse, S = JSON.stringify, { Fail, uid } = A, { str, row, log, revota } = P.util;
db.raw.exec(`CREATE TABLE IF NOT EXISTS denuncias(id TEXT PRIMARY KEY, by_user TEXT NOT NULL, contra TEXT NOT NULL, ref TEXT NOT NULL, texto TEXT NOT NULL, ruta TEXT NOT NULL, motivo TEXT NOT NULL, nota TEXT NOT NULL, created INTEGER NOT NULL, cerrada INTEGER, UNIQUE(by_user,ref)) STRICT;
CREATE TABLE IF NOT EXISTS sanciones(id TEXT PRIMARY KEY, user TEXT NOT NULL, tipo TEXT NOT NULL CHECK(tipo IN('aviso','pausa','bloqueo')), motivo TEXT NOT NULL, nota TEXT NOT NULL, hasta INTEGER, by_user TEXT NOT NULL, created INTEGER NOT NULL, fin INTEGER, retirado TEXT) STRICT;
CREATE INDEX IF NOT EXISTS sanciones_user ON sanciones(user,created);
CREATE TABLE IF NOT EXISTS revisados(user TEXT PRIMARY KEY, at INTEGER NOT NULL) STRICT;`);
const now = () => Date.now(), DIA = 864e5, bad = m => { throw new Fail(400, m); }, no = m => { throw new Fail(403, m || 'No tienes permiso para hacer esto'); }, missing = () => { throw new Fail(404, 'No se encontró'); }, jefe = u => { if (u.role !== 'admin') no(); };
const MOTIVOS = { spam: 'Publicidad o mensajes repetidos', falso: 'Datos falsos a propósito', ofensa: 'Insultos o acoso', ilegal: 'Comparte archivos con derechos de otros', otro: 'Otro motivo' };

const vigente = (user, tipo) => db.get('SELECT * FROM sanciones WHERE user=? AND tipo=? AND fin IS NULL AND (hasta IS NULL OR hasta>?) ORDER BY created DESC LIMIT 1', user, tipo, now());
/* Lo que la propia persona ve al entrar */
const deMi = u => { const v = vigente(u.id, 'pausa') || vigente(u.id, 'aviso'); return v ? { id: v.id, tipo: v.tipo, motivo: MOTIVOS[v.motivo], nota: v.nota, hasta: v.hasta } : null; };
const visto = (u, id) => { db.run("UPDATE sanciones SET fin=? WHERE id=? AND user=? AND tipo='aviso' AND fin IS NULL", now(), id, u.id); return { ok: true }; };
/* Solo se explica a quien ya demostró que la cuenta es suya */
const porque = user => { const v = vigente(user, 'bloqueo'); return 'Esta cuenta está bloqueada.' + (v ? ' Motivo: ' + MOTIVOS[v.motivo].toLowerCase() + '.' : '') + ' Si crees que es un error, escribe a quien administra la página.'; };

/* En pausa se puede leer y seguir con el trabajo privado; no publicar ni votar */
function privado(p) {
  if (/^\/api\/(password|hoja|sanciones\/[\w-]+\/visto|units(\/compare|\/[\w-]+(\/(readings|traer|tarjeta|board))?)?|readings\/[\w-]+|carpetas(\/[\w-]+)?|notas(\/[\w-]+(\/tarjeta)?)?)$/.test(p)) return true;
  const x = /^\/api\/(boards|marks|contribs|docs|comments|planos)\/([\w-]+)(\/[\w-]+)?$/.exec(p); if (!x || x[3] === '/publish') return false;
  const b = x[1] === 'boards' ? { board: x[2] } : db.get(`SELECT board FROM ${x[1] === 'marks' ? 'contribs' : x[1]} WHERE id=?`, x[2]), f = b && db.get('SELECT public FROM boards WHERE id=?', b.board); return !!f && !f.public;
}
function permite(u, p) {
  const v = vigente(u.id, 'pausa'); if (v && !privado(p)) no('Tu cuenta está en pausa hasta el ' + new Date(v.hasta).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }) + '. Puedes leer y seguir con tus proyectos privados.');
  /* Una cuenta recién hecha no puede inundar la comunidad */
  if (u.role === 'usuario' && u.created > now() - 3 * DIA && /^\/api\/boards\/[\w-]+\/(comments|temas)$/.test(p)) { try { A.limit('nuevo:' + u.id, 20, 36e5); } catch { throw new Fail(429, 'Tu cuenta es nueva: puedes escribir hasta 20 mensajes por hora. Espera un poco.'); } }
}

function denunciar(u, x) {
  const c = db.get("SELECT * FROM comments WHERE id=? AND text<>''", String(x.id)) || missing(), b = row(c.board, u), motivo = String(x.motivo), nota = str(x.nota, 300); if (!b.public) bad('Solo se reportan mensajes públicos'); if (c.by_user === u.id) bad('Es tu propio mensaje'); if (!Object.hasOwn(MOTIVOS, motivo)) bad('Elige un motivo'); if (motivo === 'otro' && nota.length < 5) bad('Cuéntanos qué pasa');
  A.limit('den:' + u.id, 20, 36e5); if (db.get('SELECT 1 FROM denuncias WHERE by_user=? AND ref=?', u.id, c.id)) bad('Ya reportaste este mensaje');
  db.run('INSERT INTO denuncias VALUES(?,?,?,?,?,?,?,?,?,NULL)', uid(), u.id, c.by_user, c.id, c.text.slice(0, 500), c.tema ? '#/comunidad/hilo/' + c.tema + '/' + c.id : '#/ficha/' + b.id + '/conversacion/' + c.id, motivo, nota, now()); return { ok: true };
}

/* Señales de los últimos 30 días, sin contar lo que ya se revisó. Cada una dice qué pasó, para poder comprobarlo. */
function senales() {
  const base = now() - 30 * DIA, rev = new Map(db.all('SELECT * FROM revisados').map(r => [r.user, r.at])), U = new Map(db.all("SELECT id,created FROM users WHERE disabled=0 AND role<>'admin' AND id<>'sistema'").map(u => [u.id, u])), out = new Map(), desde = k => Math.max(base, rev.get(k) || 0);
  const pon = (user, peso, texto) => { if (!U.has(user)) return; const o = out.get(user) || { peso: 0, textos: [] }; o.peso += peso; o.textos.push(texto); out.set(user, o); }, G = (l, f) => Map.groupBy(l, f);
  for (const [k, l] of G(db.all('SELECT contra,by_user,created FROM denuncias WHERE cerrada IS NULL'), x => x.contra)) { const n = new Set(l.map(x => x.by_user)).size; pon(k, 5 * n, n === 1 ? 'Una persona lo reportó' : n + ' personas lo reportaron'); }
  for (const [k, t] of G(db.all("SELECT c.by_user,c.text,c.created FROM comments c JOIN boards b ON b.id=c.board WHERE b.public=1 AND c.text<>'' AND c.lectura IS NULL AND c.created>?", base), x => x.by_user)) {
    const l = t.filter(x => x.created > desde(k)), rep = Math.max(0, ...[...G(l.filter(x => x.text.length >= 15), x => x.text.toLowerCase().replace(/\s+/g, ' ')).values()].map(x => x.length)), hora = Math.max(0, ...[...G(l, x => Math.floor(x.created / 36e5)).values()].map(x => x.length)), lig = l.filter(x => /https?:\/\/|www\./i.test(x.text)).length;
    if (rep >= 3) pon(k, 4, 'Escribió el mismo mensaje ' + rep + ' veces'); if (hora >= 30) pon(k, 3, hora + ' mensajes en una hora'); if (lig >= 3 && U.has(k) && U.get(k).created > now() - 14 * DIA) pon(k, 4, 'Cuenta nueva con ' + lig + ' mensajes con enlaces');
  }
  for (const [k, t] of G(db.all("SELECT by_user,status,created FROM contribs WHERE status IN('publicado','devuelto') AND created>?", base), x => x.by_user)) { const l = t.filter(x => x.created > desde(k)), mal = l.filter(x => x.status === 'devuelto').length; if (mal >= 3 && mal * 2 >= l.length) pon(k, 4, 'Le rechazaron ' + mal + ' de ' + l.length + ' aportes'); }
  const V = db.all("SELECT v.user,v.ok,v.created,c.by_user AS autor,c.status FROM verdicts v JOIN contribs c ON c.id=v.contrib WHERE v.created>?", base).filter(x => x.created > desde(x.user)), por = G(V, x => x.user);
  for (const [k, l] of por) {
    const nos = l.filter(x => !x.ok), contra = nos.filter(x => x.status === 'publicado').length; if (contra >= 5 && contra * 2 > nos.length) pon(k, 3, 'Rechazó ' + contra + ' datos que los demás confirmaron');
    const sis = l.filter(x => x.ok), [amigo, suyos] = [...G(sis, x => x.autor)].sort((a, b) => b[1].length - a[1].length)[0] || [null, []], vuelta = amigo ? (por.get(amigo) || []).filter(x => x.ok && x.autor === k).length : 0; if (suyos.length >= 5 && vuelta >= 5 && suyos.length >= sis.length * .8) pon(k, 5, 'Se confirma datos con una sola cuenta: ' + ((db.get('SELECT name FROM users WHERE id=?', amigo) || {}).name || 'otra') + ' (' + suyos.length + ' y ' + vuelta + ')');
  }
  return out;
}
function lista(u) {
  jefe(u); const s = senales(), nm = P.util.names(), D = Map.groupBy(db.all('SELECT * FROM denuncias WHERE cerrada IS NULL ORDER BY created DESC LIMIT 500'), x => x.contra), quien = id => { const x = db.get('SELECT u.id,u.name,u.email,u.created,u.role,o.name AS taller FROM users u JOIN orgs o ON o.id=u.org WHERE u.id=?', id); return x || { id, name: 'Cuenta eliminada' }; };
  const casos = [...s].sort((a, b) => b[1].peso - a[1].peso).slice(0, 100).map(([id, x]) => Object.assign(quien(id), { senales: x.textos, denuncias: (D.get(id) || []).slice(0, 10).map(d => ({ texto: d.texto, ruta: d.ruta, motivo: MOTIVOS[d.motivo], nota: d.nota, por: nm.get(d.by_user) || 'Cuenta eliminada', created: d.created, borrado: !db.get("SELECT 1 FROM comments WHERE id=? AND text<>''", d.ref) })) }));
  const historial = db.all('SELECT * FROM sanciones ORDER BY created DESC LIMIT 100').map(x => ({ id: x.id, user: x.user, name: nm.get(x.user) || 'Cuenta eliminada', tipo: x.tipo, motivo: MOTIVOS[x.motivo], nota: x.nota, hasta: x.hasta, por: nm.get(x.by_user) || 'Cuenta eliminada', created: x.created, activa: !x.fin && (!x.hasta || x.hasta > now()) }));
  return { casos, historial, motivos: MOTIVOS };
}
const pendientes = () => senales().size;

/* Quita lo público sin borrarlo: guarda cómo estaba. Lo que otras personas ya confirmaron se queda. */
function retira(user, admin) {
  const r = { mensajes: [], hilos: [], aportes: [], votos: [], correcciones: [] };
  for (const c of db.all("SELECT c.id,c.text FROM comments c JOIN boards b ON b.id=c.board WHERE b.public=1 AND c.by_user=? AND c.text<>'' AND c.lectura IS NULL", user)) { r.mensajes.push([c.id, c.text]); db.run("UPDATE comments SET text='' WHERE id=?", c.id); }
  for (const t of db.all('SELECT t.id,t.title FROM temas t JOIN boards b ON b.id=t.board WHERE b.public=1 AND t.by_user=?', user)) { r.hilos.push([t.id, t.title]); db.run("UPDATE temas SET title='Hilo retirado' WHERE id=?", t.id); }
  for (const c of db.all("SELECT c.* FROM contribs c JOIN boards b ON b.id=c.board WHERE b.public=1 AND c.by_user=? AND c.status='revision' AND c.kind IN('lectura','componente','version','foto','punto','mejora')", user)) { r.aportes.push([c.id, c.body]); db.run("UPDATE contribs SET status='devuelto',body=? WHERE id=?", S(Object.assign(J(c.body), { reviewer: admin, reviewNote: 'Retirado por moderación', reviewed: now() })), c.id); }
  const v = db.all('SELECT * FROM verdicts WHERE user=?', user); r.votos = v; db.run('DELETE FROM verdicts WHERE user=?', user); v.forEach(x => revota(x.contrib));
  for (const c of db.all("SELECT id FROM correcciones WHERE by_user=? AND status='abierta'", user)) { r.correcciones.push(c.id); db.run("UPDATE correcciones SET status='rechazada',como='revisor',por=?,nota='Retirada por moderación',decided=? WHERE id=?", admin, now(), c.id); } return r;
}
function devuelve(r) {
  r.mensajes.forEach(([id, t]) => db.run("UPDATE comments SET text=? WHERE id=? AND text=''", t, id)); r.hilos.forEach(([id, t]) => db.run("UPDATE temas SET title=? WHERE id=? AND title='Hilo retirado'", t, id)); r.aportes.forEach(([id, b]) => db.run("UPDATE contribs SET status='revision',body=? WHERE id=? AND status='devuelto'", b, id));
  r.votos.forEach(v => { if (db.get('SELECT 1 FROM contribs WHERE id=?', v.contrib)) db.run('INSERT OR IGNORE INTO verdicts(contrib,user,ok,reason,note,created) VALUES(?,?,?,?,?,?)', v.contrib, v.user, v.ok, v.reason, v.note, v.created); });
  [...new Set([...r.votos.map(v => v.contrib), ...r.aportes.map(a => a[0])])].forEach(revota); r.correcciones.forEach(id => db.run("UPDATE correcciones SET status='abierta',como=NULL,por=NULL,nota='',decided=NULL WHERE id=? AND nota='Retirada por moderación'", id));
}
const cuenta = (u, id) => { jefe(u); if (id === u.id) bad('No puedes sancionar tu propia cuenta'); const x = id !== 'sistema' && db.get('SELECT * FROM users WHERE id=?', id); return x || missing(); };
const cierra = user => { db.run('UPDATE denuncias SET cerrada=? WHERE contra=? AND cerrada IS NULL', now(), user); db.run('INSERT INTO revisados VALUES(?,?) ON CONFLICT(user) DO UPDATE SET at=excluded.at', user, now()); };

function sancionar(u, id, x) {
  const c = cuenta(u, id), tipo = String(x.tipo), motivo = String(x.motivo), nota = str(x.nota, 300), dias = Number(x.dias); if (c.role === 'admin') bad('Primero quítale el permiso de administrador'); if (!['aviso', 'pausa', 'bloqueo'].includes(tipo)) bad('Elige qué hacer'); if (!Object.hasOwn(MOTIVOS, motivo)) bad('Elige un motivo'); if (motivo === 'otro' && nota.length < 5) bad('Escribe el motivo'); if (tipo === 'pausa' && ![1, 7, 30].includes(dias)) bad('Elige cuántos días');
  return db.tx(() => {
    if (tipo === 'bloqueo' && vigente(id, 'bloqueo')) bad('Esta cuenta ya está bloqueada'); db.run("UPDATE sanciones SET fin=? WHERE user=? AND fin IS NULL AND tipo<>'bloqueo'", now(), id); let r = null;
    if (tipo === 'bloqueo') { db.run('UPDATE users SET disabled=1 WHERE id=?', id); db.run('DELETE FROM sessions WHERE user=?', id); db.run('DELETE FROM claves WHERE user=?', id); if (x.retirar === true) r = retira(id, u.id); }
    db.run('INSERT INTO sanciones VALUES(?,?,?,?,?,?,?,?,NULL,?)', uid(), id, tipo, motivo, nota, tipo === 'pausa' ? now() + dias * DIA : null, u.id, now(), r ? S(r) : null); cierra(id); log(u, 'sancion-' + tipo, id); return { ok: true, retirado: r ? { mensajes: r.mensajes.length, aportes: r.aportes.length, votos: r.votos.length } : null };
  });
}
/* Levanta la pausa o el bloqueo y regresa lo que se había retirado */
function levantar(u, id) { cuenta(u, id); return db.tx(() => { const l = db.all('SELECT * FROM sanciones WHERE user=? AND fin IS NULL', id); db.run('UPDATE users SET disabled=0 WHERE id=?', id); l.forEach(s => { if (s.retirado) devuelve(J(s.retirado)); }); db.run('UPDATE sanciones SET fin=?,retirado=NULL WHERE user=? AND fin IS NULL', now(), id); log(u, 'levantar-sancion', id); return { ok: true }; }); }
const revisado = (u, id) => { cuenta(u, id); cierra(id); log(u, 'sin-problema', id); return { ok: true }; };
/* Para la lista de usuarios */
const estados = () => { const m = new Map(); db.all('SELECT user,tipo,hasta FROM sanciones WHERE fin IS NULL AND (hasta IS NULL OR hasta>?) ORDER BY created', now()).forEach(s => { if (s.tipo !== 'aviso') m.set(s.user, { tipo: s.tipo, hasta: s.hasta }); }); return m; };
module.exports = { MOTIVOS, deMi, visto, porque, permite, denunciar, lista, pendientes, sancionar, levantar, revisado, estados };
