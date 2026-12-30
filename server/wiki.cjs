/* Wiki de reparación. En prueba: solo la ve administración, y aquí se comprueba en cada acción.
   Un caso se arma del proyecto ya terminado y queda como copia. Nunca lleva el nombre del proyecto, el cliente, el teléfono ni la serie. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), U = require('./diario.cjs'), D = require('../js/diario.js'), S = require('../js/sintomas.js'), { Fail, uid } = A, { str, row, read, log } = P.util, J = JSON.parse;
db.raw.exec('CREATE TABLE IF NOT EXISTS wiki(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, unit TEXT UNIQUE REFERENCES units(id) ON DELETE SET NULL, by_user TEXT NOT NULL, falla TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT');
const bad = m => { throw new Fail(400, m); }, missing = () => { throw new Fail(404, 'No se encontró'); }, solo = u => { if (!u || u.role !== 'admin') missing(); }, nombre = id => (db.get('SELECT name FROM users WHERE id=?', id) || {}).name || 'Cuenta eliminada';
const ver = w => Object.assign(J(w.body), { id: w.id, board: w.board, unit: w.unit || undefined, falla: w.falla, por: nombre(w.by_user), created: w.created });
/* Cuánto debe dar cada punto, si la ficha lo sabe */
function buenos(b) { if (!b.file || !b.file.endsWith('.json')) return []; try { return (J(read(b.file)).nets || []).filter(n => n && n.net && n.mode !== 'nota').map(n => ({ name: n.net, mode: n.mode, value: Number.isFinite(n.value) ? n.value : null, text: n.text || '' })).filter(n => n.value !== null || n.text); } catch { return []; } }
const val = r => r ? { value: Number.isFinite(r.value) ? r.value : null, text: r.text || '' } : null;
/* Palabras que identifican a la persona o al equipo */
const reservado = x => [x.cliente, x.tel, x.serie].map(s => S.norma(s || '')).filter(s => s.length > 2), dice = (l, t) => { const n = ' ' + S.norma(t) + ' ', d = String(t || '').replace(/\D/g, ''); return l.some(s => n.includes(' ' + s + ' ') || (/^\d[\d\s]{6,}$/.test(s) && d.includes(s.replace(/\s/g, '')))); };
function arma(u, unit) {
  const x = U.get(u, unit); if (!x.mine) missing(); if (!x.boardId) bad('Primero liga el proyecto con la ficha de su placa'); const b = row(x.boardId, u); if (!b.public || b.confidential) bad('La wiki es solo de placas públicas');
  const ref = buenos(b), G = new Map(), c = x.cierre || {}, priv = reservado(x);
  x.readings.slice().sort((p, q) => p.created - q.created).forEach(r => { const punto = r.name || [r.ref, r.pin].filter(Boolean).join(' · '), k = [r.pza || r.ref, D.key(r), r.condition || ''].join('|'); if (!G.has(k)) { const g = D.parecido({ name: r.name, ref: r.ref, pin: r.pin, mode: r.mode }, ref); G.set(k, { punto, mode: r.mode, cond: r.condition || '', bueno: val(g), antes: null, despues: null }); } G.get(k)[r.stage === 'despues' ? 'despues' : 'antes'] = val(r); });
  const caso = { sintoma: x.symptom || '', cond: x.llego || '', mediciones: [...G.values()], causa: Object.entries(x.piezas || {}).filter(([, e]) => e.estado === 'mala' || e.era).map(([clave, e]) => ({ clave, pieza: e.nombre, defecto: e.estado === 'mala' ? e.defecto : e.era === 'si' ? '' : e.era })), causaTxt: c.falla || '', reparacion: c.cambio || '', prueba: typeof c.probada === 'boolean' ? { ok: c.probada, texto: '' } : null };
  const notas = x.notas.filter(n => n.kind === 'nota' || n.kind === 'foto').sort((p, q) => p.created - q.created).map(n => ({ id: n.id, texto: n.text || '', foto: n.kind === 'foto', created: n.created, ojo: dice(priv, n.text) }));
  return { b, x, caso, notas, priv };
}
module.exports = {
  lista(u) { solo(u); return { casos: db.all('SELECT * FROM wiki ORDER BY created DESC').map(ver).concat(require('./wiki-ejemplos.cjs')) }; },
  /* Cómo quedaría, sin guardar nada */
  borrador(u, unit) { solo(u); const { b, x, caso, notas, priv } = arma(u, unit), ya = db.get('SELECT * FROM wiki WHERE unit=?', x.id); return { unit: x.id, board: b.id, falla: ya ? ya.falla : S.exacta(caso.sintoma) || '', ya: ya ? ya.id : null, elegidas: ya ? J(ya.body).pasos.map(p => p.nota) : null, caso: Object.assign(caso, { por: nombre(u.id) }), notas, ojo: ['sintoma', 'cond', 'causaTxt', 'reparacion'].filter(k => dice(priv, caso[k])) }; },
  crea(u, d) {
    solo(u); const { b, x, caso, notas, priv } = arma(u, str(d.unit, 40)), falla = S.exacta(str(d.falla, 60)); if (!falla) bad('Elige la falla'); const pide = new Set(Array.isArray(d.notas) ? d.notas.map(String) : []), pasos = notas.filter(n => pide.has(n.id)).map(n => ({ nota: n.id, texto: n.texto, foto: n.foto || undefined }));
    if (!caso.mediciones.length && !caso.causa.length && !caso.causaTxt && !pasos.length) bad('Este proyecto todavía no tiene mediciones ni notas'); if ([caso.sintoma, caso.cond, caso.causaTxt, caso.reparacion, ...pasos.map(p => p.texto)].some(t => dice(priv, t))) bad('Un texto menciona al cliente, su teléfono o la serie. Quítalo del proyecto o no lo elijas');
    const ya = db.get('SELECT id FROM wiki WHERE unit=?', x.id), id = ya ? ya.id : uid(), body = JSON.stringify(Object.assign(caso, { pasos }));
    if (ya) db.run('UPDATE wiki SET board=?,falla=?,body=? WHERE id=?', b.id, falla, body, id); else db.run('INSERT INTO wiki VALUES(?,?,?,?,?,?,?)', id, b.id, x.id, u.id, falla, body, Date.now()); log(u, 'wiki-guardar', id); return ver(db.get('SELECT * FROM wiki WHERE id=?', id));
  },
  quita(u, id) { solo(u); if (!db.run('DELETE FROM wiki WHERE id=?', String(id)).changes) missing(); log(u, 'wiki-quitar', id); return { ok: true }; },
  /* La foto de un paso: solo la que ese caso incluye */
  foto(u, id, nota) { solo(u); const w = db.get('SELECT body FROM wiki WHERE id=?', id); if (!w || !J(w.body).pasos.some(p => p.foto && p.nota === nota)) missing(); const n = db.get("SELECT file,type FROM notas WHERE id=? AND kind='foto'", nota); if (!n) missing(); return { buf: read(n.file), type: n.type }; }
};
