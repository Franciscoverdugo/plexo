/* Proyectos: el área privada de cada técnico. Nada de aquí aparece en la parte pública si no lo elige. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), D = require('../js/diario.js'), F = require('../js/ficha.js'), T = require('../js/taller.js'), E = require('../js/encapsulado.js');
const { str, num, row, save, decode, read, drop, AREAS, at, limitOf } = P.util, { Fail, uid } = A, J = JSON.parse, S = JSON.stringify;
const bad = m => { throw new Fail(400, m); }, missing = () => { throw new Fail(404, 'No se encontró'); }, no = m => { throw new Fail(403, m || 'No tienes permiso para hacer esto'); };
const MAX = 3000;
/* Cómo está cada pieza en un proyecto: sirve o está dañada. Es de esa placa en particular, nunca del número de parte. */
db.raw.exec('CREATE TABLE IF NOT EXISTS piezas(unit TEXT NOT NULL, clave TEXT NOT NULL, estado TEXT NOT NULL, defecto TEXT NOT NULL, nombre TEXT NOT NULL, by_user TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(unit,clave)) STRICT');
/* Lo que se mandó sin internet puede llegar dos veces: cada envío trae su número y solo cuenta el primero */
db.raw.exec('CREATE TABLE IF NOT EXISTS enviados(id TEXT PRIMARY KEY, user TEXT NOT NULL, created INTEGER NOT NULL) STRICT'); db.run('DELETE FROM enviados WHERE created<?', Date.now() - 90 * 864e5);
const unaVez = (u, b, fn) => { const k = b && typeof b.envio === 'string' && /^[0-9a-f]{16,40}$/.test(b.envio) ? b.envio : ''; if (!k) return fn(); return db.tx(() => { if (db.get('SELECT 1 FROM enviados WHERE id=?', u.id + ':' + k)) return { ya: true }; const r = fn(); db.run('INSERT INTO enviados VALUES(?,?,?)', u.id + ':' + k, u.id, Date.now()); return r; }); };
/* La hora en que se midió, si el envío esperó por falta de internet */
const cuandoFue = b => { const h = Number(b && b.hace); return Date.now() - (h > 0 && h < 60 * 864e5 ? Math.round(h) : 0); };
const piezaDe = id => { const c = db.get("SELECT body FROM contribs WHERE id=? AND kind='componente'", id); return c ? J(c.body).payload : null; }, suya = (unit, comp) => { const c = db.get("SELECT board FROM contribs WHERE id=? AND kind='componente'", comp); return !!c && [unit.board, tarjetaDe(unit.id)].filter(Boolean).includes(c.board); };
/* Cuántos valores distintos hay: repetir la misma medición no suma */
const cuantas = l => D.porPieza(l, r => D.infoPieza(r, piezaDe)).reduce((n, p) => n + p.lineas.length, 0);
const piezasDe = id => Object.fromEntries(db.all('SELECT * FROM piezas WHERE unit=? ORDER BY created', id).map(p => [p.clave, Object.assign({ estado: p.estado, defecto: /^era:/.test(p.defecto) ? '' : p.defecto, nombre: p.nombre, created: p.created }, /^era:/.test(p.defecto) ? { era: p.defecto.slice(4) || 'si' } : null)]));
function anotaPieza(u, unit, x) {
  const id = str(x.comp, 40), clave = id ? 'm:' + id : str(x.clave, 120), comp = (/^m:([\w-]+)$/.exec(clave) || [])[1]; let nombre = ''; if (comp) { if (!suya(unit, comp)) missing(); nombre = piezaDe(comp).t; } else { const r = clave && readings(unit.id).find(k => D.clavePieza(k) === clave); if (r) nombre = r.ref || r.name; else { const n = str(x.nombre, 60); if (n && clave === D.claveDe({ t: n })) nombre = n; } } if (!nombre) bad('Falta decir qué pieza es');
  let defecto = ''; const estado = x.estado === 'mala' || x.estado === 'bien' ? x.estado : x.estado === '' ? '' : bad('Elige si la pieza sirve o está dañada'), old = db.get('SELECT * FROM piezas WHERE unit=? AND clave=?', unit.id, clave);
  /* La que estuvo dañada y ya sirve conserva qué tenía: es lo que se reparó y sale en el reporte */
  if (estado === 'mala') defecto = Object.hasOwn(D.DEFECTOS, String(x.defecto)) ? x.defecto : ''; else if (estado === 'bien' && old) defecto = old.estado === 'mala' ? 'era:' + old.defecto : old.defecto;
  if (!estado) { if (old) db.run('DELETE FROM piezas WHERE unit=? AND clave=?', unit.id, clave); } else if (!old || old.estado !== estado || old.defecto !== defecto) {
    db.run('INSERT INTO piezas VALUES(?,?,?,?,?,?,?) ON CONFLICT(unit,clave) DO UPDATE SET estado=excluded.estado,defecto=excluded.defecto,nombre=excluded.nombre,by_user=excluded.by_user,created=excluded.created', unit.id, clave, estado, defecto, nombre, u.id, Date.now());
    if (estado === 'mala' || (old && old.estado === 'mala')) apunta(u, unit.id, nombre + (estado === 'mala' ? ': dañada' + (defecto ? ' (' + D.DEFECTOS[defecto].toLowerCase() + ')' : '') : ': ya sirve'));
  }
}

const deCasa = (u, f) => { if (f.org !== u.org) return false; const t = P.util.proyectoDe(f.id); return !t || t.by_user === u.id || !!t.shared; };
const visible = (x, u) => x.by_user === u.id || (x.org === u.org && !!x.shared);
const get = (id, u) => { const x = db.get('SELECT * FROM units WHERE id=?', String(id)); if (!x || !visible(x, u)) missing(); return x; };
const own = (id, u) => { const x = get(id, u); if (x.by_user !== u.id) no('Solo quien abrió este equipo puede cambiarlo'); return x; };
const reading = r => Object.assign(J(r.body), { id: r.id, created: r.created });
/* Un colega con el proyecto compartido lo puede continuar; sus datos, borrarlo y publicarlo son de quien lo abrió */
const DE_TODOS = ['state', 'avance', 'sig', 'cierre', 'asignado', 'serie', 'llego'], delTaller = (id, org) => db.get('SELECT id,name FROM users WHERE id=? AND org=? AND disabled=0', String(id), org);
const AVANCE = { nuevo: 'Por revisar', curso: 'En reparación', espera: 'Esperando pieza', cliente: 'Esperando al cliente', entrega: 'Listo para entregar', listo: 'Terminado' }, tarjetaDe = id => (db.get('SELECT board FROM tarjetas WHERE unit=?', id) || {}).board || null, portada = b => b ? (require('./frente.cjs')(db.all("SELECT id,credit FROM docs WHERE board=? AND type LIKE 'image/%' AND chip IS NULL AND zona IS NULL ORDER BY created,rowid", b))[0] || {}).id : null;
const readings = id => db.all('SELECT * FROM readings WHERE unit=? ORDER BY created,rowid', id).map(reading);
const name = id => (db.get('SELECT name FROM users WHERE id=?', id) || {}).name || 'Cuenta eliminada';
function view(x, u, full) {
  const b = J(x.body), { photo, carpeta, asignado, ...o } = b, tec = asignado && x.shared ? delTaller(asignado, x.org) : null, t = tarjetaDe(x.id), p = portada(t), n = p ? null : db.get("SELECT id FROM notas WHERE unit=? AND kind='foto' AND id NOT IN (SELECT nota FROM nota_zona) ORDER BY created,rowid LIMIT 1", x.id); Object.assign(o, { avance: AVANCE[o.avance] ? o.avance : 'curso', sig: o.sig || '', carpeta: x.by_user === u.id ? carpeta || null : null, tarjeta: t, cover: p ? '/api/docs/' + p : n ? '/api/notas/' + n.id + '/file' : null, id: x.id, boardId: x.board, shared: !!x.shared, mine: x.by_user === u.id, byName: name(x.by_user), asignado: tec ? tec.id : null, asignadoName: tec ? tec.name : '', hasPhoto: !!photo, created: x.created, updated: x.updated });
  o.notas = full ? notas.de(u, x.id) : db.get("SELECT count(*) AS n FROM notas WHERE unit=? AND kind<>'estado'", x.id).n;
  if (o.mine) { const FO = require('./foro.cjs'); o.respuestas = FO.nuevasDe(u, x.id); if (full) o.hilos = FO.deProyecto(u, x.id); }
  { const z = zoomsDe(x.id); if (z.length) o.zooms = z; }
  o.piezas = piezasDe(x.id); if (o.cierre) o.cierre = Object.assign({}, o.cierre, { por: name(o.cierre.por) }); { const l = readings(x.id), nm = new Map(), de = new Map(full ? db.all('SELECT id,by_user FROM readings WHERE unit=?', x.id).map(r => [r.id, r.by_user]) : []); if (full) o.readings = l.map(r => { const by = de.get(r.id); if (by === u.id) return Object.assign(r, { mia: true }); if (!nm.has(by)) nm.set(by, name(by)); return Object.assign(r, { byName: nm.get(by) }); }); o.count = cuantas(l); } return o;
}
function clean(b, old = {}) {
  const g = (k, n) => k in b ? str(b[k], n) : old[k] || '';
  return Object.assign({}, old, { label: g('label', 80), part: g('part', 80), name: g('name', 100), maker: g('maker', 80), symptom: g('symptom', 1500), notes: g('notes', 5000), area: AREAS.includes(b.area) ? b.area : old.area || 'Otra', state: D.STATES[b.state] ? b.state : old.state || 'duda', sig: g('sig', 200), serie: g('serie', 60), llego: g('llego', 500), cliente: g('cliente', 80), tel: g('tel', 30), ...(('archivado' in b ? b.archivado === true : old.archivado) ? { archivado: old.archivado || Date.now() } : { archivado: undefined }), ...(('aporta' in b ? b.aporta === true : old.aporta === true) ? { aporta: true } : { aporta: undefined }), entrega: b.entrega === undefined ? old.entrega || '' : /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(b.entrega) ? b.entrega : b.entrega ? bad('Elige una fecha válida') : '', avance: AVANCE[b.avance] ? b.avance : old.avance || 'curso' }, 'pend' in b || old.pend ? { pend: 'pend' in b ? b.pend === true : !('label' in b || 'symptom' in b) } : null);
}
/* Cómo terminó la reparación: qué falló, qué se cambió y si quedó probada. Es lo que se busca cuando llega otra igual. */
function cierreDe(u, c, old) {
  if (c === null) return undefined; if (!c || typeof c !== 'object') bad('Falta decir cómo quedó'); const o = { falla: str(c.falla, 300), cambio: str(c.cambio, 500), probada: typeof c.probada === 'boolean' ? c.probada : null, cliente: str(c.cliente, 300) }; if (!o.falla && !o.cambio) bad('Escribe qué falló o qué cambiaste');
  return old && ['falla', 'cambio', 'probada', 'cliente'].every(k => old[k] === o[k]) ? old : Object.assign(o, { por: u.id, fecha: old ? old.fecha : Date.now() });
}
const boardOf = (b, u) => { if (!b.boardId) return null; const x = row(b.boardId, u), m = J(x.body); return { id: x.id, part: m.part, name: m.name, maker: m.maker, area: m.area }; };
const img = (u, url, old) => { const d = decode(url, true), f = save(u.org, d.buf, d.ext); drop(old); return f; };
const touch = id => db.run('UPDATE units SET updated=? WHERE id=?', Date.now(), id);

/* ---------- carpetas: un solo nivel, de cada quien ---------- */
const miCarpeta = (id, u) => db.get('SELECT * FROM carpetas WHERE id=? AND by_user=?', String(id), u.id) || missing(), nombre = b => str(b.name, 60) || bad('Escribe el nombre de la carpeta');
const carpetas = {
  list: u => db.all('SELECT id,name,created FROM carpetas WHERE by_user=? ORDER BY name COLLATE NOCASE', u.id),
  create(u, b) { A.limit('carp:' + u.id, 200, 36e5); const n = nombre(b); if (db.get('SELECT count(*) AS n FROM carpetas WHERE by_user=?', u.id).n >= 200) bad('Llegaste a 200 carpetas'); if (db.get('SELECT 1 FROM carpetas WHERE by_user=? AND name=? COLLATE NOCASE', u.id, n)) bad('Ya tienes una carpeta con ese nombre'); const id = uid(); db.run('INSERT INTO carpetas VALUES(?,?,?,?)', id, u.id, n, Date.now()); return { id, name: n }; },
  update(u, id, b) { const c = miCarpeta(id, u), n = nombre(b); if (db.get('SELECT 1 FROM carpetas WHERE by_user=? AND name=? COLLATE NOCASE AND id<>?', u.id, n, c.id)) bad('Ya tienes una carpeta con ese nombre'); db.run('UPDATE carpetas SET name=? WHERE id=?', n, c.id); return { id: c.id, name: n }; },
  /* Los proyectos no se borran: quedan sin carpeta */
  remove(u, id) { const c = miCarpeta(id, u); db.tx(() => { db.run("UPDATE units SET body=json_remove(body,'$.carpeta') WHERE by_user=? AND json_extract(body,'$.carpeta')=?", u.id, c.id); db.run('DELETE FROM carpetas WHERE id=?', c.id); }); return { ok: true }; }
};

/* ---------- notas: texto, foto o cualquier archivo, en un proyecto o sueltas ---------- */
const MAXF = 20 * 1048576, mias = (id, u) => { const n = db.get('SELECT * FROM notas WHERE id=?', String(id)); if (!n || !(n.unit ? visible(db.get('SELECT * FROM units WHERE id=?', n.unit), u) : n.by_user === u.id)) missing(); return n; };
/* Foto de zoom del proyecto: dice de qué parte de la foto de la placa es. Es una nota, así que es tan privada como el proyecto. */
const zonaDe = id => { const z = db.get('SELECT zona FROM nota_zona WHERE nota=?', id); return z ? J(z.zona) : undefined; };
const zoomsDe = unit => db.all('SELECT z.nota,z.zona FROM nota_zona z JOIN notas n ON n.id=z.nota WHERE n.unit=? ORDER BY n.created,n.rowid', unit).map(z => ({ id: z.nota, zona: J(z.zona) }));
const verNota = (n, u) => ({ id: n.id, zona: zonaDe(n.id), unit: n.unit, kind: n.kind, text: n.text, name: n.name || undefined, type: n.type || undefined, size: n.size || undefined, url: n.file ? '/api/notas/' + n.id + '/file' : undefined, pub: n.pub || undefined, mine: n.by_user === u.id, byName: n.by_user === u.id ? undefined : name(n.by_user), created: n.created, updated: n.updated });
/* Se guarda cualquier archivo, pero solo una foto real se muestra; lo demás únicamente se descarga */
function adjunto(u, f) {
  const m = /^data:[^,]{0,120};base64,([A-Za-z0-9+/=]*)$/.exec(String(f.dataUrl || '')); if (!m || !m[1]) bad('El archivo está vacío o no se pudo leer'); if (m[1].length * .75 > MAXF + 3) bad('El archivo supera 20 MB');
  let d = null; try { d = decode(f.dataUrl, true); } catch (e) { if (!(e instanceof Fail)) throw e; } const buf = d ? d.buf : Buffer.from(m[1], 'base64');
  return { kind: d ? 'foto' : 'archivo', type: d ? d.type : 'application/octet-stream', size: buf.length, name: str(f.name, 160) || (d ? 'foto' + d.ext : 'archivo'), file: save(u.org, buf, d ? d.ext : '.bin') };
}
const apunta = (u, unit, text) => { const n = Date.now(); db.run('INSERT INTO notas VALUES(?,?,?,?,?,NULL,NULL,NULL,NULL,NULL,?,?)', uid(), unit, u.id, 'estado', text, n, n); };
const sinMarcas = id => db.run("DELETE FROM contribs WHERE kind='componente' AND status='privado' AND json_extract(body,'$.payload.doc')=?", 'n:' + id);
const notas = {
  de: (u, unit) => db.all('SELECT * FROM notas WHERE unit=? ORDER BY created DESC,rowid DESC', unit).map(n => verNota(n, u)),
  sueltas: u => db.all('SELECT * FROM notas WHERE unit IS NULL AND by_user=? ORDER BY created DESC,rowid DESC', u.id).map(n => verNota(n, u)),
  create(u, b) { return unaVez(u, b, () => notas.nueva(u, b)); },
  nueva(u, b) {
    A.limit('nota:' + u.id, 600, 36e5); const x = b.unit ? get(b.unit, u) : null, text = str(b.text, 10000); if (!text && !b.file) bad('Escribe la nota o agrega un archivo');
    if (db.get('SELECT count(*) AS n FROM notas WHERE by_user=?', u.id).n >= 20000) bad('Llegaste al límite de notas'); let z = null; if (b.zona) { if (!x || !x.board || !b.file) bad('El zoom necesita una foto y un proyecto'); z = P.util.zona(P.util.row(x.board, u), u, b.zona); }
    const f = b.file ? adjunto(u, b.file) : null, id = uid(), n = cuandoFue(b); if (z && f.kind !== 'foto') { drop(f.file); bad('El zoom necesita una foto y un proyecto'); }
    return db.tx(() => { db.run('INSERT INTO notas VALUES(?,?,?,?,?,?,?,?,?,NULL,?,?)', id, x ? x.id : null, u.id, f ? f.kind : 'nota', text, f ? f.file : null, f ? f.name : null, f ? f.type : null, f ? f.size : null, n, n); if (z) db.run('INSERT INTO nota_zona VALUES(?,?)', id, S(z)); if (x) touch(x.id); return verNota(mias(id, u), u); });
  },
  /* Cambiar el texto o mover una nota suelta a un proyecto */
  update(u, id, b) {
    const n = mias(id, u); if (n.by_user !== u.id) no('Solo quien escribió la nota puede cambiarla'); if (n.kind === 'estado') bad('Este renglón lo escribe el proyecto'); const text = 'text' in b ? str(b.text, 10000) : n.text; if (!text && !n.file) bad('La nota no puede quedar vacía');
    let unit = n.unit; if ('unit' in b) { unit = b.unit ? get(b.unit, u).id : null; if (unit) touch(unit); if (unit !== n.unit) { db.run('DELETE FROM nota_zona WHERE nota=?', n.id); sinMarcas(n.id); } } db.run('UPDATE notas SET text=?,unit=?,updated=? WHERE id=?', text, unit, Date.now(), n.id); return verNota(mias(id, u), u);
  },
  remove(u, id) { const n = mias(id, u); if (n.by_user !== u.id && !(n.unit && db.get('SELECT 1 FROM units WHERE id=? AND by_user=?', n.unit, u.id))) no(); sinMarcas(n.id); db.run('DELETE FROM notas WHERE id=?', n.id); drop(n.file); return { ok: true }; },
  file(u, id) { const n = mias(id, u); if (!n.file) missing(); return { buf: read(n.file), type: n.type, name: n.name }; },
  /* Una foto de la bitácora pasa a ser foto de la tarjeta, para señalar ahí sus componentes */
  aTarjeta(u, id) { const n = mias(id, u); if (n.kind !== 'foto' || !n.unit) bad('Elige una foto de un proyecto'); const t = units.tarjeta(u, n.unit); return P.docs.add(u, t.id, { name: n.name, dataUrl: `data:${n.type};base64,${read(n.file).toString('base64')}` }); },
  exportar(u, unit, bolsa = { queda: 40 * 1048576 }) { return (unit ? db.all('SELECT * FROM notas WHERE unit=? ORDER BY created', unit) : db.all('SELECT * FROM notas WHERE unit IS NULL AND by_user=? ORDER BY created', u.id)).map(n => { const o = verNota(n, u); if (n.file && n.size <= bolsa.queda) { bolsa.queda -= n.size; o.archivo = `data:${n.type};base64,${read(n.file).toString('base64')}`; } return o; }); }
};
const conCarpeta = (u, b, body) => { if ('carpeta' in b) { if (b.carpeta) body.carpeta = miCarpeta(b.carpeta, u).id; else delete body.carpeta; } return body; };

/* El técnico a cargo es alguien del mismo taller */
function asigna(u, body, id) { if (!id) { delete body.asignado; return null; } const t = delTaller(id, u.org); if (!t) bad('Esa persona no está en tu taller'); body.asignado = t.id; return t; }
/* Número corto de cada proyecto, en el orden en que se abrieron. Los de antes reciben el suyo una sola vez. */
const folio = u => db.get("SELECT coalesce(max(json_extract(body,'$.folio')),0)+1 AS n FROM units WHERE by_user=?", u).n;
db.tx(() => db.all("SELECT id,by_user FROM units WHERE json_extract(body,'$.folio') IS NULL ORDER BY created,rowid").forEach(x => db.run("UPDATE units SET body=json_set(body,'$.folio',?) WHERE id=?", folio(x.by_user), x.id)));
const units = {
  carpetas, notas,
  /* Ordenar varios de una vez: solo los propios */
  lote(u, b) {
    const ids = [...new Set(Array.isArray(b.ids) ? b.ids.map(String) : [])].slice(0, 1000), c = {}; if (!ids.length) bad('Elige al menos un proyecto'); if ('archivado' in b) c.archivado = b.archivado === true; if (AVANCE[b.avance]) c.avance = b.avance; if ('carpeta' in b) c.carpeta = b.carpeta || null; if (!Object.keys(c).length) bad('Elige qué cambiar');
    return db.tx(() => { ids.forEach(id => own(id, u)); ids.forEach(id => units.update(u, id, c)); return { n: ids.length }; });
  },
  list: u => db.all('SELECT * FROM units WHERE by_user=? OR (org=? AND shared=1) ORDER BY updated DESC', u.id, u.org).map(x => view(x, u)),
  get: (u, id) => view(get(id, u), u, true),
  create(u, b) {
    A.limit('up:' + u.id, 1000, 36e5);
    const max = limitOf(u).equipos; if (max && db.get('SELECT count(*) AS n FROM units WHERE org=?', u.org).n >= max) throw new Fail(403, `El plan gratuito guarda hasta ${max} proyectos. Borra uno o cambia de plan.`, { limit: 'equipos' });
    const ref = boardOf(b, u), body = conCarpeta(u, b, clean(b)); if (ref) Object.assign(body, { part: ref.part, name: ref.name, maker: ref.maker, area: ref.area });
    if (F.key(body.part).length < 2) bad('Escribe el número de parte o el modelo'); if (!body.label) body.label = body.name || body.part; body.folio = folio(u.id);
    if (b.photo) body.photo = img(u, b.photo);
    if (b.asignado) asigna(u, body, b.asignado); const id = uid(), n = Date.now(); db.run('INSERT INTO units VALUES(?,?,?,?,?,?,?,?)', id, u.org, u.id, ref ? ref.id : null, b.shared === true || (body.asignado && body.asignado !== u.id) ? 1 : 0, S(body), n, n); return this.get(u, id);
  },
  update(u, id, b) {
    const x = get(id, u), old = J(x.body), mio = x.by_user === u.id; if (!mio && Object.keys(b).some(k => !DE_TODOS.includes(k))) no('Solo quien abrió este equipo puede cambiar eso'); const body = conCarpeta(u, b, clean(b, old)); let board = x.board, shared = 'shared' in b ? b.shared === true ? 1 : 0 : x.shared, tec = null;
    if ('cierre' in b) { body.cierre = cierreDe(u, b.cierre, old.cierre); if (!body.cierre) delete body.cierre; }
    if ('asignado' in b) { tec = asigna(u, body, b.asignado); if (body.asignado && body.asignado !== x.by_user) shared = 1; } if (!shared) delete body.asignado;
    if ('boardId' in b) { const r = boardOf(b, u); board = r ? r.id : null; if (r) Object.assign(body, { part: r.part, name: r.name, maker: r.maker, area: r.area }); }
    if (F.key(body.part).length < 2) bad('Escribe el número de parte o el modelo');
    if ((b.photo || b.photo === null) && body.photo && db.get("SELECT 1 FROM contribs WHERE kind='componente' AND json_extract(body,'$.payload.doc')=?", 'u:' + x.id)) bad('Esta foto tiene componentes marcados. Quita primero las marcas o abre otro equipo para la foto nueva.');
    if (b.photo) body.photo = img(u, b.photo, body.photo); else if (b.photo === null) { drop(body.photo); delete body.photo; }
    db.run('UPDATE units SET board=?,shared=?,body=?,updated=? WHERE id=?', board, shared, S(body), Date.now(), x.id);
    if (body.cierre && body.cierre !== old.cierre) { const c = body.cierre; apunta(u, x.id, [c.falla && 'Falló: ' + c.falla, c.cambio && 'Se hizo: ' + c.cambio, c.probada === true ? 'Quedó probada' : c.probada === false ? 'Sin probar' : ''].filter(Boolean).join('. ')); }
    if ((body.asignado || '') !== (old.asignado || '')) apunta(u, x.id, tec ? 'La sigue ' + tec.name : 'Ya no tiene técnico asignado');
    if (body.state !== (old.state || 'duda')) apunta(u, x.id, 'Placa: ' + D.STATES[old.state || 'duda'] + ' → ' + D.STATES[body.state]); if (body.avance !== (old.avance || 'curso')) apunta(u, x.id, 'Proyecto: ' + AVANCE[old.avance || 'curso'] + ' → ' + AVANCE[body.avance]);
    if (old.aporta && !body.aporta) db.run('DELETE FROM rotulos WHERE comp IN(SELECT id FROM contribs WHERE board=?)', tarjetaDe(x.id) || '');
    const t = tarjetaDe(x.id); if (t) { const k = J(db.get('SELECT body FROM boards WHERE id=?', t).body); Object.assign(k, { part: body.part, name: body.label || body.name || body.part, maker: body.maker, area: body.area }); db.run('UPDATE boards SET pn=?,body=? WHERE id=?', F.key(body.part), S(k), t); } return this.get(u, id);
  },
  /* La tarjeta del proyecto: una placa privada propia, con sus fotos, CAD, esquemáticos y componentes. Nace la primera vez que hace falta. */
  tarjeta(u, id) {
    const x = get(id, u), ya = tarjetaDe(x.id); if (ya) return { id: ya }; const m = J(x.body); /* La tarjeta es de quien abrió el proyecto, aunque la empiece un colega */ if (x.by_user !== u.id) u = db.get('SELECT * FROM users WHERE id=?', x.by_user) || missing();
    return db.tx(() => {
      const t = P.boards.create(u, { part: m.part, name: m.label || m.name || m.part, maker: m.maker, area: m.area }).id; db.run('INSERT INTO tarjetas VALUES(?,?)', t, x.id);
      if (m.photo) {
        /* La foto que ya tenía el equipo es la primera de la tarjeta, con lo que se había señalado en ella */
        const viejo = 'u:' + x.id, doc = P.util.doc(u, { id: t }, 'Mi foto', this.photo(u, id).photo, true, false);
        db.all("SELECT * FROM contribs WHERE kind='componente' AND by_user=? AND json_extract(body,'$.payload.doc')=?", u.id, viejo).forEach(c => { const y = J(c.body); y.payload.doc = doc; db.run('INSERT INTO contribs VALUES(?,?,?,?,?,?,?)', uid(), t, u.id, 'componente', 'publicado', S(y), c.created); });
        if (!x.board) { db.all('SELECT * FROM readings WHERE unit=?', x.id).forEach(r => { const y = J(r.body); if (y.at && (!y.doc || y.doc === viejo)) { y.doc = doc; db.run('UPDATE readings SET body=? WHERE id=?', S(y), r.id); } }); }
      }
      return { id: t };
    });
  },
  /* Señal de lo que ya se compartió, para no repetirlo */
  publicado(u, id, b) {
    const x = own(id, u); if (b.lecturas && typeof b.lecturas === 'object') { db.tx(() => Object.entries(b.lecturas).slice(0, 200).forEach(([r, l]) => { const q = db.get('SELECT * FROM readings WHERE id=? AND unit=?', r, x.id); if (q && db.get("SELECT 1 FROM contribs WHERE id=? AND by_user=? AND kind='lectura'", String(l), u.id)) db.run('UPDATE readings SET body=? WHERE id=?', S(Object.assign(J(q.body), { sent: true, lec: String(l) })), r); })); return { ok: true }; }
    const t = db.get('SELECT id FROM temas WHERE id=? AND by_user=?', String(b.tema || ''), u.id); if (!t) missing(); const ids = l => (Array.isArray(l) ? l : []).slice(0, 500).map(String);
    db.tx(() => { require('./foro.cjs').liga(t.id, x.id); ids(b.notas).forEach(n => db.run('UPDATE notas SET pub=? WHERE id=? AND unit=? AND by_user=?', t.id, n, x.id, u.id)); ids(b.readings).forEach(r => { const q = db.get('SELECT * FROM readings WHERE id=? AND unit=?', r, x.id); if (q) db.run('UPDATE readings SET body=? WHERE id=?', S(Object.assign(J(q.body), { hilo: t.id })), q.id); }); }); return { ok: true };
  },
  remove(u, id) { const x = own(id, u), t = tarjetaDe(x.id), fs = db.all('SELECT file FROM notas WHERE unit=? AND file IS NOT NULL', x.id).map(n => n.file); if (t) P.boards.remove(u, t, true); fs.forEach(drop); db.run('DELETE FROM piezas WHERE unit=?', x.id); db.run('DELETE FROM units WHERE id=?', x.id); db.run("DELETE FROM contribs WHERE kind='componente' AND json_extract(body,'$.payload.doc')=?", 'u:' + x.id); drop(J(x.body).photo); return { ok: true }; },
  /* Para el respaldo del taller: solo lo que esta persona ya puede ver */
  exportar(u) { const bolsa = { queda: 40 * 1048576 }; return units.list(u).map(x => { let f = {}; if (x.hasPhoto && bolsa.queda > 0) { f = units.photo(u, x.id); bolsa.queda -= f.photo.length; } return Object.assign(units.get(u, x.id), f, { revision: require('./revision.cjs').exportar(x.id), notas: notas.exportar(u, x.id, bolsa) }); }); },
  photo(u, id) { const f = J(get(id, u).body).photo; if (!f) missing(); const t = { '.png': 'png', '.jpg': 'jpeg', '.webp': 'webp' }[f.slice(f.lastIndexOf('.'))]; return { photo: `data:image/${t};base64,${read(f).toString('base64')}` }; },
  /* items: [{name, ref, pin, mode, value|raw, text, condition, stage, at, side, note}] o text: una medición por renglón */
  add(u, id, b) { return unaVez(u, b, () => units.suma(u, id, b)); },
  suma(u, id, b) {
    const x = get(id, u), p = typeof b.text === 'string' ? D.parse(b.text.slice(0, 3e5), b.mode) : { items: Array.isArray(b.items) ? b.items : [], errors: [] }, stage = b.stage === 'despues' ? 'despues' : 'antes', out = [];
    A.limit('med:' + u.id, 600, 36e5);
    if (!p.items.length) bad(p.errors.length ? 'No se entendió ningún renglón. Ejemplo: PP3V3 diodo 0.452' : 'Escribe al menos una medición');
    if (db.get('SELECT count(*) AS n FROM readings WHERE unit=?', x.id).n + p.items.length > MAX) bad(`Cada equipo guarda hasta ${MAX} mediciones`);
    p.items.forEach((r, i) => {
      r = r && typeof r === 'object' ? r : {}; const mode = D.MODES[r.mode] ? r.mode : 'V', v = 'raw' in r ? D.value(r.raw, mode) : { value: num(r.value), text: str(r.text, 200) };
      const o = { name: str(r.name, 80), ref: str(r.ref, 30) || undefined, pin: str(r.pin, 20) || undefined, pointId: str(r.pointId, 160) || undefined, mode, value: v ? v.value : null, text: v ? v.text : '', condition: str(r.condition, 160), stage: D.STAGES[r.stage] ? r.stage : stage, at: at(r.at), side: r.side === 1 ? 1 : 0, note: str(r.note, 500), doc: at(r.at) && typeof r.doc === 'string' ? str(r.doc, 60) : undefined, box: r.box && at(r.box.at) && num(r.box.w) > 0 && num(r.box.h) > 0 ? { at: r.box.at, w: r.box.w, h: r.box.h, ang: E.angulo(r.box.ang) || undefined } : undefined, entre: typeof r.entre === 'boolean' ? r.entre : undefined, gnd: at(r.gnd), lec: typeof r.lec === 'string' ? str(r.lec, 40) : undefined, tipo: str(r.tipo, 20) || undefined, pza: str(r.pza, 120) || undefined, solo: r.solo === true || undefined, sent: r.sent === true || undefined };
      if (!o.name && !o.ref) bad(`Medición ${i + 1}: falta el punto`); if (!o.name) o.name = o.ref + (o.pin ? ' pin ' + o.pin : ''); if (o.value === null && !o.text) bad(`Medición ${i + 1} (${o.name}): falta el valor`); out.push(o);
    });
    db.tx(() => { const n = cuandoFue(b); out.forEach(o => db.run('INSERT INTO readings VALUES(?,?,?,?,?)', uid(), x.id, u.id, S(o), n)); touch(x.id); });
    return Object.assign(this.get(u, id), { added: out.length, errors: p.errors });
  },
  /* Decir que una pieza sirve o está dañada, con o sin medirla */
  pieza(u, id, x) { const n = get(id, u); A.limit('med:' + u.id, 600, 36e5); db.tx(() => { anotaPieza(u, n, x); touch(n.id); }); return { piezas: piezasDe(n.id) }; },
  /* Medir sobre la foto: a la placa (con tu nombre), a tu diario o a los dos */
  measure(u, id, x) { return unaVez(u, x, () => units.mide(u, id, x)); },
  mide(u, id, x) {
    const b = row(id, u), prop = P.util.proyectoDe(b.id); if (prop) { const e = J(get(prop.id, u).body).state; x = Object.assign({}, x, { share: true, tema: undefined, unit: prop.id, state: e === 'buena' || (e === 'reparada' && x.stage !== 'antes') ? 'buena' : 'falla' }); if (!D.STAGES[x.stage]) x.stage = e === 'reparada' ? 'despues' : 'antes'; }
    const priv = /^[un]:/.test(String(x.doc || '')), share = x.share === true && !priv, unit = prop ? get(prop.id, u) : x.unit ? get(x.unit, u) : null; if (!share && !unit) bad('Elige dónde guardar la medición'); if (unit && !prop && unit.board !== b.id) bad('Ese equipo es de otra placa');
    if (!D.MODES[x.mode] || x.mode === 'onda') bad('Elige qué estás midiendo'); const v = D.value(x.raw, x.mode); if (!v) bad('Escribe lo que marca el multímetro, por ejemplo 0.452, o OL'); if (priv && !(unit && (x.doc === 'u:' + unit.id || zoomsDe(unit.id).some(z => 'n:' + z.id === x.doc)))) missing();
    return db.tx(() => {
      const m = share ? P.marks.measure(u, id, Object.assign({}, x, { value: v.value, text: v.text })) : null, o = { shared: !!m && !prop, ...(m || {}) };
      if (x.tema && m && m.lectura) require('./foro.cjs').medida(u, b.id, x.tema, m.lectura, 'Midió ' + [m.t || str(x.t, 60), m.punto].filter(Boolean).join(' ') + ': ' + D.show({ mode: x.mode, value: v.value, text: v.text }));
      if (unit) {
        /* Sin compartir, el mismo lugar de la misma foto debe llamarse igual en todos tus equipos: así se pueden comparar */
        const tip = at(x.at); if (!tip) bad('Toca en la foto dónde pusiste la punta'); let s = m; if (s && s.cad) s = Object.assign({}, s, { name: s.t + ' ' + s.punto }); if (!s && x.cad) s = { t: str(x.cad.ref, 30), pin: str(x.cad.pin, 20), punto: '', name: str(x.cad.ref, 30) + ' pin ' + str(x.cad.pin, 20) + (x.cad.net ? ' · ' + str(x.cad.net, 40) : '') }; if (!s && x.comp) { const k = P.marks.near(u, x.comp, tip); s = { t: k.t, pin: k.pin || str(x.pin, 20), punto: k.punto || str(x.punto, 40), pointId: k.pin ? `m:${str(x.comp, 40)}.${k.pin}|${x.mode}` : undefined }; }
        if (!s || !s.pin) { const near = !priv && db.all('SELECT r.body FROM readings r JOIN units n ON n.id=r.unit WHERE n.board=? AND n.by_user=?', b.id, u.id).map(r => J(r.body)).find(r => r.doc === String(x.doc || '') && r.at && r.box && r.ref && Math.hypot(r.at[0] - tip[0], r.at[1] - tip[1]) < .2 * Math.min(r.box.w, r.box.h)); if (near) s = { t: near.ref, pin: near.pin, pointId: near.pointId, name: near.name }; }
        if (!s || !s.pin) s = { t: (s && s.t) || str(x.t, 60) || str(x.tipoName, 30) || 'Componente', punto: str(x.punto, 40), pin: tip.map(Math.round).join('x') };
        const t = s.t, punto = s.punto, comp = (m && m.comp) || (x.cad ? '' : str(x.comp || x.pieza, 40)), solo = !str(x.t, 60), base = { ref: t.slice(0, 30), solo, doc: String(x.doc || ''), box: x.box && at(x.box.at) ? x.box : undefined }; let pza = comp && suya(unit, comp) ? 'm:' + comp : '';
        /* Una pieza sin nombre se reconoce por su lugar: si ya la habías medido, es la misma */
        if (!pza && solo && base.box) { const q = readings(unit.id).find(r => r.solo && r.box && (r.doc || '') === base.doc && Math.hypot(r.box.at[0] - base.box.at[0], r.box.at[1] - base.box.at[1]) < .5 * Math.min(r.box.w, r.box.h)); if (q) pza = D.clavePieza(q); } if (!pza) pza = D.clavePieza(base);
        const l = this.add(u, unit.id, { items: [{ name: s.name || [t, punto].filter(Boolean).join(' · '), ref: t.slice(0, 30), pin: s.pin, pointId: s.pointId, mode: x.mode, raw: x.raw, pza, entre: m ? m.entre : typeof x.entre === 'boolean' ? x.entre : undefined, at: x.at, doc: x.doc || '', box: x.box, gnd: x.gnd, lec: m ? m.lectura : undefined, tipo: x.tipo, solo: !str(x.t, 60), sent: !!m && !prop }], stage: x.stage, hace: x.hace }); o.reading = db.get('SELECT id FROM readings WHERE unit=? ORDER BY rowid DESC LIMIT 1', unit.id).id; o.unit = unit.id; if (x.estado === 'mala' || x.estado === 'bien') anotaPieza(u, unit, { clave: pza, estado: x.estado, defecto: x.defecto }); }
      return o;
    });
  },
  /* Corregir lo que se escribió mal. Lo anterior queda anotado, y lo que ya validó otra persona en la ficha no se mueve desde aquí. */
  corrige(u, id, b) {
    const r = db.get('SELECT * FROM readings WHERE id=?', String(id)); if (!r) missing(); const x = get(r.unit, u); if (r.by_user !== u.id && x.by_user !== u.id) no('Solo quien la midió o quien abrió el proyecto puede corregirla'); A.limit('med:' + u.id, 600, 36e5);
    const o = J(r.body), antes = { value: o.value, text: o.text }; let ficha = null;
    if ('raw' in b) { const v = D.value(b.raw, o.mode); if (!v) bad('Escribe lo que marca el multímetro, por ejemplo 0.452, o OL'); o.value = v.value === undefined ? null : v.value; o.text = v.text || ''; }
    if ('condition' in b) o.condition = str(b.condition, 160); if (D.STAGES[b.stage]) o.stage = b.stage;
    if ('name' in b && !o.pointId && !o.at && !o.lec) { const n = str(b.name, 80) || bad('Escribe qué punto es'); if (n !== o.name) { o.name = n; delete o.ref; delete o.pin; delete o.pza; } }
    const cambio = o.value !== antes.value || (o.text || '') !== (antes.text || '');
    return db.tx(() => {
      if (cambio) {
        o.era = [...(o.era || []), Object.assign(antes, { en: Date.now(), por: u.id })].slice(-10);
        if (o.lec) { const c = db.get("SELECT * FROM contribs WHERE id=? AND kind='lectura'", o.lec); if (c) { const f = db.get('SELECT * FROM boards WHERE id=?', c.board), y = J(c.body), suelta = !f.public, libre = c.by_user === u.id && c.status === 'revision' && !y.reviewer && !db.get('SELECT 1 FROM verdicts WHERE contrib=?', c.id); if (suelta ? deCasa(u, f) : libre) { y.payload.value = o.value; y.payload.text = o.text; db.run('UPDATE contribs SET body=? WHERE id=?', S(y), c.id); if (!suelta) P.util.revota(c.id); ficha = suelta ? null : true; } else ficha = suelta ? null : false; } }
        apunta(u, x.id, 'Corrigió ' + o.name + ': ' + D.show(Object.assign({ mode: o.mode }, antes)) + ' → ' + D.show(o));
      }
      db.run('UPDATE readings SET body=? WHERE id=?', S(o), r.id); touch(x.id); return { ok: true, ficha };
    });
  },
  /* Lo que alguien compartió sin proyecto: puede corregir su valor mientras nadie más lo haya validado */
  corrigeLectura(u, id, b) {
    const c = db.get("SELECT * FROM contribs WHERE id=? AND kind='lectura'", String(id)); if (!c || c.by_user !== u.id) missing(); A.limit('med:' + u.id, 600, 36e5);
    if (db.get('SELECT 1 FROM readings WHERE by_user=? AND json_extract(body,\'$.lec\')=?', u.id, c.id)) bad('Esta medición es de un proyecto: edítala ahí');
    const f = db.get('SELECT * FROM boards WHERE id=?', c.board), y = J(c.body); if (f.public && (c.status !== 'revision' || y.reviewer || db.get('SELECT 1 FROM verdicts WHERE contrib=?', c.id))) bad('Otra persona ya la validó. Si el valor está mal, guarda una medición nueva');
    const v = D.value(b.raw, String(y.payload.pointId || '').split('|')[1]); if (!v) bad('Escribe lo que marca el multímetro, por ejemplo 0.452, o OL'); y.payload.value = v.value === undefined ? null : v.value; y.payload.text = v.text || '';
    return db.tx(() => { db.run('UPDATE contribs SET body=? WHERE id=?', S(y), c.id); if (f.public) P.util.revota(c.id); return { ok: true }; });
  },
  /* Buscar en todo lo que puede ver: mediciones, notas, piezas, serie y cómo se reparó */
  buscar(u, q) {
    A.limit('busca:' + u.id, 600, 6e5); const n = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), w = n(str(q, 80)).split(/\s+/).filter(Boolean); if (!w.length) return { items: [] }; const out = [];
    for (const x of db.all('SELECT * FROM units WHERE by_user=? OR (org=? AND shared=1) ORDER BY updated DESC', u.id, u.org)) {
      const m = J(x.body), cab = n([m.label, m.part, m.name, m.maker, m.symptom, m.cliente].join(' ')), sirve = t => { const k = n(t); return w.some(p => k.includes(p)) && w.every(p => k.includes(p) || cab.includes(p)); }, l = [], pon = (donde, t, texto) => { if (l.length < 3 && t && sirve(t)) l.push({ donde, texto: String(texto || t).replace(/\s+/g, ' ').slice(0, 160) }); };
      pon('serie', m.serie, 'Serie ' + m.serie); if (m.cierre) pon('cierre', [m.cierre.falla, m.cierre.cambio, m.cierre.cliente].filter(Boolean).join('. ')); pon('llego', m.llego); pon('nota', m.notes);
      if (l.length < 3) for (const r of readings(x.id).reverse()) { const v = D.show(r); pon('medicion', [r.name, r.ref, v, r.condition, r.note].filter(Boolean).join(' '), r.name + ': ' + v + ' (' + D.MODES[r.mode].toLowerCase() + ')'); if (l.length > 2) break; }
      if (l.length < 3) for (const p of db.all('SELECT nombre,estado,defecto FROM piezas WHERE unit=?', x.id)) pon('pieza', p.nombre + ' ' + (p.estado === 'mala' ? 'dañada ' + (D.DEFECTOS[p.defecto] || '') : 'sirve'), p.nombre + (p.estado === 'mala' ? ': dañada' : ': sirve'));
      if (l.length < 3) for (const k of db.all("SELECT text,name FROM notas WHERE unit=? AND kind<>'estado' ORDER BY created DESC", x.id)) pon('nota', [k.text, k.name].filter(Boolean).join(' '), k.text || k.name);
      if (l.length) out.push({ id: x.id, l }); if (out.length >= 60) break;
    } return { items: out };
  },
  drop(u, id) { const r = db.get('SELECT * FROM readings WHERE id=?', String(id)); if (!r) missing(); const x = get(r.unit, u); if (r.by_user !== u.id && x.by_user !== u.id) no(); const lec = J(r.body).lec; if (lec) db.run("DELETE FROM contribs WHERE id=? AND by_user=? AND kind='lectura' AND board=(SELECT board FROM tarjetas WHERE unit=?)", lec, r.by_user, x.id); db.run('DELETE FROM readings WHERE id=?', r.id); touch(x.id); return { ok: true }; },
  /* bad y good: {unit, stage?}. good también acepta {board}: la referencia de la ficha */
  compare(u, b) {
    const side = q => {
      q = q && typeof q === 'object' ? q : {};
      if (q.board) { const x = row(q.board, u), m = J(x.body); return { label: 'Referencia de la ficha ' + m.name, board: x.id, part: m.part, readings: reference(x) }; }
      const x = get(q.unit, u), m = J(x.body), l = readings(x.id).filter(r => !D.STAGES[q.stage] || r.stage === q.stage); return { label: m.label, unit: x.id, stage: D.STAGES[q.stage] ? q.stage : null, part: m.part, state: m.state, readings: l };
    };
    const A1 = side(b.bad), B1 = side(b.good); if (!A1.readings.length) bad('La primera placa todavía no tiene mediciones'); if (!B1.readings.length) bad('La placa de referencia todavía no tiene mediciones');
    const r = D.compare(A1.readings, B1.readings), info = ({ readings: l, ...o }) => o; return Object.assign(r, { bad: info(A1), good: info(B1), samePart: F.key(A1.part) === F.key(B1.part) });
  },
  /* Del proyecto a la ficha pública, solo lo que la persona pide. Lo medido sobre la foto lleva su pieza y su punto. */
  contribute(u, id, q = {}) {
    const x = own(id, u), b = J(x.body); if (!x.board) bad('Este equipo no está ligado a una ficha'); const f = row(x.board, u); if (f.confidential || !f.public) bad('La ficha de esta placa no es pública');
    if (b.state === 'duda' && ['buena', 'falla'].includes(q.state)) { this.update(u, id, { state: q.state }); b.state = q.state; } if (b.state === 'duda') bad('Indica primero si la placa está buena o con falla');
    const pts = P.util.points(f).filter(p => !T.altered({ cond: p.condition })), solo = Array.isArray(q.ids) ? new Set(q.ids.map(String)) : null, hechas = []; let skipped = 0;
    D.latest(readings(x.id).filter(r => !solo || solo.has(r.id))).forEach(r => {
      if (r.sent) return void skipped++; const state = b.state === 'buena' || (b.state === 'reparada' && r.stage === 'despues') ? 'buena' : 'falla';
      const p = pts.find(k => k.id === r.pointId) || pts.find(k => D.key(k) === D.key(r)) || (r.pointId && P.util.pointOf(f, r.pointId)), foto = !p && r.at && r.box && !/^[un]:/.test(String(r.doc || ''));
      if (!p && !foto) return void skipped++;
      try {
        db.tx(() => {
          const m = p ? null : P.marks.measure(u, f.id, { doc: r.doc, at: r.at, gnd: r.gnd, box: r.box, mode: r.mode, value: r.value, text: r.text, state, t: r.solo ? '' : r.ref, tipo: r.tipo }), lec = m ? m.lectura : P.contribs.batch(u, f.id, { state, items: [{ pointId: p.id, value: r.value, text: r.text, gnd: r.gnd }] }).ids[0];
          const { id: rid, created, ...body } = r; db.run('UPDATE readings SET body=? WHERE id=?', S(Object.assign(body, { sent: true, lec }, m ? { pointId: m.pointId } : {})), rid); hechas.push({ reading: r.id, lectura: lec });
        });
      } catch (e) { if (!(e instanceof Fail) || e.code === 429) throw e; skipped++; }
    }); if (!hechas.length) bad('No hay lecturas nuevas que coincidan con los puntos de la ficha'); return { sent: hechas.length, skipped, hechas };
  },
  /* De la comunidad al proyecto: tus propias lecturas de esa placa, sin repetir las que ya están */
  traer(u, id, q = {}) {
    const x = own(id, u); if (!x.board) bad('Este equipo no está ligado a una ficha'); const f = row(x.board, u), ya = new Set(readings(x.id).map(r => r.lec).filter(Boolean)), ids = [...new Set((Array.isArray(q.lecturas) ? q.lecturas : []).slice(0, 200).map(String))].filter(i => !ya.has(i)), items = [], de = [];
    ids.forEach(i => {
      const c = db.get("SELECT * FROM contribs WHERE id=? AND board=? AND by_user=? AND kind='lectura'", i, f.id, u.id); if (!c) return; const p = J(c.body).payload, pt = P.util.pointOf(f, p.pointId); if (!pt) return;
      const m = /^m:([\w-]+)\.([\w.]+)\|/.exec(p.pointId), k = m && db.get('SELECT body FROM contribs WHERE id=?', m[1]), y = k && J(k.body).payload, z = y && y.pins.find(n => n[0] === m[2]), cad = !m && /^(\S+) pin (\S+)$/.exec(p.en || '');
      items.push({ name: y ? [y.t, z && z[3]].filter(Boolean).join(' · ') : pt.name, ref: y ? y.t.slice(0, 30) : pt.ref || (cad ? cad[1] : undefined), pin: y ? m[2] : pt.pin || (cad ? cad[2] : undefined), pointId: p.pointId, mode: pt.mode, value: p.value, text: p.text, condition: pt.condition, gnd: p.gnd, at: z ? E.poner(y, z) : undefined, doc: y ? y.doc : undefined, box: y ? { at: y.at, w: y.w, h: y.h, ang: y.ang } : undefined, lec: i, sent: true }); de.push(i);
    });
    if (!items.length) bad('Esas mediciones ya están en el proyecto'); const l = this.add(u, id, { items, stage: J(x.body).state === 'reparada' ? 'despues' : 'antes' }).readings.slice(-items.length);
    return { added: items.length, hechas: l.map((r, n) => ({ reading: r.id, lectura: de[n] })) };
  },
  /* Copia lo elegido a una placa de la biblioteca, lista para completar y publicar. La tarjeta del proyecto sigue privada. */
  toBoard(u, id, b) {
    const x = own(id, u), m = J(x.body); if (x.board) bad('Este equipo ya está ligado a una ficha');
    const seen = new Set(), solo = Array.isArray(b.readings) ? new Set(b.readings.map(String)) : null, t = tarjetaDe(x.id), d = b.doc && t ? db.get("SELECT * FROM docs WHERE id=? AND board=? AND type LIKE 'image/%'", String(b.doc), t) || missing() : null, url = d ? `data:${d.type};base64,${read(d.file).toString('base64')}` : m.photo ? this.photo(u, id).photo : null, points = D.latest(readings(x.id).filter(r => !solo || solo.has(r.id))).filter(r => { const k = D.key(r); return !seen.has(k) && seen.add(k); }).map(r => ({ id: uid(), name: r.name, ref: r.ref, pin: r.pin, at: r.doc && r.doc !== (d ? d.id : 'u:' + x.id) ? undefined : r.at, side: r.side, mode: r.mode, condition: r.condition }));
    const n = P.boards.create(u, { part: m.part, name: m.name || m.part, maker: m.maker, area: m.area, origin: 'propia', declared: b.declared === true, points, file: url ? { name: 'foto', dataUrl: url } : undefined });
    if (d && b.piezas === true) db.all("SELECT * FROM contribs WHERE board=? AND kind='componente' AND by_user=? AND json_extract(body,'$.payload.doc')=?", t, u.id, d.id).forEach(c => { const y = J(c.body); y.payload.doc = ''; db.run('INSERT INTO contribs VALUES(?,?,?,?,?,?,?)', uid(), n.id, u.id, 'componente', 'revision', S(y), Date.now()); });
    db.run('UPDATE units SET board=?,updated=? WHERE id=?', n.id, Date.now(), x.id); return n;
  }
};
/* Valores de la ficha: los importados y la mediana de las lecturas revisadas en placas buenas */
function reference(x) {
  const pts = P.util.points(x).filter(p => !T.altered({ cond: p.condition })), con = db.all("SELECT * FROM contribs WHERE board=? AND kind='lectura' AND status='publicado'", x.id).map(c => ({ kind: c.kind, status: c.status, by: c.by_user, created: c.created, payload: J(c.body).payload })), out = [];
  for (const p of pts) { const c = F.consensus(p, con); if (c.people) out.push(Object.assign({}, p, { value: c.median, text: '' })); else if (p.value !== undefined || p.text) out.push(Object.assign({}, p, { value: p.value === undefined ? null : p.value, text: p.text || '' })); }
  return out;
}
units.util = { get };
module.exports = units;
