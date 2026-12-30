/* Foto base: cualquiera propone una mejor, la comunidad vota y administración la aprueba. La anterior se conserva. */
const db = require('./db.cjs'), A = require('./auth.cjs'), B = require('../js/fotobase.js'), J = JSON.parse, S = JSON.stringify, { Fail } = A, bad = m => { throw new Fail(400, m); };
const NEED = 2, REASONS = { nitidez: 'Se ve menos nítida', angulo: 'No está de frente', otra: 'Es otra versión de la placa', alineada: 'Las piezas quedan fuera de lugar', otro: 'Otro motivo' };
const bases = b => (J(b.body).bases || []);
/* Fotos que hoy sirven de base en una ficha: la propia del archivo ('') o las públicas de frente que no fueron reemplazadas */
function validar(b, q) {
  const de = q.de === null || q.de === undefined ? null : String(q.de).slice(0, 60); if (de === null) return { de: null };
  if (bases(b).some(x => x.de === de)) bad('Esa foto ya fue reemplazada. Vuelve a abrir la ficha.');
  if (de === '') { if (!b.file || J(b.body).kind !== 'foto' || J(b.body).credit) bad('Elige la foto que quieres mejorar'); }
  else { const d = db.get('SELECT * FROM docs WHERE id=? AND board=? AND public=1', de, b.id); if (!d || d.chip || d.zona || !/^image\//.test(d.type)) bad('Elige la foto que quieres mejorar'); }
  const m = B.alinear(q.puntos); if (!m) bad('Los 4 puntos no coinciden. Sepáralos y colócalos en el mismo lugar de las dos fotos.'); return { de, m };
}
/* Votos sin contar al autor. outside: al menos uno a favor es de otro taller */
function cuenta(c, sin) {
  const org = (db.get('SELECT org FROM users WHERE id=?', c.by_user) || {}).org, v = db.all('SELECT v.*,u.org,u.name FROM verdicts v JOIN users u ON u.id=v.user WHERE v.contrib=? ORDER BY v.created', c.id).filter(x => x.user !== c.by_user), si = v.filter(x => x.ok && x.user !== sin), no = v.filter(x => !x.ok), outside = si.some(x => x.org !== org), nueva = J(c.body).payload.base.de === null;
  return { v, si: si.length, no: no.length, outside, listo: nueva || (si.length >= NEED && si.length > no.length && outside), nueva };
}
function voz(c, u) { const t = cuenta(c), r = cuenta(c, u.id), my = t.v.find(x => x.user === u.id); return { si: t.si, no: t.no, faltan: t.nueva ? 0 : Math.max(0, NEED - t.si, t.no - t.si + 1, t.outside ? 0 : 1), afuera: t.outside, listo: t.listo, puede: r.listo, revisor: !!J(c.body).reviewer, mio: my ? !!my.ok : null, motivos: t.v.filter(x => !x.ok).map(x => ({ by: x.name, reason: x.reason, note: x.note })) }; }
function settle(id) { const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (J(c.body).reviewer) return; const t = cuenta(c), s = t.no >= NEED && t.no > t.si ? 'devuelto' : 'revision'; if (s !== c.status) db.run('UPDATE contribs SET status=? WHERE id=?', s, id); }
/* Pasa a la otra foto todo lo ubicado. Las terminales van relativas al recuadro y la validación no se toca. */
function pasar(board, de, a, m) {
  const ids = new Set(); for (const c of db.all("SELECT * FROM contribs WHERE board=? AND kind='componente' AND json_extract(body,'$.payload.doc')=?", board, de)) { const y = J(c.body); y.payload = Object.assign(B.mover(m, y.payload), { doc: a }); db.run('UPDATE contribs SET body=? WHERE id=?', S(y), c.id); ids.add(c.id); }
  for (const d of db.all('SELECT id,zona FROM docs WHERE board=? AND zona IS NOT NULL', board)) { const z = J(d.zona); if (z.doc === de) { const { rot, ...k } = B.mover(m, z); db.run('UPDATE docs SET zona=? WHERE id=?', S(Object.assign(k, { doc: a })), d.id); } }
  for (const c of db.all("SELECT * FROM contribs WHERE board=? AND kind='lectura' AND json_extract(body,'$.payload.gnd') IS NOT NULL", board)) { const y = J(c.body), k = /^m:([\w-]+)\./.exec(y.payload.pointId); if (!k || !ids.has(k[1])) continue; y.payload.gnd = B.pasar(m, y.payload.gnd).map(Math.round); db.run('UPDATE contribs SET body=? WHERE id=?', S(y), c.id); }
}
function aplicar(c, revisor) {
  const p = J(c.body).payload, b = db.get('SELECT * FROM boards WHERE id=?', c.board), body = J(b.body); if (p.base.de !== null && (body.bases || []).some(x => x.de === p.base.de)) bad('Esa foto ya fue reemplazada por otra. Devuélvela con una nota para que la alinee de nuevo.'); if (!cuenta(c, revisor).listo) bad(`Falta la voz de la comunidad: ${NEED} votos a favor de otras personas, uno de otro taller`);
  const old = p.base.de && db.get('SELECT credit FROM docs WHERE id=?', p.base.de), k = old && old.credit ? J(old.credit) : {}; db.run('UPDATE docs SET public=1,credit=? WHERE id=?', S({ author: (db.get('SELECT name FROM users WHERE id=?', c.by_user) || {}).name, label: p.label || k.label || 'Frente' }), p.docId);
  if (p.base.de === null) return; body.bases = (body.bases || []).concat({ de: p.base.de, a: p.docId, m: p.base.m, contrib: c.id, at: Date.now() }); db.run('UPDATE boards SET body=? WHERE id=?', S(body), b.id); pasar(b.id, p.base.de, p.docId, p.base.m);
}
function regresar(b, a) { const body = J(b.body), l = body.bases || [], x = l.find(k => k.a === a); if (!x || l.some(k => k.de === a)) bad('Esa foto no tiene una anterior'); body.bases = l.filter(k => k !== x); db.run('UPDATE boards SET body=? WHERE id=?', S(body), b.id); db.run('UPDATE docs SET public=0 WHERE id=?', a); pasar(b.id, a, x.de, B.inversa(x.m)); return x; }
/* Los chips que ya venían ubicados con la ficha se mueven al leerla, para que recargar el contenido no los regrese */
function mapa(map, l) { return (l || []).reduce((M, x) => M.map(f => f.doc === x.de ? Object.assign({}, f, { doc: x.a, marks: f.marks.map(k => B.mover(x.m, k)) }) : f), map || []); }
module.exports = { validar, voz, settle, aplicar, regresar, mapa, REASONS };
