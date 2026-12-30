/* Catálogo de placas conocidas: equipos que existen y sus números de tarjeta, aunque nadie haya hecho su ficha. De solo lectura; se arma con tools/catalogo.py.
   No va en /api/state ni se cuenta como fichas: se consulta aparte y solo lo que se busca. */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite'), app = require('./db.cjs'), A = require('./auth.cjs');
const FILE = path.join(__dirname, '../fuentes/catalogo/catalogo.db'), db = fs.existsSync(FILE) ? new DatabaseSync(FILE, { readOnly: true }) : null, J = JSON.parse, q = s => db.prepare(s);
const CLASES = ['Laptop', 'PC', 'Celular', 'Router', 'Servidor'], COLS = 'p.id,p.clase,p.maker,p.name,p.lugar,p.vistas';
const S = db && { exact: q(`SELECT ${COLS},c.tipo,c.texto FROM claves c JOIN placas p ON p.id=c.id WHERE c.k=? ORDER BY c.tipo='alias',p.lugar LIMIT ?`), prefix: q(`SELECT ${COLS},c.tipo,c.texto FROM claves c JOIN placas p ON p.id=c.id WHERE c.k>=? AND c.k<? ORDER BY p.lugar LIMIT ?`),
  text: q(`SELECT ${COLS} FROM texto t JOIN placas p ON p.id=t.id WHERE texto MATCH ? ORDER BY p.lugar LIMIT ?`), get: q(`SELECT ${COLS},p.body FROM placas p WHERE p.id=?`), clase: q(`SELECT ${COLS} FROM placas p WHERE p.clase=? ORDER BY p.lugar LIMIT ?`) };
const info = db ? Object.fromEntries(q('SELECT k,v FROM info').all().map(r => [r.k, r.v])) : { total: '0', numeros: '0', fuentes: '{}' }, FUENTES = J(info.fuentes);
const key = s => String(s || '').normalize('NFD').replace(/\+/g, 'plus').toUpperCase().replace(/[^A-Z0-9]/g, '');

/* Fichas públicas por nombre o número, para mandar a la ficha en vez de ofrecer empezarla */
let fichas = null, hasta = 0;
function ficha(r) {
  if (!fichas || Date.now() > hasta) { fichas = new Map(); hasta = Date.now() + 6e4; for (const b of app.all("SELECT id,pn,json_extract(body,'$.name') AS name FROM boards WHERE public=1 AND confidential=0")) for (const k of [key(b.pn), key(b.name)]) if (k.length > 3 && !fichas.has(k)) fichas.set(k, b.id); }
  return fichas.get(key(r.name)) || fichas.get(key(r.maker + r.name)) || null;
}
/* Correcciones aceptadas por la comunidad: se aplican al leer; el archivo del catálogo no se toca */
let cambios = null;
const olvida = () => { cambios = null; fichas = null; };
function corregidas() {
  if (cambios) return cambios; cambios = new Map(); for (const c of app.all("SELECT target,campo,antes,despues FROM correcciones WHERE de='catalogo' AND status='aplicada' ORDER BY decided,rowid")) { const x = cambios.get(c.target) || cambios.set(c.target, { pn: [] }).get(c.target); if (c.campo === 'pn') x.pn.push([c.antes, c.despues]); else x[c.campo] = c.despues; } return cambios;
}
const corrige = r => { const c = corregidas().get(r.id); return c ? Object.assign({}, r, c.name && { name: c.name }, c.maker && { maker: c.maker }) : r; };
/* Un número corregido ya no viene de los reportes: se guarda con 0 equipos */
const numeros = (id, l) => { const c = corregidas().get(id); if (!c || !c.pn.length) return l; const o = (l || []).slice(); for (const [a, d] of c.pn) { const i = a ? o.findIndex(x => x[0] === a) : -1; if (a && i < 0) continue; if (i < 0) o.push([d, 0]); else if (d) o[i] = [d, 0]; else o.splice(i, 1); } return o; };
/* Lo corregido también se encuentra; lo que se quitó deja de encontrarse por ese número */
function porCorreccion(k) { const l = []; for (const [id, c] of corregidas()) { const r = S.get.get(id); if (!r) continue; const x = corrige(r), pn = (numeros(id, J(r.body).pn) || []).find(p => p[1] === 0 && key(p[0]).startsWith(k)); if (pn) l.push(Object.assign({}, r, { tipo: 'placa', texto: pn[0] })); else if ((c.name || c.maker) && (key(x.name).startsWith(k) || key(x.maker + x.name).startsWith(k))) l.push(r); } return l; }
const quitada = r => r.tipo === 'placa' && r.texto && corregidas().has(r.id) && !(numeros(r.id, J(S.get.get(r.id).body).pn) || []).some(p => key(p[0]) === key(r.texto)) && corregidas().get(r.id).pn.some(p => key(p[0]) === key(r.texto));
const sale = r0 => { const r = corrige(r0), o = { id: r.id, clase: r.clase, maker: r.maker, name: r.name, vistas: r.vistas }; if (r.texto && r.tipo !== 'nombre') Object.assign(o, { por: r.tipo, texto: r.texto }); const f = ficha(r); if (f) o.ficha = f; return o; };

function search(text, max = 24) {
  const raw = String(text || '').trim().slice(0, 80), k = key(raw), out = new Map(), add = rows => rows.forEach(r => { if (out.size < max && !out.has(r.id) && !quitada(r)) out.set(r.id, r); });
  if (!db || k.length < 2) return [];
  if (k.length > 2) add(porCorreccion(k)); add(S.exact.all(k, max));
  /* Lenovo escribe el tipo (4 caracteres) seguido de la configuración: 20L5S01500 es un 20L5 */
  if (!out.size && /^\d[0-9A-Z]{6,9}$/.test(k)) add(S.exact.all('MT' + k.slice(0, 4), max));
  if (k.length > 2) add(S.prefix.all(k, k + '\uffff', max));
  const w = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
  if (w.length && out.size < max) add(S.text.all(w.map(x => `"${x}"*`).join(' '), max));
  /* Una palabra suelta que sea número de tarjeta: «placa Dell 0J0JFW» */
  if (!out.size) for (const x of raw.split(/[\s,;]+/).map(key)) if (x.length > 3 && /\d/.test(x)) add(S.exact.all(x, max));
  return [...out.values()].map(sale);
}
function get(id) {
  const r = db && S.get.get(String(id)); if (!r) throw new A.Fail(404, 'No se encontró esa placa'); const b = J(r.body), x = corrige(r), req = pedida(x.maker + ' ' + x.name) || pedida(r.maker + ' ' + r.name), pn = numeros(r.id, b.pn);
  return Object.assign(sale(r), b, pn && { pn }, { lugar: r.lugar, src: (b.src || []).map(s => FUENTES[s]).filter(Boolean), pedidos: req ? app.get('SELECT count(*) AS n FROM votes WHERE request=?', req.id).n : 0 });
}
const original = id => { const r = S.get.get(String(id)); return r.maker + ' ' + r.name; };
const pedida = part => app.all("SELECT id,json_extract(body,'$.part') AS part FROM requests").find(r => key(r.part) === key(part));
/* Pedir una ficha: una sola solicitud por equipo; las demás personas se suman */
function pedir(u, id) {
  const c = get(id); if (c.ficha) throw new A.Fail(409, 'Esa placa ya tiene ficha'); A.limit('req:' + u.id, 20, 36e5); const part = (c.maker + ' ' + c.name).slice(0, 80);
  return app.tx(() => { let r = pedida(part) || pedida(original(id)), rid = r && r.id; if (!rid) { rid = require('crypto').randomUUID(); app.run('INSERT INTO requests VALUES(?,?,?,?)', rid, u.id, JSON.stringify({ part, vehicle: c.clase, need: 'Todavía no tiene ficha. Hacen falta fotos de la placa y mediciones de una que funcione.', reward: 0 }), Date.now()); } app.run('INSERT OR IGNORE INTO votes VALUES(?,?)', rid, u.id); return { ok: true, pedidos: app.get('SELECT count(*) AS n FROM votes WHERE request=?', rid).n }; });
}
const lista = () => ({ total: Number(info.total), numeros: Number(info.numeros), fuentes: Object.values(FUENTES), clases: CLASES.map(c => ({ clase: c, total: Number(info['clase:' + c] || 0), items: db ? S.clase.all(c, 40).map(sale) : [] })).filter(c => c.total) });
const azar = () => { const r = db && db.prepare('SELECT id FROM placas ORDER BY random() LIMIT 1').get(); return r && r.id; };
module.exports = { azar, search, get, pedir, lista, key, olvida };
