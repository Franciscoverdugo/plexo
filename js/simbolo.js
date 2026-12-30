/* El esquema de una pieza a partir de los nombres de sus pines: qué transistores trae y qué pin es cada terminal.
   Solo MOSFET, y solo si todos los pines cuadran: una D sola también puede ser un dato. Sin DOM, con pruebas. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Simbolo = make(); })(this, function () {
  'use strict';
  const ROL = { G: 'G', GATE: 'G', S: 'S', SOURCE: 'S', D: 'D', DRAIN: 'D' }, LIBRE = /^(NC|N\/C|EP|PAD|TAB|-)?$/;
  const rol = s => { const m = /^(?:[QM](\d))?(GATE|SOURCE|DRAIN|[GSD])(\d?)$/.exec(s) || /^()(?:)(\d)([GSD])$/.exec(s); if (!m) return null; return /^\d$/.test(m[2]) ? { r: m[3], i: m[2] } : { r: ROL[m[2]], i: m[3] || m[1] || '' }; };
  /* pins: [{ pin, name }] → [{ i, G: [pines], S: [...], D: [...], n: { G: 'G1', … } }] o [] */
  function de(pins) {
    const l = []; for (const p of pins || []) { const s = String(p.name || '').split(' · ').pop().toUpperCase().replace(/[\s_()-]+/g, ''); if (LIBRE.test(s)) continue; for (const k of s.split('/')) { const q = rol(k); if (!q) return []; l.push(Object.assign(q, { pin: String(p.pin) })); } }
    const ids = [...new Set(l.filter(q => q.i).map(q => q.i))].sort(); if (!ids.length) ids.push(''); if (ids.length > 4) return [];
    const out = ids.map(i => { const x = { i, G: [], S: [], D: [], n: {} }; for (const q of l) if (q.i === i || !q.i) { if (!x[q.r].includes(q.pin)) x[q.r].push(q.pin); x.n[q.r] = q.r + q.i; } return x; });
    return out.every(x => x.G.length && x.S.length && x.D.length) ? out : [];
  }
  /* Lo que dice la descripción: «MOSFET canal P de 20 V» */
  function deTexto(t, n) { const s = String(t || ''), hay = k => new RegExp('canal(es)?\\s+' + k + '\\b|\\b' + k + '[- ]?(ch\\b|chan)', 'i').test(s), N = hay('N'), P = hay('P'); return N === P || /\bN\s*(y|and|&|\+)\s*-?\s*P\b|\bP\s*(y|and|&|\+)\s*-?\s*N\b/i.test(s) ? '' : (N ? 'N' : 'P').repeat(n); }
  /* Canal de cada transistor según la hoja: el rótulo que está junto a su dibujo. Si no queda claro, ''.
     paginas: lo que regresa HojaPines.piezas por página */
  function canales(paginas, trans) {
    if (!trans.length) return ''; const pags = paginas.slice(0, 3), ROT = /^(N|P)[- ]?channel(\s+mosfet)?$/i; let N = false, P = false;
    pags.forEach(l => l.forEach(i => { if (/\bN[- ]?channel/i.test(i.s) || /\bN-?\s+and\s+P/i.test(i.s)) N = true; if (/\bP[- ]?channel/i.test(i.s) || /\bP-?\s+and\s+N/i.test(i.s)) P = true; }));
    if (N !== P) return (N ? 'N' : 'P').repeat(trans.length); if (!N) return '';
    const out = trans.map(t => {
      /* De las tres letras más juntas, el rótulo que les queda claramente más cerca */
      let mejor = null; for (const l of pags) {
        const de = k => l.filter(i => i.s.toUpperCase() === t.n[k]), rot = l.filter(i => ROT.test(i.s)); if (!rot.length) continue;
        for (const g of de('G')) for (const s of de('S')) for (const d of de('D')) {
          const x = [g, s, d], cx = x.reduce((a, i) => a + i.cx, 0) / 3, cy = x.reduce((a, i) => a + i.cy, 0) / 3, m = Math.max(...x.map(i => Math.hypot(i.cx - cx, i.cy - cy))); if (m > 80 || (mejor && m >= mejor.m)) continue;
          const v = rot.map(r => [Math.hypot(r.cx - cx, r.cy - cy), r.s[0].toUpperCase()]).sort((a, b) => a[0] - b[0]), otro = v.find(q => q[1] !== v[0][1]); if (v[0][0] < 100 && (!otro || otro[0] > v[0][0] * 1.25)) mejor = { m, c: v[0][1] };
        }
      }
      return mejor ? mejor.c : '';
    });
    /* La hoja habla de los dos canales: si todos salieron iguales, algo se leyó mal */
    return out.every(Boolean) && (trans.length < 2 || new Set(out).size > 1) ? out.join('') : '';
  }
  const QUE = { G: 'Compuerta (gate): su voltaje contra la fuente enciende o apaga el transistor', S: 'Fuente (source): la referencia de la compuerta', D: 'Drenaje (drain): por aquí pasa la corriente hacia o desde la fuente' };
  /* Por dentro hay un diodo: en canal N va de la fuente al drenaje; en canal P, al revés. La punta roja del multímetro es el positivo. */
  const prueba = (t, c) => c === 'N' ? { roja: t.n.S, negra: t.n.D } : c === 'P' ? { roja: t.n.D, negra: t.n.S } : null;
  const limpia = c => /^[NP]{1,4}$/.test(String(c || '')) ? String(c) : '';
  /* Límites y umbral, uno por transistor. Solo números razonables. */
  function datos(x, n) {
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { return null; } } if (!x || typeof x !== 'object') return null; const ok = v => typeof v === 'number' && v > 0 && v < 5000, o = {}, l = k => Array.isArray(x[k]) && x[k].length > 0 && x[k].length < 5 && (!n || x[k].length === n);
    for (const k of ['vds', 'vgs']) if (l(k) && x[k].every(ok)) o[k] = x[k].slice(); if (l('vth') && x.vth.every(v => Array.isArray(v) && v.length === 2 && v.every(ok) && v[0] <= v[1])) o.vth = x.vth.map(v => v.slice()); return Object.keys(o).length ? o : null;
  }
  /* ----- Símbolo de un chip cualquiera: sus pines juntos por nombre y ordenados por lo que hacen ----- */
  const ARRIBA = /^(\+?\d+V\d*|[ADP]?V(CC|DD|IN|BUS|BAT|SYS|CORE|IO|PWR|PP)[A-Z]?\d*|[AP]VIN\d*|IN|BAT\+?|V\+)$/, ABAJO = /^([ADPS]?GND\w*|VSS\w*|VEE|V-|EP|PAD|THERMALPAD|EXPOSEDPAD|PWPD)$/, DER = /^(V?OUT\w*|VO\d?|Q\d?|SW\w*|LX\d?|LL\d?|VSW|PH(ASE)?\d?|DRV\w*|[UL]GATE\d?|TX\w*|PG\w*|POK\d?|INT\w*|IRQ\w*|FAULT\w*|ALERT\w*|VREF\d?|VREG\d?|VLDO\w*|LDO\w*|DO|MISO|SO|SDO|BST\d?|BOOT\d?|VBST\d?|CLKOUT|VCLK|MON|IMON)$/, CTRL = /^(EN\w*|CE|SHDN\w*|V?FB\d?|CS\w*|SCL\w*|SDA\w*|CLK\w*|SCLK|SCK|RX\w*|RST\w*|N?RESET\w*|DI|MOSI|SI|SDI|WP\w*|HOLD\w*|SEL\w*|MODE\w*|COMP\d?|SS\d?|RT|D|IN[+-]?\d?|ADDR?\w*|A\d)$/;
  function bloque(pins) {
    const con = (pins || []).filter(p => String(p.name || '').trim()), nc = [], g = new Map(); if (con.length < 4 || con.length < (pins || []).length * .7) return null;
    for (const p of con) { const n = String(p.name).split(' · ').pop().trim(), k = n.toUpperCase().replace(/[\s_#~/()]+/g, ''); if (/^(NC|DNC|N\/?C)$/.test(k)) { nc.push(String(p.pin)); continue; } if (!g.has(k)) g.set(k, { n, k, pins: [] }); g.get(k).pins.push(String(p.pin)); }
    const l = [...g.values()], o = { arriba: [], abajo: [], izq: [], der: [], nc }; if (l.length < 3 || l.length > 60) return null; const libres = [];
    l.forEach(x => (ABAJO.test(x.k) ? o.abajo : ARRIBA.test(x.k) ? o.arriba : DER.test(x.k) ? o.der : CTRL.test(x.k) ? o.izq : libres).push(x)); while (o.arriba.length > 5) o.izq.unshift(o.arriba.pop());
    /* Lo que no se reconoce va al lado con menos: el lugar no dice nada de esos pines */
    libres.forEach(x => (o.izq.length <= o.der.length ? o.izq : o.der).push(x)); return o;
  }
  return { de, deTexto, canales, QUE, prueba, limpia, datos, bloque };
});
