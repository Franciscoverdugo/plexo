/* Reconocer una pieza por lo que trae impreso. La foto espera en memoria a que la Mac la lea; aquí solo se cruza el texto con la base.
   Aprende de lo que configuran los técnicos en placas públicas: qué letras salieron y qué pieza era. Lo aprendido se lee de la marca viva:
   si alguien la corrige, le pone su número o la rechazan, lo aprendido cambia con ella.
   node server/reconocer.cjs clave   crea la clave del lector y la escribe una sola vez */
'use strict';
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs'), AJ = require('./ajustes.cjs'), R = require('./rotulo.cjs'), { Fail } = A;
db.raw.exec('CREATE TABLE IF NOT EXISTS rotulos(texto TEXT NOT NULL, comp TEXT NOT NULL REFERENCES contribs(id) ON DELETE CASCADE, by_user TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(texto,comp)) STRICT');
const hash = s => crypto.createHash('sha256').update(s).digest(), CADA = 6e5, VIVO = 45e3, TARDA = 12e3, SEGURO = 6, POSIBLE = 4.6;
let visto = 0; const cola = [], esperan = [], curso = new Map(), leidos = new Map();
const activo = () => esperan.length > 0 || Date.now() - visto < VIVO;
function clave() { const k = crypto.randomBytes(32).toString('base64url'); AJ.pon('lector', hash(k).toString('hex')); return k; }
/* El lector llama con su clave: entrega lo leído y se queda esperando la siguiente foto */
function permiso(cab, ip) {
  const h = AJ.lee('lector'), k = /^Bearer ([\w-]{20,100})$/.exec(cab || ''); if (!h || !k || !crypto.timingSafeEqual(hash(k[1]), Buffer.from(h, 'hex'))) { A.limit('lec:' + ip, 20, 9e5); throw new Fail(401, 'Clave del lector no válida'); }
}
function lector(cab, b, ip, cerrado) {
  permiso(cab, ip);
  visto = Date.now(); const t = curso.get(b.id); if (t) { curso.delete(b.id); t.ok(limpia(b.r)); }
  while (cola.length) { const s = cola.shift(); if (s.vivo) { curso.set(s.id, s); return Promise.resolve({ id: s.id, b64: s.b64 }); } }
  return new Promise(ok => { const e = { ok: r => { clearTimeout(x); const i = esperan.indexOf(e); if (i >= 0) esperan.splice(i, 1); visto = Date.now(); ok(r); } }, x = setTimeout(() => e.ok({}), 25000); esperan.push(e); cerrado(() => { if (esperan.includes(e)) e.ok({}); }); });
}
const limpia = r => (Array.isArray(r) ? r : []).slice(0, 12).map(x => ({ l: (Array.isArray(x && x.l) ? x.l : []).slice(0, 40).map(y => ({ t: (Array.isArray(y && y.t) ? y.t : []).slice(0, 3).map(s => String(s).slice(0, 60)), c: Math.max(0, Math.min(1, Number(y && y.c) || 0)) })).filter(y => y.t.length) }));
/* Todo lo que tiene nombre: catálogo, fichas de la comunidad y piezas ya ubicadas en placas del sistema */
let ix = null, ixT = 0;
function indice() {
  if (ix && Date.now() - ixT < CADA) return ix; const PN = require('./partes.cjs'), l = [], ya = new Set(), pon = p => { l.push(p); ya.add(R.llave(p.name)); };
  for (const r of require('./componentes.cjs').nombres()) pon({ name: r.name, maker: r.maker, desc: r.desc, pins: r.n, cat: r.id, lib: r.lib, form: r.form, hoja: !!r.sheet, url: r.sheet || '' });
  for (const r of db.all(`SELECT name,maker,what,sheet,num,fam FROM pn WHERE ${PN.PUBLICA}`)) pon({ name: r.name, maker: r.maker, desc: r.what, pins: r.num || 0, form2: /^f:/.test(r.fam) ? r.fam.slice(2) : '', hoja: !!r.sheet, url: r.sheet || '' });
  for (const b of db.all("SELECT body FROM boards WHERE org='sistema' AND public=1")) for (const f of JSON.parse(b.body).map || []) for (const m of f.marks) if (/\d/.test(m.t) && !/^J\w?\d+$/.test(m.t) && !ya.has(R.llave(m.t))) pon({ name: m.t, maker: m.maker, desc: m.what, pins: 0 });
  for (const x of require('./fabricante.cjs').extras()) if (!ya.has(x.k)) pon({ name: x.nombre, maker: x.maker, desc: x.que, pins: x.pines, hoja: true, url: x.url });
  ix = R.armar(l); ixT = Date.now(); return ix;
}
/* Con dos placas y dos personas de acuerdo, un texto ya enseña qué pieza es. Con una sola, solo se propone como posible y si coinciden dos textos:
   así no se aprenden fechas ni lotes. Si el mismo texto salió con piezas distintas, no cuenta. */
function aprendido(T) {
  const out = new Map(), hits = new Map(); for (const [t, { c }] of T) {
    const G = new Map(); for (const r of db.all("SELECT c.id,c.board,c.by_user,json_extract(c.body,'$.payload') AS p FROM rotulos r JOIN contribs c ON c.id=r.comp WHERE r.texto=? AND c.status IN ('publicado','revision') ORDER BY c.created DESC LIMIT 200", t)) {
      const p = JSON.parse(r.p), name = p.solo || !/\d/.test(p.t) ? '' : p.t, what = GENERICA.test(p.what || '') ? '' : p.what || ''; if (!name && !what) continue; const v = db.all('SELECT user,ok FROM verdicts WHERE contrib=?', r.id); if (v.filter(x => !x.ok).length > v.filter(x => x.ok).length) continue;
      const k = name ? R.llave(name) : 'f:' + what, e = G.get(k) || { m: { name, what, maker: p.maker || '', tipo: p.tipo || '', form2: '' }, b: new Set(), u: new Set() }; e.b.add(r.board); e.u.add(r.by_user); v.forEach(x => { if (x.ok) e.u.add(x.user); }); if (!e.m.form2 && p.pack) e.m.form2 = require('./componentes.cjs').formaDe(p.pack); G.set(k, e);
    }
    const l = [...G.values()].sort((a, b) => b.b.size - a.b.size), x = l[0]; if (!x) continue; const n = x.b.size, otros = l.slice(1).reduce((a, y) => a + y.b.size, 0), s = n >= 2 && x.u.size >= 2 && otros * 4 <= n ? Math.min(9, 5.5 + n * .5)  : !otros && t.length >= 4 ? 5.4 : 0; if (!s) continue;
    const k = x.m.name ? R.llave(x.m.name) : 'f:' + x.m.what; if (s === 5.4) { const z = hits.get(k) || []; z.push(t); hits.set(k, z); if (z.length < 2 || !z.some(q => q.length >= 5)) continue; } const f = s * (.55 + .45 * c); if (!out.has(k) || out.get(k).s < f) out.set(k, { ...x.m, s: f });
  } return [...out.values()];
}
const GENERICA = /^(capacitor|resistencia|bobina|diodo|transistor|chip|conector|componente|otro)?$/i;
/* dos: la foto muestra una pieza de dos terminales; un chip de varias patas ya no puede ser, salvo que se lea completo */
function propone(lect, pines, dos) {
  const I = indice(), J = new Map(), pon = (p, s) => { const k = p.name ? R.llave(p.name) : 'f:' + p.what, e = J.get(k); if (!e) { J.set(k, { name: p.name, maker: p.maker || '', desc: p.desc || '', pines: p.pins || 0, hoja: !!p.hoja, form: p.form2 || '', what: p.what || '', tipo: p.tipo || '', cat: [], s }); return; } e.s = Math.max(e.s, s); e.hoja = e.hoja || !!p.hoja; e.form = e.form || p.form2 || ''; e.what = e.what || p.what || ''; e.tipo = e.tipo || p.tipo || ''; if (!e.maker) e.maker = p.maker || ''; };
  const A2 = aprendido(R.textos(lect, 3)); for (const { p, s } of R.buscar(I, lect, { pines })) { if (s < POSIBLE - 1) break; pon(p, s); if (p.cat) J.get(R.llave(p.name)).cat.push({ id: p.cat, lib: p.lib || '', form: p.form || '' }); if (J.size > 12) break; }
  /* Una marca corta que está en la hoja de un fabricante. Se repite entre piezas, así que solo se propone; con tres letras o menos, o si parece fecha («9538»), solo si también coinciden las patas */
  const vis = new Map(); lect.forEach(r => r.l.forEach(x => { const t = R.llave(x.t[0]); if (t.length > 1 && t.length < 8 && x.c >= .4) vis.set(t, Math.max(x.c, vis.get(t) || 0)); }));
  for (const [t, c] of vis) { if (R.referencia(t)) continue; const L = require('./fabricante.cjs').marcas(t, pines).filter(m => (t.length > 3 && !/^\d{4}$/.test(t)) || (pines && m.pines === pines)).slice(0, 3); L.forEach((m, i) => { const q = I.lista.find(q => q.name === m.name), s = Math.min(5.9, (pines && m.pines === pines ? 5.8 : 5.1) * (.8 + .2 * c)) - i * .05; pon(q || { name: m.name, pins: m.pines, hoja: true }, s); const e = J.get(R.llave(m.name)); e.marca = m.marca; if (q && q.cat && !e.cat.length) e.cat.push({ id: q.cat, lib: q.lib || '', form: q.form || '' }); }); }
  for (const { s, ...m } of A2) { if (!m.name) { pon(m, s); continue; } const { name } = m, q = I.lista.find(q => R.llave(q.name) === R.llave(name)), p = q ? { ...q, form2: q.form2 || m.form2, what: m.what, tipo: m.tipo } : m; pon(p, s); if (p.cat && !J.get(R.llave(name)).cat.length) J.get(R.llave(name)).cat.push({ id: p.cat, lib: p.lib || '', form: p.form || '' }); }
  const l = [...J.values()].filter(x => x.s >= POSIBLE && !(dos && x.pines > 3 && x.s < SEGURO + 1)).sort((a, b) => b.s - a.s).slice(0, 3); return l.map((x, i) => ({ name: x.name, maker: x.maker, desc: x.desc, pines: x.pines, hoja: x.hoja, form: x.form, what: x.what, tipo: x.tipo, ...(x.marca ? { marca: x.marca } : {}), cat: x.cat.slice(0, 6), seguro: x.s >= SEGURO && (i > 0 || !l[1] || x.s - l[1].s >= .5) && i === 0 }));
}
/* Lo que dice, para escribirlo tal cual si la pieza no está en la base: el renglón más claro que parece número de parte */
const dice = lect => { const V = new Map(); lect.forEach(r => r.l.forEach(x => { const t = x.t[0].trim(), k = R.llave(t); if (x.c >= .5 && k.length >= 5 && k.length <= 20 && (k.match(/\d/g) || []).length >= 3 && !R.referencia(k) && /^[\x20-\x7e]+$/.test(t)) V.set(k, { t, n: ((V.get(k) || {}).n || 0) + x.c }); })); if (!V.size) /* un código corto como «R172» también sirve: así lo imprimen muchos MOSFET */ lect.forEach(r => r.l.forEach(x => { const t = x.t[0].trim(), k = R.llave(t); if (x.c >= .5 && /^[A-Z]{1,2}\d{3}$/.test(k) && /^[\x20-\x7e]+$/.test(t)) V.set(k, { t, n: ((V.get(k) || {}).n || 0) + x.c }); })); const b = [...V.values()].sort((a, c) => c.n - a.n)[0]; return b && b.n >= 1.5 ? b.t.slice(0, 40) : ''; };
/* Cuando no la conocemos: los renglones que se leen claro, en su orden. Los que parecen fecha o lote («N106»: año 1, semana 06) van al final y así se dice. */
const LOTE = /^[A-Z]{0,2}\d(0[1-9]|[1-4]\d|5[0-3])[A-Z]?$/;
function renglones(lect) {
  const V = new Map(); lect.forEach(r => r.l.forEach((x, i) => { const t = x.t[0].trim(), k = R.llave(t); if (x.c < .5 || k.length < 3 || k.length > 20 || !/\d/.test(k) || !/^[\x20-\x7e]+$/.test(t)) return; const e = V.get(k) || { t: t.replace(/^[^\w]+|[^\w]+$/g, ''), k, n: 0, i: 0 }; e.n++; e.i += i; V.set(k, e); }));
  return [...V.values()].filter(e => e.n >= 2).map(e => ({ t: e.t.slice(0, 40), n: e.n, i: e.i / e.n, lote: LOTE.test(e.k) })).sort((a, b) => b.n - a.n).slice(0, 4).sort((a, b) => a.lote - b.lote || a.i - b.i).slice(0, 3).map(({ t, lote }) => ({ t, lote }));
}
async function reconocer(u, b) {
  if (!activo()) return { activo: false, items: [] }; A.limit('rec:' + u.id, 240, 36e5); const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]{100,900000})$/.exec(String(b.foto || '')); if (!m) throw new Fail(400, 'No se pudo leer ese recorte'); if (cola.length >= 20) return { activo: false, items: [] };
  const id = A.uid(), s = { id, b64: m[1], vivo: true }, lect = await new Promise(ok => { const x = setTimeout(() => fin(null), TARDA), fin = r => { clearTimeout(x); s.vivo = false; curso.delete(id); s.b64 = ''; ok(r); }; s.ok = fin; const e = esperan.shift(); if (e) { curso.set(id, s); e.ok({ id, b64: s.b64 }); } else cola.push(s); });
  if (!lect) { const i = cola.indexOf(s); if (i >= 0) cola.splice(i, 1); return { activo: false, items: [] }; } const n = Number(b.pines), dos = b.dos === true, items = propone(lect, n > 1 && n < 1000 ? n : 0, dos), val = R.valores(lect, { dos, franja: b.franja === true, soloClave: !dos });
  for (const [k, x] of leidos) if (x.t < Date.now() - 18e5 || leidos.size > 500) leidos.delete(k); leidos.set(id, { t: Date.now(), u: u.id, textos: val ? [] : [...R.textos(lect, 3).keys()].filter(t => t.length < 5 || !R.referencia(t)).slice(0, 24) }); const d = dice(lect), k = R.llave(d); return { activo: true, id, dos, lineas: val ? [] : renglones(lect), ...(val ? { valor: val } : {}), dice: val || items.some(x => R.llave(x.name).includes(k)) ? '' : d, items };
}
/* Al guardar la pieza se anota qué decía. Solo de placas públicas. */
function aprende(u, id, comp) { const x = leidos.get(String(id || '')); if (!x || x.u !== u.id) return; leidos.delete(id); db.run('DELETE FROM rotulos WHERE comp=?', comp); for (const t of x.textos) db.run('INSERT OR IGNORE INTO rotulos VALUES(?,?,?,?)', t, comp, u.id, Date.now()); }
const olvida = user => db.run('DELETE FROM rotulos WHERE by_user=?', user);
module.exports = { renglones, olvida, indice, aprendido, clave, permiso, lector, reconocer, aprende, propone, dice, activo };
if (require.main === module) { if (process.argv[2] === 'clave') process.stdout.write(clave() + '\n'); else console.error('Uso: node server/reconocer.cjs clave'); db.raw.close(); }
