/* Cruza lo que se lee en un chip con los números de parte que conocemos. Solo propone: siempre confirma una persona. */
'use strict';
const GEM = { 'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'І': 'I', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X', 'З': '3', 'И': 'N', 'Ѕ': 'S', 'У': 'Y' };
const llave = s => String(s || '').toUpperCase().replace(/[А-ЯІЅ]/g, c => GEM[c] || '').replace(/[^A-Z0-9]/g, '');
/* Letras y números que se confunden al leer cuentan como iguales */
const IG = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' }, igual = s => s.replace(/[OQDILSBZG]/g, c => IG[c]);
/* Lo que la placa dice junto a la pieza (U3602, PC41) no es lo que dice la pieza */
const referencia = k => /^(P?[UCRLQDJFXY]|TP|PG|XF|TC|EC|RN)\d{3,5}$/.test(k);
const digitos = s => (s.match(/\d/g) || []).length;
/* Formas en que un nombre se imprime: completo, o sin las letras del fabricante (TPS51125 → S51125, 51125; AO4407A → 4407A) */
function variantes(name) {
  const k = llave(name.replace(/x+$/, '')), out = [[k, 1]], m = /^[A-Z]+/.exec(k); if (m) for (let i = 1; i <= m[0].length; i++) { const v = k.slice(i); if (v.length >= 4 && digitos(v) >= 3) out.push([v, i === m[0].length ? .9 : .95]); }
  if (/^TPS5\d{4}/.test(k)) out.push([k.slice(4), .85]);
  /* El encapsulado al final casi nunca se imprime: SiR460DP dice R460 */
  for (const [v, q] of out.slice()) { const s = /^(.*\d[A-Z]?)(D[NPQY]|DBV|PWP?|RGE|LT[13]G?)$/.exec(v); if (s) out.push([s[1], q * .97]); } return out.filter(([v]) => v.length >= 4 && digitos(v) >= 2);
}
function armar(lista) {
  const V = [], G = new Map(); lista.forEach((p, i) => { for (const [v, q] of variantes(p.name)) { const c = igual(v), j = V.push([c, q, i, v]) - 1; for (const g of new Set(Array.from({ length: c.length - 3 }, (_, a) => c.slice(a, a + 4)))) (G.get(g) || G.set(g, []).get(g)).push(j); } }); return { lista, V, G };
}
/* Distancia de una letra: cambiada, de más o de menos */
function casi(a, b) { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1); }
/* min: letras que debe tener un texto para contar. Al aprender bastan tres, como «R460» o «727» */
function textos(lect, min = 4) {
  const T = new Map(), pon = (s, c) => { const l = llave(s), k = igual(l); if (l.length > 4 && referencia(l)) c *= .8; /* R460 sí puede ser una pieza */ if (k.length >= min && k.length <= 40 && digitos(k) >= 2) { const e = T.get(k); if (!e || e.c < c) T.set(k, { c, l }); } };
  for (const r of lect) r.l.forEach((x, i) => { x.t.forEach((t, a) => { const c = Math.max(.3, x.c) * (a ? .92 : 1); pon(t, c); new Set([...t.split(/\s+/), ...t.split(/[\s\-\/.]+/)]).forEach(w => pon(w, c)); const s = r.l[i + 1]; if (s && llave(t).length <= 12) pon(t + s.t[0], Math.min(c, Math.max(.3, s.c)) * .9); }); }); return T;
}
/* o.pines: terminales de la forma que se reconoció, si se sabe */
/* Letras que solo coinciden por parecidas (B y 8, S y 5): cada una resta */
const distintas = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) n += i || !/^[A-Z]/.test(b) ? 1 : 3; /* la primera letra que queda del nombre no puede ser un número: «111211» no es TRI1-1211 */ return n * .6; };
function buscar(ix, lect, o = {}) {
  const T = textos(lect), S = new Map(), todo = lect.flatMap(r => r.l.flatMap(x => x.t)).map(llave).join(' ');
  for (const [t, { c, l }] of T) {
    const seen = new Set(); for (let a = 0; a + 4 <= t.length; a++) for (const j of ix.G.get(t.slice(a, a + 4)) || []) {
      if (seen.has(j)) continue; seen.add(j); const [v, q, i, w] = ix.V[j], n = v.length; let s = 0;
      if (t === v) s = n + 1 - distintas(l, w); else if (t.includes(v)) { const p = t.indexOf(v), antes = t[p - 1], sig = l[p + n]; s = n - (p ? .6 : 0) - (sig && /\d/.test(sig) && /\d$/.test(v) ? 1.5 : 0) - (n < 5 ? 1.5 : 0) - distintas(l.slice(p), w) + (!p && n >= 5 && /^[A-Z]$/.test(l.slice(n)) ? .8 : 0); /* «58864D»: el número con una sola letra al final */ } else if (n > t.length && t.length >= 5 && v.includes(t)) s = t.length - (n - t.length) * .5 - .5 - distintas(l, w.slice(v.indexOf(t))); else if (n >= 6) { if (casi(t, v)) s = n - 2; else for (let p = 0; p + n <= t.length && !s; p++) if (casi(t.slice(p, p + n), v)) s = n - 2.6; }
      if (s <= 0) continue; s *= q * (.55 + .45 * c); const e = S.get(i); if (!e || e < s) S.set(i, s);
    }
  }
  const out = []; for (const [i, s0] of S) { const p = ix.lista[i]; let s = s0; const mk = (p.maker || '').split(/[\s&,/]+/).map(llave).filter(x => x.length >= 4); if (mk.some(m => todo.includes(m))) s += 1.5; if (p.voto) s += Math.min(2, p.voto * .7); if (o.pines && p.pins) s += Math.abs(p.pins - o.pines) <= 1 ? .8 : -1.5; out.push({ p, s }); }
  /* Cuatro dígitos solos, sin las letras del fabricante («7149» es Si7149): se propone si pocas piezas terminan así y no parece fecha (año y semana) */
  for (const [t, { c }] of T) { if (!/^\d{4}$/.test(t) || c < .5 || /^([01]\d|2[0-9])(0[1-9]|[1-4]\d|5[0-3])$/.test(t)) continue; const l = out.filter(x => llave(x.p.name).replace(/^[A-Z]+/, '').replace(/[A-Z]+$/, '') === t); if (l.length && l.length <= 3) l.forEach(x => { x.s = Math.max(x.s, 4.7); }); }
  out.sort((a, b) => b.s - a.s || a.p.name.length - b.p.name.length); return out;
}
/* Piezas de dos terminales: casi nunca traen número de parte, traen su valor. «330» es 330 µF en un tantalio, 33 µH en una bobina y 33 Ω en una resistencia.
   Se cuenta en cuántas de las lecturas salió igual; el lote («11200 d») cambia de una a otra y no entra. */
const corto = n => String(Number(n.toPrecision(3))), escala = (n, l) => { const [k, u] = l.find(([k]) => n >= k) || l[l.length - 1]; return corto(n / k) + ' ' + u; };
const faradios = u => escala(u, [[1, 'µF'], [1e-3, 'nF'], [1e-6, 'pF']]), henrios = u => u >= 1000 ? corto(u / 1000) + ' mH' : u >= .01 ? corto(u) + ' µH' : corto(u * 1000) + ' nH', ohms = r => escala(r, [[1e6, 'MΩ'], [1e3, 'kΩ'], [1, 'Ω'], [1e-3, 'mΩ']]);
function valores(lect, o = {}) {
  /* La clave de tres letras de los tantalios se busca primero: a su lado suele venir la marca de la fábrica o el lote */
  const K = new Map(); lect.forEach(r => new Set(r.l.filter(x => x.c >= .5).flatMap(x => String(x.t[0]).split(/\s+/)).map(t => RC.clave(t, true)).filter(Boolean).map(x => x.dice + '|' + x.name)).forEach(k => K.set(k, (K.get(k) || 0) + 1))); const [kk, kn] = [...K].sort((a, b) => b[1] - a[1])[0] || []; if (kn >= 2) { const [dice, name] = kk.split('|'); return { dice, clave: true, l: [{ tipo: 'capacitor', name }] }; }
  if (o.soloClave) return null;
  const V = new Map(); lect.forEach(r => new Set(r.l.filter(x => x.c >= .5).map(x => String(x.t[0]).toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(t => /^(\d{2,4}|\d?R\d{1,3}|\d{1,2}R\d?)$/.test(t) && /[1-9]/.test(t))).forEach(t => V.set(t, (V.get(t) || 0) + 1)));
  const [t, n] = [...V].sort((a, b) => b[1] - a[1])[0] || []; if (!t || n < (t.length > 3 ? 1 : 3)) return null; const c = [], L = [], R = [];
  if (t.includes('R')) { const x = Number(t.replace('R', '.')); if (x > 0) { L.push(henrios(x)); R.push(ohms(x)); } }
  else if (t.length === 4) { const x = Number(t.slice(0, 3)) * 10 ** Number(t[3]); if (t[0] !== '0' && x <= 2.2e7) R.push(ohms(x)); }
  else if (t.length === 2) { if (t[0] !== '0') c.push(faradios(Number(t))); }
  else if (t[0] !== '0') { const m = Number(t.slice(0, 2)), e = Number(t[2]); c.push(e === 0 ? faradios(Number(t)) : faradios(m * 10 ** e / 1e6)); if (e < 6) { L.push(henrios(m * 10 ** e)); R.push(ohms(m * 10 ** e)); } }
  const l = [['capacitor', c], ['bobina', L], ['resistencia', R]].flatMap(([tipo, x]) => x.map(name => ({ tipo, name }))); if (!o.franja) l.sort((a, b) => (a.tipo === 'capacitor') - (b.tipo === 'capacitor')); return l.length ? { dice: t, l } : null;
}
const RC = require('../js/reconocer.js');
module.exports = { valores, referencia, llave, igual, variantes, armar, textos, buscar };
