/* Qué pieza es, por lo que trae impreso (todo o una parte) y su encapsulado. Junta en una sola respuesta el catálogo, las marcas
   que publican los fabricantes, lo que ya se aprendió de las placas y la hoja de datos con sus valores.
   Se vale «?» donde no se alcanza a leer una letra. Siempre propone; confirma una persona. */
'use strict';
const R = require('./rotulo.cjs'), F = require('./fabricante.cjs'), P = require('../js/paquete.js'), E = require('../js/encapsulado.js'), C = require('../js/reconocer.js').clave, B = require('../js/bloque.js');
const TOPE = 12, IG = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' }, igual = s => s.replace(/[OQDILSBZG]/g, c => IG[c]);
const limpio = s => String(s || '').toUpperCase().replace(/[^A-Z0-9?]/g, '');
/* Cada renglón completo y, si trae espacios o guiones, también sus partes */
function trozos(q) {
  const T = new Map(), pon = (s, w) => { const k = limpio(s); if (k.replace(/\?/g, '').length >= 2 && k.length <= 40 && !(T.get(k) >= w)) T.set(k, w); };
  String(q || '').slice(0, 160).split(/[\n,;|]+/).map(s => s.trim()).filter(Boolean).slice(0, 6).forEach(r => { pon(r, 1); const l = r.split(/[\s\-\/._]+/).filter(Boolean); if (l.length > 1) l.forEach(p => pon(p, .93)); }); return [...T].slice(0, 16);
}
/* Qué tanto se parece lo escrito a un nombre o marca: igual, empieza igual, le sobran las letras del final, o es un pedazo de en medio */
function prueba(t) {
  const com = t.includes('?'), re = s => new RegExp(s.replace(/\?/g, '[A-Z0-9]')), ex = com && re('^' + t + '$'), ini = com && re('^' + t), med = com && re(t), g = igual(t), n = t.replace(/\?/g, '').length;
  return (v, vg) => {
    if (com ? ex.test(v) : v === t) return [com ? 90 : 100, 'igual']; if (!com && vg === g) return [84, 'parecida'];
    if (com ? ini.test(v) : v.startsWith(t)) return n >= 3 ? [60 + 30 * n / v.length, 'empieza'] : [0]; if (com && v.length >= 6 && t.length > v.length && t.length - v.length <= 5 && t.slice(0, v.length).replace(/\?/g, '').length >= 5 && re('^' + t.slice(0, v.length) + '$').test(v)) return [78, 'sobra']; if (!com && v.length >= 5 && t.startsWith(v)) return [/^\d/.test(t.slice(v.length)) && /\d$/.test(v) ? 0 : 86 - 3 * Math.min(8, t.length - v.length), 'sobra'];
    if (n >= 4 && (com ? med.test(v) : v.includes(t))) return [42 + 30 * n / v.length, 'parte']; if (!com && n >= 5 && vg.startsWith(g)) return [48 + 26 * n / v.length, 'parecida']; return [0];
  };
}
let base = null, de = null;
/* El índice del reconocedor, con cada nombre ya en sus formas impresas */
function nombres() {
  const I = require('./reconocer.cjs').indice(); if (de === I) return base; de = I;
  base = I.lista.map(p => { const pack = p.form ? E.codigo(p.form) : ''; return { p, pack, fam: p.form ? P.de(p.form, pack) : [], v: R.variantes(p.name).map(([v, q]) => [v, igual(v), q]) }; }); return base;
}
/* fam: forma elegida; n: patas. Sí cabe, no cabe, o no se sabe */
function encaja(x, fam, n) {
  let a = 0; if (n && x.pines) { const d = x.pines - n; if (d === 0) a += 9; else if (d === 1 && n > 5 || d === -1 && n > 6) a += 5; else return -1; }
  if (fam) { if (x.fam && x.fam.length) { if (!x.fam.includes(fam)) return -1; a += 9; } else if (x.pines) { if (!P.cabe(fam, x.pines)) return -1; a += 2; } } return a;
}
/* La del catálogo ya revisada (se quitan las que no abren o son de otra pieza); si no hay, la del fabricante */
function hojaDe(x) { if (x.cat) { try { x.url = require("./componentes.cjs").get(x.cat).sheet || x.mac || (x.por === "marca" ? x.url : ""); } catch { /* se queda la que tenía */ } } return x.url = String(x.url || "").replace(/^http:/, "https:"); }
/* Los valores que sirven para reparar y para buscar un reemplazo, en ese orden. Si la hoja no trae ninguno, no se llena con otros. */
const VER = [/^(BVDSS|V\(BR\)DSS|VDSS?|VCEO|VRRM|VRWM|VR)$/i, /^(RDS|RDS ?\(?on\)?)/i, /^(ID|IC|IO|IOUT|IF|IF\(AV\))$/i, /^(VGS ?\(?th\)?|VGS|VF|VZ|VBE)/i, /^(VIN|VI|VCC|VDD)$|^(input|supply|operating)( supply)? voltage( range)?$/i, /^(VOUT|VO|VREF|VFB)$|^(output|reference|feedback) voltage$/i, /^output current|current limit$/i, /^(FSW|FOSC)$|(clock|switching|oscillator) frequency/i, /^(IQ|ICC|IDD)$|quiescent current/i];
function datos(url) {
  let v = null; try { v = F.valores(url); } catch { /* sin valores leídos */ } if (!v) return []; const out = [];
  for (const re of VER) { const r = v.items.find(x => (x.min || x.typ || x.max) && (re.test((x.s || '').replace(/\s/g, '')) || re.test((x.n || '').trim())) && !out.includes(x)); if (r) out.push(r); if (out.length >= 5) break; } return out;
}
function busca({ q, pack, patas } = {}, u = null) {
  const fam = P.hay(pack) ? pack : '', n = Math.min(400, Math.max(0, parseInt(patas, 10) || 0)), T = trozos(q); if (!T.length) return { items: [], total: 0, valor: null };
  const J = new Map(), quita = new Set(), pon = (k, x, s, por, marca, t) => {
    const e = J.get(k); if (!e) { J.set(k, { ...x, s, por, marca: marca || '', t: new Set([t]) }); return; } e.t.add(t); if (s > e.s) { e.s = s; e.por = por; if (marca) e.marca = marca; }
    e.pines = e.pines || x.pines; if (!e.fam.length && x.fam.length) { e.fam = x.fam; e.pack = x.pack; } e.url = e.url || x.url; e.mac = e.mac || x.mac; e.cat = e.cat || x.cat; e.lib = e.lib || x.lib; e.maker = e.maker || x.maker; e.desc = e.desc || x.desc;
  };
  const N = nombres(), porNombre = new Map(); for (const b of N) { const k = R.llave(b.p.name), l = porNombre.get(k); if (l) l.push(b); else porNombre.set(k, [b]); }
  const una = ({ p, pack: pk, fam: f }) => ({ name: p.name, maker: p.maker || '', desc: p.desc || '', pines: p.pins || 0, pack: pk, fam: f, url: p.url || '', hoja: !!p.hoja, cat: p.cat || 0, lib: p.lib || '' });
  /* Una pieza del catálogo puede venir en varios encapsulados: la que cabe en lo elegido va por delante */
  const mejor = l => l.map(b => [b, encaja(una(b), fam, n)]).sort((a, b) => b[1] - a[1])[0][0];
  for (const [t, w] of T) {
    const f = prueba(t), com = t.includes('?'), corta = t.replace(/\?/g, '').length < 4;
    /* Marcas que el fabricante publica en su hoja */
    for (const m of F.todas()) {
      let [s, por] = f(m.k, m.g); if (!s && m.fab && m.k === t.slice(1)) s = 88, por = 'igual'; if (!s && !com && m.k.length >= 2 && t.length <= m.k.length + 4 && t.startsWith(m.k)) s = m.k.length >= 4 ? 70 : fam || n ? 50 : 0, por = 'sobra';
      if (s < 40) continue; if (por === 'igual') s -= m.k.length < 4 ? 8 : 4; const l = porNombre.get(R.llave(m.name)), x = l ? una(mejor(l)) : { name: m.name, maker: '', desc: '', pack: '', fam: [], cat: 0, hoja: true }; pon(R.llave(m.name), { ...x, pines: m.pines || x.pines, url: m.url, hoja: true }, s * w, 'marca', m.marca, t);
    }
    if (corta && !com) continue;
    for (const b of N) { let s = 0, por = ''; for (const [v, g, q] of b.v) { const [a, c] = f(v, g); if (a * q > s) { s = a * q; por = c; } } if (s >= 40) { const k = R.llave(b.p.name), e = J.get(k); if (e && e.cat && encaja(una(b), fam, n) > encaja(e, fam, n)) Object.assign(e, { pines: b.p.pins || 0, pack: b.pack, fam: b.fam, cat: b.p.cat || 0 }); pon(k, una(b), s * w, por, '', t); } }
  }
  /* Lo que la Mac halló con el fabricante */
  for (const m of require('./hallazgos.cjs').todas()) for (const [t, w] of T) { const f = prueba(t); let s = 0, por = '', marca = ''; for (const [v, q] of R.variantes(m.name)) { const [a, c] = f(v, igual(v)); if (a * q > s) { s = a * q; por = c; } } for (const x of m.marcas) { const k = limpio(x), [a] = f(k, igual(k)); if (a - 6 > s) { s = a - 6; por = 'marca'; marca = x; } } if (s >= 40) pon(m.k, { name: m.name, maker: m.maker, desc: m.desc, pines: m.pins, pack: '', fam: [], cat: 0, url: m.url, mac: m.url, hoja: true }, s * w, por, marca, t); }
  /* Lo que la comunidad ya confirmó en otras placas */
  for (const m of require('./reconocer.cjs').aprendido(new Map(T.filter(([t]) => !t.includes('?')).map(([t]) => [R.igual(t), { c: 1, l: t }])))) if (m.name) { const l = porNombre.get(R.llave(m.name)); pon(R.llave(m.name), l ? una(mejor(l)) : { name: m.name, maker: m.maker, desc: m.what, pines: 0, pack: '', fam: [], cat: 0, url: '', hoja: false }, m.s > 5.6 ? 97 : 80, 'aprendida', '', 'a'); }
  for (const m of require('./fallos.cjs').sabe(u, T.filter(([t]) => !t.includes('?')).map(([t]) => t))) { const l = porNombre.get(R.llave(m.name)), x = l ? una(mejor(l)) : { name: m.name, maker: m.maker, desc: m.desc, pines: m.pines, pack: '', fam: m.pack ? [m.pack] : [], cat: 0, url: m.url, hoja: !!m.url }; pon(R.llave(m.name), x, m.s, m.mia ? 'tuya' : 'aprendida', m.marca, m.t); }
  const l = []; for (const [k, x] of J) { const a = encaja(x, fam, n); if (a < 0) { quita.add(k); continue; } const s = Math.min(100, x.s) + a + Math.min(12, (x.t.size - 1) * 4) + (x.hoja ? 1 : 0); l.push([s, x]); }
  l.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name)); const v = !fam || fam === 'dos' ? T.map(([t]) => C(t)).find(Boolean) || null : null;
  const items = l.slice(0, TOPE).map(([s, x], i) => ({ name: x.name, maker: x.maker, desc: x.desc, pines: x.pines, pack: x.pack, hoja: hojaDe(x), cat: x.cat, lib: x.lib || '', por: x.por, marca: x.marca, ...B.de(x.lib, x.desc), seguro: i === 0 && s >= 92 && !['parecida', 'empieza', 'parte'].includes(x.por) && !(x.por === 'marca' && x.marca.length < 5 && !(fam && n)) && (!l[1] || s - l[1][0] >= 4), datos: i < 4 ? datos(x.url) : [], ...(x.url ? {} : { buscada: require('./hallazgos.cjs').buscada(x.name) }) }));
  return { items, total: l.length, fuera: quita.size, valor: v };
}
module.exports = { busca, trozos };
