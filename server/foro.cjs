/* Comunidad: hilos sobre una placa o una de sus piezas. Cada hilo guarda sus mensajes en la misma tabla que el chat. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs');
const { str, row, save, decode, read, drop, reviewer, names, follow, log, canSee, desde } = P.util, { Fail, uid } = A, now = () => Date.now();
const KINDS = ['duda', 'pide', 'falla'], bad = m => { throw new Fail(400, m); }, missing = () => { throw new Fail(404, 'No se encontró'); }, no = () => { throw new Fail(403, 'No tienes permiso para hacer esto'); };
const seen = (u, t) => db.run('INSERT INTO tema_visto VALUES(?,?,?) ON CONFLICT(user,tema) DO UPDATE SET seen=excluded.seen', u.id, t, now());
const one = (u, id) => { const t = db.get('SELECT * FROM temas WHERE id=?', String(id)); if (!t) missing(); const b = row(t.board, u); if (t.created < desde(b, u)) missing(); return { t, b }; };

const D = require('../js/diario.js'), modosDe = l => [...new Set(Array.isArray(l) ? l.map(String) : [])].filter(k => D.INFO[k]).slice(0, 8), liga = (tema, unit) => db.run('INSERT INTO tema_extra(tema,unit) VALUES(?,?) ON CONFLICT(tema) DO UPDATE SET unit=excluded.unit', tema, unit);
/* Lo que se pidió medir y lo que ya contestaron. De qué proyecto salió, solo lo sabe quien abrió el hilo. */
function extra(t, u) {
  const x = db.get('SELECT * FROM tema_extra WHERE tema=?', t.id), o = { modos: [], faltan: [], unit: null }; if (!x) return o; if (t.by_user === u.id) o.unit = x.unit; if (!x.modos) return o; o.modos = x.modos.split(',');
  const b = db.get('SELECT * FROM boards WHERE id=?', t.board), ya = new Set(db.all("SELECT json_extract(k.body,'$.payload.pointId') AS p FROM comments c JOIN contribs k ON k.id=c.lectura WHERE c.tema=? AND c.text<>'' AND k.status<>'devuelto'", t.id).map(r => (P.util.pointOf(b, r.p) || {}).mode)); o.faltan = o.modos.filter(k => !ya.has(k)); return o;
}
function view(t, u, nm, open) {
  const n = db.get("SELECT count(*) AS n, max(created) AS last, count(DISTINCT by_user) AS gente FROM comments WHERE tema=? AND text<>''", t.id), last = db.get("SELECT by_user, text FROM comments WHERE tema=? AND text<>'' ORDER BY created DESC, rowid DESC LIMIT 1", t.id), foto = db.get('SELECT id FROM comments WHERE tema=? AND foto IS NOT NULL ORDER BY created, rowid LIMIT 1', t.id), v = db.get('SELECT seen FROM tema_visto WHERE user=? AND tema=?', u.id, t.id);
  const mine = t.by_user === u.id;
  return { ...extra(t, u), id: t.id, boardId: t.board, kind: t.kind, title: t.title, comp: t.comp || '', solved: !!t.solved, solucion: t.solucion || null, by: t.by_user, created: t.created, mine, byName: nm.get(t.by_user) || 'Cuenta eliminada', replies: Math.max(0, n.n - 1), people: n.gente, last: n.last || t.created, lastBy: last ? (last.by_user === u.id ? 'Tú' : nm.get(last.by_user) || 'Cuenta eliminada') : '', lastText: last ? last.text.slice(0, 140) : '', foto: foto ? '/api/comments/' + foto.id + '/foto' : null,
    unread: v ? db.get('SELECT count(*) AS n FROM comments WHERE tema=? AND created>? AND by_user<>?', t.id, v.seen, u.id).n : 0, canSolve: mine || (reviewer(u) && !!open), canDelete: mine || (reviewer(u) && !!open) };
}
const foto = (org, url) => { if (!url) return null; const d = decode(url, true); if (d.buf.length > 6 * 1048576) bad('La foto pesa demasiado'); return save(org, d.buf, d.ext); };

const temas = {
  /* Todos los hilos que puedes ver y lo último que pasó en cada placa */
  list(u) {
    const nm = names(), vis = new Map(db.all('SELECT * FROM boards WHERE org=? OR public=1' + (u.role === 'revisor' || u.role === 'admin' ? " OR id IN(SELECT board FROM contribs WHERE kind='placa' AND status='revision')" : ''), u.org).filter(b => canSee(u, b)).map(b => [b.id, b])), ultimos = {};
    const put = (id, at, by, text) => { if (!vis.has(id) || at < desde(vis.get(id), u) || (ultimos[id] && ultimos[id].at >= at)) return; ultimos[id] = { at, by: by === u.id ? 'Tú' : nm.get(by) || 'Cuenta eliminada', text }; };
    db.all("SELECT board, by_user, text, max(created) AS at FROM comments WHERE text<>'' AND tema IS NULL GROUP BY board").forEach(c => put(c.board, c.at, c.by_user, c.text.slice(0, 140)));
    db.all("SELECT board, by_user, kind, json_extract(body,'$.payload.t') AS t, max(created) AS at FROM contribs WHERE kind IN('lectura','componente','version') AND status NOT IN('privado','devuelto') GROUP BY board, kind").forEach(c => put(c.board, c.at, c.by_user, c.kind === 'lectura' ? 'guardó una medición' : c.kind === 'version' ? 'agregó un número de placa' : 'señaló ' + (c.t || 'un componente')));
    const l = db.all('SELECT * FROM temas ORDER BY created DESC LIMIT 1000').filter(t => vis.has(t.board) && t.created >= desde(vis.get(t.board), u)).map(t => view(t, u, nm, vis.get(t.board).public)).filter(t => t.lastText || t.title !== 'Hilo retirado').sort((a, b) => b.last - a.last);
    return { temas: l, ultimos, niveles: require('./aportes.cjs').niveles() };
  },
  ofBoard: (b, u, nm) => db.all('SELECT * FROM temas WHERE board=? ORDER BY created DESC LIMIT 200', b.id).filter(t => t.created >= desde(b, u)).map(t => view(t, u, nm, b.public)),
  create(u, id, x) {
    const b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('tema:' + u.id, 40, 36e5);
    const unit = x.unit ? db.get('SELECT id FROM units WHERE id=? AND by_user=?', String(x.unit), u.id) || missing() : null, modos = x.kind === 'pide' ? modosDe(x.modos) : [], title = str(x.title, 140), text = str(x.text, 2000), comp = str(x.comp, 60), kind = KINDS.includes(x.kind) ? x.kind : 'duda'; if (title.length < 5) bad('Escribe tu pregunta en una frase');
    const f = foto(u.org, x.foto), t = uid(), n = now();
    try { db.tx(() => { db.run('INSERT INTO temas(id,board,by_user,kind,title,comp,solved,created) VALUES(?,?,?,?,?,?,0,?)', t, b.id, u.id, kind, title, comp || null, n); db.run('INSERT INTO comments(id,board,point,parent,by_user,text,created,tema,foto) VALUES(?,?,NULL,NULL,?,?,?,?,?)', uid(), b.id, u.id, text || title, n, t, f); if (unit || modos.length) db.run('INSERT INTO tema_extra(tema,unit,modos) VALUES(?,?,?)', t, unit ? unit.id : null, modos.join(',') || null); }); } catch (e) { drop(f); throw e; }
    seen(u, t); return this.get(u, t);
  },
  get(u, id) {
    const { t, b } = one(u, id), nm = names(); if (db.get('SELECT 1 FROM tema_visto WHERE user=? AND tema=?', u.id, t.id)) seen(u, t.id);
    return { tema: view(t, u, nm, b.public), reac: P.reacciones(u, b.id, nm), comments: db.all('SELECT * FROM comments WHERE tema=? ORDER BY created DESC, rowid DESC LIMIT 500', t.id).reverse().map(c => P.comments.view(c, u, nm, b)) };
  },
  solve(u, id, x) { const { t, b } = one(u, id); if (t.by_user !== u.id && !(reviewer(u) && b.public)) no(); const s = x.on !== false && x.respuesta ? db.get("SELECT id FROM comments WHERE id=? AND tema=? AND text<>'' AND rowid<>(SELECT min(rowid) FROM comments WHERE tema=?)", String(x.respuesta), t.id, t.id) : null; if (x.respuesta && x.on !== false && !s) missing(); db.run('UPDATE temas SET solved=?,solucion=? WHERE id=?', x.on === false ? 0 : 1, s ? s.id : null, t.id); return this.get(u, id); },
  remove(u, id) {
    const { t, b } = one(u, id), rev = reviewer(u) && !!b.public; if (t.by_user !== u.id && !rev) no();
    if (!rev && db.get("SELECT 1 FROM comments WHERE tema=? AND by_user<>? AND text<>''", t.id, u.id)) bad('Ya te respondieron: márcalo como resuelto en lugar de borrarlo');
    const fs = db.all('SELECT foto FROM comments WHERE tema=? AND foto IS NOT NULL', t.id); db.run('DELETE FROM temas WHERE id=?', t.id); fs.forEach(f => drop(f.foto)); log(u, 'borrar-hilo', t.id); return { ok: true };
  },
  touch: seen, foto, liga,
  /* Hilos que salieron de un proyecto, con lo que falta por leer */
  deProyecto: (u, unit) => { const nm = names(); return db.all('SELECT t.* FROM temas t JOIN tema_extra x ON x.tema=t.id WHERE x.unit=? AND t.by_user=? ORDER BY t.created DESC LIMIT 20', unit, u.id).map(t => view(t, u, nm, true)); },
  nuevasDe: (u, unit) => db.get("SELECT count(*) AS n FROM comments c JOIN temas t ON t.id=c.tema JOIN tema_extra x ON x.tema=t.id JOIN tema_visto v ON v.tema=t.id AND v.user=? WHERE x.unit=? AND t.by_user=? AND c.created>v.seen AND c.by_user<>? AND c.text<>''", u.id, unit, u.id, u.id).n,
  /* Una medición tomada desde un hilo queda como respuesta en ese hilo */
  medida(u, board, tema, lectura, text) { const t = db.get('SELECT * FROM temas WHERE id=? AND board=?', String(tema), board); if (!t) missing(); db.run('INSERT INTO comments(id,board,point,parent,by_user,text,created,tema,foto,lectura) VALUES(?,?,NULL,NULL,?,?,?,?,NULL,?)', uid(), board, u.id, text.slice(0, 300), now(), t.id, lectura); seen(u, t.id); },
  sinLeer: u => db.get("SELECT count(*) AS n FROM comments c JOIN tema_visto v ON v.tema=c.tema AND v.user=? WHERE c.created>v.seen AND c.by_user<>? AND c.text<>''", u.id, u.id).n,
  photo(u, id) { const c = db.get('SELECT * FROM comments WHERE id=?', id); if (!c || !c.foto || !c.text || c.created < desde(row(c.board, u), u)) missing(); const e = c.foto.split('.').pop(); return { buf: read(c.foto), type: e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : 'image/jpeg' }; }
};
module.exports = temas;
