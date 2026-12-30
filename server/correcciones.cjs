/* Correcciones de la comunidad: un solo mecanismo para fichas y catálogo. Se propone, otras personas confirman y todo se puede regresar.
   Lo aceptado vive aparte del contenido importado: en la ficha queda en body.fijos y en el catálogo se aplica al leer, así una carga nueva no lo borra. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), CA = require('./catalogo.cjs'), F = require('../js/ficha.js'), J = JSON.parse, { Fail, uid } = A;
const { str, row, save, decode, read, drop, reviewer, names, log, hecho, canSee } = P.util, now = () => Date.now(), DIAS = 7, NEED = 2, EDAD = Number(process.env.EDAD_VOTO_H ?? 24) * 36e5; /* una cuenta hecha hoy todavía no cambia el nombre de una placa */
const bad = (m, extra) => { throw new Fail(400, m, extra); }, no = m => { throw new Fail(403, m || 'No tienes permiso para hacer esto'); }, missing = () => { throw new Fail(404, 'No se encontró'); };
/* campo: [cómo se llama, riesgo, largo]. Voltaje, tierra y polaridad no se corrigen aquí: llevan su propia validación con mediciones. */
const CAMPOS = { ficha: { name: ['Nombre', 'bajo', 100], maker: ['Fabricante', 'bajo', 80], vehicle: ['Equipo', 'bajo', 120], part: ['Número de parte', 'medio', 80] },
  catalogo: { name: ['Modelo', 'bajo', 100], maker: ['Marca', 'bajo', 80], pn: ['Número de tarjeta', 'medio', 40] } };
const PRUEBAS = ['etiqueta', 'bios', 'enlace', 'otro'], get = id => db.get('SELECT * FROM correcciones WHERE id=?', String(id)) || missing(), campo = c => CAMPOS[c.de][c.campo];

/* Valor vigente. En el catálogo una placa trae varios números: se corrige uno, se agrega (antes vacío) o se quita (después vacío) */
function vigente(c) {
  if (c.de === 'ficha') { const b = db.get('SELECT * FROM boards WHERE id=?', c.target); return b ? String(J(b.body)[c.campo] || '') : null; }
  let x; try { x = CA.get(c.target); } catch { return null; } if (c.campo !== 'pn') return x[c.campo];
  const l = (x.pn || []).map(p => p[0]), k = c.despues && l.some(p => CA.key(p) === CA.key(c.despues)) && CA.key(c.antes) !== CA.key(c.despues); return k ? null : !c.antes ? '' : l.includes(c.antes) ? c.antes : null;
}
const ocupado = (id, part) => db.get('SELECT id FROM boards WHERE pn=? AND public=1 AND id<>?', F.key(part), id);
function votos(c) {
  const org = (db.get('SELECT org FROM users WHERE id=?', c.by_user) || {}).org, v = db.all("SELECT v.*,u.org,u.name,u.role FROM correccion_votos v JOIN users u ON u.id=v.user WHERE v.correccion=? AND u.disabled=0 AND (u.role<>'usuario' OR v.ok=0 OR u.created<=v.created-?) ORDER BY v.created", c.id, EDAD), si = v.filter(x => x.ok), n = v.length - si.length, fuera = si.some(x => x.org !== org), revisa = campo(c)[1] === 'bajo' && si.some(x => reviewer(x));
  return { v, si: si.length, no: n, fuera, faltan: Math.max((revisa ? 1 : NEED) - si.length, n - si.length + 1, !revisa && !fuera ? 1 : 0), rechazada: n >= NEED && n > si.length };
}
const cierra = (id, status, como, por, nota) => db.run('UPDATE correcciones SET status=?,como=?,por=?,nota=?,decided=? WHERE id=?', status, como, por || null, nota || '', now(), id);
function escribe(c, valor, fijar) {
  if (c.de !== 'ficha') { CA.olvida(); return; }
  const b = db.get('SELECT * FROM boards WHERE id=?', c.target), body = J(b.body), fijos = Object.assign({}, body.fijos); body[c.campo] = valor; if (fijar) fijos[c.campo] = valor; else delete fijos[c.campo];
  if (Object.keys(fijos).length) body.fijos = fijos; else delete body.fijos; db.run('UPDATE boards SET pn=?,body=? WHERE id=?', F.key(body.part), JSON.stringify(body), b.id); CA.olvida();
}
/* como: comunidad, revisor o tiempo */
function aplica(c, como, por) {
  if (vigente(c) !== c.antes) return cierra(c.id, 'superada', como, por, 'El dato ya había cambiado');
  if (c.campo === 'part' && ocupado(c.target, c.despues)) return cierra(c.id, 'rechazada', como, por, 'Ya existe otra ficha con ese número');
  cierra(c.id, 'aplicada', como, por); escribe(c, c.despues, true); if (c.de === 'ficha') hecho({ id: c.by_user }, c.target, 'corrigió', campo(c)[0].toLowerCase() + ': ' + c.despues, c.id);
  for (const o of db.all("SELECT * FROM correcciones WHERE de=? AND target=? AND campo=? AND status='abierta'", c.de, c.target, c.campo)) if (vigente(o) !== o.antes) cierra(o.id, 'superada', como, null, 'Se aceptó otra corrección');
}
function decide(id) { const c = get(id); if (c.status !== 'abierta') return; const t = votos(c); if (t.rechazada) cierra(id, 'rechazada', 'comunidad'); else if (!t.faltan) aplica(c, 'comunidad'); }
/* Lo de bajo riesgo se acepta a los 7 días si nadie se opuso. Lo demás espera confirmación. */
function vencer(t = now()) {
  let n = 0; for (const c of db.all("SELECT c.* FROM correcciones c JOIN users u ON u.id=c.by_user WHERE c.status='abierta' AND u.disabled=0 AND c.created<=? ORDER BY c.created", t - DIAS * 864e5)) if (campo(c)[1] === 'bajo' && !votos(c).no) { db.tx(() => aplica(c, 'tiempo')); n++; } return n;
}

function destino(c, u) {
  if (c.de === 'ficha') { const b = db.get('SELECT * FROM boards WHERE id=?', c.target); return b && b.public && canSee(u, b) ? { titulo: J(b.body).name || J(b.body).part, liga: '#/ficha/' + encodeURIComponent(b.id) + '/datos' } : null; }
  try { const x = CA.get(c.target); return { titulo: x.maker + ' ' + x.name, liga: '#/conocida/' + encodeURIComponent(x.id) }; } catch { return null; }
}
function ver(c, u, nm) {
  const d = destino(c, u); if (!d) return null; const t = votos(c), k = campo(c), mio = t.v.find(x => x.user === u.id), mine = c.by_user === u.id;
  return Object.assign(d, { id: c.id, de: c.de, target: c.target, campo: c.campo, etiqueta: k[0], riesgo: k[1], antes: c.antes, despues: c.despues, tipo: c.tipo, prueba: c.prueba, foto: c.foto ? '/api/correcciones/' + c.id + '/foto' : null, byName: nm.get(c.by_user) || 'Cuenta eliminada', mine, created: c.created, status: c.status, si: t.si, no: t.no, faltan: t.faltan, afuera: t.fuera, mio: mio ? !!mio.ok : null, motivos: t.v.filter(x => !x.ok).map(x => ({ by: x.name, note: x.note })),
    vence: c.status === 'abierta' && k[1] === 'bajo' && !t.no ? c.created + DIAS * 864e5 : null, decided: c.decided, como: c.como, nota: c.nota, regresa: c.status === 'aplicada' && reviewer(u) && ultima(c) });
}
/* Solo se regresa el cambio más reciente: así el valor anterior es de verdad el anterior */
const ultima = c => c.campo === 'pn' && c.de === 'catalogo' ? (c.despues ? (CA.get(c.target).pn || []).some(p => p[0] === c.despues) : !(CA.get(c.target).pn || []).some(p => CA.key(p[0]) === CA.key(c.antes))) : vigente(c) === c.despues;
const vista = (u, l) => { const nm = names(); return l.map(c => ver(c, u, nm)).filter(Boolean); };

module.exports = {
  crear(u, x) {
    const de = String(x.de), k = Object.hasOwn(CAMPOS, de) && Object.hasOwn(CAMPOS[de], String(x.campo)) ? CAMPOS[de][x.campo] : bad('Ese dato no se corrige aquí'), c = { de, target: str(x.id, 64), campo: x.campo, antes: '', despues: str(x.valor, k[2]).replace(/\s+/g, ' ') };
    if (de === 'ficha') { const b = row(c.target, u); if (!b.public || b.confidential) bad('Esta placa es privada: su taller cambia los datos directo'); } else CA.get(c.target);
    if (c.campo === 'pn') { c.antes = str(x.antes, 80); c.despues = c.despues.toUpperCase(); if (!c.antes && !c.despues) bad('Escribe el número'); } else { c.antes = vigente(c); if (!c.despues) bad('Escribe el dato correcto'); }
    if (c.despues === c.antes) bad('Es el mismo dato que ya tiene'); if (k[1] === 'medio' && c.despues && F.key(c.despues).length < 3) bad('Escribe el número completo');
    if (c.campo === 'part') { const o = ocupado(c.target, c.despues); if (o) throw new Fail(409, 'Ya existe otra ficha con ese número', { duplicate: o.id }); }
    if (vigente(c) !== c.antes) throw new Fail(409, c.antes ? 'Ese dato ya cambió. Vuelve a abrir la placa.' : 'Ese número ya está en la lista');
    if (db.get("SELECT 1 FROM correcciones WHERE de=? AND target=? AND campo=? AND antes=? AND despues=? AND status='abierta'", de, c.target, c.campo, c.antes, c.despues)) throw new Fail(409, 'Alguien ya lo propuso: confírmalo en la lista');
    const tipo = PRUEBAS.includes(x.tipo) ? x.tipo : bad('Elige cómo lo sabes'), prueba = str(x.prueba, 400); let url = null;
    if (tipo === 'enlace') { try { url = new URL(prueba); } catch { /* no es un enlace */ } if (!url || !/^https?:$/.test(url.protocol)) bad('Pega el enlace completo, con https://'); } else if (!x.foto && prueba.length < 5) bad('Agrega una foto o explica cómo lo sabes');
    A.limit('corr:' + u.id, 60, 36e5); let foto = null; if (x.foto) { const d = decode(x.foto, true); if (d.buf.length > 6 * 1048576) bad('La foto pesa demasiado'); foto = save(u.org, d.buf, d.ext); }
    const id = uid(); try { db.tx(() => { db.run('INSERT INTO correcciones(id,de,target,campo,antes,despues,tipo,prueba,foto,by_user,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', id, de, c.target, c.campo, c.antes, c.despues, tipo, prueba, foto, u.id, 'abierta', now()); if (de === 'ficha') hecho(u, c.target, 'propuso corregir', k[0].toLowerCase(), id); }); } catch (e) { drop(foto); throw e; }
    return ver(get(id), u, names());
  },
  /* ok: true confirma, false se opone y dice por qué, null retira el voto */
  votar(u, id, x) {
    return db.tx(() => {
      const c = get(id); if (!destino(c, u)) missing(); if (c.by_user === u.id) no('No puedes validar tu propia corrección'); if (c.status !== 'abierta') bad('Esta corrección ya se decidió'); A.limit('voto:' + u.id, 600, 36e5);
      if (x.ok === null) db.run('DELETE FROM correccion_votos WHERE correccion=? AND user=?', id, u.id);
      else { const note = x.ok === true ? '' : str(x.note, 200); if (typeof x.ok !== 'boolean') bad('Confirma o rechaza'); if (!x.ok && note.length < 5) bad('Explica por qué no es correcto'); db.run('INSERT INTO correccion_votos VALUES(?,?,?,?,?) ON CONFLICT(correccion,user) DO UPDATE SET ok=excluded.ok,note=excluded.note,created=excluded.created', id, u.id, x.ok ? 1 : 0, note, now()); }
      decide(id); return ver(get(id), u, names());
    });
  },
  /* Un revisor destraba una disputa o decide mientras hay poca gente. Nunca sobre lo suyo. */
  decidir(u, id, x) {
    if (!reviewer(u)) no(); return db.tx(() => { const c = get(id), nota = str(x.note, 300); if (c.by_user === u.id) no('Otra persona debe revisar tu corrección'); if (c.status !== 'abierta') bad('Esta corrección ya se decidió'); if (typeof x.ok !== 'boolean') bad('Aplica o rechaza'); if (!x.ok && nota.length < 5) bad('Explica por qué no es correcto');
      if (x.ok) aplica(c, 'revisor', u.id); else cierra(id, 'rechazada', 'revisor', u.id, nota); log(u, x.ok ? 'corregir-aplicar' : 'corregir-rechazar', id); return ver(get(id), u, names()); });
  },
  regresar(u, id, x) {
    if (!reviewer(u)) no(); return db.tx(() => { const c = get(id), nota = str(x.note, 300); if (c.status !== 'aplicada') bad('Esa corrección no está aplicada'); if (nota.length < 5) bad('Explica por qué se regresa'); if (!ultima(c)) bad('Hay un cambio más reciente en ese dato: regresa ese primero');
      if (c.campo === 'part' && ocupado(c.target, c.antes)) throw new Fail(409, 'Otra ficha ya usa el número anterior'); const otra = db.get("SELECT 1 FROM correcciones WHERE de=? AND target=? AND campo=? AND status='aplicada' AND id<>?", c.de, c.target, c.campo, id);
      cierra(id, 'revertida', 'revisor', u.id, nota); escribe(c, c.antes, !!otra); if (c.de === 'ficha') hecho(u, c.target, 'regresó', campo(c)[0].toLowerCase() + ': ' + (c.antes || 'sin dato'), id); log(u, 'corregir-regresar', id); return ver(get(id), u, names()); });
  },
  retirar(u, id) { return db.tx(() => { const c = get(id); if (c.by_user !== u.id) no(); if (c.status !== 'abierta') bad('Esta corrección ya se decidió'); db.run('DELETE FROM correcciones WHERE id=?', id); db.run('DELETE FROM eventos WHERE ref=?', id); drop(c.foto); return { ok: true }; }); },
  foto(u, id) { const c = get(id); if (!c.foto || !destino(c, u)) missing(); const e = c.foto.split('.').pop(); return { buf: read(c.foto), type: e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : 'image/jpeg' }; },
  /* De una placa: abiertas primero y después su historial */
  de(u, de, id) { if (de === 'ficha') row(id, u); else CA.get(id); return { items: vista(u, db.all("SELECT * FROM correcciones WHERE de=? AND target=? ORDER BY status<>'abierta',coalesce(decided,created) DESC LIMIT 60", de, String(id))) }; },
  /* Para la página de Comunidad: la más vieja primero, para que ninguna se quede olvidada */
  lista(u) { return { items: vista(u, db.all("SELECT * FROM correcciones WHERE status='abierta' ORDER BY created LIMIT 200")), mias: vista(u, db.all("SELECT * FROM correcciones WHERE by_user=? AND status<>'abierta' ORDER BY decided DESC LIMIT 30", u.id)) }; },
  porVotar: u => db.get("SELECT count(*) AS n FROM correcciones c WHERE status='abierta' AND by_user<>? AND NOT EXISTS(SELECT 1 FROM correccion_votos v WHERE v.correccion=c.id AND v.user=?)", u.id, u.id).n,
  vencer, CAMPOS
};
