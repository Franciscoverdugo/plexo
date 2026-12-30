/* Muestra de calidad: 60 datos al azar que una persona compara con su fuente antes de publicar un lote y cada mes. Más los cuatro indicadores. */
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), CA = require('./catalogo.cjs'), J = JSON.parse, S = JSON.stringify, { Fail, uid } = A, { read, log, str } = P.util, now = () => Date.now(), N = 60;
db.raw.exec(`CREATE TABLE IF NOT EXISTS muestras(id TEXT PRIMARY KEY, alcance TEXT NOT NULL, by_user TEXT NOT NULL, created INTEGER NOT NULL, closed INTEGER, cambiados INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE TABLE IF NOT EXISTS muestra_datos(muestra TEXT NOT NULL REFERENCES muestras(id) ON DELETE CASCADE, n INTEGER NOT NULL, clave TEXT NOT NULL, body TEXT NOT NULL, res TEXT, nota TEXT NOT NULL DEFAULT '', user TEXT, at INTEGER, PRIMARY KEY(muestra,n)) STRICT;`);
const ALCANCE = { mediciones: 'Mediciones de las fichas', catalogo: 'Placas conocidas', fichas: 'Datos y fotos de las fichas', nuevas: 'Solo fichas nuevas', confirmado: 'Lo que confirmó la comunidad' }, RES = ['bien', 'mal', 'peligro'];
const pide = u => { if (!P.util.reviewer(u)) throw new Fail(403, 'No tienes permiso para hacer esto'); }, uno = l => l[Math.floor(Math.random() * l.length)], enc = encodeURIComponent, UNIT = { V: ' V', diodo: ' V', ohm: ' Ω' }, MODO = { V: 'Voltaje', diodo: 'Prueba de diodo', ohm: 'Resistencia' };
const publicas = desde => db.all("SELECT * FROM boards WHERE public=1 AND confidential=0 AND created>?", desde || 0), ficha = b => { const m = J(b.body); return { m, titulo: m.name || m.part, liga: '#/ficha/' + enc(b.id), fuente: m.source ? { de: m.credit || 'la fuente', url: m.source } : null }; };

/* Cada función devuelve todos los datos posibles, o una función que da uno al azar cuando son demasiados */
function mediciones(bs) { const l = []; for (const b of bs) { const f = ficha(b); if (f.m.kind !== 'datos' || !b.file) continue; let d; try { d = J(read(b.file)); } catch { continue; } for (const n of d.nets) if (n.mode !== 'nota') l.push({ clave: b.id + '|' + n.net + '|' + n.mode + '|' + (n.cond || ''), titulo: f.titulo, liga: f.liga, dato: (MODO[n.mode] || n.mode) + ' en ' + n.net + (n.cond ? ' (' + n.cond + ')' : ''), valor: Number.isFinite(n.value) ? n.value + (UNIT[n.mode] || '') : n.text || '', fuente: f.fuente }); } return l; }
function datos(bs) {
  const l = []; for (const b of bs) { const f = ficha(b), x = (c, dato, valor, fuente) => { if (valor) l.push({ clave: b.id + '|' + c, titulo: f.titulo, liga: f.liga, dato, valor: String(valor), fuente: fuente || f.fuente }); };
    x('name', 'Nombre', f.m.name); x('part', 'Número de parte', f.m.part); x('maker', 'Fabricante', f.m.maker); x('license', 'Licencia', f.m.license); for (const p of f.m.pns || []) x('pn' + p.pn, 'Número de placa', p.pn + (p.nota ? ' · ' + p.nota : ''), p.fuente && { de: 'la fuente', url: p.fuente });
    for (const d of db.all('SELECT * FROM docs WHERE board=? AND public=1', b.id)) { const c = d.credit ? J(d.credit) : {}, src = c.page && { de: 'la página de la foto', url: c.page }; l.push({ clave: d.id, titulo: f.titulo, liga: f.liga, dato: d.chip ? 'Foto del chip' : 'Foto', valor: d.chip || d.name, foto: '/api/docs/' + d.id, fuente: src || f.fuente }); if (c.license) x(d.id + 'lic', 'Autor y licencia de «' + d.name + '»', (c.author || 'Sin autor') + ' · ' + c.license, src); } } return l;
}
function catalogo() {
  const c = CA.get(CA.azar()), l = [], x = (dato, valor) => l.push({ clave: c.id + '|' + dato + '|' + valor, dato, valor }); (c.pn || []).forEach(p => x('Número de tarjeta', p[0])); (c.cpu || []).forEach(p => x('Procesador', p[0])); (c.ram || []).forEach(p => x('Memoria', p)); (c.rom || []).forEach(p => x('Tamaño de BIOS', p)); (c.datos || []).forEach(p => x(p[0], p[1])); (c.versiones || []).forEach(v => { const n = (v.find(p => p[0] === 'Versión') || [])[1]; v.filter(p => p[0] !== 'Versión').forEach(p => x(p[0] + (n ? ', versión ' + n : ''), p[1])); }); if (!l.length) x('Nombre', c.maker + ' ' + c.name);
  const d = uno(l), t = c.maker + ' ' + c.name; return Object.assign(d, { titulo: t, liga: '#/conocida/' + enc(c.id), fuente: c.url ? { de: 'la fuente', url: c.url } : c.src[0] && { de: c.src[0].de, url: c.src[0].url }, buscar: t + ' ' + d.valor });
}
function confirmado() {
  const l = []; for (const c of db.all("SELECT c.* FROM contribs c JOIN boards b ON b.id=c.board WHERE b.public=1 AND b.confidential=0 AND c.status='publicado' AND c.kind IN('lectura','componente','version')")) { const b = db.get('SELECT * FROM boards WHERE id=?', c.board), f = ficha(b), p = J(c.body).payload, pt = c.kind === 'lectura' && P.util.pointOf(b, p.pointId); l.push({ clave: c.id, titulo: f.titulo, liga: f.liga, dato: c.kind === 'lectura' ? 'Medición de ' + (pt ? pt.name + (pt.condition ? ' (' + pt.condition + ')' : '') : p.pointId) : c.kind === 'version' ? 'Número de placa' : 'Pieza señalada', valor: c.kind === 'lectura' ? (Number.isFinite(p.value) ? p.value + (pt && UNIT[pt.mode] || '') : p.text) : p.pn || p.t, fuente: null }); }
  for (const c of db.all("SELECT * FROM correcciones WHERE status='aplicada' AND despues<>''")) l.push({ clave: c.id, titulo: c.target, liga: (c.de === 'ficha' ? '#/ficha/' : '#/conocida/') + enc(c.target), dato: 'Corrección aceptada', valor: c.despues, fuente: c.tipo === 'enlace' ? { de: 'la prueba', url: c.prueba } : null }); return l;
}
const nuevasDesde = () => (db.get("SELECT max(closed) AS t FROM muestras WHERE alcance IN('nuevas','fichas') AND closed IS NOT NULL") || {}).t || 0;
function saca(alcance, cuantos, ya) {
  const out = [], usa = d => { if (!ya.has(d.clave)) { ya.add(d.clave); out.push(d); } };
  if (alcance === 'catalogo') { if (CA.azar()) for (let i = 0; i < cuantos * 20 && out.length < cuantos; i++) usa(catalogo()); return out; }
  const l = alcance === 'mediciones' ? mediciones(publicas()) : alcance === 'fichas' ? datos(publicas()) : alcance === 'nuevas' ? (b => mediciones(b).concat(datos(b)))(publicas(nuevasDesde())) : confirmado();
  for (let i = l.length - 1; i >= 0 && out.length < cuantos; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; usa(l[i]); } return out;
}
/* Tasa de error más alta que todavía es creíble (95 %) si se hallaron k errores en n datos */
function tope(k, n) { if (!n) return 1; if (k >= n) return 1; const F = p => { let t = (1 - p) ** n, s = t; for (let i = 1; i <= k; i++) { t *= (n - i + 1) / i * p / (1 - p); s += t; } return s; }; let a = 0, b = 1; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (F(m) > .05) a = m; else b = m; } return b; }
function veredicto(m, l) {
  const n = l.length, listos = l.filter(x => x.res).length, mal = l.filter(x => x.res === 'mal').length, peligro = l.filter(x => x.res === 'peligro').length, k = mal + peligro, r = { total: n, listos, mal, peligro, tope: listos ? Math.ceil(tope(k, listos) * 1000) / 10 : null };
  r.dice = peligro || k >= 3 ? 'no' : listos < n ? 'falta' : k ? 'corrige' : n < N ? 'chica' : 'pasa'; return r;
}
const fila = m => { const l = db.all('SELECT * FROM muestra_datos WHERE muestra=? ORDER BY n', m.id); return { id: m.id, alcance: m.alcance, nombre: ALCANCE[m.alcance], created: m.created, closed: m.closed, cambiados: m.cambiados, res: veredicto(m, l), l }; };
const busca = id => db.get('SELECT * FROM muestras WHERE id=?', String(id)) || (() => { throw new Fail(404, 'No se encontró'); })();
const completa = m => { const { l, ...f } = fila(m); return Object.assign(f, { items: l.map(x => Object.assign(J(x.body), { n: x.n, res: x.res, nota: x.nota })) }); };
module.exports = {
  tope, veredicto,
  resumen(u) {
    pide(u); const vieja = db.get("SELECT min(created) AS t FROM (SELECT min(created) AS created FROM correcciones WHERE status='abierta' UNION ALL SELECT min(c.created) FROM contribs c JOIN boards b ON b.id=c.board WHERE c.status='revision' AND b.public=1)").t, c = db.get("SELECT count(*) AS n, coalesce(sum(c.status='publicado'),0) AS si FROM contribs c JOIN boards b ON b.id=c.board WHERE b.public=1 AND c.kind IN('lectura','componente','version') AND c.status IN('publicado','revision')"), esperan = db.get("SELECT (SELECT count(*) FROM correcciones WHERE status='abierta' AND created<?)+(SELECT count(*) FROM contribs c JOIN boards b ON b.id=c.board WHERE c.status='revision' AND b.public=1 AND c.created<?) AS n", now() - 7 * 864e5, now() - 7 * 864e5).n;
    return { espera: vieja ? Math.floor((now() - vieja) / 864e5) : null, atrasadas: esperan, aportes: c.n, confirmados: c.si, regresadas: db.get("SELECT count(*) AS n FROM correcciones WHERE status='revertida' AND decided>?", now() - 30 * 864e5).n, alcances: ALCANCE, muestras: db.all('SELECT * FROM muestras ORDER BY created DESC LIMIT 24').map(m => { const { l, ...f } = fila(m); return f; }) };
  },
  /* Si ya hay una sin terminar se continúa esa: no se puede tirar una muestra porque salió mal */
  crear(u, x) {
    pide(u); const a = Object.hasOwn(ALCANCE, String(x.alcance)) ? x.alcance : null; if (!a) throw new Fail(400, 'Elige qué revisar'); const abierta = db.get('SELECT * FROM muestras WHERE alcance=? AND closed IS NULL', a); if (abierta) return completa(abierta);
    const l = saca(a, N, new Set()); if (!l.length) throw new Fail(400, a === 'nuevas' ? 'No hay fichas nuevas desde la última muestra' : a === 'confirmado' ? 'La comunidad todavía no ha confirmado datos' : 'No hay datos que revisar'); const id = uid();
    db.tx(() => { db.run('INSERT INTO muestras(id,alcance,by_user,created) VALUES(?,?,?,?)', id, a, u.id, now()); l.forEach((d, i) => db.run('INSERT INTO muestra_datos(muestra,n,clave,body) VALUES(?,?,?,?)', id, i + 1, d.clave, S(d))); }); log(u, 'muestra', id); return completa(busca(id));
  },
  ver(u, id) { pide(u); return completa(busca(id)); },
  marcar(u, id, x) {
    pide(u); return db.tx(() => {
      const m = busca(id), n = Number(x.n), d = db.get('SELECT * FROM muestra_datos WHERE muestra=? AND n=?', m.id, Number.isInteger(n) ? n : 0); if (!d) throw new Fail(404, 'No se encontró'); if (m.closed) throw new Fail(400, 'Esta muestra ya se cerró'); const nota = str(x.nota, 300);
      /* Lo que no se puede comprobar se cambia por otro dato y se cuenta aparte */
      if (x.res === 'nose') { const ya = new Set(db.all('SELECT clave FROM muestra_datos WHERE muestra=?', m.id).map(y => y.clave)), o = saca(m.alcance, 1, ya)[0]; if (!o) throw new Fail(400, 'Ya no hay otro dato para cambiarlo'); db.run("UPDATE muestra_datos SET clave=?,body=?,res=NULL,nota='',user=NULL,at=NULL WHERE muestra=? AND n=?", o.clave, S(o), m.id, n); db.run('UPDATE muestras SET cambiados=cambiados+1 WHERE id=?', m.id); return completa(busca(id)); }
      if (!RES.includes(x.res)) throw new Fail(400, 'Elige un resultado'); if (x.res !== 'bien' && nota.length < 5) throw new Fail(400, 'Escribe qué está mal para poder corregir la causa'); db.run('UPDATE muestra_datos SET res=?,nota=?,user=?,at=? WHERE muestra=? AND n=?', x.res, x.res === 'bien' ? '' : nota, u.id, now(), m.id, n); return completa(busca(id));
    });
  },
  cerrar(u, id) { pide(u); const m = busca(id), r = fila(m).res; if (m.closed) throw new Fail(400, 'Esta muestra ya se cerró'); if (r.dice === 'falta') throw new Fail(400, 'Faltan datos por revisar'); db.run('UPDATE muestras SET closed=? WHERE id=?', now(), m.id); log(u, 'muestra-cerrar', m.id); return completa(busca(id)); }
};
