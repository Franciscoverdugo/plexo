/* Lo demás que dice una hoja de datos, además de sus pines: qué es, su encapsulado y, en un MOSFET, sus límites y su umbral.
   Se toma solo si el renglón y la columna no dejan duda; si no, falta. pz: HojaPines.piezas por página. Sin DOM, con pruebas. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./simbolo.js')); else root.HojaDatos = make(root.Simbolo); })(this, function (Simbolo) {
  'use strict';
  const num = s => { const m = /^([±+-]?)(\d{1,4}(?:\.\d{1,3})?)[a-h]?$/.exec(String(s).replace(/[\u2212\u2013]/g, '-').replace(/\s/g, '')); return m ? { v: Number(m[2]), neg: m[1] === '-' } : null; };
  const fila = (l, a, d) => l.filter(i => !i.r && i !== a && Math.abs(i.cy - a.cy) < d), CAN = [/(^|\s)(n[- ]?ch|q1\b)/i, /(^|\s)(p[- ]?ch|q2\b)/i];
  /* A qué transistor toca un valor: por la columna o por el renglón que dice N, P, Q1 o Q2 */
  function duenos(t, canal) { const k = CAN.findIndex(r => r.test(t.s)); if (k < 0) return []; if (/q[12]/i.test(t.s)) return [k]; return [...canal].map((c, i) => c === 'NP'[k] ? i : -1).filter(i => i >= 0); }
  function limite(pz, re, n, canal) {
    for (const l of pz.slice(0, 5)) for (const a of l.filter(i => re.test(i.s))) {
      const v = fila(l, a, 4.5).filter(i => i.x0 > a.x1 && num(i.s)).sort((x, y) => x.cx - y.cx), mix = new Set(canal).size > 1; if (!v.length || v.length > 2) continue; const out = Array(n).fill(null);
      if (v.length === 1) { if (mix) continue; out.fill(num(v[0].s).v); return out; } if (n !== 2) continue;
      for (const c of v) { const cab = l.filter(i => i.cy < a.cy - 4 && a.cy - i.cy < 90 && i.s.length < 16 && Math.abs(i.cx - c.cx) < 22 && CAN.some(r => r.test(i.s))).sort((x, y) => y.cy - x.cy)[0]; let d = cab ? duenos(cab, canal) : []; if (!d.length && mix && num(v[0].s).neg !== num(v[1].s).neg) d = [canal.indexOf(num(c.s).neg ? 'P' : 'N')]; d.forEach(i => { out[i] = num(c.s).v; }); }
      if (out.every(x => x !== null)) return out;
    }
    return null;
  }
  function umbral(pz, n, canal) {
    for (const l of pz.slice(0, 6)) for (const a of l.filter(i => /^gate[- ]?(to[- ]?)?(source )?threshold voltage$/i.test(i.s))) {
      const col = re => l.filter(i => re.test(i.s) && i.cy < a.cy).sort((x, y) => y.cy - x.cy)[0], lo = col(/^min(imum)?\.?$/i), hi = col(/^max(imum)?\.?$/i); if (!lo || !hi || Math.abs(lo.cy - hi.cy) > 4) continue;
      const en = (h, d) => fila(l, a, d).filter(i => num(i.s) && Math.abs(i.cx - h.cx) < 12), out = Array(n).fill(null), tag = fila(l, a, 12).filter(i => i.s.length < 11 && CAN.some(r => r.test(i.s)));
      if (tag.length) for (const t of tag) { const x = en(lo, 12).find(i => Math.abs(i.cy - t.cy) < 3), y = en(hi, 12).find(i => Math.abs(i.cy - t.cy) < 3); if (x && y) duenos(t, canal).forEach(i => { out[i] = [num(x.s).v, num(y.s).v]; }); }
      else if (new Set(canal).size < 2) { const x = en(lo, 4.5), y = en(hi, 4.5); if (x.length === 1 && y.length === 1) out.fill([num(x[0].s).v, num(y[0].s).v]); }
      if (out.every(x => x && x[0] <= x[1])) return out;
    }
    return null;
  }
  function fet(pz, trans, canal) {
    const n = trans.length; if (!n || canal.length !== n) return null; const o = { vds: limite(pz, /^drain[- ]?(to[- ]?)?source voltage$/i, n, canal), vgs: limite(pz, /^gate[- ]?(to[- ]?)?source voltage$/i, n, canal), vth: umbral(pz, n, canal) }; Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }); return Object.keys(o).length ? o : null;
  }
  const QUE = [[/half[- ]bridge|power block/, 'Medio puente de MOSFET'], [/battery[- ]charg|charge controller|charger ic/, 'Cargador de batería'], [/fuel gauge/, 'Medidor de batería'], [/step[- ]?down|buck/, 'Regulador reductor'], [/step[- ]?up|boost/, 'Regulador elevador'], [/low[- ]?dropout|\bldo\b|linear regulator/, 'Regulador lineal'], [/load switch|power switch/, 'Interruptor de carga'], [/serial (nor )?flash|flash memory/, 'Memoria flash'], [/eeprom/, 'Memoria EEPROM'], [/operational amplifier|op[- ]?amp/, 'Amplificador operacional'], [/comparator/, 'Comparador'], [/audio (codec|amplifier)|class[- ]d/, 'Audio'], [/usb type[- ]?c|power delivery/, 'Controlador USB-C'], [/hdmi/, 'Circuito HDMI'], [/level (shifter|translator)|voltage translator/, 'Convertidor de niveles'], [/esd protection|tvs/, 'Protección ESD'], [/temperature sensor/, 'Sensor de temperatura'], [/microcontroller/, 'Microcontrolador'], [/schottky/, 'Diodo Schottky'], [/voltage regulator/, 'Regulador de voltaje']];
  /* Qué es, en pocas palabras. Sale del título; si no se reconoce, queda vacío. */
  function que(pags, pz, trans, canal, datos) {
    if (trans.length) { const c = [...new Set(canal)].sort().join(' y '), v = datos && datos.vds && new Set(datos.vds).size === 1 ? ' de ' + datos.vds[0] + ' V' : ''; return (trans.length > 1 ? trans.length + ' ' : '') + 'MOSFET' + (c ? ' canal ' + c : '') + v; }
    const p = pags[0]; if (!p || !pz[0]) return ''; const l = pz[0].filter(i => !i.r && i.cy < p.h * .4 && i.h > 10.5 && i.s.length > 6), t = l.map(i => i.s).join(' ').toLowerCase(), c = new Set([...t.matchAll(/\b([np])[- ]?(?:channel|ch\b)/g)].map(m => m[1].toUpperCase())), q = QUE.find(([re]) => re.test(t)); if (q) return q[1]; return c.size && /mosfet|fet\b|transistor/.test(t) && !/controller|driver|charger|regulator|converter|selector/.test(t) ? 'MOSFET canal ' + [...c].sort().join(' y ') : '';
  }
  const PACK = /\b(powerpak\s?(?:so-?8|1212-?8)|so-?8|soic-?\d{1,2}|sot-?\d{2,3}(?:-\d)?|to-?2\d\d|dpak|d2pak|tsop-?6|msop-?\d{1,2}|t?ssop-?\d{1,2}|v?w?u?qfn-?\d{1,2}|dfn-?\d{1,2}|w?son-?\d{0,2})\b/i;
  function encapsulado(pz, titulo) { const l = (pz[0] || []).map(i => PACK.exec(i.s)).filter(Boolean).map(m => m[1]), p = l.find(s => /powerpak/i.test(s)), t = PACK.exec(titulo || ''); return (p || (t && t[1]) || l[0] || '').replace(/\s+/g, ' '); }
  /* Todo junto para una lista de pines ya encontrada */
  function lee(pags, pz, op) { const T = Simbolo.de(op.pins), canal = Simbolo.canales(pz, T); return completa(pags, pz, op, T, canal); }
  const completa = (pags, pz, op, T, canal) => { const datos = fet(pz, T, canal); return { trans: T, canal, datos, que: que(pags, pz, T, canal, datos), pack: encapsulado(pz, op.titulo) }; };
  return { lee, completa, fet, que, encapsulado };
});
