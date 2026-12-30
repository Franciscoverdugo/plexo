/* Saca la lista de pines de una hoja de datos a partir del texto del PDF y su posición: del dibujo del encapsulado y de las tablas de pines.
   páginas: [{ n, w, h, items: [{ s, x, y, w, h, r }] }] con y hacia abajo; r: texto girado. Regresa opciones ordenadas; la persona elige y revisa. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.HojaPines = make(); })(this, function () {
  'use strict';
  const NUM = /^\d{1,3}$/, LISTA = /^[A-Z]{0,2}\d{1,3}(\s*[,;]\s*[A-Z]{0,2}\d{1,3})*,?$/, RUIDO = /^(pins?|no\.?|name|names|symbol|number|description|function|type|i\/o|top|bottom|view|table|figure|note|notes|page|rev|package|terminal|terminals|value|unit|min|max|typ|and|or|to|of|the|for|with|mm|inches|dim|nom|input|output|power|ground|thermal pad|exposed pad)$/i;
  const limpia = s => (/^\s*[A-Za-z]( [A-Za-z,.;])+\s*$/.test(s) ? String(s).replace(/ /g, '') : String(s)).replace(/[\u2013\u2212]/g, '-').replace(/[\u0000-\u001f\u00ad\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const TERM = /^(gate|source|drain|base|emitter|collector|anode|cathode)\s?\d?$/i;
  const nombre = s => { if (TERM.test(limpia(s))) return limpia(s); const t = limpia(s).replace(/\s*\((?:\d|note[^)]*)\)$/i, '').replace(/±$/, '-').replace(/\s+(or|and)$/i, ''); return t.length >= 1 && t.length <= 32 && /[A-Za-z]/.test(t) && !RUIDO.test(t) && t !== 'in' && t !== 'In' && !/ to$/i.test(t) && t.split(' ').length <= 3 && !/[.:;]$/.test(t) && !/^[a-z]{3,}/.test(t) && !/[a-z]{4,} [a-z]{3,}/.test(t) && !/^\d+(\.\d+)?\s?(mm|v|ma|°c|mhz|khz|µa|ns|µs|ms|%)$/i.test(t) ? t : ''; };
  /* Cajas de cada texto; junta letras y subíndices que el PDF trae separados: V + IN */
  function piezas(p) {
    const l = p.items.map(i => i.r ? { s: limpia(i.s), r: 1, x0: i.x - i.h, x1: i.x, y0: i.y - i.w, y1: i.y, h: i.h } : { s: limpia(i.s), r: 0, x0: i.x, x1: i.x + i.w, y0: i.y - i.h, y1: i.y, h: i.h }).filter(i => i.s && i.h > 1), out = [];
    l.sort((a, b) => a.r - b.r || (a.r ? a.x1 - b.x1 || b.y1 - a.y1 : a.y1 - b.y1 || a.x0 - b.x0));
    const hor = l.filter(i => !i.r).sort((a, b) => a.x0 - b.x0), used = new Set();
    for (const a of hor) { if (used.has(a)) continue; used.add(a); const m = Object.assign({}, a); for (;;) { const b = hor.find(q => !used.has(q) && q.x0 >= m.x1 - 1.5 && q.x0 - m.x1 < Math.max(.9, m.h * .16) && Math.abs(q.y1 - m.y1) < m.h * .55 && !(NUM.test(m.s) && q.h > a.h * .85) && !(NUM.test(q.s) && q.h > a.h * .85 && q.x0 - m.x1 > .6)); if (!b) break; used.add(b); m.s += b.s; m.x1 = Math.max(m.x1, b.x1); m.y0 = Math.min(m.y0, b.y0); } const k = /^(\d{1,3}) ([A-Z][\w#/+-]*)$/.exec(m.s); if (k) { const f = (k[1].length + .5) / m.s.length, x = m.x0 + (m.x1 - m.x0) * f; out.push(Object.assign({}, m, { s: k[1], x1: x - 1 }), Object.assign({}, m, { s: k[2], x0: x })); } else out.push(m); }
    out.push(...l.filter(i => i.r)); out.forEach(i => { i.cx = (i.x0 + i.x1) / 2; i.cy = (i.y0 + i.y1) / 2; }); return out;
  }
  /* ----- Dibujo: filas de números seguidos con un nombre al lado ----- */
  function corridas(l, eje) {
    const A = eje ? 'cy' : 'cx', B = eje ? 'cx' : 'cy', nums = l.filter(i => NUM.test(i.s) && Number(i.s) > 0), out = [], noms = l.filter(i => nombre(i.s) && (!eje || i.r || i.s.length <= 5));
    for (const a of nums) for (const paso of [1, -1]) {
      const run = [a]; let last = a, d = 0;
      for (;;) { const n = Number(last.s) + paso, c = nums.filter(i => Number(i.s) === n && i.r === a.r && (Math.abs(i[A] - last[A]) < 7 || (!eje && (Math.abs(i.x0 - last.x0) < 3 || Math.abs(i.x1 - last.x1) < 3))) && i[B] > last[B] + 2.5 && i[B] - last[B] < (d ? d * 1.6 + 1 : 70)).sort((p, q) => p[B] - q[B])[0]; if (!c) break; if (!d) d = c[B] - last[B]; else d = Math.max(d, c[B] - last[B]); run.push(c); last = c; }
      if (run.length < 2 && !(paso === 1)) continue; const d1 = run.length > 1 ? (run.at(-1)[B] - run[0][B]) / (run.length - 1) : 14;
      const lado = s => run.map(n => { let best = null, g0 = 75; for (const t of noms) { if (Math.abs(t[B] - n[B]) > Math.min(d1 * .55, 9)) continue; const g = eje ? (s < 0 ? n.y0 - t.y1 : t.y0 - n.y1) : (s < 0 ? n.x0 - t.x1 : t.x0 - n.x1); if (g > -2.5 && g < g0) { g0 = g; best = t; } } return best ? { t: best, g: g0 } : null; });
      let mejor = null; for (const s of [-1, 1]) { const q = lado(s), ok = q.filter(Boolean), dist = new Set(ok.map(z => z.t)).size; if (ok.length < run.length * .75 || dist < ok.length) continue; const gap = ok.reduce((z, y) => z + y.g, 0) / ok.length; if (!mejor || ok.length > mejor.n || (ok.length === mejor.n && gap < mejor.gap)) mejor = { n: ok.length, gap, q, s }; }
      if (mejor) out.push({ de: Number(paso > 0 ? run[0].s : run.at(-1).s), a: Number(paso > 0 ? run.at(-1).s : run[0].s), paso, eje, s: mejor.s, pins: run.map((n, i) => [n.s, mejor.q[i] ? nombre(mejor.q[i].t.s) : '']), box: [Math.min(...run.map(n => n.x0)), Math.min(...run.map(n => n.y0)), Math.max(...run.map(n => n.x1)), Math.max(...run.map(n => n.y1))] });
    }
    return out.filter(r => !out.some(q => q !== r && q.eje === r.eje && q.paso === r.paso && q.de <= r.de && q.a >= r.a && q.a - q.de > r.a - r.de && q.box[0] - 3 <= r.box[0] && q.box[2] + 3 >= r.box[2] && q.box[1] - 3 <= r.box[1] && q.box[3] + 3 >= r.box[3]));
  }
  function dibujos(p, l, N) {
    const rs = [...corridas(l, 0), ...corridas(l, 1)], out = [], dist = (a, b) => { const x = Math.max(0, a[0] - b[2], b[0] - a[2]), y = Math.max(0, a[1] - b[3], b[1] - a[3]); return Math.hypot(x, y); };
    for (const r of rs.filter(q => q.de === 1 && q.pins.length > 1)) {
      const m = new Map(r.pins), use = [r]; let fin = r.a, ult = r;
      while (fin !== N) {
        const c = rs.filter(q => !use.includes(q) && q.de === fin + 1 && !(q.eje === ult.eje && q.paso === ult.paso) && dist(q.box, ult.box) < 330 && (q.pins.length > 1 || r.pins.length <= 4)).filter(q => q.eje !== ult.eje || ult.eje || Math.min(q.box[3], ult.box[3]) - Math.max(q.box[1], ult.box[1]) > -8).sort((a, b) => dist(a.box, ult.box) + (a.pins.length > 1 ? 0 : 60) - dist(b.box, ult.box) - (b.pins.length > 1 ? 0 : 60) || b.pins.length - a.pins.length)[0];
        if (!c) break; c.pins.forEach(([k, n]) => m.set(k, n)); use.push(c); fin = c.a; ult = c; if (use.length > 4) break;
      }
      const box = use.reduce((z, q) => [Math.min(z[0], q.box[0]), Math.min(z[1], q.box[1]), Math.max(z[2], q.box[2]), Math.max(z[3], q.box[3])], [1e9, 1e9, -1e9, -1e9]);
      if (use.length < 2) continue; out.push({ de: 'dibujo', pag: p.n, pins: [...m].map(([pin, name]) => ({ pin, name, desc: '' })), box, titulo: titulo(l, box) });
    }
    return out;
  }
  /* MOSFET de 8 terminales dibujado en perspectiva: la letra S, G o D va en la misma columna que su número. Solo cuenta si están las ocho. */
  function mosfet(p, l) {
    const L = l.filter(i => !i.r && /^[SGD]$/.test(i.s)), usados = new Set(), pins = [], dif = [], box = [1e9, 1e9, -1e9, -1e9];
    for (let k = 1; k <= 8; k++) {
      let mejor = null; for (const n of l.filter(i => !i.r && i.s === String(k))) for (const t of L) { const dx = Math.abs(t.x0 - n.x0), dy = Math.abs(t.cy - n.cy); if (usados.has(t) || dy < 3 || dx > (dy < 9 ? 7.5 : 3.5) || dy > 15) continue; if (!mejor || dx + dy < mejor.d) mejor = { d: dx + dy, t, n }; }
      if (!mejor) return []; usados.add(mejor.t); dif.push(mejor.t.x0 - mejor.n.x0); pins.push({ pin: String(k), name: mejor.t.s, desc: '' }); for (const i of [mejor.n, mejor.t]) { box[0] = Math.min(box[0], i.x0); box[1] = Math.min(box[1], i.y0); box[2] = Math.max(box[2], i.x1); box[3] = Math.max(box[3], i.y1); }
    }
    /* En perspectiva la letra puede ir corrida, pero siempre lo mismo */
    return (Math.max(...dif.map(Math.abs)) <= 3.5 || Math.max(...dif) - Math.min(...dif) < 3) && new Set(pins.map(q => q.name)).size === 3 && pins.filter(q => q.name === 'G').length < 3 ? [{ de: 'dibujo', pag: p.n, pins, box, titulo: titulo(l, box), cab: true }] : [];
  }
  /* Pin 1, Pin 2, Pin 3 en fila, con su letra arriba o abajo */
  function rotulos(p, l) {
    const c = l.map(i => [i, /^pin\s?(\d)$/i.exec(i.s)]).filter(x => x[1] && !x[0].r), out = []; for (const [a, m] of c.filter(x => x[1][1] === '1')) { const run = [a]; for (let k = 2; k < 9; k++) { const n = c.find(([i, q]) => q[1] === String(k) && Math.abs(i.cy - a.cy) < 3); if (!n) break; run.push(n[0]); } if (run.length < 3) continue; const pins = run.map((i, k) => { const t = l.filter(q => !q.r && q !== i && nombre(q.s) && Math.abs(q.cx - i.cx) < 9 && Math.abs(q.cy - i.cy) < 26).sort((x, y) => Math.abs(x.cy - i.cy) - Math.abs(y.cy - i.cy))[0]; return { pin: String(k + 1), name: t ? nombre(t.s) : '', desc: '' }; }); if (pins.every(q => q.name)) { const box = [a.x0, a.y0, run.at(-1).x1, a.y1]; out.push({ de: 'lista', pag: p.n, pins, box, titulo: titulo(l, box), cab: true }); } }
    return out;
  }
  /* El pad de abajo no tiene un nombre al lado: la hoja lo dice con letra. "EXPOSED PAD (PIN 9) IS GND" */
  function pads(l) { const o = new Map(); for (const i of l) { const m = /\bexposed\s+(?:thermal\s+)?pad\s*\(\s*pin\s*(\d{1,3})\s*\)(.{0,60})/i.exec(i.s); if (m && !o.has(m[1])) o.set(m[1], (/\b(P?GND\d?|AGND|VEE|VSS|VIN|VOUT|SW|NC)\b|V-/.exec(m[2]) || ['EP'])[0]); } return o; }
  /* Una descripción que trae el número y el nombre de otro pin se coló de la tabla o del dibujo de al lado: mejor vacía que equivocada */
  function ajenas(pins) {
    const j = s => s.replace(/\s+/g, '').toUpperCase(), nom = new Set(pins.map(q => j(q.name)).filter(s => s.length > 2));
    for (const q of pins) {
      if (!q.desc) continue; q.desc = q.desc.replace(/(^|\s)[A-Z]?\d{1,3}\s+(I\/O|Power|USB)\s.*$/, '').trim(); const w = q.desc.replace(/\s+\]/g, ']').split(/[\s,]+/);
      if (w.some((s, i) => nom.has(j(s)) && [w[i - 1], w[i + 1]].some(z => /^\d{1,3}$/.test(z || ''))) || /^(pin|name|type|description|no\.?|\s)+$/i.test(q.desc)) q.desc = '';
    }
  }
  /* Lista escrita junto al dibujo: 1- GND, 2- VOUT, 3- VIN */
  function listas(p, l) {
    const re = /^(?:pin\s*)?(\d{1,3})\s*[-.:)=]+\s*([A-Za-z+\-][^,;]{0,24})$/i, c = l.filter(i => !i.r).map(i => [i, re.exec(i.s)]).filter(x => x[1]), out = [];
    c.filter(x => x[1][1] === '1').forEach(x => { const run = [x]; for (;;) { const [u, m] = run.at(-1), n = c.find(q => Number(q[1][1]) === Number(m[1]) + 1 && Math.abs(q[0].x0 - u.x0) < 4 && q[0].cy > u.cy && q[0].cy - u.cy < 26); if (!n) break; run.push(n); } if (run.length > 2) { const box = [x[0].x0, x[0].y0, x[0].x1, run.at(-1)[0].y1]; out.push({ de: 'lista', pag: p.n, pins: run.map(([, m]) => ({ pin: m[1], name: limpia(m[2]).slice(0, 40), desc: '' })), box, titulo: titulo(l, box), cab: true }); } }); return out;
  }
  const PACK = /\b(\d{1,3}[- ]?(?:pin|lead|ball|land|bump)s?\b.{0,40}|.{0,24}\b(?:SOT|SOIC|SOP|TSSOP|SSOP|MSOP|VSSOP|QFN|VQFN|WQFN|UQFN|DFN|WSON|USON|LQFP|TQFP|QFP|BGA|PDIP|DIP|SON|MLF)[- ]?\d{0,3}\b.{0,24}|.{0,24}\b(?:TO|SC|SO)-?\d{1,3}\b.{0,24})/i;
  function titulo(l, b) { let best = '', d0 = 95; l.forEach(i => { if (i.r || i.s.length > 80 || !PACK.test(i.s) || i.cx < b[0] - 130 || i.cx > b[2] + 130) return; const d = i.y1 < b[1] ? b[1] - i.y1 : i.y0 > b[3] ? (i.y0 - b[3]) * 1.15 : 5; if (d < d0) { d0 = d; best = i.s; } }); return best.slice(0, 60); }
  /* ----- Tablas: una columna de números y una de nombres en los mismos renglones ----- */
  function tablas(p, l) {
    const hor = l.filter(i => !i.r), nums = hor.filter(i => LISTA.test(i.s) && i.s.length < 60), cols = [], out = [];
    nums.forEach(n => { const c = cols.find(q => Math.abs(q.cx - n.cx) < 7 || Math.abs(q.x0 - n.x0) < 2.5); if (c) { c.l.push(n); } else cols.push({ cx: n.cx, x0: n.x0, l: [n] }); });
    const cab = hor.filter(i => /^(pin |signal |terminal )?(names?|symbol|mnemonic|signal)$/i.test(i.s));
    for (const c of cols) {
      if (c.l.length < 2) continue; c.l.sort((a, b) => a.cy - b.cy); let mejor = null;
      const filas = c.l.map(n => ({ n, r: hor.filter(t => t !== n && Math.abs(t.cy - n.cy) < Math.max(4.5, n.h * .6)) })), x = new Map();
      filas.forEach(f => f.r.forEach(t => { if (nombre(t.s) && !LISTA.test(t.s) || (nombre(t.s) && cab.some(h => Math.abs(h.cx - t.cx) < 25))) { const k = [...x.keys()].find(q => Math.abs(q.x0 - t.x0) < 3 || Math.abs(q.cx - t.cx) < 6); if (k) x.get(k).push([f, t]); else x.set(t, [[f, t]]); } }));
      for (const [t, v] of x) { const h = cab.some(q => q.cy < v[0][1].cy && (Math.abs(q.cx - t.cx) < 30 || Math.abs(q.x0 - t.x0) < 12)), may = v.filter(([, q]) => /^[^a-z]*$|[A-Z]{2}|\d/.test(q.s)).length / v.length, corto = v.reduce((z, [, q]) => z + q.s.length, 0) / v.length, s = v.length * (h ? 2 : 1) * (.3 + may) - Math.abs(t.cx - c.cx) / 90 - (corto > 14 ? 3 : 0) - (new Set(v.map(([, q]) => q.s)).size < v.length * .3 ? 8 : 0); if (v.length >= 2 && (!mejor || s > mejor.s)) mejor = { s, v, h, t }; }
      if (!mejor) continue; const der = Math.max(c.cx, mejor.t.cx) + 6, y0 = mejor.v[0][1].cy - 6, y1 = mejor.v.at(-1)[1].cy + 40, d = {}; hor.filter(i => i.x0 > der && i.s.length > 11 && i.cy > y0 - 14 && i.cy < y1).forEach(i => { const k = Object.keys(d).find(q => Math.abs(q - i.x0) < 4) || i.x0; (d[k] = d[k] || []).push(i); });
      const dx = Object.entries(d).sort((a, b) => b[1].reduce((z, i) => z + i.s.length, 0) - a[1].reduce((z, i) => z + i.s.length, 0))[0], xd = dx ? Number(dx[0]) : 0, lin = dx ? renglones(hor.filter(i => i.x0 >= xd - 3 && i.cy > y0 - 14 && i.cy < y1)) : [], ys = mejor.v.map(([, t]) => t.cy), centro = ys.some(y => !lin.some(i => Math.abs(i.cy - y) < 2.5));
      const pins = [], vistos = new Set(), textos = repartir(lin, ys, centro); mejor.v.forEach(([f, t], i) => { f.n.s.split(/[\s,;]+/).filter(Boolean).forEach(k => { if (!vistos.has(k)) { vistos.add(k); pins.push({ pin: k, name: nombre(t.s), desc: textos[i] }); } }); });
      out.push({ de: 'tabla', pag: p.n, pins, x: [c.cx, mejor.t.x0], cab: mejor.h, conDesc: !!dx, titulo: '' });
    }
    return out;
  }
  function renglones(l) { const o = []; l.slice().sort((a, b) => a.cy - b.cy || a.x0 - b.x0).forEach(i => { const r = o.find(q => Math.abs(q.cy - i.cy) < 3.5); if (r) { r.p.push(i); } else o.push({ cy: i.cy, p: [i] }); }); return o.map(r => ({ cy: r.cy, s: r.p.sort((a, b) => a.x0 - b.x0).map(i => i.s).join(' ') })); }
  /* Cada celda es un grupo de renglones juntos: se le da al pin que queda dentro, no al más cercano */
  function repartir(lin, ys, centro) {
    const paso = Math.min(...lin.slice(1).map((q, i) => q.cy - lin[i].cy).filter(d => d > 4)), g = []; lin.forEach((q, i) => { if (i && q.cy - lin[i - 1].cy <= paso * 1.18) g.at(-1).push(q); else g.push([q]); }); const out = ys.map(() => []);
    g.forEach(b => { const a = b[0].cy, z = b.at(-1).cy, en = ys.map((y, i) => i).filter(i => ys[i] >= a - 5 && ys[i] <= z + 5); if (en.length === 1) { out[en[0]].push(...b); return; }
      b.forEach(q => { let k = -1; if (centro) ys.forEach((y, i) => { if (Math.abs(y - q.cy) < 30 && (k < 0 || Math.abs(y - q.cy) < Math.abs(ys[k] - q.cy))) k = i; }); else ys.forEach((y, i) => { if (y <= q.cy + 4.5) k = i; }); if (k >= 0) out[k].push(q); }); });
    return out.map(l => frase(l.map(q => q.s).join(' ')));
  }
  function frase(s) { let t = limpia(s).replace(/^(description|function)s? /i, '').replace(/^No internal connection (?=\S)/, ''); if (/^[a-z:.,]/.test(t) || /(^|\s)-\s+-(\s|$)/.test(t)) return ''; const k = /^(.{12,120}?[a-z0-9)])\.(\s|$)/.exec(t); t = k ? k[1] : t; return t.length > 120 ? t.slice(0, 119).replace(/\s+\S*$/, '') + '…' : t; }
  /* Tabla que solo dice símbolo y función: completa lo que hace cada pin del dibujo */
  function simbolos(l) {
    const out = new Map(), hor = l.filter(i => !i.r), a = hor.find(i => /^(pin )?(symbol|name|mnemonic|signal)$/i.test(i.s)); if (!a) return out; const b = hor.find(i => /^(description|function|pin description)s?$/i.test(i.s) && Math.abs(i.cy - a.cy) < 6 && i.x0 > a.x1); if (!b) return out;
    const n = hor.filter(i => nombre(i.s) && i.cy > a.cy + 4 && i.x0 < b.x0 - 4 && i.x1 > a.x0 - 25 && i.cx < b.x0).sort((x, y) => x.cy - y.cy), t = renglones(hor.filter(i => i.x0 >= b.x0 - 6 && i.x0 < b.x0 + 260 && i.cy > a.cy + 4)); if (n.length < 2) return out; const centro = n.some(q => !t.some(z => Math.abs(z.cy - q.cy) < 2.5));
const x = repartir(t.filter(z => z.cy < n.at(-1).cy + 30), n.map(q => q.cy), centro); n.forEach((q, i) => { if (x[i]) out.set(clave(q.s), x[i]); }); return out;
  }
  const clave = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  /* Fechas, unidades o la tabla de medidas (A, B, C…) no son una lista de pines */
  const FEA = /^(\d{1,2}[- ][A-Z][a-z]{2}[- ]\d{4}|[mµμnpk]?(V|A|F|W|Hz|s|Ω|ohm|C)(P-?P|RMS)?|°C(\/W)?|dB|LSB|MSB|BIT \d+|\d+(\.\d+)?\s?[mµμnpk]?[VAFWΩ])$/;
  function ruidosa(pins) { const n = pins.map(q => q.name).filter(Boolean), f = n.filter(s => FEA.test(s) && !/^[VAFWCs]$/.test(s)).length; return f > n.length * .3 || (n.length < 9 && n.every((s, i) => s === 'ABCDEFGH'[i])); }
  /* opt.n: terminales que se esperan según el encapsulado elegido */
  function leer(paginas, opt = {}) {
    const N = opt.n || 0, op = [], sim = new Map(), prev = [];
    for (const p of paginas) {
      const l = piezas(p); if (l.length > 4000 || l.length < 4) continue; simbolos(l).forEach((d, k) => { if (!sim.has(k)) sim.set(k, d); }); const pad = pads(l), dib = dibujos(p, l, N); dib.forEach(d => { const q = d.pins.at(-1); if (pad.has(q.pin)) q.name = pad.get(q.pin); }); op.push(...dib, ...listas(p, l), ...rotulos(p, l), ...mosfet(p, l));
      /* La tabla que sigue en la otra página se suma si continúa la misma columna */
      const ts = tablas(p, l), num = t => t.pins.map(z => Number(z.pin)), junta = [];
      /* Tabla partida en dos columnas de la misma página: la segunda empieza justo donde acaba la primera */
      for (const t of ts.sort((a, b) => Math.min(...num(a)) - Math.min(...num(b)))) { const a = junta.find(q => q.cab && Math.min(...num(q)) === 1 && Math.max(...num(q)) + 1 === Math.min(...num(t)) && t.pins.length > 2 && Math.abs(q.x[0] - t.x[0]) > 100 && Math.abs((q.x[1] - q.x[0]) - (t.x[1] - t.x[0])) < 12); if (a) a.pins.push(...t.pins); else junta.push(t); }
      for (const t of junta) { const a = prev.find(q => q.fin === p.n - 1 && Math.abs(q.x[0] - t.x[0]) < 12 && Math.abs(q.x[1] - t.x[1]) < 14 && !t.pins.some(z => q.pins.some(y => y.pin === z.pin))); if (a) { a.pins.push(...t.pins); a.fin = p.n; a.cab = a.cab || t.cab; } else { t.fin = p.n; prev.push(t); } }
    }
    /* Media tabla que en realidad es un lado del dibujo no es otra opción */
    op.push(...prev.filter(t => t.cab || t.pins.some(z => z.desc) || !op.some(d => d.pag === t.pag && d.pins.length > t.pins.length && t.pins.every(z => d.pins.some(y => y.name === z.name))))); const seen = new Map(), out = [];
    for (const o of op) {
      const nums = o.pins.filter(p => /^\d+$/.test(p.pin)).map(p => Number(p.pin)), bolas = o.pins.length - nums.length; let max = Math.max(0, ...nums); if (o.pins.length < 3) continue;
      const cob = bolas > nums.length ? 1 : nums.length / max; if (cob < .85 || (!bolas && !nums.includes(1)) || (bolas > nums.length && (o.pins.length < 6 || !o.cab))) continue; const con = o.pins.filter(p => p.name).length / o.pins.length; if (con < .75 || ruidosa(o.pins)) continue;
      o.pins.forEach(p => { if (!p.desc) p.desc = sim.get(clave(p.name)) || (p.name.includes('/') ? p.name.split('/').map(k => sim.get(clave(k))).find(Boolean) : '') || ''; }); o.pins.sort((a, b) => a.pin.localeCompare(b.pin, 'en', { numeric: true }));
      const dist = new Set(o.pins.map(p => p.name)).size / o.pins.length, n = o.pins.length, id = o.pins.map(p => p.pin + clave(p.name)).join('|'); let s = cob * 3 + con * 2 + Math.min(1, dist * 1.6) + (o.cab ? 2 : 0) + Math.min(1.5, o.pins.filter(p => p.desc).length / n * 1.5) + (o.de === 'dibujo' ? 1.2 : 0) - o.pag / 60 + Math.min(1, n / 12); if (dist < .25 || (o.de === 'tabla' && !o.cab && dist < .5)) continue; if (N) s += n === N || max === N ? 6 : n === N + 1 || max === N + 1 || n === N - 1 ? 3.5 : -2;
      const igual = seen.get(id), q = { de: o.de, pag: o.pag, titulo: o.titulo, n, pins: o.pins, s }; if (igual) { const d = p => p.filter(z => z.desc).length; if (d(q.pins) > d(igual.pins)) { igual.pins = q.pins; igual.s = Math.max(q.s, igual.s); if (q.de === 'tabla') { igual.de = 'tabla'; igual.pag = q.pag; } } if (!igual.titulo) igual.titulo = q.titulo; continue; } seen.set(id, q); out.push(q);
    }
    out.forEach(q => ajenas(q.pins)); /* después de puntuar: limpiar no debe cambiar qué tabla gana */
    return out.sort((a, b) => b.s - a.s).slice(0, 6);
  }
  /* Fabricante que más se nombra en las primeras páginas */
  const MARCAS = ['Texas Instruments', 'Macronix', 'Winbond', 'STMicroelectronics', 'Analog Devices', 'Maxim Integrated', 'Microchip', 'Atmel', 'Infineon', 'International Rectifier', 'NXP', 'Nexperia', 'onsemi', 'ON Semiconductor', 'Fairchild', 'Renesas', 'Intersil', 'Diodes Incorporated', 'Vishay', 'Alpha & Omega', 'Linear Technology', 'Richtek', 'Monolithic Power', 'ROHM', 'Toshiba', 'Cypress', 'Silicon Labs', 'Realtek', 'Broadcom', 'GigaDevice', 'Espressif', 'Advanced Monolithic Systems', 'Skyworks', 'Semtech', 'Littelfuse', 'Allegro', 'Micron', 'Samsung', 'SK hynix', 'FTDI', 'Parade', 'Cirrus Logic', 'Qualcomm', 'Torex', 'Silergy', 'Holtek', 'Freescale'];
  function fabricante(paginas) { const t = paginas.slice(0, 3).map(p => p.items.map(i => i.s).join(' ')).join(' ').toLowerCase(); let b = '', n = 0; MARCAS.forEach(m => { const c = t.split(m.toLowerCase()).length - 1; if (c > n) { n = c; b = m; } }); return b === 'ON Semiconductor' ? 'onsemi' : b; }
  /* Número de parte: el texto más grande de la primera página con forma de uno. Solo es una sugerencia. */
  function parte(paginas) { const p = paginas[0]; if (!p) return ''; const l = piezas(p).filter(i => !i.r && i.cy < p.h * .35).flatMap(i => i.s.split(/[\s,]+/).map(s => ({ s, h: i.h, y: i.cy }))).filter(i => /^[A-Z][A-Za-z]{0,5}\d[A-Z0-9]{2,}[A-Z0-9-]*$/i.test(i.s) && i.s.length > 4 && i.s.length < 19 && i.h > 11 && !/^(rev|page|iec|iso|jesd|rohs|sot|soic|tssop|qfn)/i.test(i.s)); l.sort((a, b) => b.h - a.h || a.y - b.y); return l[0] ? l[0].s : ''; }
  /* ¿La hoja habla de esta pieza? Debe aparecer el número completo; las letras del final (encapsulado, empaque) pueden faltar. BQ24727 no es BQ24725A. */
  function nombra(paginas, name) {
    const k = String(name || '').toUpperCase().split(/\s+/).filter(s => /\d/.test(s)).at(-1) || '', d = [...k.matchAll(/\d+/g)].sort((a, b) => b[0].length - a[0].length || a.index - b.index)[0]; if (!d) return false;
    const base = k.slice(0, d.index + d[0].length).replace(/[^A-Z0-9]/g, ''); if (base.length < 3) return false; const re = new RegExp([...base].join('[^A-Z0-9]{0,2}') + '(?!\\d)'); return paginas.some(p => re.test(p.items.map(i => i.s).join(' ').toUpperCase()));
  }
  return { leer, piezas, fabricante, parte, nombra };
});
