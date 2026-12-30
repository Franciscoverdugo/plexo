/* Reconocimiento: puntos solo por lo que otras personas ya confirmaron en fichas públicas. Se calculan; no se guardan ni se compran. */
const db = require('./db.cjs'), A = require('./auth.cjs'), T = require('../js/taller.js'), J = JSON.parse;
const PTS = { foto: 20, base: 50, componente: 10, punto: 10, lectura: 5, version: 5, pin: 2, solucion: 15, voto: 1, correccion: 10, mejora: 10, placa: 20, caso: 30 };
const NIVEL = [[0, 'Nuevo'], [50, 'Técnico'], [200, 'Especialista'], [600, 'Referente']], nivel = n => NIVEL.reduce((a, x) => n >= x[0] ? x : a)[1], sigue = n => { const x = NIVEL.find(k => k[0] > n); return x ? { nombre: x[1], falta: x[0] - n } : null; };
let memo = null, when = 0;
function calc() {
  if (memo && Date.now() - when < 5000) return memo; const pub = new Set(db.all('SELECT id FROM boards WHERE public=1 AND confidential=0').map(b => b.id)), U = new Map(db.all("SELECT id,name,org FROM users WHERE id<>'sistema'").map(u => [u.id, { id: u.id, name: u.name, org: u.org, hechos: [] }]));
  const add = (user, board, tipo, at) => { const u = U.get(user); if (u && (!board || pub.has(board))) u.hechos.push({ board, tipo, at, pts: PTS[tipo] }); };
  const C = db.all("SELECT id,board,by_user,kind,status,created,json_extract(body,'$.payload.base') AS base,json_extract(body,'$.payload.red') AS red,json_extract(body,'$.payload.tierra') AS tierra FROM contribs"), by = new Map(C.map(c => [c.id, c]));
  for (const c of C) if (c.status === 'publicado' && PTS[c.kind]) add(c.by_user, c.board, c.kind === 'foto' && c.base ? 'base' : c.kind === 'componente' && (c.red || c.tierra) ? 'punto' : c.kind, c.created);
  /* Un voto vale cuando coincidió con lo que se decidió */
  for (const v of db.all('SELECT * FROM verdicts')) { const c = by.get(v.contrib); if (c && ((c.status === 'publicado' && v.ok) || (c.status === 'devuelto' && !v.ok))) add(v.user, c.board, 'voto', v.created); }
  const org = new Map([...U].map(([k, u]) => [k, u.org])), votes = new Map(); db.all('SELECT * FROM pn_votes').forEach(v => { const k = v.pn + '|' + v.pin; if (!votes.has(k)) votes.set(k, []); votes.get(k).push({ by: v.user, org: org.get(v.user), ok: !!v.ok }); });
  for (const p of db.all('SELECT * FROM pn_pins')) if (T.standing({ by: p.by_user, org: org.get(p.by_user) }, [], votes.get(p.pn + '|' + p.pin) || [], null, 'V').status === 'publicado') add(p.by_user, null, 'pin', p.updated);
  for (const t of db.all('SELECT t.board,t.by_user AS dueno,c.by_user,c.created FROM temas t JOIN comments c ON c.id=t.solucion')) if (t.by_user !== t.dueno && org.get(t.by_user) !== org.get(t.dueno)) add(t.by_user, t.board, 'solucion', t.created);
  /* Una corrección da puntos si alguien la confirmó; la que pasó sola por tiempo, no */
  for (const c of db.all("SELECT * FROM correcciones WHERE status IN('aplicada','rechazada')")) { const b = c.de === 'ficha' ? c.target : null; if (c.status === 'aplicada' && c.como !== 'tiempo') add(c.by_user, b, 'correccion', c.decided); for (const v of db.all('SELECT * FROM correccion_votos WHERE correccion=?', c.id)) if (!!v.ok === (c.status === 'aplicada')) add(v.user, b, 'voto', v.created); }
  memo = U; when = Date.now(); return U;
}
const suma = l => l.reduce((a, x) => a + x.pts, 0), mes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
const ficha = (u, l) => ({ id: u.id, name: u.name, pts: suma(l), n: l.length, nivel: nivel(suma(u.hechos)) });
const rank = f => [...calc().values()].map(u => ficha(u, u.hechos.filter(f))).filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts || b.n - a.n || a.name.localeCompare(b.name)).slice(0, 20);
module.exports = {
  tabla(u) { const m = mes(), me = calc().get(u.id), total = suma(me ? me.hechos : []); return { yo: { id: u.id, name: u.name, pts: total, mes: suma(me ? me.hechos.filter(x => x.at >= m) : []), nivel: nivel(total), sigue: sigue(total), espera: db.get("SELECT count(*) AS n FROM contribs c JOIN boards b ON b.id=c.board WHERE c.by_user=? AND c.status='revision' AND b.public=1", u.id).n }, mes: rank(x => x.at >= m), total: rank(() => true), valores: PTS, niveles: NIVEL }; },
  niveles() { return Object.fromEntries([...calc().values()].map(u => [u.id, suma(u.hechos)]).filter(x => x[1]).map(([k, n]) => [k, nivel(n)])); },
  placa: id => rank(x => x.board === id).slice(0, 8),
  persona(u, id) {
    const x = calc().get(id); if (!x) throw new A.Fail(404, 'No se encontró'); const tipos = {}, placas = {}; x.hechos.forEach(k => { const t = tipos[k.tipo] = tipos[k.tipo] || { n: 0, pts: 0 }; t.n++; t.pts += k.pts; if (k.board) placas[k.board] = (placas[k.board] || 0) + k.pts; });
    return Object.assign(ficha(x, x.hechos), { mine: id === u.id, mes: suma(x.hechos.filter(k => k.at >= mes())), sigue: sigue(suma(x.hechos)), tipos, placas: Object.entries(placas).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([board, pts]) => ({ board, pts })), valores: PTS });
  },
  borrar() { memo = null; }
};
