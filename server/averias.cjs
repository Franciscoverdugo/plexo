/* Fallas comunes de cada placa, armadas entre todos: una falla lleva a una pieza y cada quien dice si ahí estaba el problema.
   La falla se guarda con su nombre común; una que no esté en la lista espera a un revisor antes de verse.
   No se guardan valores: salen de lo que la ficha ya sabe de esa pieza. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), D = require('../js/diario.js'), S = require('../js/sintomas.js'), J = JSON.parse, { Fail, uid } = A, { str, row, names, log, reviewer, hecho, follow } = P.util;
const now = () => Date.now(), bad = m => { throw new Fail(400, m); }, missing = () => { throw new Fail(404, 'No se encontró'); };
const norma = S.norma, limpio = s => { if (/https?:|www\.|\S+@\S+\.\S/i.test(s)) bad('Aquí no se ponen enlaces ni correos'); return s; };
const publica = (u, id) => { const b = row(id, u); if (!b.public || b.confidential) bad('Las fallas se comparten solo en placas públicas'); return b; };
/* La pieza tiene que existir en la ficha. Las del CAD se reconocen por su referencia y las revisa la pantalla. */
function pieza(b, clave) {
  const m = /^m:([\w-]{1,40})$/.exec(clave); if (m) { const c = db.get("SELECT body FROM contribs WHERE id=? AND board=? AND kind='componente' AND status NOT IN('privado','devuelto')", m[1], b.id), p = c && J(c.body).payload; if (!p || p.tierra || p.red) bad('Elige una pieza de esta placa'); return p.t; }
  const x = J(b.body); if (!/^R:.{1,60}$/.test(clave)) bad('Elige una pieza de esta placa'); if (x.kind === 'kicad') return clave.slice(2);
  const marca = (x.map || []).flatMap(f => f.marks).find(q => !q.tierra && !q.red && D.claveDe({ t: q.t }) === clave) || db.all('SELECT * FROM docs WHERE board=? AND public=1', b.id).map(d => ({ t: d.chip })).find(q => q.t && D.claveDe(q) === clave); if (!marca) bad('Elige una pieza de esta placa'); return marca.t;
}
/* Cada taller es una voz y la propia no cuenta como confirmación */
function votos(a) { const org = (db.get('SELECT org FROM users WHERE id=?', a.by_user) || {}).org, v = db.all('SELECT v.*,u.org FROM averia_votos v JOIN users u ON u.id=v.user WHERE v.averia=? AND u.disabled=0 ORDER BY v.created', a.id), por = new Map(v.filter(x => x.org !== org).map(x => [x.org, x.ok])), l = [...por.values()]; return { l: v, si: l.filter(Boolean).length, no: l.filter(x => !x).length }; }
function list(u, id) {
  const b = publica(u, id), nm = names(), G = new Map();
  for (const a of db.all('SELECT * FROM averias WHERE board=? AND fuera=0 ORDER BY created', b.id)) {
    const v = votos(a), mine = a.by_user === u.id; if (a.revisa && !mine && !reviewer(u)) continue; const yo = v.l.find(x => x.user === u.id); if (v.no >= 2 && v.no > v.si && !mine) continue; if (!G.has(a.fk)) G.set(a.fk, { falla: a.falla, pistas: [] });
    G.get(a.fk).pistas.push({ id: a.id, clave: a.clave, pieza: a.pieza, defecto: a.defecto, revisa: !!a.revisa, sistema: a.by_user === 'sistema', byName: nm.get(a.by_user) || 'Cuenta eliminada', mine, si: v.si, no: v.no, yo: yo ? !!yo.ok : null, borra: reviewer(u) || (mine && !v.l.length), created: a.created });
  }
  const l = [...G.values()]; l.forEach(g => { g.nueva = g.pistas.every(p => p.revisa); }); l.forEach(g => g.pistas.sort((x, y) => (y.si - y.no) - (x.si - x.no) || x.sistema - y.sistema || x.created - y.created)); return { fallas: l.sort((x, y) => Math.max(...y.pistas.map(p => p.si)) - Math.max(...x.pistas.map(p => p.si))) };
}
function votar(u, id, x) {
  const a = db.get('SELECT * FROM averias WHERE id=? AND fuera=0', String(id)) || missing(); publica(u, a.board); if (a.revisa) bad('Un revisor la está viendo. Se vota cuando se publique'); if (a.by_user === u.id) bad('Es tu propio aporte: lo confirman los demás'); if (x.ok !== null && typeof x.ok !== 'boolean') bad('Di si era ahí o no');
  if (x.ok === null) db.run('DELETE FROM averia_votos WHERE averia=? AND user=?', a.id, u.id); else db.run('INSERT INTO averia_votos VALUES(?,?,?,?) ON CONFLICT(averia,user) DO UPDATE SET ok=excluded.ok,created=excluded.created', a.id, u.id, x.ok ? 1 : 0, now()); return list(u, a.board);
}
module.exports = {
  list, votar,
  cuantas: id => db.get('SELECT count(DISTINCT fk) AS n FROM averias WHERE board=? AND fuera=0 AND revisa=0', id).n,
  add(u, id, x) {
    const b = publica(u, id), escrita = S.limpia(limpio(str(x.falla, 60))), conocida = S.exacta(escrita) || (db.get('SELECT falla FROM averias WHERE fk=? AND fuera=0 AND revisa=0 LIMIT 1', norma(escrita)) || {}).falla, falla = conocida || escrita, fk = norma(falla), nueva = !conocida && !reviewer(u), defecto = Object.hasOwn(D.DEFECTOS, String(x.defecto)) ? x.defecto : '', clave = String(x.clave || ''), mal = conocida ? '' : S.revisa(escrita); if (mal) bad(mal); const t = pieza(b, clave); A.limit('ave:' + u.id, 40, 36e5);
    /* La misma falla en la misma pieza no se repite: cuenta como «aquí era» */
    const ya = db.get('SELECT * FROM averias WHERE board=? AND fk=? AND clave=?', b.id, fk, clave); if (ya && !ya.fuera) { if (ya.by_user === u.id) bad('Ya la habías agregado'); if (ya.revisa) bad('Otra persona ya la agregó y un revisor la está viendo'); return Object.assign(votar(u, ya.id, { ok: true }), { repetida: true, falla: ya.falla }); }
    if (ya && !reviewer(u)) bad('Un revisor quitó esa falla de esta placa');
    db.tx(() => { if (ya) db.run('DELETE FROM averias WHERE id=?', ya.id); const igual = db.get('SELECT falla FROM averias WHERE board=? AND fk=? LIMIT 1', b.id, fk), n = uid(); db.run('INSERT INTO averias VALUES(?,?,?,?,?,?,?,?,?,0,?)', n, b.id, u.id, igual ? igual.falla : falla, fk, clave, String(t).slice(0, 60), defecto, now(), nueva ? 1 : 0); if (!nueva) hecho(u, b.id, 'agregó la falla', falla, n); follow(u, b.id); log(u, 'agregar-falla', n); }); return Object.assign(list(u, b.id), { espera: nueva, falla });
  },
  /* El revisor la publica como está, con mejor redacción o con el nombre común que ya existe */
  porRevisar: u => reviewer(u) ? db.all('SELECT a.id,a.board,a.falla,a.pieza,a.defecto,a.created,u.name AS byName FROM averias a JOIN users u ON u.id=a.by_user JOIN boards b ON b.id=a.board WHERE a.revisa=1 AND a.fuera=0 AND b.public=1 AND b.confidential=0 ORDER BY a.created LIMIT 60') : [],
  revisar(u, id, x) {
    if (!reviewer(u)) throw new Fail(403, 'Solo un revisor puede publicarla'); const a = db.get('SELECT * FROM averias WHERE id=? AND fuera=0 AND revisa=1', String(id)) || missing(); publica(u, a.board);
    const t = S.limpia(limpio(str(x.falla || a.falla, 60))), falla = S.exacta(t) || t, fk = norma(falla), mal = S.exacta(t) ? '' : S.revisa(t); if (mal) bad(mal); const ya = db.get('SELECT * FROM averias WHERE board=? AND fk=? AND clave=? AND id<>?', a.board, fk, a.clave, a.id);
    db.tx(() => { if (ya && !ya.fuera && !ya.revisa) { if (ya.by_user !== a.by_user) db.run('INSERT OR IGNORE INTO averia_votos VALUES(?,?,1,?)', ya.id, a.by_user, now()); db.run('DELETE FROM averias WHERE id=?', a.id); } else { if (ya) db.run('DELETE FROM averias WHERE id=?', ya.id); db.run('UPDATE averias SET falla=?,fk=?,revisa=0 WHERE id=?', falla, fk, a.id); hecho({ id: a.by_user }, a.board, 'agregó la falla', falla, a.id); } log(u, 'publicar-falla', a.id); }); return list(u, a.board);
  },
  remove(u, id) { const a = db.get('SELECT * FROM averias WHERE id=? AND fuera=0', String(id)) || missing(); publica(u, a.board); if (!reviewer(u) && (a.by_user !== u.id || votos(a).l.length)) throw new Fail(403, 'Otras personas ya votaron: ya no se puede quitar'); if (a.by_user === u.id) db.run('DELETE FROM averias WHERE id=?', a.id); else db.run('UPDATE averias SET fuera=1 WHERE id=?', a.id); log(u, 'quitar-falla', a.id); return list(u, a.board); },
  exportar: u => db.all('SELECT board,falla,pieza,defecto,created FROM averias WHERE by_user=?', u.id),
  /* Punto de partida: solo conectores, donde la función de la pieza dice qué se revisa primero. Lo demás lo pone la gente. */
  siembra() {
    const REGLAS = [[/^conector de la pantalla/i, 'Sin imagen'], [/^conector de carga/i, 'No carga'], [/^conector de la batería/i, 'No enciende'], [/^conector (del táctil|de la pantalla y el táctil)/i, 'Táctil no responde'], [/^conector de la cámara trasera/i, 'Sin cámara'], [/^(conector hdmi|salida hdmi)/i, 'Sin imagen']]; let n = 0;
    db.tx(() => { for (const b of db.all('SELECT id,body FROM boards WHERE public=1 AND confidential=0')) for (const m of (J(b.body).map || []).flatMap(f => f.marks)) if (!m.tierra && !m.red) for (const [re, falla] of REGLAS) if (re.test(m.what || '') || re.test(m.t)) n += db.run('INSERT OR IGNORE INTO averias VALUES(?,?,?,?,?,?,?,?,?,0,0)', uid(), b.id, 'sistema', falla, norma(falla), D.claveDe({ t: m.t }), m.t.slice(0, 60), '', now()).changes; }); return n;
  }
};
