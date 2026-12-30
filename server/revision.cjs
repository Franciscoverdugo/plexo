/* La revisión de un proyecto: zonas, puntos y dónde se alimenta. Es tan privada como el proyecto; las lecturas siguen en `readings`.
   Lo que la placa ya sabe (valores, fallas comunes, hojas de datos) vuelve como puntos sugeridos. */
'use strict';
const db = require('./db.cjs'), A = require('./auth.cjs'), P = require('./app.cjs'), F = require('../js/ficha.js'), D = require('../js/diario.js'), T = require('../js/taller.js'), S = require('../js/sintomas.js'), E = require('../js/encapsulado.js'), AV = require('./averias.cjs');
const { str, num, at, row } = P.util, { Fail } = A, J = JSON.parse;
db.raw.exec('CREATE TABLE IF NOT EXISTS revisiones(unit TEXT PRIMARY KEY REFERENCES units(id) ON DELETE CASCADE, n INTEGER NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL) STRICT');
const ID = /^[\w-]{1,40}$/, OFF = ['ohm', 'diodo', 'cont', 'F'], ON = ['V', 'Vca', 'Hz'], pos = p => { const q = at(p); return q && q.every(v => v >= 0 && v <= 30000) ? q.map(v => Math.round(v * 10) / 10) : null; }, lim = (v, a, b) => Math.min(b, Math.max(a, v));
const vacia = () => ({ zonas: [], dejadas: [], off: [], on: [], tierra: {}, ali: null });
function limpia(x) {
  x = x && typeof x === 'object' ? x : {}; const lista = (l, n) => (Array.isArray(l) ? l : []).slice(0, n), doc = d => str(d, 60);
  const punto = modos => p => { const q = p && pos(p.at); if (!q || !ID.test(p.id || '')) return null; const e = p.exp && typeof p.exp === 'object' ? { value: num(p.exp.value), min: num(p.exp.min), max: num(p.exp.max), text: str(p.exp.text, 20) } : null; return { id: p.id, doc: doc(p.doc), at: q, t: str(p.t, 80) || 'Punto', mode: modos.includes(p.mode) ? p.mode : modos[0], ...(ID.test(p.comp || '') ? { comp: p.comp } : {}), ...(str(p.pza, 60) ? { pza: str(p.pza, 60) } : {}), ...(str(p.pid, 160) ? { pid: str(p.pid, 160) } : {}), ...(e && (e.value !== null || e.min !== null || e.max !== null || e.text) ? { exp: e, src: str(p.src, 80) } : {}), ...(typeof p.mal === 'boolean' ? { mal: p.mal } : {}) }; };
  const tierra = {}; Object.entries(x.tierra && typeof x.tierra === 'object' ? x.tierra : {}).slice(0, 20).forEach(([k, v]) => { const q = pos(v); if (q && k.length <= 60 && k !== '__proto__') tierra[k] = q; });
  const a = x.ali && typeof x.ali === 'object' ? x.ali : null;
  return { zonas: lista(x.zonas, 40).map(z => { const q = z && pos(z.at), w = z && num(z.w), h = z && num(z.h); return q && w > 0 && h > 0 && ID.test(z.id || '') ? { id: z.id, doc: doc(z.doc), n: str(z.n, 30) || 'Zona', c: lim(Math.round(num(z.c) || 0), 0, 5), at: q, w: Math.min(w, 30000), h: Math.min(h, 30000) } : null; }).filter(Boolean), dejadas: lista(x.dejadas, 200).map(d => str(d, 200)).filter(Boolean), off: lista(x.off, 300).map(punto(OFF)).filter(Boolean), on: lista(x.on, 300).map(punto(ON)).filter(Boolean), tierra, ali: a ? { doc: doc(a.doc), r: pos(a.r), n: pos(a.n), v: lim(num(a.v) || 0, 0, 1000), a: lim(num(a.a) || 0, 0, 100) } : null };
}
const de = id => { const r = db.get('SELECT * FROM revisiones WHERE unit=?', id); return r ? { n: r.n, body: Object.assign(vacia(), J(r.body)) } : { n: 0, body: vacia() }; };

/* ---------- lo que la placa ya sabe ---------- */
/* Un renglón por punto y tipo de medición: cuánto debe dar, quién lo dice y junto a qué pieza está */
function sabido(b) {
  const m = J(b.body), out = [], lec = db.all("SELECT * FROM contribs WHERE board=? AND kind='lectura' AND status IN('publicado','revision')", b.id).map(c => ({ id: c.id, kind: 'lectura', status: c.status, by: c.by_user, created: c.created, payload: J(c.body).payload })), marcas = db.all("SELECT * FROM contribs WHERE board=? AND kind='componente' AND status NOT IN('privado','devuelto')", b.id).map(c => ({ id: c.id, p: J(c.body).payload })), por = new Map(); lec.forEach(l => { const k = l.payload.pointId; if (!por.has(k)) por.set(k, []); por.get(k).push(l); });
  const valor = (id, dato) => { const l = por.get(id) || [], c = F.consensus({ id }, l); if (c.people) return { exp: { value: c.median }, src: c.people === 1 ? 'Confirmado por 1 persona' : 'Confirmado por ' + c.people + ' personas', peso: 3 }; if (dato) return dato; const s = l.filter(y => y.payload.state === 'buena' && Number.isFinite(y.payload.value)); return s.length ? { exp: { value: s[s.length - 1].payload.value }, src: 'Lo midió una persona, falta confirmar', peso: 1 } : null; };
  const mapa = (m.map || []).flatMap(f => f.marks.map(k => Object.assign({ doc: f.doc }, k))).filter(k => !k.tierra), rojas = new Map(marcas.filter(k => k.p.red).map(k => [k.p.red, k.p])), de = new Map(); mapa.forEach(k => (k.nets || []).forEach(n => { if (!de.has(n)) de.set(n, []); de.get(n).push(k); }));
  /* Redes medidas: se ligan a su pieza por el nombre */
  const redes = T.canon(P.util.points(b).filter(p => String(p.id).startsWith('n:')).map(p => ({ net: p.name, mode: p.mode, value: p.value, text: p.text, cond: p.condition })));
  redes.forEach(r => { if (T.altered(r)) return; const id = T.pid(r.net, r.mode, r.cond), v = valor(id, Number.isFinite(r.value) || /^OL$/i.test(r.text || '') ? { exp: { value: Number.isFinite(r.value) ? r.value : null, text: r.text || '' }, src: 'Valor de la ficha', peso: 2 } : null), k = (de.get(r.net) || [])[0], x = rojas.get(r.net); if (v && (k || x)) out.push(Object.assign({ pid: id, t: r.net, red: true, mode: r.mode, pza: k ? k.t : '', doc: x ? x.doc : k ? k.doc : '', at: x ? x.at : null, cerca: k ? k.at : x.at }, v)); });
  /* Terminales de las piezas señaladas */
  marcas.filter(k => !k.p.red && !k.p.tierra).forEach(({ id, p }) => (p.pins || []).forEach(q => { for (const mode of [...OFF, ...ON]) { const pid = `m:${id}.${q[0]}|${mode}`, v = valor(pid, null); if (v) out.push(Object.assign({ pid, comp: id, pin: q[0], t: [p.t, q[3] && !/^(Lado|Punto) \d+$/.test(q[3]) ? q[3] : 'pin ' + q[0]].join(' '), mode, pza: p.t, doc: p.doc, at: E.poner(p, q).map(Math.round), cerca: p.at }, v)); } }));
  /* Lo que dice la hoja de datos de cada terminal, cuando la ficha la trae */
  mapa.forEach(k => (k.pins || []).forEach(q => { if (Number.isFinite(q.min) && Number.isFinite(q.max)) out.push({ pid: `c:${k.t}.${q.pin}|V`, t: k.t + ' ' + q.name, mode: 'V', pza: k.t, doc: k.doc, at: null, cerca: k.at, exp: { min: q.min, max: q.max }, src: 'Hoja de datos', peso: 2 }); }));
  return out;
}
/* Las fallas de esta placa, de la más confirmada a la menos */
const fallasDe = (u, b) => b.public && !b.confidential ? AV.list(u, b.id).fallas.map(g => ({ falla: g.falla, piezas: g.pistas.filter(p => !p.revisa).map(p => ({ t: p.pieza, clave: p.clave, defecto: p.defecto, si: p.si, no: p.no })) })).filter(g => g.piezas.length) : [];
function sugeridos(u, unit) {
  if (!unit.board) return { puntos: [], fallas: [], falla: '' }; const b = row(unit.board, u), sint = J(unit.body).symptom || '', cual = S.dentro(sint) || '', fallas = fallasDe(u, b), g = fallas.find(f => f.falla === cual), toca = new Map((g ? g.piezas : []).map((p, i) => [F.key(p.t), i]));
  const l = sabido(b).map(p => Object.assign(p, { falla: toca.has(F.key(p.pza)) || undefined })); l.sort((x, y) => (toca.get(F.key(x.pza)) ?? 99) - (toca.get(F.key(y.pza)) ?? 99) || !!y.at - !!x.at || /^P[PN]_?\d/.test(y.t) - /^P[PN]_?\d/.test(x.t) || y.peso - x.peso); return { puntos: l.slice(0, 400), fallas, falla: cual };
}
const get = (u, id) => { const x = require('./diario.cjs').util.get(id, u); return Object.assign(de(x.id), sugeridos(u, x)); };
/* n es la versión que se tenía a la vista: dos aparatos abiertos no se pisan sin avisar */
function put(u, id, b) {
  const x = require('./diario.cjs').util.get(id, u); A.limit('rev:' + u.id, 1500, 36e5); return db.tx(() => { const ya = de(x.id); if (Number(b.n) !== ya.n) throw new Fail(409, 'Este proyecto cambió en otro aparato. Se cargó lo más reciente.', { revision: ya }); const o = limpia(b.body), n = ya.n + 1; db.run('INSERT INTO revisiones VALUES(?,?,?,?) ON CONFLICT(unit) DO UPDATE SET n=excluded.n,body=excluded.body,updated=excluded.updated', x.id, n, JSON.stringify(o), Date.now()); db.run('UPDATE units SET updated=? WHERE id=?', Date.now(), x.id); return { n }; });
}
/* Cuánto se sabe ya de una placa pública y qué le falta. Solo cuentas: nada de los proyectos privados. */
function saber(u, id) {
  const b = row(id, u); if (!b.public || b.confidential) throw new Fail(404, 'No se encontró'); const l = sabido(b), m = J(b.body), n = new Set((m.map || []).flatMap(f => f.marks).filter(k => !k.tierra && !k.red).map(k => F.key(k.t))), gente = new Set(); let porValidar = 0;
  db.all("SELECT kind,status,by_user,body FROM contribs WHERE board=? AND status IN('publicado','revision')", b.id).forEach(c => { gente.add(c.by_user); if (c.status === 'revision' && ['lectura', 'componente'].includes(c.kind)) porValidar++; if (c.kind === 'componente') { const p = J(c.body).payload; if (!p.tierra && !p.red) n.add(F.key(p.t)); } }); db.all('SELECT DISTINCT by_user FROM averias WHERE board=? AND fuera=0', b.id).forEach(a => { if (a.by_user !== 'sistema') gente.add(a.by_user); });
  const fallas = fallasDe(u, b); return { piezas: n.size, valores: l.length, ubicados: l.filter(p => p.at).length, porValidar, fallas: fallas.length, confirmadas: fallas.filter(f => f.piezas.some(p => p.si)).length, gente: gente.size };
}
module.exports = { get, put, saber, limpia, sabido, exportar: id => de(id).body };
