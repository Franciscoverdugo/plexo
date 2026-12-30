/* CAD y esquemáticos de una placa. Nacen privados del taller; la comunidad los ve solo con origen comprobado y revisión. */
const db = require('./db.cjs'), A = require('./auth.cjs'), M = require('../js/model.js'), LE = require('./lector.cjs');
const { Fail, uid } = A, J = JSON.parse, S = JSON.stringify, now = () => Date.now(), bad = m => { throw new Fail(400, m); }, missing = () => { throw new Fail(404, 'No se encontró'); }, no = m => { throw new Fail(403, m || 'No tienes permiso para hacer esto'); };
db.raw.exec(`CREATE TABLE IF NOT EXISTS planos(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, by_user TEXT NOT NULL, org TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('pcb','sch')), fmt TEXT NOT NULL, name TEXT NOT NULL, file TEXT NOT NULL, status TEXT NOT NULL, info TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS plano_board ON planos(board);`);
const P = () => require('./app.cjs').util, reviewer = u => u.role === 'revisor' || u.role === 'admin';
const ve = (u, p) => p.org === u.org || p.status === 'publicado' || (p.status === 'revision' && reviewer(u));
const vista = (p, u) => { const i = J(p.info); return { id: p.id, kind: p.kind, fmt: p.fmt, name: p.name, status: p.status, mine: p.by_user === u.id, ours: p.org === u.org, created: p.created, piezas: i.piezas || 0, redes: i.redes || 0, hojas: i.hojas || 0, faltan: i.faltan, nota: p.org === u.org ? i.nota : undefined, credit: i.credit, license: i.license, source: i.source, canDelete: p.org === u.org && p.status !== 'publicado' && p.by_user !== 'sistema' }; };
const list = (u, board) => db.all('SELECT * FROM planos WHERE board=? ORDER BY created', board).filter(p => ve(u, p)).map(p => vista(p, u));
/* Los CAD de una placa, para reconocer sus redes y pines */
const pcbs = board => db.all("SELECT id,file FROM planos WHERE board=? AND kind='pcb' AND fmt='cad' ORDER BY id", board);
const leer = f => { try { return f(); } catch (e) { if (e instanceof Fail) throw e; bad('No se pudo leer el archivo: ' + e.message); } };

function add(u, id, x) {
  const { row, save, decode, str, hecho } = P(), b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('up:' + u.id, 1000, 36e5);
  const kind = x.kind === 'pcb' ? 'pcb' : x.kind === 'sch' ? 'sch' : bad('Indica si es CAD o esquemático'), com = x.share === 'comunidad'; if (com && b.confidential) no('Placa confidencial: solo uso interno');
  if (db.get('SELECT count(*) AS n FROM planos WHERE board=? AND org=?', b.id, u.org).n >= 12) bad('Tu taller ya tiene 12 archivos en esta placa. Borra uno para subir otro.');
  const texts = (Array.isArray(x.texts) ? x.texts : []).slice(0, 80).map(t => ({ name: str(t && t.name, 160), text: String(t && t.text || '') })), info = {}; let buf, ext, fmt;
  if (texts.length) {
    if (texts.reduce((a, t) => a + t.text.length, 0) > 25e6) bad('Los archivos superan 25 MB');
    const r = x[LE.LEIDO] || leer(() => LE.prepara(kind, texts)); if (kind === 'pcb' && !r.info.partes) bad('La placa no tiene componentes con pines'); fmt = kind === 'pcb' ? 'cad' : 'sch'; Object.assign(info, r.info); delete info.partes; buf = Buffer.from(r.json); ext = '.json';
  } else { if (kind === 'pcb') bad('Para el CAD usa .kicad_pcb o .brd de Eagle'); const d = decode(x.dataUrl); buf = d.buf; ext = d.ext; fmt = d.type === 'application/pdf' ? 'pdf' : 'img'; }
  if (com) { const o = { origin: str(x.origin, 20), license: str(x.license, 80), source: str(x.source, 400), declared: x.declared === true, evidence: str(x.evidence, 1000) }, r = M.rights(o); if (!r.ok) bad(r.why); Object.assign(info, { origin: o.origin, license: o.origin === 'abierta' ? o.license : undefined, source: /^https?:\/\//.test(o.source) ? o.source : undefined, evidence: o.evidence || undefined, credit: u.name }); }
  const pid = uid(), name = str(x.name, 160) || (kind === 'pcb' ? 'CAD' : 'Esquemático'), status = com && b.public ? 'revision' : 'privado', file = save(u.org, buf, ext);
  return db.tx(() => { db.run('INSERT INTO planos VALUES(?,?,?,?,?,?,?,?,?,?,?)', pid, b.id, u.id, u.org, kind, fmt, name, file, status, S(info), now()); if (status === 'revision') P().aporte(u, b, 'plano', { planoId: pid, name, tipo: kind, origin: info.origin, license: info.license, source: info.source, evidence: info.evidence }); return vista(db.get('SELECT * FROM planos WHERE id=?', pid), u); });
}
const uno = (u, id) => { const p = db.get('SELECT * FROM planos WHERE id=?', String(id)); if (!p) missing(); const b = P().row(p.board, u); if (!ve(u, p)) missing(); return { p, b }; };
function file(u, id) {
  const { p, b } = uno(u, id), buf = P().read(p.file); if (b.confidential) P().log(u, 'ver-confidencial', p.id); if (p.fmt === 'cad' || p.fmt === 'sch') return { buf, type: 'application/json; charset=utf-8', name: p.name };
  return { buf, type: p.fmt === 'pdf' ? 'application/pdf' : { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[p.file.split('.').pop()], name: p.name };
}
function remove(u, id) {
  const { p, b } = uno(u, id); if (p.org !== u.org) no(); if (p.by_user !== u.id && u.org_role !== 'dueño' && u.role !== 'admin') no('Solo quien lo subió o el dueño del taller puede borrarlo'); if (p.status === 'publicado') bad('Ya es parte de la ficha pública');
  if (p.kind === 'pcb') { const { pointOf } = P(), ids = db.all("SELECT DISTINCT json_extract(body,'$.payload.pointId') AS i FROM contribs WHERE board=? AND kind='lectura'", b.id).map(r => r.i).filter(i => /^[rk]:/.test(i)), sin = ids.filter(i => !pointOf(b, i, p.id)).length; if (sin) bad(sin === 1 ? 'Hay 1 medición tomada sobre este CAD' : `Hay ${sin} mediciones tomadas sobre este CAD`); }
  db.tx(() => { db.run("DELETE FROM contribs WHERE board=? AND kind='plano' AND json_extract(body,'$.payload.planoId')=?", b.id, p.id); db.run('DELETE FROM planos WHERE id=?', p.id); }); P().drop(p.file); return { ok: true };
}
/* Lo que decide el revisor. Devuelto vuelve a ser privado del taller, con la nota. */
function decide(id, ok, nota) { const p = db.get('SELECT * FROM planos WHERE id=?', id); if (!p) return; const i = J(p.info); i.nota = ok ? undefined : nota; db.run('UPDATE planos SET status=?,info=? WHERE id=?', ok ? 'publicado' : 'privado', S(i), id); }
module.exports = { list, pcbs, add, file, remove, decide };
