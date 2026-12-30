/* Reglas de la aplicación. Cada acción comprueba aquí quién puede ver o cambiar cada cosa. */
const fs = require('fs'), path = require('path'), db = require('./db.cjs'), A = require('./auth.cjs');
const K = require('../js/eagle.js'), M = require('../js/model.js'), C = require('../js/community.js'), F = require('../js/ficha.js'), T = require('../js/taller.js'), X = require('./componentes.cjs'), PN = require('./partes.cjs'), FB = require('./fotobase.cjs'), PL = require('./planos.cjs'), E = require('../js/encapsulado.js');
const frentePrimero = require('./frente.cjs'), LE = require('./lector.cjs'), { Fail, uid } = A, J = JSON.parse, S = JSON.stringify, now = () => Date.now();
const QUOTA = Number(process.env.ORG_QUOTA_MB || 500) * 1048576, reviewer = u => u.role === 'revisor' || u.role === 'admin';
const no = (m = 'No tienes permiso para hacer esto') => { throw new Fail(403, m); }, missing = () => { throw new Fail(404, 'No se encontró'); };
const bad = m => { throw new Fail(400, m); };
const str = (v, n) => String(v ?? '').trim().slice(0, n), num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const log = (u, action, target) => db.run('INSERT INTO audit(user,action,target,at) VALUES(?,?,?,?)', u && u.id, action, target || null, now());
const guard = fn => { try { return fn(); } catch (e) { if (e instanceof Fail) throw e; bad(e.message); } };

/* Límites por plan. 0 = sin límite */
const PLANS = { gratis: { equipos: 0, placas: 0 }, tecnico: { equipos: 0, placas: 0 }, taller: { equipos: 0, placas: 0 }, planta: { equipos: 0, placas: 0 } };
const planOf = u => (db.get('SELECT plan FROM orgs WHERE id=?', u.org) || {}).plan || 'gratis', limitOf = u => PLANS[planOf(u)] || PLANS.gratis;
/* Valores de cada terminal: manda la hoja leída a mano; después, lo que la comunidad ya confirmó de ese número de parte */
const valsOf = (cat, t) => { const r = X.values(cat, t), c = PN.confirmed(t); return Object.assign(r, { pins: Object.assign({}, c, r.pins) }); };
/* ---------- archivos ---------- */
const folder = org => { const d = path.join(db.DIR, 'archivos', org); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };
function save(org, buf, ext) {
  const d = folder(org), used = fs.readdirSync(d).reduce((a, f) => a + fs.statSync(path.join(d, f)).size, 0);
  if (used + buf.length > QUOTA) bad('Tu taller llegó al límite de espacio. Borra fotos o archivos que ya no uses.'); cabe(d);
  const name = uid() + ext; fs.writeFileSync(path.join(d, name), buf, { mode: 0o600 }); return org + '/' + name;
}
const LIBRE = Number(process.env.DISCO_LIBRE_MB || 2048) * 1048576; let lleno = 0;
/* El disco nunca se llena: sin espacio la base tampoco podría guardar */
function cabe(d) { let s; try { s = fs.statfsSync(d); } catch { return; } if (s.bavail * s.bsize > LIBRE) return; if (Date.now() - lleno > 36e5) { lleno = Date.now(); require('./uso.cjs').falla('servidor', 'disco', 'Queda poco espacio en el disco: no se aceptan archivos'); } throw new Fail(503, 'Por ahora no podemos recibir archivos. Intenta más tarde.'); }
const read = f => fs.readFileSync(path.join(db.DIR, 'archivos', f));
/* Un archivo que falta o está dañado no puede dejar sin página a todos: se avisa una vez y se sigue sin él */
const avisados = new Set(), leer = f => { try { return JSON.parse(read(f)); } catch (e) { if (!avisados.has(f)) { avisados.add(f); console.error('Archivo con problema', f, e.code || e.message); } return null; } };
const segura = f => x => { try { return [f(x)]; } catch (e) { if (!avisados.has(x.id)) { avisados.add(x.id); console.error('Registro con problema', x.id, e); require('./uso.cjs').falla('servidor', 'estado', e.message); } return []; } };
const drop = f => { if (f) fs.rmSync(path.join(db.DIR, 'archivos', f), { force: true }); };
const MAGIC = [['image/png', '.png', b => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'], ['image/jpeg', '.jpg', b => b[0] === 255 && b[1] === 216 && b[2] === 255],
  ['image/webp', '.webp', b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], ['application/pdf', '.pdf', b => b.toString('latin1', 0, 5) === '%PDF-']];
/* Una foto de celular trae dónde y cuándo se tomó. Se quita todo eso y solo queda hacia dónde se gira. */
function sinExif(b) {
  try {
    const out = [b.subarray(0, 2)]; let i = 2, giro = 0;
    while (i + 4 <= b.length && b[i] === 255) {
      const m = b[i + 1]; if (m === 0xda) break; const n = b.readUInt16BE(i + 2), s = b.subarray(i, i + 2 + n); if (n < 2 || i + 2 + n > b.length) return b;
      if (m === 0xe1 && s.toString('latin1', 4, 8) === 'Exif') { const t = s.subarray(10), le = t.toString('latin1', 0, 2) === 'II', r2 = o => le ? t.readUInt16LE(o) : t.readUInt16BE(o), d = le ? t.readUInt32LE(4) : t.readUInt32BE(4); for (let k = 0; k < r2(d); k++) if (r2(d + 2 + k * 12) === 0x112) giro = r2(d + 10 + k * 12); }
      else if (m !== 0xe1 && m !== 0xed && m !== 0xfe) out.push(s); i += 2 + n;
    }
    if (giro > 1 && giro < 9) out.splice(1, 0, Buffer.from('ffe1002245786966000049492a00080000000100120103000100' + '00000' + giro + '00000000000000', 'hex')); out.push(b.subarray(i)); return Buffer.concat(out);
  } catch { return b; }
}
function decode(url, images) {
  const m = /^data:[a-z]+\/[a-z+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(url || '')); if (!m) bad('El archivo no es válido');
  const buf = Buffer.from(m[1], 'base64'), t = MAGIC.find(x => x[2](buf));
  if (!t || (images && t[0] === 'application/pdf')) bad(images ? 'Usa una imagen JPG, PNG o WebP' : 'Usa PDF, JPG, PNG o WebP');
  if (buf.length > 15 * 1048576) bad('El archivo supera 15 MB'); return { buf: t[1] === '.jpg' ? sinExif(buf) : buf, type: t[0], ext: t[1] };
}
/* Antes de guardar: lo pesado se lee fuera del hilo principal. La marca es un Symbol, así nadie puede mandarla escrita en su petición. */
async function prelee(u, p, x) {
  const placa = /^\/api\/boards(\/[\w-]+\/versions)?$/.test(p) && x.file && typeof x.file === 'object' && x.file.text, plano = /^\/api\/boards\/[\w-]+\/planos$/.test(p) && Array.isArray(x.texts) && x.texts.length; if (!placa && !plano) return;
  A.limit('lee:' + u.id, reviewer(u) ? 1000 : 60, 36e5); const textos = placa ? [{ text: String(x.file.text) }] : x.texts.slice(0, 80).map(t => ({ name: str(t && t.name, 160), text: String(t && t.text || '') })); if (textos.reduce((a, t) => a + t.text.length, 0) > 25e6) bad('El archivo supera 25 MB');
  try { (placa ? x.file : x)[LE.LEIDO] = await LE.lee(plano && x.kind === 'sch' ? 'sch' : 'pcb', textos); } catch (e) { bad((placa ? 'No se pudo leer la placa: ' : 'No se pudo leer el archivo: ') + e.message); }
}
function boardFile(org, file) {
  if (file.text) {
    file.text = String(file.text);
    if (file.text.length > 25e6) bad('El archivo supera 25 MB');
    let r = file[LE.LEIDO]; if (!r) try { r = LE.prepara('pcb', [{ text: file.text }]); } catch (e) { bad('No se pudo leer la placa: ' + e.message); }
    return { file: save(org, Buffer.from(r.json), '.json'), kind: 'kicad' };
  }
  const d = decode(file.dataUrl, true); return { file: save(org, d.buf, d.ext), kind: 'foto' };
}

/* ---------- limpieza de datos ---------- */
const DI = require('../js/diario.js'), MODES = Object.keys(DI.MODES), TM = DI.TIPOS, AREAS = ['Teléfonos y tabletas', 'Computadoras', 'Consolas', 'Automotriz', 'Industrial', 'Embebidos y MCU', 'Otra'];
const at = v => Array.isArray(v) && v.length === 2 && v.every(n => num(n) !== null) ? v : undefined;
const point = p => ({ id: /^[\w-]{1,40}$/.test(p.id || '') ? p.id : uid(), name: str(p.name, 80), ref: str(p.ref, 30) || undefined, pin: str(p.pin, 20) || undefined, at: at(p.at), side: p.side === 1 ? 1 : 0, mode: MODES.includes(p.mode) ? p.mode : 'V', condition: str(p.condition, 160) });
const step = s => ({ title: str(s.title, 120), text: str(s.text, 1500), tool: str(s.tool, 120), expected: str(s.expected, 200), found: str(s.found, 200), at: at(s.at), ref: str(s.ref, 30) || undefined, pin: str(s.pin, 20) || undefined, side: s.side === 1 ? 1 : 0 });
const list = (v, n, f) => (Array.isArray(v) ? v : []).slice(0, n).map(x => f(x && typeof x === 'object' ? x : {}));
const caseBody = b => ({ title: str(b.title, 140), symptom: str(b.symptom, 1500), vehicle: str(b.vehicle, 120), area: AREAS.includes(b.area) ? b.area : 'Otra', system: str(b.system, 60), difficulty: ['Básica', 'Media', 'Alta'].includes(b.difficulty) ? b.difficulty : 'Media', minutes: Math.max(1, Math.min(999, Math.round(num(b.minutes) || 30))), safety: str(b.safety, 800), free: Math.max(0, Math.min(30, Math.round(num(b.free) ?? 1))), steps: list(b.steps, 30, step), cause: str(b.cause, 3000), solution: str(b.solution, 5000), verify: str(b.verify, 3000) });
const cost = v => { const p = Math.round(num(v) || 0); return Math.max(0, Math.min(50, p)); };
function boardBody(b, old = {}) {
  const g = (k, n) => k in b ? str(b[k], n) : old[k] || '';
  return Object.assign({}, old, { part: g('part', 80), name: g('name', 100) || g('part', 80), maker: g('maker', 80), vehicle: g('vehicle', 120), rev: g('rev', 40), license: g('license', 80), source: g('source', 400), evidence: g('evidence', 1000), area: AREAS.includes(b.area) ? b.area : old.area || 'Otra', origin: Object.hasOwn(M.ORIGIN, b.origin) ? b.origin : old.origin || 'desconocido', declared: 'declared' in b ? b.declared === true : !!old.declared,
    tags: 'tags' in b ? (Array.isArray(b.tags) ? b.tags : []).slice(0, 20).map(t => str(t, 30)).filter(Boolean) : old.tags || [], points: 'points' in b ? list(b.points, 300, point) : old.points || [] });
}

/* ---------- lectura con permisos ---------- */
const pendingBoard = id => !!db.get("SELECT 1 FROM contribs WHERE board=? AND kind='placa' AND status='revision'", id);
/* La tarjeta de un proyecto es de quien lo abrió: ni su taller la ve, salvo que comparta el proyecto */
const proyectoDe = id => db.get('SELECT n.id,n.by_user,n.shared FROM tarjetas t JOIN units n ON n.id=t.unit WHERE t.board=?', id);
const deCasa = (u, b) => { if (b.org !== u.org) return false; const t = proyectoDe(b.id); return !t || t.by_user === u.id || !!t.shared; };
const canSee = (u, b) => deCasa(u, b) || (b.public && !b.confidential) || (reviewer(u) && !b.confidential && pendingBoard(b.id));
/* Lo que un taller platicó antes de publicar su placa sigue siendo suyo: los demás ven desde que se publicó */
const desde = (b, u) => b.org === u.org ? 0 : b.public ? J(b.body).publicada || 0 : Infinity;
const row = (id, u) => { const b = db.get('SELECT * FROM boards WHERE id=?', String(id)); if (!b || !canSee(u, b)) missing(); return b; };
const own = (id, u) => { const b = row(id, u); if (b.org !== u.org) no(); return b; };
const model = b => Object.assign(J(b.body), { id: b.id, public: !!b.public, confidential: !!b.confidential, photo: b.file });
const names = () => new Map(db.all('SELECT id,name FROM users').map(x => [x.id, x.name]));
/* Lo que aparece en el chat además de los mensajes: componentes, tandas de mediciones y fichas de pines. Una tanda cuenta una vez. */
const actividad = (id, from, not) => db.get("SELECT count(*) AS n FROM contribs WHERE board=? AND kind IN('componente','version') AND status<>'privado' AND created>? AND by_user<>?", id, from, not).n
  + db.get("SELECT count(DISTINCT by_user||'-'||(created/600000)) AS n FROM contribs WHERE board=? AND kind='lectura' AND json_extract(body,'$.payload.nueva') IS NULL AND created>? AND by_user<>? AND id NOT IN(SELECT c.lectura FROM comments c JOIN tema_visto v ON v.tema=c.tema AND v.user=? WHERE c.board=? AND c.lectura IS NOT NULL)", id, from, not, not, id).n /* las que responden un hilo tuyo ya se avisan en el hilo */ + db.get('SELECT count(*) AS n FROM pn_log WHERE board=? AND created>? AND user<>?', id, from, not).n;
/* Cada cambio queda en el chat de la placa. Lo mismo dos veces en diez minutos cuenta una. */
function hecho(u, board, verb, name, ref) { const n = now(); db.run('DELETE FROM eventos WHERE board=? AND user=? AND ref=? AND created>?', board, u.id, ref, n - 6e5); db.run('INSERT INTO eventos(board,user,verb,name,ref,created) VALUES(?,?,?,?,?,?)', board, u.id, verb, String(name).slice(0, 80), ref, n); }
const bitacora = (board, nm, u) => { const out = []; db.all('SELECT * FROM eventos WHERE board=? ORDER BY created DESC,id DESC LIMIT 200', board).reverse().forEach(e => { const p = out[out.length - 1]; if (p && p.by === e.user && p.verb === e.verb && e.created - p.created < 6e5) { p.names.push(e.name); p.created = e.created; } else out.push({ id: 'e' + e.id, hecho: true, by: e.user, byName: nm.get(e.user) || 'Cuenta eliminada', mine: e.user === u.id, verb: e.verb, names: [e.name], ref: e.ref, created: e.created }); }); return out; };
const nombreDe = c => { const p = J(c.body).payload; if (c.kind === 'foto') return 'la foto propuesta'; if (c.kind === 'version') return 'PN ' + p.pn; if (c.kind === 'plano') return (p.tipo === 'pcb' ? 'el CAD ' : 'el esquemático ') + p.name; if (c.kind === 'componente') return p.tierra ? 'un punto de tierra' : p.t; const b = db.get('SELECT * FROM boards WHERE id=?', c.board), pt = pointOf(b, p.pointId); return 'la medición de ' + (pt ? pt.name : p.pointId); };
/* Como la gente escribe el nombre de su consola */
const SIGLAS = [[/PlayStation (\d)/, 'PS$1'], [/PlayStation$/, 'PS1 PSX'], [/\bPS(\d)\b/, 'PlayStation $1'], [/Super Nintendo/, 'SNES'], [/Nintendo 64/, 'N64'], [/Nintendo DS/, 'NDS']], siglas = n => SIGLAS.map(([re, a]) => { const m = re.exec(n || ''); return m ? a.replace('$1', m[1]) : ''; }).filter(Boolean);
function viewBoard(b, u, docs) {
  const m = J(b.body), mine = b.org === u.org, o = Object.assign(m, { id: b.id, public: !!b.public, confidential: !!b.confidential, mine, unit: (proyectoDe(b.id) || {}).id, hasFile: !!b.file, created: b.created, inReview: pendingBoard(b.id) });
  const D0 = Math.min(desde(b, u), 9e15); delete o.publicada; o.fallas = b.public ? db.get('SELECT count(DISTINCT fk) AS n FROM averias WHERE board=? AND fuera=0 AND revisa=0', b.id).n : 0; o.talk = db.get("SELECT count(*) AS n FROM comments WHERE board=? AND text<>'' AND created>=?", b.id, D0).n + actividad(b.id, D0, ''); const fw = db.get('SELECT seen FROM follows WHERE user=? AND board=?', u.id, b.id); if (fw) fw.seen = Math.max(fw.seen, D0); o.following = !!fw; o.unread = fw ? db.get('SELECT count(*) AS n FROM comments WHERE board=? AND created>? AND by_user<>? AND tema IS NULL', b.id, fw.seen, u.id).n + db.get('SELECT count(*) AS n FROM temas WHERE board=? AND created>? AND by_user<>?', b.id, fw.seen, u.id).n + actividad(b.id, fw.seen, u.id) : 0;
  o.alias = [...siglas(m.name), ...(m.pns || []).map(p => p.pn), ...db.all("SELECT json_extract(body,'$.payload.pn') AS pn FROM contribs WHERE board=? AND kind='version' AND status<>'devuelto'", b.id).map(r => r.pn)].join(' ') || undefined;
  if (o.bases && o.bases.length) { o.map = FB.mapa(o.map, o.bases); o.bases = o.bases.map(x => ({ de: x.de, a: x.a })); }
  o.planos = PL.list(u, b.id); o.rights = M.rights(o); o.docs = frentePrimero(docs || db.all('SELECT * FROM docs WHERE board=?', b.id)).filter(d => mine || d.public || (d.zona && (d.by_user === u.id || reviewer(u)))).map(d => ({ id: d.id, name: d.name, type: d.type, public: !!d.public, url: '/api/docs/' + d.id, chip: d.chip || undefined, zona: d.zona ? J(d.zona) : undefined, credit: d.credit ? J(d.credit) : undefined }));
  delete o.fijos; if (!mine && !reviewer(u)) { delete o.evidence; } return o;
}
const caseRow = id => db.get('SELECT c.*,b.public,b.confidential,b.org AS board_org FROM cases c JOIN boards b ON b.id=c.board WHERE c.id=?', String(id)) || missing();
const feedbackOf = id => db.all('SELECT * FROM feedback WHERE case_id=?', id).map(f => ({ caseId: id, version: f.version, worked: !!f.worked }));
const reportsOf = id => db.all('SELECT * FROM reports WHERE case_id=?', id).map(r => Object.assign(J(r.body), { id: r.id, caseId: id, created: r.created, by: r.by_user }));
const quality = c => C.quality({ id: c.id }, feedbackOf(c.id), reportsOf(c.id), now());
const caseVisible = (c, u) => (c.org === u.org && (!c.board || canSee(u, db.get('SELECT * FROM boards WHERE id=?', c.board)))) || (c.status === 'publicado' && c.public && !c.confidential) || (reviewer(u) && c.status === 'revision' && !c.confidential);
/* Todo es gratis. El cobro por caso queda guardado y apagado; COBRO=1 lo enciende */
const GRATIS = process.env.COBRO !== '1';
const caseOpen = (c, u) => GRATIS || c.org === u.org || reviewer(u) || !!db.get('SELECT 1 FROM unlocks WHERE user=? AND case_id=?', u.id, c.id);
function viewCase(c, u, nm) {
  const b = J(c.body), open = caseOpen(c, u), o = Object.assign(b, { id: c.id, boardId: c.board, status: c.status, price: c.price, mine: c.by_user === u.id, ours: c.org === u.org, author: nm.get(c.by_user) || 'Cuenta eliminada', created: c.created, locked: !open, quality: quality(c) });
  o.history = (b.history || []).map(h => ({ n: h.n, date: h.date, note: open ? h.note : '' }));
  if (!open) { o.steps = b.steps.map((s, i) => i < b.free ? s : { locked: true }); delete o.cause; delete o.solution; delete o.verify; }
  return o;
}
function viewContrib(c, u, nm) {
  const p = J(c.body), rev = reviewer(u), mine = c.by_user === u.id, full = mine || rev || c.kind !== 'caso';
  return { id: c.id, boardId: c.board, kind: c.kind, status: c.status, by: c.by_user, byName: nm.get(c.by_user) || 'Cuenta eliminada', mine, created: c.created, payload: !full ? {} : mine || rev || !p.payload.evidence ? p.payload : Object.assign({}, p.payload, { evidence: undefined }), note: mine || rev ? p.note : c.kind === 'plano' || c.kind === 'placa' || c.kind === 'caso' ? '' : p.note, reviewNote: mine || rev ? p.reviewNote || '' : '', voz: c.kind === 'lectura' ? voices(c, u, nm) : c.kind === 'componente' || c.kind === 'version' ? markVoices(c, u, nm) : c.kind === 'foto' && p.payload.base ? FB.voz(c, u) : undefined, vals: c.kind === 'componente' ? valsOf(p.payload.cat, p.payload.t) : undefined };
}
function balance(u) {
  const holds = new Map(), hold = id => { if (!holds.has(id)) holds.set(id, C.quality({ id }, [], reportsOf(id), now()).hold); return holds.get(id); };
  const rows = db.all('SELECT s.id,s.case_id,s.price,s.refunded,s.created,e.cents,c.body FROM earnings e JOIN sales s ON s.id=e.sale JOIN cases c ON c.id=s.case_id WHERE e.user=? ORDER BY s.created DESC', u.id);
  const sales = rows.map(r => ({ id: r.id, caseId: r.case_id, title: J(r.body).title, price: r.price, author: r.cents / 100, platform: 0, date: r.created, refunded: !!r.refunded }));
  const b = M.balance(sales, now(), [...new Set(sales.map(s => s.caseId))].filter(hold)); return { sales, balance: { ready: b.ready, held: b.held, refunded: b.refunded } };
}
const me = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, orgId: u.org, orgName: u.org_name, orgRole: u.org_role, credits: u.credits, temporary: !!u.temporary, plan: planOf(u), limits: limitOf(u) });
/* Lo marcado sobre una foto de cerca que aún no se aprueba solo lo ven su autor, su taller y quien revisa */
function enEspera(u) {
  const l = new Set(reviewer(u) ? [] : db.all('SELECT d.id FROM docs d JOIN boards b ON b.id=d.board WHERE d.zona IS NOT NULL AND d.public=0 AND d.by_user<>? AND b.org<>?', u.id, u.org).map(d => d.id)); if (!l.size) return () => false;
  const m = new Set(db.all("SELECT id,json_extract(body,'$.payload.doc') AS doc FROM contribs WHERE kind='componente'").filter(c => l.has(c.doc)).map(c => c.id));
  return c => m.has(c.id) || (c.kind === 'lectura' && m.has((/^m:([\w-]+)\./.exec(J(c.body).payload.pointId || '') || [])[1]));
}
/* Parte de una foto que se ve mejor en otra tomada más de cerca */
function zona(b, u, z) {
  const doc = str(z.doc, 60), c = at(z.at); if (/^[un]:/.test(doc)) bad('Las fotos de tus proyectos son privadas');
  if (doc) { const d = db.get('SELECT * FROM docs WHERE id=? AND board=?', doc, b.id); if (!d || !(d.public || b.org === u.org || d.by_user === u.id) || !/^image\//.test(d.type)) missing(); } else if (!b.file || J(b.body).kind !== 'foto') bad('Elige una foto');
  if (!c || c.some(v => v < 0 || v > 30000) || ![z.w, z.h].every(v => num(v) !== null && v >= 4 && v <= 30000)) bad('Encierra la zona en la foto'); return { doc, at: c.map(Math.round), w: Math.round(z.w), h: Math.round(z.h), t: str(z.t, 40), ...(Array.isArray(z.n) && z.n.length === 2 && z.n.every(v => Number.isInteger(v) && v > 0 && v <= 30000) ? { n: z.n } : {}) };
}
function state(u) { if (now() - memoT > 6e4) { olvida(); memoT = now(); } armando = true; try { return arma(u); } finally { armando = false; } }
function arma(u) {
  /* La base deja fuera lo ajeno antes de leerlo: con miles de talleres, casi todas las placas son privadas de otros. canSee decide igual que siempre. */
  const CERCA = "(SELECT id FROM boards WHERE org=? OR public=1" + (reviewer(u) ? " UNION SELECT board FROM contribs WHERE kind='placa' AND status='revision'" : '') + ')';
  const nm = names(), boards = db.all(`SELECT * FROM boards WHERE id IN${CERCA} ORDER BY created DESC`, u.org).filter(b => canSee(u, b)), ids = new Set(boards.map(b => b.id));
  const cases = db.all("SELECT c.*,b.public,b.confidential FROM cases c JOIN boards b ON b.id=c.board WHERE c.org=? OR c.status<>'borrador' ORDER BY c.created DESC", u.org).filter(c => caseVisible(c, u)), cid = new Set(cases.map(c => c.id));
  const { sales, balance: bal } = balance(u), dd = Map.groupBy(db.all(`SELECT * FROM docs WHERE board IN${CERCA}`, u.org), d => d.board);
  const tapada = enEspera(u), visible = c => c.by_user === u.id || !tapada(c) && (ids.has(c.board) && (c.status === 'publicado' || c.kind === 'lectura' || c.kind === 'version' || (c.kind === 'componente' && c.status !== 'privado') || (c.kind === 'foto' && c.status === 'revision' && J(c.body).payload.base) || (reviewer(u) && c.status === 'revision')));
  return { gratis: GRATIS, me: me(u), team: db.all('SELECT id,name,org_role AS orgRole FROM users WHERE org=? AND disabled=0', u.org), boards: boards.flatMap(segura(b => viewBoard(b, u, dd.get(b.id) || []))), cases: cases.flatMap(segura(c => viewCase(c, u, nm))),
    contribs: db.all(`SELECT * FROM contribs WHERE by_user=? OR board IN${CERCA} ORDER BY created DESC`, u.id, u.org).filter(visible).flatMap(segura(c => viewContrib(c, u, nm))),
    reports: db.all('SELECT r.*,c.by_user AS author FROM reports r JOIN cases c ON c.id=r.case_id').filter(r => cid.has(r.case_id) && (r.by_user === u.id || r.author === u.id || reviewer(u))).map(r => Object.assign(J(r.body), { id: r.id, caseId: r.case_id, created: r.created, mine: r.by_user === u.id, forMe: r.author === u.id })),
    requests: db.all('SELECT r.*,(SELECT count(*) FROM votes v WHERE v.request=r.id) AS votes,(SELECT count(*) FROM votes v WHERE v.request=r.id AND v.user=?) AS voted FROM requests r ORDER BY created DESC', u.id).map(r => Object.assign(J(r.body), { id: r.id, votes: r.votes, voted: !!r.voted, mine: r.by_user === u.id, created: r.created })),
    feedback: db.all('SELECT * FROM feedback WHERE user=?', u.id).map(f => ({ caseId: f.case_id, worked: !!f.worked, version: f.version })), sales, balance: bal, unlocked: db.all('SELECT case_id FROM unlocks WHERE user=?', u.id).map(x => x.case_id) };
}

/* ---------- placas ---------- */
/* Lo escrito también tiene tope: una sola cuenta no puede hacer pesada la página de todos */
function cupoPlacas(u, body) { if (S(body).length > 200000) bad('La ficha tiene demasiado texto'); if (reviewer(u)) return; const t = db.get('SELECT count(*) AS n,coalesce(sum(length(body)),0) AS s FROM boards WHERE org=? AND public=0', u.org); if (t.n >= 1000 || t.s > 12e6) bad('Tu taller llegó al límite de placas privadas. Borra las que ya no uses.'); }
function cupoAportes(u, dato) {
  if (dato.length > 60000) A.limit('grande:' + u.id, 30, 36e5); if (u.role !== 'usuario') return; const t = db.get('SELECT created FROM users WHERE id=?', u.id), nueva = t && t.created > now() - 3 * 864e5;
  if (db.get('SELECT coalesce(sum(length(body)),0) AS s FROM contribs WHERE by_user=?', u.id).s + dato.length > (nueva ? 1e6 : 6e6)) bad(nueva ? 'Tu cuenta es nueva y ya aportó mucho. Espera unos días para seguir.' : 'Llegaste al límite de aportes. Escríbenos en Comentarios para ampliarlo.');
}
const boards = {
  create(u, b) {
    const body = boardBody(b); if (F.key(body.part).length < 2) bad('Escribe el número de parte');
    A.limit('up:' + u.id, 1000, 36e5); cupoPlacas(u, body);
    const max = limitOf(u).placas; if (max && db.get('SELECT count(*) AS n FROM boards WHERE org=? AND public=0', u.org).n >= max) throw new Fail(403, `El plan gratuito guarda hasta ${max} placas privadas. Publica una, bórrala o cambia de plan.`, { limit: 'placas' });
    const f = b.file ? boardFile(u.org, b.file) : null, id = uid(), n = now();
    body.kind = f ? f.kind : null; body.versions = f ? [{ n: 1, date: n, note: 'Primera versión', file: str(b.file.name, 160) }] : [];
    db.run('INSERT INTO boards VALUES(?,?,?,?,0,?,?,?,?)', id, u.org, u.id, F.key(body.part), b.confidential === true ? 1 : 0, f ? f.file : null, S(body), n);
    const dup = db.get('SELECT id FROM boards WHERE pn=? AND public=1', F.key(body.part)); return Object.assign(viewBoard(row(id, u), u), dup ? { duplicate: dup.id } : {});
  },
  editable(id, u) { const b = own(id, u); if (b.public) bad('Esta ficha es pública: propón una mejora para cambiarla'); if (pendingBoard(b.id)) bad('La ficha está en revisión y no se puede cambiar todavía'); return b; },
  update(u, id, x) {
    const b = this.editable(id, u), body = boardBody(x, J(b.body)); if (F.key(body.part).length < 2) bad('Escribe el número de parte');
    cupoPlacas(u, body); const conf = 'confidential' in x ? x.confidential === true : !!b.confidential;
    if (b.confidential && !conf) { if (u.org_role !== 'dueño' && u.role !== 'admin') no('Solo el dueño del taller puede quitar la marca de confidencial'); log(u, 'quitar-confidencial', b.id); }
    db.run('UPDATE boards SET pn=?,confidential=?,body=? WHERE id=?', F.key(body.part), conf ? 1 : 0, S(body), b.id); return viewBoard(row(b.id, u), u);
  },
  version(u, id, x) {
    const b = this.editable(id, u), body = J(b.body); if (proyectoDe(b.id)) bad('Agrega la foto o el archivo desde tu proyecto'); if (!x.file) bad('Elige un archivo'); A.limit('up:' + u.id, 1000, 36e5); const f = boardFile(u.org, x.file);
    body.kind = f.kind; body.versions = (body.versions || []).concat({ n: (body.versions || []).length + 1, date: now(), note: str(x.note, 300), file: str(x.file.name, 160), prev: b.file });
    db.run('UPDATE boards SET file=?,body=? WHERE id=?', f.file, S(body), b.id); return viewBoard(row(b.id, u), u);
  },
  remove(u, id, conProyecto) {
    const b = this.editable(id, u); if (!conProyecto && proyectoDe(b.id)) bad('Esta tarjeta se borra junto con su proyecto'); if (db.get("SELECT 1 FROM cases WHERE board=? AND status<>'borrador'", b.id)) bad('La placa tiene casos publicados o en revisión');
    const files = [b.file, ...db.all('SELECT file FROM planos WHERE board=?', b.id).map(p => p.file), ...(J(b.body).versions || []).map(v => v.prev), ...db.all('SELECT file FROM docs WHERE board=?', b.id).map(d => d.file), ...db.all('SELECT foto FROM comments WHERE board=? AND foto IS NOT NULL', b.id).map(c => c.foto)];
    db.tx(() => { db.run('DELETE FROM cases WHERE board=?', b.id); db.run('DELETE FROM boards WHERE id=?', b.id); log(u, 'borrar-placa', b.id); }); files.forEach(drop); return { ok: true };
  },
  /* Administración puede volver a la foto anterior */
  fotoAnterior(u, id, x) { const b = row(id, u); if (!reviewer(u) || !b.public) no(); return db.tx(() => { const r = FB.regresar(b, str(x.doc, 60)); if (r.contrib) { const c = db.get('SELECT * FROM contribs WHERE id=?', r.contrib); if (c) db.run("UPDATE contribs SET status='devuelto' WHERE id=?", c.id); } hecho(u, b.id, 'regresó a', 'la foto anterior', r.a); return viewBoard(row(id, u), u); }); },
  file(u, id) {
    const b = row(id, u); if (!b.file) missing(); if (b.confidential) log(u, 'ver-confidencial', b.id);
    if (b.file.endsWith('.json')) return { raw: read(b.file) };
    const buf = read(b.file); return { kind: 'foto', photo: `data:${MAGIC.find(m => m[2](buf))[0]};base64,${buf.toString('base64')}` };
  },
  publish(u, id) {
    const b = this.editable(id, u); if (proyectoDe(b.id)) bad('La tarjeta de tu proyecto es privada. Desde el proyecto eliges qué publicar.'); const others = db.all('SELECT id,body FROM boards WHERE public=1').map(x => ({ id: x.id, part: J(x.body).part, public: true }));
    const dup = F.findDuplicate(others, J(b.body).part, b.id); if (dup) throw new Fail(409, 'Ya existe una ficha pública con este número de parte', { duplicate: dup.id });
    const fail = F.checks({ kind: 'placa' }, model(b), others).filter(c => !c.ok); if (fail.length) bad('Falta: ' + fail.map(c => c.label).join(' · '));
    return addContrib(u, b, 'placa', {}, '', 'revision');
  }
};
function doc(u, b, name, url, images, pub) { const d = decode(url, images), id = uid(); db.run('INSERT INTO docs(id,board,by_user,name,type,file,public,created) VALUES(?,?,?,?,?,?,?,?)', id, b.id, u.id, str(name, 160) || 'archivo' + d.ext, d.type, save(u.org, d.buf, d.ext), pub ? 1 : 0, now()); return id; }
const docs = {
  add(u, id, x) { const b = own(id, u); A.limit('up:' + u.id, 1000, 36e5); doc(u, b, x.name, x.dataUrl, false, false); return viewBoard(row(b.id, u), u); },
  /* mini: versión pequeña para listas; si no existe, se entrega la foto completa */
  get(u, id, mini) {
    const d = db.get('SELECT d.*,b.org,b.confidential FROM docs d JOIN boards b ON b.id=d.board WHERE d.id=?', id); if (!d) missing(); const b = row(d.board, u);
    const pend = db.all("SELECT body FROM contribs WHERE board=? AND kind='foto' AND status='revision'", b.id).some(c => { const p = J(c.body).payload; return p.docId === id && (reviewer(u) || p.base); });
    if (!(b.org === u.org || d.public || d.by_user === u.id || pend)) missing(); if (d.confidential) log(u, 'ver-confidencial', id); if (mini && d.by_user === 'sistema') { try { return { buf: read('sistema/mini/' + d.id + '.jpg'), type: 'image/jpeg', name: d.name, public: !!d.public }; } catch { /* sin miniatura */ } } return { buf: read(d.file), type: d.type, name: d.name, public: !!d.public };
  },
  /* Una foto propia pasa a ser de cerca (y se dice de qué parte es) o vuelve a ser de la tarjeta completa. Lo señalado en ella se queda. */
  zona(u, id, x) {
    const d = db.get('SELECT * FROM docs WHERE id=?', id); if (!d) missing(); const b = own(d.board, u); if (d.public) bad('La foto ya es parte de la ficha pública'); if (!/^image\//.test(d.type) || d.chip) bad('Elige una foto'); if (x.completa === true) { db.run('UPDATE docs SET zona=NULL WHERE id=?', id); return viewBoard(row(b.id, u), u); }
    const z = zona(b, u, x), g = z.doc && db.get('SELECT zona,chip FROM docs WHERE id=?', z.doc); if (z.doc === id || (g && (g.zona || g.chip))) bad('Ubícala sobre una foto de la tarjeta completa'); if (db.all('SELECT zona FROM docs WHERE board=? AND zona IS NOT NULL', b.id).some(k => J(k.zona).doc === id)) bad('Esta foto ya tiene fotos de cerca encima: es de la tarjeta completa');
    db.run('UPDATE docs SET zona=? WHERE id=?', S(z), id); return viewBoard(row(b.id, u), u);
  },
  remove(u, id) { const d = db.get('SELECT * FROM docs WHERE id=?', id); if (!d) missing(); own(d.board, u); if (d.public) bad('La foto ya es parte de la ficha pública'); if (db.all('SELECT zona FROM docs WHERE board=? AND zona IS NOT NULL', d.board).some(k => J(k.zona).doc === id)) bad('Esta foto tiene fotos de cerca encima. Borra primero esas.'); if (proyectoDe(d.board)) db.run("DELETE FROM contribs WHERE board=? AND kind='componente' AND json_extract(body,'$.payload.doc')=?", d.board, id); db.run('DELETE FROM docs WHERE id=?', id); drop(d.file); return { ok: true }; }
};

/* ---------- aportes y revisión ---------- */
function addContrib(u, b, kind, payload, note, status) { const id = uid(), dato = S({ payload, note: str(note, 2000) }); cupoAportes(u, dato); db.run('INSERT INTO contribs VALUES(?,?,?,?,?,?,?)', id, b.id, u.id, kind, status, dato, now()); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names()); }
function apply(c, revisor) {
  const p = J(c.body).payload, b = db.get('SELECT * FROM boards WHERE id=?', c.board), body = J(b.body), put = () => db.run('UPDATE boards SET body=? WHERE id=?', S(body), b.id);
  if (c.kind === 'placa') { if (b.confidential) no('Placa confidencial'); if (db.get('SELECT 1 FROM boards WHERE pn=? AND public=1 AND id<>?', b.pn, b.id)) bad('Ya existe una ficha pública con este número de parte'); body.publicada = now(); db.run('UPDATE boards SET public=1,body=? WHERE id=?', S(body), b.id); }
  if (c.kind === 'punto') { if ((body.points || []).length >= 300) bad('La ficha llegó al límite de puntos'); body.points = (body.points || []).concat(p); put(); }
  if (c.kind === 'foto') { if (p.base && b.public) FB.aplicar(c, revisor); else db.run('UPDATE docs SET public=? WHERE id=?', b.public, p.docId); }
  if (c.kind === 'plano') PL.decide(p.planoId, true);
  if (c.kind === 'mejora' && p.pointId) { const t = (body.points || []).find(x => x.id === p.pointId); if (t) { if (p.name) t.name = p.name; if (p.condition) t.condition = p.condition; put(); } }
  if (c.kind === 'caso' && p.caseId) { const k = caseRow(p.caseId); db.run('UPDATE cases SET body=? WHERE id=?', S(guard(() => C.correct(J(k.body), p.changes, p.note, now()))), k.id); }
}
/* Puntos de la ficha más las líneas medidas de un archivo de datos: así también se pueden confirmar esas mediciones */
function points(b) {
  const own = J(b.body).points || []; if (J(b.body).kind !== 'datos' || !b.file) return own;
  return own.concat(J(read(b.file)).nets.filter(n => n.mode !== 'nota').map(n => ({ id: `n:${n.net}|${n.mode}|${n.cond || ''}`.slice(0, 160), name: n.net, mode: n.mode, condition: n.cond || '', value: n.value, text: n.text })));
}
/* Un punto de la ficha, una red del archivo aunque falte ese tipo de medición, o una terminal con hoja de datos. ref: valor de la fuente. */
const parsed = new Map(), cads = new Map();
/* El archivo de la placa y los CAD que se le agregaron cuentan como uno solo. sin: id de un CAD que no se toma en cuenta. */
const cadOf = (b, sin) => {
  const l = [...(b.file && b.file.endsWith('.json') && J(b.body).kind === 'kicad' ? [b.file] : []), ...PL.pcbs(b.id).filter(p => p.id !== sin).map(p => p.file)]; if (!l.length) return null; const k = b.id + '|' + l.join('|');
  if (!cads.has(k)) { if (cads.size > 40) cads.clear(); const pins = new Map(), nets = new Set(); l.forEach(f => { const d = (leer(f) || {}).data; if (!d) return; d.parts.forEach(p => p.pads.forEach(q => { const i = p.ref + '.' + q.n; if (!pins.has(i)) pins.set(i, d.nets[q.net] || ''); })); d.nets.forEach(n => { if (n && !/^unconnected-/.test(n)) nets.add(n); }); }); cads.set(k, { nets, pins }); } return cads.get(k);
};
function pointOf(b, id, sin) {
  const m = J(b.body), own = (m.points || []).find(p => p.id === id); if (own) return Object.assign({ ref: null }, own, { valor: null });
  const pin = /^c:(.+)\.([\w]{1,8})\|V$/.exec(id); if (pin) { const x = (m.map || []).flatMap(f => f.marks).find(k => k.t === pin[1]), q = x && (x.pins || []).find(k => k.pin === pin[2]); return q ? { id, name: q.name + ' en ' + x.t, mode: 'V', condition: '', valor: q } : null; }
  const k = new RegExp('^m:([\\w-]{1,40})\\.([\\w.]{1,8})\\|(' + TM + ')$').exec(id); if (k) {
    const c = db.get("SELECT * FROM contribs WHERE id=? AND board=? AND kind='componente' AND status NOT IN('privado','devuelto')", k[1], b.id), p = c && J(c.body).payload, q = p && p.pins.find(x => x[0] === k[2]); if (!q) return null;
    const v = k[3] === 'V' ? valsOf(p.cat, p.t).pins[k[2]] : null; return { id, name: (q[3] || 'Terminal ' + q[0]) + ' en ' + p.t, mode: k[3], condition: '', valor: v || null };
  }
  /* Placa de CAD: una red entera es un solo punto eléctrico; un pin suelto se identifica por su referencia */
  const r = new RegExp('^(r|k):(.+)\\|(' + TM + ')$').exec(id), d = r ? cadOf(b, sin) : null; if (r && !d) return null; if (r) { if (r[1] === 'r' ? !d.nets.has(r[2]) : !d.pins.has(r[2])) return null; return { id, name: r[1] === 'r' ? 'Red ' + r[2] : r[2].replace('.', ' pin '), mode: r[3], condition: '', valor: null }; }
  if (m.kind !== 'datos' || !b.file) return null; const n = new RegExp('^n:(.+)\\|(' + TM + ')\\|').exec(id); if (!n) return null;
  if (!parsed.has(b.id)) { if (parsed.size > 40) parsed.clear(); const nets = (leer(b.file) || {}).nets; if (!nets) return null; parsed.set(b.id, { names: new Set(nets.map(x => x.net)), best: T.canon(nets) }); }
  const f = parsed.get(b.id); if (!f.names.has(n[1])) return null; const best = f.best.get(n[1] + '|' + n[2]), use = best && !T.altered(best) ? best : null;
  return { id: T.pid(n[1], n[2], use && use.cond), name: n[1], mode: n[2], condition: (use && use.cond) || '', valor: use ? { value: Number.isFinite(use.value) ? use.value : null, text: use.text || '' } : null };
}
/* Mientras se arma el estado, las lecturas y votos de cada punto se recuerdan hasta que alguien guarde algo (olvida). Al escribir siempre se lee de la base. */
let memo = new Map(), memoT = 0, armando = false; const olvida = () => { memo = new Map(); };
const recuerda = (tipo, f) => (...a) => { if (!armando) return f(...a); const k = tipo + JSON.stringify(a); let r = memo.get(k); if (!r) memo.set(k, r = f(...a)); return r; };
/* Todas las lecturas de un punto en el mismo estado, con las voces de la comunidad */
const readingsAt = recuerda('l', (board, point, state) => db.all("SELECT c.*,u.org AS user_org FROM contribs c JOIN users u ON u.id=c.by_user WHERE c.board=? AND c.kind='lectura' AND json_extract(c.body,'$.payload.pointId')=?", board, point).map(c => { const y = J(c.body), p = y.payload; return { id: c.id, by: c.by_user, org: c.user_org, status: c.status, created: c.created, value: p.value, text: p.text || '', pointId: p.pointId, state: p.state, fixed: !!y.reviewer, body: y }; }).filter(c => c.state === state));
const votesOf = recuerda('v', id => db.all('SELECT v.*,u.org AS user_org FROM verdicts v JOIN users u ON u.id=v.user WHERE v.contrib=? ORDER BY v.created', id).map(v => ({ by: v.user, org: v.user_org, ok: !!v.ok, reason: v.reason, note: v.note })));
const standingOf = (c, all, pt) => T.standing(c, all.filter(o => o.id !== c.id && o.status !== 'devuelto'), votesOf(c.id), c.state === 'buena' && pt ? pt.valor : null, pt ? pt.mode : 'onda');
/* La comunidad decide; lo que ya decidió un revisor no se mueve solo */
function settle(b, point, state) {
  if (!b.public) return; const pt = pointOf(b, point), all = readingsAt(b.id, point, state);
  for (const c of all) { if (c.fixed) continue; const s = standingOf(c, all, pt).status; if (s !== c.status) db.run('UPDATE contribs SET status=? WHERE id=?', s, c.id); }
}
/* Un componente marcado se valida igual: dos voces, una de otro taller */
const markStanding = c => { const v = votesOf(c.id), a = db.get('SELECT org FROM users WHERE id=?', c.by_user); return { v, s: T.standing({ by: c.by_user, org: a && a.org }, [], v, null, 'V') }; };
function settleMark(id) { const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (J(c.body).reviewer || c.status === 'privado') return; const { s } = markStanding(c); if (s.status !== c.status) db.run('UPDATE contribs SET status=? WHERE id=?', s.status, id); }
/* Vuelve a decidir un aporte cuando cambian los votos por fuera (moderación) */
function revota(id) { const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (!c || c.status === 'privado') return; if (c.kind === 'foto') { if (J(c.body).payload.base) FB.settle(id); } else if (c.kind === 'componente' || c.kind === 'version') settleMark(id); else if (c.kind === 'lectura') { const p = J(c.body).payload; settle(db.get('SELECT * FROM boards WHERE id=?', c.board), p.pointId, p.state); } }
function markVoices(c, u, nm) {
  const b = db.get('SELECT public FROM boards WHERE id=?', c.board); if (!b.public || c.status === 'privado') return undefined; const { v, s } = markStanding(c), fixed = !!J(c.body).reviewer, my = v.find(o => o.by === u.id);
  return { si: s.yes, no: s.no, fuente: false, faltan: fixed ? 0 : s.missing, afuera: s.outside, revisor: fixed, mio: my ? my.ok : null, motivos: v.filter(o => !o.ok).map(o => ({ by: nm.get(o.by) || 'Cuenta eliminada', reason: o.reason, note: o.note })) };
}
function voices(c, u, nm) {
  const b = db.get('SELECT * FROM boards WHERE id=?', c.board); if (!b.public) return undefined; const p = J(c.body).payload, all = readingsAt(c.board, p.pointId, p.state), x = all.find(o => o.id === c.id); if (!x) return undefined; const s = standingOf(x, all, pointOf(b, p.pointId)), v = votesOf(c.id), my = v.find(o => o.by === u.id);
  return { si: s.yes, no: s.no, fuente: s.src, faltan: x.fixed ? 0 : s.missing, afuera: s.outside, revisor: x.fixed, mio: my ? my.ok : null, motivos: v.filter(o => !o.ok).map(o => ({ by: nm.get(o.by) || 'Cuenta eliminada', reason: o.reason, note: o.note })) };
}
/* Una lectura nueva de la misma persona reemplaza a la suya que aún no se valida */
function addReading(u, b, p) {
  const pt = pointOf(b, p.pointId); if (!pt) bad('Falta: Punto de la ficha'); p.pointId = pt.id;
  if (b.public) readingsAt(b.id, p.pointId, p.state).filter(c => c.by === u.id && !c.fixed && c.status !== 'publicado').forEach(c => db.run('DELETE FROM contribs WHERE id=?', c.id));
  const c = addContrib(u, b, 'lectura', p, '', b.public ? 'revision' : 'publicado'); settle(b, p.pointId, p.state); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', c.id), u, names());
}
const reading = q => ({ pointId: str(q.pointId, 160), value: num(q.value), text: str(q.text, 200), state: str(q.state, 10), rev: str(q.rev, 40), gnd: at(q.gnd), en: str(q.en, 60) || undefined });
const checkReading = (b, p) => { const pt = pointOf(b, p.pointId), fail = F.checks({ kind: 'lectura', payload: p }, Object.assign(model(b), { confidential: false, points: pt ? [{ id: p.pointId }] : [] }), []).filter(c => !c.ok); if (fail.length) bad('Falta: ' + fail.map(c => c.label).join(' · ')); };
const contribs = {
  /* Compartir varias lecturas de una sola vez */
  batch(u, id, x) {
    const b = row(id, u); if (!b.public) bad('Esta placa es privada: las lecturas se quedan en tu taller'); if (b.confidential) no(); A.limit('ap:' + u.id, 600, 36e5);
    const items = Array.isArray(x.items) ? x.items.slice(0, 200) : []; if (!items.length) bad('No hay lecturas que compartir'); if (!['buena', 'falla'].includes(x.state)) bad('Indica si la placa está buena o con falla');
    return db.tx(() => { const out = items.map(i => { const p = reading(Object.assign({}, i, { state: x.state })); checkReading(b, p); return addReading(u, b, p); }); return { ids: out.map(c => c.id), sent: out.length, confirmed: out.filter(c => c.status === 'publicado').length }; });
  },
  /* Confirmar (ok: true), rechazar con motivo (ok: false) o retirar el voto (ok: null) */
  verdict(u, id, x) {
    return db.tx(() => {
      const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (!c || !(['lectura', 'componente', 'version'].includes(c.kind) || (c.kind === 'foto' && J(c.body).payload.base)) || c.status === 'privado') missing(); const b = row(c.board, u), y = J(c.body), mk = c.kind !== 'lectura', fb = c.kind === 'foto'; if (!b.public) bad('Solo se validan aportes de fichas públicas'); if (c.by_user === u.id) no('No puedes validar tu propio aporte'); if (y.payload.nombro === u.id && x.ok !== null) no('Tú le pusiste su número: falta que lo confirme otra persona'); if (y.reviewer) bad('Un revisor ya decidió este aporte'); A.limit('voto:' + u.id, 600, 36e5);
      if (x.ok === null) db.run('DELETE FROM verdicts WHERE contrib=? AND user=?', id, u.id);
      else { const reason = x.ok === true ? '' : str(x.reason, 20), note = x.ok === true ? '' : str(x.note, 200); if (typeof x.ok !== 'boolean') bad('Confirma o rechaza'); if (!x.ok && !(fb ? FB.REASONS : mk ? T.MARK_REASONS : T.REASONS)[reason]) bad('Elige por qué no coincide'); if (reason === 'otro' && note.length < 5) bad('Explica el motivo'); db.run('INSERT INTO verdicts VALUES(?,?,?,?,?,?) ON CONFLICT(contrib,user) DO UPDATE SET ok=excluded.ok,reason=excluded.reason,note=excluded.note,created=excluded.created', id, u.id, x.ok ? 1 : 0, reason, note, now()); }
      if (x.ok !== null) hecho(u, b.id, x.ok ? (fb ? 'votó a favor de' : 'confirmó') : fb ? 'votó por conservar la actual en vez de' : 'no está de acuerdo con', nombreDe(c), id); else db.run('DELETE FROM eventos WHERE board=? AND user=? AND ref=?', b.id, u.id, id);
      if (fb) FB.settle(id); else if (mk) settleMark(id); else settle(b, y.payload.pointId, y.payload.state); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  },
  /* El autor retira su lectura mientras no esté confirmada */
  remove(u, id) { return db.tx(() => { const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (!c || !['lectura', 'componente', 'version'].includes(c.kind)) missing(); if (c.by_user !== u.id) no(); if (c.kind === 'version') { if (c.status === 'publicado' && db.get('SELECT public FROM boards WHERE id=?', c.board).public) bad('Ya está confirmado por otras personas'); db.run('DELETE FROM contribs WHERE id=?', id); return { ok: true }; } if (c.kind === 'componente') return marks.remove(c); if (c.status === 'publicado' && db.get('SELECT public FROM boards WHERE id=?', c.board).public) bad('Ya está confirmada: agrega otra lectura si quieres corregirla'); const p = J(c.body).payload, b = db.get('SELECT * FROM boards WHERE id=?', c.board); db.run('DELETE FROM contribs WHERE id=?', id); settle(b, p.pointId, p.state); return { ok: true }; }); },
  create(u, x) {
    const b = row(x.boardId, u), kind = String(x.kind), q = x.payload && typeof x.payload === 'object' ? x.payload : {}; if (!['foto', 'punto', 'lectura', 'mejora'].includes(kind)) bad('Tipo de aporte no válido');
    if (!b.public && b.org !== u.org) no(); A.limit('ap:' + u.id, 600, 36e5);
    let p = {};
    if (kind === 'lectura') { p = reading(q); checkReading(b, p); return db.tx(() => addReading(u, b, p)); }
    if (kind === 'punto') p = Object.assign(point(q), { id: uid() });
    if (kind === 'mejora') p = { pointId: str(q.pointId, 40) || undefined, name: str(q.name, 80), condition: str(q.condition, 160) };
    if (kind === 'foto') p = { url: String(q.url || ''), name: str(q.name, 160), declared: q.declared === true, ...(q.base && b.public ? { label: str(q.label, 30), base: FB.validar(b, q.base) } : {}), ...(q.zona ? { zona: zona(b, u, q.zona) } : {}) };
    /* El candado de confidencial aplica a publicar; dentro del taller sí se puede medir */
    const fail = F.checks({ kind, payload: kind === 'punto' ? Object.assign({}, p, { mode: q.mode }) : p, note: x.note }, Object.assign(model(b), { confidential: false }, {}), []).filter(c => !c.ok); if (fail.length) bad('Falta: ' + fail.map(c => c.label).join(' · '));
    return db.tx(() => {
      if (kind === 'foto') { const { url, declared, ...z } = p; p = Object.assign({ docId: doc(u, b, p.name, url, true, false) }, z); if (z.zona) db.run('UPDATE docs SET zona=?,credit=? WHERE id=?', S(z.zona), S({ author: u.name, label: z.zona.t || 'De cerca' }), p.docId); if (z.base) hecho(u, b.id, 'propuso', 'una mejor foto base', p.docId); }
      const c = addContrib(u, b, kind, p, x.note, b.public ? 'revision' : 'publicado'); if (!b.public) apply(db.get('SELECT * FROM contribs WHERE id=?', c.id)); return c;
    });
  },
  review(u, id, x) {
    if (!reviewer(u)) no(); return db.tx(() => {
      const c = db.get('SELECT * FROM contribs WHERE id=?', id); if (!c || c.status === 'privado') missing(); if (c.by_user === u.id) no('Otra persona debe revisar tu aporte');
      const b = J(c.body), r = guard(() => F.review({ status: ['lectura', 'componente', 'version'].includes(c.kind) && !b.reviewer ? 'revision' : c.status }, x.to, x.note, now()));
      if (r.status === 'publicado') apply(c, u.id); else if (c.kind === 'plano') PL.decide(b.payload.planoId, false, str(r.reviewNote, 1000)); Object.assign(b, { reviewNote: str(r.reviewNote, 1000), reviewed: r.reviewed, reviewer: u.id });
      db.run('UPDATE contribs SET status=?,body=? WHERE id=?', r.status, S(b), id); if (['foto', 'componente', 'lectura', 'version', 'plano'].includes(c.kind)) hecho(u, c.board, r.status === 'publicado' ? (c.kind === 'foto' && b.payload.base ? 'cambió la foto base con' : 'aprobó') : 'devolvió', nombreDe(c), c.id); log(u, 'revisar-' + r.status, id); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  }
};

/* ---------- componentes marcados sobre una foto ---------- */
/* doc: id de la foto de la ficha, '' si la foto es el archivo de la placa, o u:<equipo> para una foto privada del diario */
const tam = v => num(v) !== null && v > 0 && v <= 6, near = v => num(v) !== null && Math.abs(v) <= 6, pinOf = p => Array.isArray(p) && /^[\w.]{1,8}$/.test(String(p[0])) && near(p[1]) && near(p[2]) ? [String(p[0]), p[1], p[2], str(p[3], 40), ...(tam(p[4]) && tam(p[5]) ? [p[4], p[5]] : [])] : bad('Una de las terminales no es válida');
const readingsOn = id => db.all("SELECT by_user FROM contribs WHERE kind='lectura' AND board=(SELECT board FROM contribs WHERE id=?) AND json_extract(body,'$.payload.pointId') LIKE ?", id, 'm:' + id + '.%').map(x => x.by_user);
const TIPOS = { capacitor: 'Capacitor', resistencia: 'Resistencia', bobina: 'Bobina', diodo: 'Diodo', transistor: 'Transistor', chip: 'Chip', conector: 'Conector', punto: 'Punto', otro: 'Componente' };
const encimado = (b, p) => db.all("SELECT * FROM contribs WHERE board=? AND kind='componente' AND status<>'devuelto' AND json_extract(body,'$.payload.doc')=?", b.id, p.doc).find(c => { const q = J(c.body).payload; return !q.tierra === !p.tierra && (q.red || '') === (p.red || '') && Math.abs(q.at[0] - p.at[0]) < Math.min(q.w, p.w) / 2 && Math.abs(q.at[1] - p.at[1]) < Math.min(q.h, p.h) / 2; });
/* Pieza sin número a la vista: «Chip 3» hasta que alguien lo complete */
const sinNombre = (b, tipo) => TIPOS[tipo] + ' ' + (1 + db.all("SELECT json_extract(body,'$.payload.t') AS t FROM contribs WHERE board=? AND kind='componente' AND json_extract(body,'$.payload.tipo')=?", b.id, tipo).reduce((a, r) => Math.max(a, Number((/(\d+)$/.exec(r.t) || [])[1] || 0)), 0));
const cuerpo = v => Array.isArray(v) && v.length === 4 && v.every(n => num(n) !== null && Math.abs(n) <= 1) && v[2] > v[0] && v[3] > v[1];
const REF = /^[A-Za-z][\w.+-]{0,28}$/;
function markBody(u, b, x) {
  const gnd = x.tierra === true, doc = str(x.doc, 60), pos = at(x.at), t = gnd ? 'Tierra' : str(x.red || x.t, 80).slice(0, x.red ? 80 : 60), cat = Number.isInteger(x.cat) ? x.cat : null; if (t.length < 2) bad('Escribe el número o un nombre para reconocerlo');
  if (doc.startsWith('u:')) { const e = db.get('SELECT * FROM units WHERE id=?', doc.slice(2)); if (!e || e.by_user !== u.id || e.board !== b.id || !J(e.body).photo) missing(); }
  else if (doc.startsWith('n:')) { if (!db.get('SELECT 1 FROM nota_zona z JOIN notas n ON n.id=z.nota JOIN units e ON e.id=n.unit WHERE n.id=? AND e.board=? AND e.by_user=?', doc.slice(2), b.id, u.id)) missing(); }
  else if (doc) { const d = db.get('SELECT * FROM docs WHERE id=? AND board=?', doc, b.id); if (!d || !(d.public || b.org === u.org || (d.zona && (d.by_user === u.id || reviewer(u)))) || !/^image\//.test(d.type)) missing(); }
  else if (!b.file || J(b.body).kind !== 'foto') bad('Elige una foto');
  if (!pos || pos.some(v => v < 0 || v > 30000) || ![x.w, x.h].every(v => num(v) !== null && v >= 4 && v <= 30000)) bad('Marca el componente en la foto');
  /* Punto exacto de una medición: la red tiene que existir en la ficha */
  const red = str(x.red, 80); if (red) { if (!pointOf(b, `n:${red}|diodo|`)) bad('Esa medición no existe en esta placa'); return { doc, t: red, red, what: '', maker: '', pack: '', at: pos.map(Math.round), w: Math.round(x.w), h: Math.round(x.h), rot: 0, cat: null, pins: [] }; }
  if (cat !== null) X.get(cat); const pins = (Array.isArray(x.pins) ? x.pins : []); if (pins.length > 400) bad('Son demasiadas terminales');
  if (gnd) return { doc, t, tierra: true, what: str(x.what, 80), maker: '', pack: '', at: pos.map(Math.round), w: Math.round(x.w), h: Math.round(x.h), rot: 0, cat: null, pins: [] };
  return { doc, t, what: str(x.what, 80), maker: str(x.maker, 40), pack: str(x.pack, 40), at: pos.map(Math.round), w: Math.round(x.w), h: Math.round(x.h), rot: [0, 1, 2, 3].includes(x.rot) ? x.rot : 0, ...(E.angulo(x.ang) ? { ang: E.angulo(x.ang) } : {}), cat, pins: pins.map(pinOf), ...(cuerpo(x.cuerpo) ? { cuerpo: x.cuerpo } : {}), ...(Object.hasOwn(TIPOS, x.tipo) ? { tipo: x.tipo } : {}), ...(x.solo === true ? { solo: true } : {}), ...(REF.test(x.ref || '') ? { ref: x.ref } : {}) };
}
const markRow = (u, id) => { const c = db.get("SELECT * FROM contribs WHERE id=? AND kind='componente'", id); if (!c || (c.status === 'privado' && c.by_user !== u.id)) missing(); return { c, b: row(c.board, u), y: J(c.body) }; };
/* Los hilos nombran a la pieza: si cambia su nombre provisional, la siguen */
const renombra = (b, antes, t) => { if (antes !== t && !db.all("SELECT 1 FROM contribs WHERE board=? AND kind='componente' AND json_extract(body,'$.payload.t')=?", b.id, antes).length) db.run('UPDATE temas SET comp=? WHERE board=? AND comp=?', t, b.id, antes); };
/* De qué placas aprende el reconocimiento: las públicas, y las de un proyecto cuyo dueño lo dejó activado. Solo qué decía la pieza y cuál era. */
const ensena = b => !b.confidential && (!!b.public || !!db.get("SELECT 1 FROM tarjetas t JOIN units n ON n.id=t.unit WHERE t.board=? AND json_extract(n.body,'$.aporta')=1", b.id));
const ensenado = (u, x, id, p) => { if (x.lee) require('./reconocer.cjs').aprende(u, x.lee, id); if (!p.solo && !p.sheet && ['chip', 'transistor', 'diodo'].includes(p.tipo || 'chip') && !require('./identidad.cjs').conocida(p.t)) require('./muestras.cjs').falta(p.t); };
const marks = {
  create(u, id, x) {
    const b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('ap:' + u.id, 600, 36e5); if (x.solo === true && !str(x.t, 60)) x = Object.assign({}, x, { tipo: Object.hasOwn(TIPOS, x.tipo) ? x.tipo : 'otro' }, { t: sinNombre(b, Object.hasOwn(TIPOS, x.tipo) ? x.tipo : 'otro') }); const p = markBody(u, b, x), mine = /^[un]:/.test(p.doc);
    return db.tx(() => {
      const dup = encimado(b, p);
      if (dup) throw new Fail(409, `Ahí ya está marcado ${J(dup.body).payload.t}. Tócalo en la foto para confirmarlo o decir que no es.`); const c = addContrib(u, b, 'componente', p, '', mine ? 'privado' : b.public ? 'revision' : 'publicado'); if (b.public && !mine) { join(u, b.id); } if (!mine && ensena(b) && !p.tierra && !p.red) ensenado(u, x, c.id, p); return c;
    });
  },
  /* Ponerle su número de parte a una pieza que nadie había identificado: lo hace quien lo sepa. Como cambia lo que dice la marca, se vuelve a validar. */
  nombre(u, id, x) {
    return db.tx(() => {
      const { c, b, y } = markRow(u, id), P = y.payload, t = str(x.t, 60), antes = P.t; if (!b.public && b.org !== u.org) no(); if (P.tierra || P.red) bad('Ese punto no es una pieza'); if (c.status === 'devuelto') bad('Esta marca fue rechazada');
      if (PN.key(t).length < 4) bad('Escribe el número de parte que trae impreso'); if (!P.solo && P.t === t) return viewContrib(c, u, names());
      if (!P.solo && !reviewer(u) && (P.nombro !== u.id || votesOf(id).length)) bad('Esta pieza ya tiene número de parte: ' + P.t + '. Si no es correcto, vota «No es».');
      A.limit('ap:' + u.id, 600, 36e5); P.t = t; delete P.solo; P.nombro = u.id; if (str(x.maker, 40)) P.maker = str(x.maker, 40); if (Number.isInteger(x.cat)) { X.get(x.cat); P.cat = x.cat; } delete y.reviewer;
      db.run('DELETE FROM verdicts WHERE contrib=?', id); db.run('UPDATE contribs SET body=?,status=? WHERE id=?', S(y), c.status === 'privado' ? 'privado' : b.public ? 'revision' : 'publicado', id); renombra(b, antes, t); log(u, 'poner-numero', id); if (c.status !== 'privado') hecho(u, b.id, 'dijo que ' + antes + ' es', t, id);
      return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  },
  /* Se corrige mientras nadie más haya trabajado sobre la marca */
  update(u, id, x) {
    const { c, b, y } = markRow(u, id); if (x.parcial === true && !y.payload.tierra && !y.payload.red && (c.by_user !== u.id || y.reviewer || votesOf(id).length || readingsOn(id).some(o => o !== u.id))) return marks.completa(u, id, x); if (c.by_user !== u.id) no('Solo quien lo marcó puede corregirlo'); if (y.reviewer || votesOf(id).length || readingsOn(id).some(o => o !== u.id)) bad('Otras personas ya trabajaron sobre esta marca: ya no se puede cambiar');
    const antes = y.payload.t; y.payload = markBody(u, b, Object.assign({ ref: y.payload.ref }, x, { doc: y.payload.doc })); db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); renombra(b, antes, y.payload.t); if (c.status !== 'privado' && ensena(b)) ensenado(u, x, id, y.payload); if (c.status !== 'privado') hecho(u, b.id, 'corrigió', y.payload.t, id); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
  },
  /* La misma ventana sirve para la pieza de otra persona: solo cambia lo distinto, y cada cambio respeta sus permisos. Todo o nada. */
  completa(u, id, x) {
    return db.tx(() => {
      const ya = () => markRow(u, id).y.payload, { c, b, y } = markRow(u, id), P = y.payload, fijo = k => Array.isArray(k) && !/^P\d+$/.test(String(k[0])), pos = at(x.at), l = Array.isArray(x.pins) ? x.pins.slice(0, 400) : [], t = str(x.t, 60), ref = str(x.ref, 30); if (!b.public && b.org !== u.org) no(); if (c.status === 'devuelto') bad('Esta marca fue rechazada');
      if (Object.hasOwn(TIPOS, x.tipo) && x.tipo !== (P.tipo || 'chip')) marks.tipo(u, id, { tipo: x.tipo });
      if (pos && (Math.abs(pos[0] - P.at[0]) > 1 || Math.abs(pos[1] - P.at[1]) > 1 || Math.abs(x.w - P.w) > 1 || Math.abs(x.h - P.h) > 1 || Math.abs((x.ang || 0) - (P.ang || 0)) > .05)) marks.caja(u, id, { at: x.at, w: x.w, h: x.h, ang: x.ang || 0 });
      const nuevos = l.filter(fijo).map(pinOf); if (nuevos.length && (S(nuevos) !== S(P.pins.filter(fijo)) || (Number.isInteger(x.rot) && x.rot !== P.rot))) marks.pins(u, id, { pins: nuevos, rot: x.rot, pack: x.pack, cuerpo: x.cuerpo });
      if (x.solo !== true && t && t !== P.t) marks.nombre(u, id, { t, maker: x.maker, cat: x.cat }); if (ref && ref !== P.ref) marks.ref(u, id, { ref });
      const sueltos = new Set(ya().pins.map(k => k[0])); l.filter(k => !fijo(k)).map(pinOf).forEach(k => { if (!sueltos.has(k[0])) marks.point(u, id, { x: k[1], y: k[2], name: k[3] || 'Punto' }); });
      const z = markRow(u, id), Q = z.y.payload, puede = c.by_user === u.id || reviewer(u); let n = 0; for (const [k, m] of [['what', 80], ['maker', 40]]) { const s = str(x[k], m); if (s && s !== Q[k] && (!Q[k] || puede)) { Q[k] = s; n++; } } if (n) db.run('UPDATE contribs SET body=? WHERE id=?', S(z.y), id);
      return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  },
  /* Medir sobre la foto: guarda la pieza si nadie la había señalado, el punto donde se puso la punta y el valor. Todo o nada. */
  measure(u, id, x) {
    const b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('ap:' + u.id, 600, 36e5); const mode = String(x.mode), tip = at(x.at); if (!DI.INFO[mode]) bad('Elige qué estás midiendo'); if (!tip) bad('Toca en la foto dónde pusiste la punta');
    if (x.cad) {
      const ref = str(x.cad.ref, 30), pin = str(x.cad.pin, 20), d = cadOf(b), key = ref + '.' + pin; if (!d) bad('Esta placa no tiene archivo de diseño'); if (!d.pins.has(key)) bad('Ese pin no existe en esta placa'); const net = d.pins.get(key), free = !net || /^unconnected-/.test(net);
      const own = (J(b.body).points || []).find(p => p.mode === mode && p.ref && (p.ref === ref && String(p.pin || '') === pin || (!free && d.pins.get(p.ref + '.' + p.pin) === net))), dato = free ? null : pointOf(b, `n:${net}|${mode}|`), r = reading(Object.assign({}, x, { pointId: own ? own.id : dato ? dato.id : (free ? 'k:' + key : 'r:' + net) + '|' + mode, en: ref + ' pin ' + pin }));
      return db.tx(() => { checkReading(b, r); const l = addReading(u, b, r); if (b.public) join(u, b.id); return { nueva: false, pin, punto: free ? 'pin ' + pin : 'pin ' + pin + ' · ' + net, t: ref, lectura: l.id, status: l.status, pointId: r.pointId, cad: true }; });
    }
    return db.tx(() => {
      let c = null, nueva = false;
      if (x.comp) { const r = markRow(u, x.comp); if (r.b.id !== b.id) missing(); if (r.c.status === 'devuelto') bad('Esta marca fue rechazada'); c = r.c; }
      else {
        const box = x.box && typeof x.box === 'object' ? x.box : {}, tipo = Object.hasOwn(TIPOS, x.tipo) ? x.tipo : 'otro', said = str(x.t, 60), solo = said.length < 2;
        const p = markBody(u, b, { doc: x.doc, t: solo ? sinNombre(b, tipo) : said, what: str(x.what, 80) || (solo ? '' : tipo === 'otro' || tipo === 'punto' ? '' : TIPOS[tipo]), maker: x.maker, pack: x.pack, rot: x.rot, ang: box.ang, at: box.at, w: box.w, h: box.h, pins: Array.isArray(x.pins) ? x.pins : [], tipo, solo, cuerpo: x.cuerpo }); if (/^[un]:/.test(p.doc)) bad('Las fotos de tus proyectos son privadas');
        c = encimado(b, p); if (!c) { c = db.get('SELECT * FROM contribs WHERE id=?', addContrib(u, b, 'componente', p, '', b.public ? 'revision' : 'publicado').id); nueva = true; }
      }
      const y = J(c.body), P = y.payload; if (P.tierra || P.red || /^[un]:/.test(P.doc)) bad('Aquí no se puede agregar una medición'); let pin = str(x.pin, 8), q = pin ? P.pins.find(k => k[0] === pin) : null; const entre = x.entre !== false && DI.entre(mode, DI.tipoDe(P)); if (entre && P.pins.length) q = P.pins[0]; /* de lado a lado hay un solo valor: siempre va en el mismo punto */
      if (!q) {
        const [px, py] = E.quitar(P, tip); if (!pin) q = P.pins.map(k => [Math.hypot((k[1] - px) * P.w, (k[2] - py) * P.h), k]).filter(z => z[0] < .12 * Math.min(P.w, P.h)).sort((a, c) => a[0] - c[0]).map(z => z[1])[0];
        if (!q) { if (P.pins.length >= 400) bad('Este componente llegó al límite de puntos'); const n = 1 + Math.max(0, ...P.pins.map(k => Number((/^P(\d+)$/.exec(k[0]) || [])[1] || 0))); q = pinOf([pin || 'P' + n, px, py, str(x.punto, 40) || (['capacitor', 'resistencia', 'bobina', 'diodo'].includes(P.tipo) ? 'Lado ' + n : 'Punto ' + n)]); P.pins.push(q); db.run('UPDATE contribs SET body=? WHERE id=?', S(y), c.id); }
      }
      const net = q[3] && pointOf(b, `n:${q[3]}|${mode}|`), r = reading(Object.assign({}, x, { pointId: net ? net.id : `m:${c.id}.${q[0]}|${mode}` })); if (nueva) r.nueva = true; checkReading(b, r); const l = addReading(u, b, r); if (b.public) join(u, b.id);
      return { comp: c.id, nueva, entre: entre || (DI.DOS.includes(DI.tipoDe(P)) ? false : undefined), pin: q[0], punto: entre ? '' : q[3], t: P.t, lectura: l.id, status: l.status, pointId: r.pointId };
    });
  },
  /* Referencia de la pieza en el CAD o el esquemático (U7, C12). La pone quien la sepa; cambiarla, solo el autor o un revisor. */
  /* Qué clase de pieza es. Si todavía no tiene número de parte, la corrige quien la reconozca y su nombre provisional cambia con ella. */
  tipo(u, id, x) {
    return db.tx(() => {
      const { c, b, y } = markRow(u, id), P = y.payload, t = String(x.tipo); if (!b.public && b.org !== u.org) no(); if (P.tierra || P.red) bad('Ese punto no es una pieza'); if (t === 'punto' || !Object.hasOwn(TIPOS, t)) bad('Elige qué pieza es');
      if (!P.solo && !reviewer(u)) { if (c.by_user !== u.id) no('Solo quien la señaló o un revisor puede cambiar qué pieza es'); if (y.reviewer || votesOf(id).length) bad('Otras personas ya confirmaron esta pieza: pide a un revisor que la cambie'); }
      A.limit('ap:' + u.id, 600, 36e5); if (P.tipo !== t) { const antes = P.t; if (P.solo && Object.values(TIPOS).some(n => new RegExp('^' + n + ' \\d+$').test(P.t))) P.t = sinNombre(b, t); if (Object.values(TIPOS).includes(P.what)) P.what = ''; P.tipo = t; db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); renombra(b, antes, P.t); log(u, 'tipo-de-pieza', id); if (c.status !== 'privado') hecho(u, b.id, 'dijo que ' + antes + ' es', antes === P.t ? TIPOS[t].toLowerCase() : P.t, id); }
      return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  },
  ref(u, id, x) { const { c, b, y } = markRow(u, id), ref = str(x.ref, 30); if (!b.public && b.org !== u.org) no(); if (y.payload.tierra || y.payload.red) bad('Ese punto no es una pieza'); if (ref && !REF.test(ref)) bad('Escribe la referencia, por ejemplo U7'); if (y.payload.ref && y.payload.ref !== ref && c.by_user !== u.id && !reviewer(u)) no('Esa pieza ya tiene referencia: ' + y.payload.ref); if (!y.payload.ref && !ref) return { ok: true }; A.limit('ap:' + u.id, 600, 36e5); if (ref) y.payload.ref = ref; else delete y.payload.ref; db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); if (c.status !== 'privado' && ref) hecho(u, b.id, 'dijo que ' + y.payload.t + ' es', ref, id); return { ok: true }; },
  /* Terminal ya colocada más cercana a un toque, si la hay */
  near(u, id, tip) { const { y } = markRow(u, id), P = y.payload, [a, d] = E.quitar(P, tip), q = P.pins.find(k => Math.hypot((k[1] - a) * P.w, (k[2] - d) * P.h) < .12 * Math.min(P.w, P.h)); return { t: P.t, pin: q ? q[0] : null, punto: q ? q[3] : '' }; },
  /* Colocar los pines del encapsulado en una marca que aún no los tiene, aunque sea de otra persona */
  pins(u, id, x) {
    return db.tx(() => { const { c, b, y } = markRow(u, id); if (!b.public && b.org !== u.org) no(); if (c.status === 'devuelto') bad('Esta marca fue rechazada'); A.limit('ap:' + u.id, 600, 36e5); const P = y.payload, fijo = k => !/^P\d+$/.test(k[0]), has = P.pins.filter(fijo), l = (Array.isArray(x.pins) ? x.pins : []).slice(0, 400).map(pinOf).filter(fijo); if (!l.length) bad('Elige el encapsulado');
      if (has.length > 2 && c.by_user !== u.id && !reviewer(u) && !E.sinIdentificar(P.pack)) bad('Este componente ya tiene sus pines colocados'); const used = new Set(readingsOn(id).length ? db.all("SELECT json_extract(body,'$.payload.pointId') AS p FROM contribs WHERE kind='lectura' AND json_extract(body,'$.payload.pointId') LIKE ?", 'm:' + id + '.%').map(r => r.p.slice(id.length + 3).split('|')[0]) : []);
      const rot = [0, 1, 2, 3].includes(x.rot) ? x.rot : P.rot, move = k => { const [a, d] = E.quitar({ at: P.at, w: P.w, h: P.h, rot, ang: P.ang }, E.poner(P, k)); return [k[0], a, d, k[3], ...(k.length > 4 ? ((rot + P.rot) % 2 ? [k[5], k[4]] : [k[4], k[5]]) : [])]; }, keep = P.pins.filter(k => !fijo(k) || (used.has(k[0]) && !l.some(z => z[0] === k[0]))).map(move);
      P.pins = [...l, ...keep].slice(0, 400); P.rot = rot; P.pack = str(x.pack, 40) || P.pack; if (cuerpo(x.cuerpo)) P.cuerpo = x.cuerpo; else delete P.cuerpo; db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); log(u, 'colocar-pines', id); if (c.status !== 'privado') hecho(u, b.id, 'colocó los pines de', P.t, id); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names()); });
  },
  /* Corregir el recuadro de una pieza. Los puntos sueltos no se mueven de su lugar en la foto. */
  caja(u, id, x) {
    return db.tx(() => {
      const { c, b, y } = markRow(u, id), P = y.payload, rev = reviewer(u); if (P.tierra || P.red) bad('Esto es un punto, no una pieza'); if (c.by_user !== u.id && !rev) no('Solo quien la señaló o un revisor puede mover el recuadro'); if (!rev && (y.reviewer || votesOf(id).length || readingsOn(id).some(o => o !== u.id))) bad('Otras personas ya trabajaron sobre esta pieza: pide a un revisor que mueva el recuadro');
      const pos = at(x.at); if (!pos || pos.some(v => v < 0 || v > 30000) || ![x.w, x.h].every(v => num(v) !== null && v >= 4 && v <= 30000)) bad('Encierra la pieza en la foto'); A.limit('ap:' + u.id, 600, 36e5);
      const N = { at: pos.map(Math.round), w: Math.round(x.w), h: Math.round(x.h), rot: P.rot || 0, ang: 'ang' in x ? E.angulo(x.ang) : P.ang || 0 }; P.pins = P.pins.map(k => { if (!/^P\d+$/.test(k[0])) return k; const q = E.quitar(N, E.poner(P, k)); if (!q.every(near)) bad('El recuadro quedó muy lejos de sus puntos de medición'); return [k[0], q[0], q[1], ...k.slice(3)]; }); Object.assign(P, { at: N.at, w: N.w, h: N.h }); if (N.ang) P.ang = N.ang; else delete P.ang;
      db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); log(u, 'mover-recuadro', id); if (c.status !== 'privado') hecho(u, b.id, 'ajustó el recuadro de', P.t, id); return viewContrib(db.get('SELECT * FROM contribs WHERE id=?', id), u, names());
    });
  },
  /* Cualquiera puede agregar un punto de medición a un componente ya marcado */
  point(u, id, x) {
    return db.tx(() => { const { c, b, y } = markRow(u, id); if (!b.public && b.org !== u.org) no(); if (c.status === 'devuelto') bad('Esta marca fue rechazada'); A.limit('ap:' + u.id, 600, 36e5); const l = y.payload.pins, name = str(x.name, 40); if (name.length < 2) bad('Ponle nombre al punto'); if (l.length >= 400) bad('Este componente llegó al límite de puntos');
      const n = 1 + Math.max(0, ...l.map(p => Number((/^P(\d+)$/.exec(p[0]) || [])[1] || 0))), p = pinOf(['P' + n, x.x, x.y, name]); l.push(p); db.run('UPDATE contribs SET body=? WHERE id=?', S(y), id); log(u, 'agregar-punto', id); if (c.status !== 'privado') hecho(u, b.id, 'agregó un punto en', y.payload.t, id); return { pin: p[0] }; });
  },
  remove(c) { if (c.status === 'publicado' && db.get('SELECT public FROM boards WHERE id=?', c.board).public) bad('Ya está confirmado por otras personas'); if (readingsOn(c.id).some(o => o !== c.by_user)) bad('Otras personas ya midieron sobre este componente'); db.run("DELETE FROM contribs WHERE kind='lectura' AND board=? AND json_extract(body,'$.payload.pointId') LIKE ?", c.board, 'm:' + c.id + '.%'); db.run('DELETE FROM contribs WHERE id=?', c.id); return { ok: true }; }
};

/* ---------- casos ---------- */
const mineCase = (u, id) => { const c = caseRow(id); if (!caseVisible(c, u)) missing(); if (c.by_user !== u.id) no('Solo el autor puede cambiar este caso'); return c; };
const showCase = (u, id) => viewCase(caseRow(id), u, names());
const cases = {
  create(u, x) { const b = row(x.boardId, u), id = uid(); if (!b.public && b.org !== u.org) no(); A.limit('caso:' + u.id, 30, 36e5); if (db.get("SELECT count(*) AS n FROM cases WHERE by_user=? AND status='borrador'", u.id).n >= 100) bad('Tienes 100 casos en borrador. Envía o borra alguno.'); db.run('INSERT INTO cases VALUES(?,?,?,?,?,?,?,?)', id, b.id, u.org, u.id, 'borrador', cost(x.price), S(Object.assign(caseBody(x), { version: 1, history: [] })), now()); return showCase(u, id); },
  update(u, id, x) { const c = mineCase(u, id); A.limit('ap:' + u.id, 600, 36e5); if (c.status !== 'borrador') bad('Solo se puede editar un borrador'); const o = J(c.body); db.run('UPDATE cases SET body=?,price=? WHERE id=?', S(Object.assign(caseBody(Object.assign({}, o, x)), { version: o.version, history: o.history, reviewNote: o.reviewNote })), 'price' in x ? cost(x.price) : c.price, c.id); return showCase(u, id); },
  remove(u, id) { const c = mineCase(u, id); if (c.status !== 'borrador') bad('Solo se puede borrar un borrador'); db.run('DELETE FROM cases WHERE id=?', c.id); return { ok: true }; },
  submit(u, id) {
    const c = mineCase(u, id), b = db.get('SELECT * FROM boards WHERE id=?', c.board); if (c.status !== 'borrador') bad('Este caso ya se envió'); if (b.confidential) bad('La placa es confidencial: este caso se queda en tu taller');
    if (!b.public) bad('Publica primero la ficha de la placa'); const f = M.caseIssues(Object.assign(J(c.body), { price: c.price }), model(b)); if (f.length) bad(f.join(' · ')); db.run("UPDATE cases SET status='revision' WHERE id=?", c.id); return showCase(u, id);
  },
  review(u, id, x) {
    if (!reviewer(u)) no(); const c = caseRow(id); if (c.by_user === u.id) no('Otra persona debe revisar tu caso'); if (c.status !== 'revision') bad('Este caso no está en revisión');
    const r = guard(() => F.review({ status: 'revision' }, x.to, x.note, now())), b = J(c.body); b.reviewNote = str(r.reviewNote, 1000); db.run('UPDATE cases SET status=?,body=? WHERE id=?', r.status === 'publicado' ? 'publicado' : 'borrador', S(b), c.id); log(u, 'revisar-caso-' + r.status, c.id); return { ok: true };
  },
  unlock(u, id) {
    return db.tx(() => {
      const c = caseRow(id); if (!caseVisible(c, u)) missing(); if (caseOpen(c, u)) bad('Ya tienes acceso a este caso'); const q = quality(c); if (q.paused) bad('Este caso está en pausa mientras se resuelve un reporte grave');
      if (!db.run('UPDATE users SET credits=credits-? WHERE id=? AND credits>=?', c.price, u.id, c.price).changes) bad('No tienes créditos suficientes');
      const con = db.all("SELECT * FROM contribs WHERE board=? AND status='publicado'", c.board).map(k => ({ kind: k.kind, status: k.status, by: k.by_user, created: k.created, payload: J(k.body).payload }));
      const sp = F.splitSale(c.price, q.share, c.by_user, con), s = uid(); db.run('INSERT INTO sales VALUES(?,?,?,?,?,0,?)', s, c.id, u.id, c.price, Math.round(sp.platform * 100), now());
      for (const [k, v] of Object.entries(sp.people)) db.run('INSERT INTO earnings VALUES(?,?,?)', s, k, Math.round(v * 100)); db.run('INSERT INTO unlocks VALUES(?,?,?)', u.id, c.id, s); return showCase(u, id);
    });
  },
  refund(u, id) {
    return db.tx(() => {
      const s = db.get('SELECT s.* FROM unlocks k JOIN sales s ON s.id=k.sale WHERE k.user=? AND k.case_id=?', u.id, String(id)); if (!s) bad('No has comprado este caso'); if (now() - s.created > 7 * 864e5) bad('El plazo de reembolso es de 7 días');
      if (db.get('SELECT count(*) AS n FROM sales WHERE buyer=? AND refunded=1 AND created>?', u.id, now() - 30 * 864e5).n >= 3) bad('Llegaste al límite de reembolsos del mes. Reporta el problema para que lo revisen.');
      db.run('UPDATE sales SET refunded=1 WHERE id=?', s.id); db.run('DELETE FROM unlocks WHERE user=? AND case_id=?', u.id, s.case_id); db.run('DELETE FROM feedback WHERE user=? AND case_id=?', u.id, s.case_id); db.run('UPDATE users SET credits=credits+? WHERE id=?', s.price, u.id); return { ok: true };
    });
  },
  feedback(u, id, x) { const c = caseRow(id); if (GRATIS) { if (!caseVisible(c, u)) missing(); if (c.org === u.org) no('No se opina del caso propio'); } else if (!db.get('SELECT 1 FROM unlocks WHERE user=? AND case_id=?', u.id, c.id)) no('Solo opinan quienes desbloquearon el caso'); db.run('INSERT OR REPLACE INTO feedback VALUES(?,?,?,?,?)', u.id, c.id, J(c.body).version || 1, x.worked === true ? 1 : 0, now()); return { ok: true }; },
  correct(u, id, x) {
    const c = mineCase(u, id); if (c.status !== 'publicado') bad('Este caso no está publicado'); const old = J(c.body), n = caseBody(Object.assign({}, old, x.changes)), changes = {};
    for (const k of Object.keys(n)) if (k !== 'free' && S(n[k]) !== S(old[k])) changes[k] = n[k]; guard(() => C.correct(old, changes, x.note, now()));
    const f = M.caseIssues(Object.assign({}, old, changes, { price: c.price }), model(db.get('SELECT * FROM boards WHERE id=?', c.board))); if (f.length) bad(f.join(' · ')); return addContrib(u, { id: c.board }, 'caso', { caseId: c.id, changes, note: str(x.note, 500) }, x.note, 'revision');
  }
};
const reports = {
  create(u, x) {
    const c = caseRow(x.caseId); if (!caseVisible(c, u)) missing(); if (c.by_user === u.id) bad('Es tu caso: puedes corregirlo directamente'); A.limit('rep:' + u.id, 20, 36e5);
    const r = { type: str(x.type, 20), text: str(x.text, 2000), step: Number.isInteger(x.step) ? x.step : null, version: J(c.body).version || 1, status: 'abierto', opened: now(), log: [], rewarded: false }, f = C.reportIssues(r); if (f.length) bad(f.join(' · ')); const id = uid(); db.run('INSERT INTO reports VALUES(?,?,?,?,?)', id, c.id, u.id, S(r), now()); return Object.assign(r, { id, caseId: c.id, mine: true });
  },
  move(u, id, x) {
    return db.tx(() => {
      const r = db.get('SELECT r.*,c.by_user AS author FROM reports r JOIN cases c ON c.id=r.case_id WHERE r.id=?', id); if (!r) missing(); const isRev = reviewer(u) && r.author !== u.id && r.by_user !== u.id;
      if (!((x.role === 'usuario' && r.by_user === u.id) || (x.role === 'autor' && r.author === u.id) || (x.role === 'revisor' && isRev))) no(); const n = guard(() => C.move(Object.assign(J(r.body), { created: r.created }), x.to, x.role, str(x.note, 1000), now()));
      if (n.status === 'confirmado' && !n.rewarded && !reportsOf(r.case_id).some(o => o.by === r.by_user && o.rewarded)) { n.rewarded = true; db.run('UPDATE users SET credits=credits+? WHERE id=?', C.REWARD, r.by_user); } db.run('UPDATE reports SET body=? WHERE id=?', S(n), id); return Object.assign(n, { id, caseId: r.case_id });
    });
  }
};
/* Conversación de cada placa: general, por punto de medición o en respuesta a otro comentario */
const follow = (u, b) => db.run('INSERT INTO follows VALUES(?,?,?) ON CONFLICT(user,board) DO UPDATE SET seen=excluded.seen', u.id, b, now());
/* Quien marca algo queda atento al chat de esa placa, sin dar por leído lo que no ha visto */
const join = (u, b) => db.run('INSERT OR IGNORE INTO follows VALUES(?,?,?)', u.id, b, now());
const Foro = () => require('./foro.cjs');
/* Una reacción por persona en cada mensaje, medición o componente señalado */
const REAC = ['👍', '✅', '🙏', '🔥', '😮', '🤔'];
const reacciones = (u, board, nm) => { const o = {}; db.all('SELECT * FROM reacciones WHERE board=? ORDER BY created', board).forEach(r => { const l = o[r.target] = o[r.target] || []; let x = l.find(k => k.e === r.e); if (!x) l.push(x = { e: r.e, n: 0, yo: false, quien: [] }); x.n++; if (r.user === u.id) x.yo = true; if (x.quien.length < 12) x.quien.push(r.user === u.id ? 'Tú' : nm.get(r.user) || 'Cuenta eliminada'); }); return o; };
/* Tarjeta del chat (medición, componente o PN) a la que se puede responder o reaccionar */
const tarjeta = (u, id) => { const c = db.get("SELECT * FROM contribs WHERE id=? AND kind IN('lectura','componente','version') AND status<>'privado'", id); return c && !enEspera(u)(c) ? c : null; };
const comments = {
  list(u, id) {
    const b = row(id, u), D0 = desde(b, u), ya = x => x.created >= D0, nm = names(), f = db.get('SELECT seen FROM follows WHERE user=? AND board=?', u.id, b.id); if (f) follow(u, b.id);
    const tapada = enEspera(u); return { following: !!f, seen: f ? f.seen : null, reac: reacciones(u, b.id, nm), marks: db.all("SELECT * FROM contribs WHERE board=? AND kind IN('componente','version') AND status<>'privado' ORDER BY created DESC LIMIT 200", b.id).reverse().filter(c => !tapada(c)).map(c => viewContrib(c, u, nm)), lecturas: db.all("SELECT * FROM contribs WHERE board=? AND kind='lectura' ORDER BY created DESC LIMIT 200", b.id).reverse().filter(c => !tapada(c)).map(c => viewContrib(c, u, nm)), eventos: PN.log(b.id, nm).map(e => Object.assign(e, { mine: e.by === u.id })).concat(bitacora(b.id, nm, u)).filter(ya), temas: Foro().ofBoard(b, u, nm), comments: db.all('SELECT * FROM comments WHERE board=? AND tema IS NULL ORDER BY created DESC LIMIT 500', b.id).reverse().filter(ya).map(c => this.view(c, u, nm, b)) };
  },
  view: (c, u, nm, b) => ({ id: c.id, point: c.point, parent: c.parent || c.cita || null, text: c.text, editado: !!c.editado, canEdit: !!c.text && !c.lectura && c.by_user === u.id, foto: c.text && c.foto ? '/api/comments/' + c.id + '/foto' : undefined, lectura: c.text && c.lectura ? (x => x && x.status !== 'privado' ? viewContrib(x, u, nm) : undefined)(db.get('SELECT * FROM contribs WHERE id=?', c.lectura)) : undefined, created: c.created, by: c.text ? c.by_user : undefined, byName: c.text ? nm.get(c.by_user) || 'Cuenta eliminada' : '', deleted: !c.text, mine: c.by_user === u.id, canDelete: !!c.text && (c.by_user === u.id || (reviewer(u) && !!b.public)) }),
  add(u, id, x) {
    const b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('com:' + u.id, 240, 36e5); const text = str(x.text, 2000) || (x.foto ? 'Foto' : ''); if (!text) bad('Escribe un comentario'); const tema = x.tema ? str(x.tema, 40) : null; if (tema && !db.get('SELECT 1 FROM temas WHERE id=? AND board=? AND created>=?', tema, b.id, Math.min(desde(b, u), 9e15))) missing();
    const pt = x.point ? str(x.point, 40) : null; if (pt && !(J(b.body).points || []).some(p => p.id === pt)) bad('Ese punto no existe en la ficha');
    const pa = x.parent ? db.get('SELECT * FROM comments WHERE id=? AND board=? AND tema IS ?', str(x.parent, 40), b.id, tema) : null, ct = x.parent && !pa && !tema ? tarjeta(u, str(x.parent, 40)) : null; if (x.parent && !(pa && pa.text) && !(ct && ct.board === b.id)) missing();
    const f = Foro().foto(u.org, x.foto); db.run('INSERT INTO comments(id,board,point,parent,by_user,text,created,tema,foto,cita) VALUES(?,?,?,?,?,?,?,?,?,?)', uid(), b.id, pa ? pa.point : pt, pa ? pa.id : null, u.id, text, now(), tema, f, ct ? ct.id : null); if (tema) { Foro().touch(u, tema); return Foro().get(u, tema); } follow(u, b.id); return this.list(u, id);
  },
  edit(u, id, x) {
    const c = db.get('SELECT * FROM comments WHERE id=?', id); if (!c || !c.text) missing(); row(c.board, u); if (c.by_user !== u.id) no(); if (c.lectura) bad('Una medición no se edita como texto'); A.limit('com:' + u.id, 240, 36e5);
    const text = str(x.text, 2000) || (c.foto ? 'Foto' : ''); if (!text) bad('Escribe un comentario'); if (text !== c.text) db.run('UPDATE comments SET text=?,editado=? WHERE id=?', text, now(), id); return c.tema ? Foro().get(u, c.tema) : this.list(u, c.board);
  },
  react(u, id, x) {
    const c = db.get("SELECT * FROM comments WHERE id=? AND text<>''", id) || tarjeta(u, id); if (!c) missing(); const b = row(c.board, u); if (c.text !== undefined && c.created < desde(b, u)) missing(); if (!b.public && b.org !== u.org) no(); if (!REAC.includes(x.e)) bad('Esa reacción no existe'); A.limit('rea:' + u.id, 600, 36e5);
    const y = db.get('SELECT e FROM reacciones WHERE target=? AND user=?', id, u.id); if (y && y.e === x.e) db.run('DELETE FROM reacciones WHERE target=? AND user=?', id, u.id); else db.run('INSERT INTO reacciones VALUES(?,?,?,?,?) ON CONFLICT(target,user) DO UPDATE SET e=excluded.e,created=excluded.created', id, b.id, u.id, x.e, now()); return { ok: true, reac: reacciones(u, b.id, names())[id] || [] };
  },
  remove(u, id) { const c = db.get('SELECT * FROM comments WHERE id=?', id); if (!c) missing(); const b = row(c.board, u); if (c.by_user !== u.id && !(reviewer(u) && b.public)) no();
    /* Si ya le respondieron, se borra el texto y queda el hueco: las respuestas de otras personas no se pierden */
    if (db.get('SELECT 1 FROM comments WHERE parent=?', id)) db.run("UPDATE comments SET text='' WHERE id=?", id); else db.run('DELETE FROM comments WHERE id=?', id); if (c.foto) { drop(c.foto); db.run('UPDATE comments SET foto=NULL WHERE id=?', id); } db.run('DELETE FROM reacciones WHERE target=?', id); log(u, 'borrar-comentario', id); return { ok: true }; },
  follow(u, id, x) { const b = row(id, u); if (x.on === true) follow(u, b.id); else db.run('DELETE FROM follows WHERE user=? AND board=?', u.id, b.id); return { ok: true }; }
};
/* Fichas de pines de los componentes que aparecen en una placa */
const partes = {
  list(u, id) { const b = row(id, u), t = new Set((J(b.body).map || []).flatMap(f => f.marks.map(m => m.t))); db.all("SELECT json_extract(body,'$.payload.t') AS t FROM contribs WHERE board=? AND kind='componente' AND status<>'devuelto' AND (status<>'privado' OR by_user=?)", b.id, u.id).forEach(r => t.add(r.t)); db.all('SELECT chip FROM docs WHERE board=? AND public=1 AND chip IS NOT NULL', b.id).forEach(r => t.add(r.chip)); return { partes: Object.fromEntries([...t].map(n => [PN.key(n), PN.view(PN.key(n), u) || PN.view(PN.deFoto(n), u)]).filter(x => x[1])) }; },
  save(u, id, x) { const b = row(id, u); if (!b.public && b.org !== u.org) no(); return PN.save(u, x, b.confidential ? null : b.id, !!b.public && !b.confidential); },
  /* Se vota lo publicado, lo propio o lo que está en una placa que puedes ver */
  vote(u, k, x) { const r = db.get('SELECT abierta,by_user FROM pn WHERE key=?', k); if (r && !r.abierta && r.by_user !== u.id && !reviewer(u) && !db.all('SELECT DISTINCT board FROM pn_log WHERE pn=?', k).some(l => { const b = db.get('SELECT * FROM boards WHERE id=?', l.board); return b && canSee(u, b); })) missing(); return PN.vote(u, k, x); }
};
/* Versiones de una placa: el número impreso. Lo propone cualquiera y lo confirman dos personas. */
const versiones = {
  add(u, id, x) {
    const b = row(id, u); if (!b.public && b.org !== u.org) no(); A.limit('ap:' + u.id, 600, 36e5); const pn = str(x.pn, 40).toUpperCase(), note = str(x.nota, 120); if (F.key(pn).length < 4 || !/\d/.test(pn)) bad('Escribe el número tal como está impreso en la placa, por ejemplo 820-3486-A');
    if ((J(b.body).pns || []).some(p => F.key(p.pn) === F.key(pn)) || db.all("SELECT body FROM contribs WHERE board=? AND kind='version' AND status<>'devuelto'", b.id).some(c => F.key(J(c.body).payload.pn) === F.key(pn))) throw new Fail(409, 'Ese número ya está en la ficha');
    return db.tx(() => { const c = addContrib(u, b, 'version', { pn, nota: note }, '', b.public ? 'revision' : 'publicado'); if (b.public) join(u, b.id); return c; });
  }
};
const requests = {
  create(u, x) { A.limit('req:' + u.id, 20, 36e5); const r = { part: str(x.part, 80), vehicle: str(x.vehicle, 120), need: str(x.need, 1000), reward: Math.max(0, Math.min(1000, Math.round(num(x.reward) || 0))) }; if (r.part.length < 2 || r.need.length < 15) bad('Escribe el número de parte y qué necesitas'); const id = uid(); db.run('INSERT INTO requests VALUES(?,?,?,?)', id, u.id, S(r), now()); return Object.assign(r, { id, votes: 0 }); },
  vote(u, id) { if (!db.get('SELECT 1 FROM requests WHERE id=?', id)) missing(); db.run('INSERT OR IGNORE INTO votes VALUES(?,?)', id, u.id); return { ok: true }; }
};
const admin = {
  users(u) { if (u.role !== 'admin') no(); const n = now(), cuenta = q => new Map(db.all(q).map(r => [r.k, r.n])), ses = new Map(db.all('SELECT user AS k,count(*) AS n FROM sessions WHERE expires>? GROUP BY user', n).map(r => [r.k, r.n])), ult = cuenta('SELECT user AS k,max(dia) AS n FROM uso GROUP BY user'), ap = cuenta("SELECT by_user AS k,count(*) AS n FROM contribs WHERE status<>'privado' GROUP BY by_user"), men = cuenta("SELECT by_user AS k,count(*) AS n FROM comments WHERE text<>'' GROUP BY by_user"), goo = new Set(db.all('SELECT user FROM google').map(r => r.user)), MO = require('./moderacion.cjs'), est = MO.estados();
    return { registro: require('./ajustes.cjs').abierto() ? 'abierto' : 'invitacion', contacto: require('./legal.cjs').contacto(), google: require('./google.cjs').estado(null).listo, correo: require('./claves.cjs').listo, pendientes: MO.pendientes(), motivos: MO.MOTIVOS, users: db.all('SELECT u.id,u.name,u.email,u.role,u.org_role AS orgRole,u.credits,u.disabled,u.temporary,u.created,o.name AS orgName,o.id AS orgId FROM users u JOIN orgs o ON o.id=u.org WHERE u.id<>\'sistema\' AND u.email NOT LIKE \'%@cuenta.eliminada\' ORDER BY u.created DESC').map(x => Object.assign(x, { disabled: !!x.disabled, temporary: !!x.temporary, google: goo.has(x.id), sesiones: ses.get(x.id) || 0, sancion: est.get(x.id) || null, ultimo: ult.get(x.id) || null, aportes: ap.get(x.id) || 0, mensajes: men.get(x.id) || 0 })) }; },
  /* Enlace de un solo uso para que la persona escriba su contraseña: nadie más la conoce */
  clave(u, id) { if (u.role !== 'admin') no(); A.limit('cen:' + u.id, 60, 36e5); const r = require('./claves.cjs').enlace(id); log(u, 'enlace-clave', id); return r; },
  salir(u, id) { if (u.role !== 'admin') no(); if (id === u.id) bad('Para salir tú, usa «Cerrar sesión»'); if (!db.get('SELECT 1 FROM users WHERE id=?', id)) missing(); const n = db.run('DELETE FROM sessions WHERE user=?', id).changes; log(u, 'cerrar-sesiones', id); return { cerradas: Number(n) }; },
  registro(u, x) { if (u.role !== 'admin') no(); if (!['abierto', 'invitacion'].includes(x.modo)) bad('Elige quién puede crear una cuenta'); require('./ajustes.cjs').pon('registro', x.modo); log(u, 'registro', x.modo); return { registro: x.modo }; },
  patch(u, id, x) {
    if (u.role !== 'admin') no(); if (id === u.id && ('role' in x || 'disabled' in x)) bad('No puedes quitarte tu propio acceso'); if (id === 'sistema' || !db.get('SELECT 1 FROM users WHERE id=?', id)) missing(); if ('name' in x) db.run('UPDATE users SET name=? WHERE id=?', A.word(x.name, 'Nombre'), id);
    if ('role' in x) { if (!['usuario', 'revisor', 'admin'].includes(x.role)) bad('Rol no válido'); db.run('UPDATE users SET role=? WHERE id=?', x.role, id); } if ('disabled' in x) { db.run('UPDATE users SET disabled=? WHERE id=?', x.disabled === true ? 1 : 0, id); if (x.disabled === true) { db.run('DELETE FROM sessions WHERE user=?', id); db.run('DELETE FROM claves WHERE user=?', id); } }
    if ('plan' in x) { if (!PLANS[x.plan]) bad('Plan no válido'); db.run('UPDATE orgs SET plan=? WHERE id=(SELECT org FROM users WHERE id=?)', x.plan, id); }
    if ('addCredits' in x) { const n = num(x.addCredits); if (!Number.isInteger(n) || n < 1 || n > 1000) bad('Agrega entre 1 y 1000 créditos'); db.run('UPDATE users SET credits=credits+? WHERE id=?', n, id); } log(u, 'cambiar-cuenta', id); return { ok: true };
  },
  invite(u, x) { if (u.role !== 'admin') no(); const role = ['usuario', 'revisor', 'admin'].includes(x.role) ? x.role : 'usuario'; if (x.orgId && !db.get('SELECT 1 FROM orgs WHERE id=?', String(x.orgId))) missing(); const r = x.orgId ? A.invite(u.id, { org: String(x.orgId), role }) : A.invite(u.id, { orgName: A.word(x.orgName, 'Taller'), role, orgRole: 'dueño' }); log(u, 'invitar', role); return r; },
  orgInvite(u) { if (u.org_role !== 'dueño') no('Solo el dueño del taller puede invitar'); A.limit('inv:' + u.id, 30, 36e5); return A.invite(u.id, { org: u.org }); }
};
function exportar(u) { if (u.org_role !== 'dueño') no('Solo el dueño del taller puede exportar'); A.limit('exp:' + u.id, 6, 36e5); log(u, 'exportar', u.org); const nm = names(); let queda = 60e6; const cabeEn = f => { try { const n = fs.statSync(path.join(db.DIR, 'archivos', f)).size * 1.4; if (n > queda) return false; queda -= n; return true; } catch { return false; } }; return { formato: 'placalab-1', fecha: now(), taller: u.org_name, boards: db.all('SELECT * FROM boards WHERE org=?', u.org).filter(b => canSee(u, b)).map(b => Object.assign(viewBoard(b, u), { archivo: b.file && cabeEn(b.file) ? (b.file.endsWith('.json') ? J(read(b.file)) : boards.file(u, b.id)) : null })), cases: db.all('SELECT * FROM cases WHERE org=?', u.org).map(c => viewCase(c, u, nm)), contribs: db.all('SELECT c.* FROM contribs c JOIN boards b ON b.id=c.board WHERE b.org=?', u.org).filter(c => canSee(u, db.get('SELECT * FROM boards WHERE id=?', c.board))).map(c => viewContrib(c, u, nm)) }; }
module.exports = { olvida, prelee, reacciones, versiones, partes, comments, state, boards, docs, contribs, marks, cases, reports, requests, admin, exportar, util: { zona, revota, proyectoDe, doc, hecho, reviewer, names, follow, log, canSee, desde, str, num, row, save, decode, read, drop, pointOf, aporte: (u, b, kind, p) => addContrib(u, b, kind, p, '', 'revision'), AREAS, at, limitOf, points } };
