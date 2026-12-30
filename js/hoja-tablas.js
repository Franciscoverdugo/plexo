/* Tablas de una hoja de datos: qué marca lleva cada pieza y sus valores (límites, operación y características).
   Solo entra lo que cae claro en su renglón y su columna. Lo dudoso se queda fuera. pz: HojaPines.piezas por página. Sin DOM, con pruebas. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.HojaTablas = make(); })(this, function () {
  'use strict';
  const menos = s => String(s).replace(/[\u2212\u2013\u2012\u2010\u2011]/g, '-').replace(/\u00a0/g, ' ').trim(), llave = s => menos(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  /* Renglones de una página, de arriba abajo */
  function filas(l) { const out = []; for (const i of l.filter(i => !i.r && i.s.trim()).sort((a, b) => a.cy - b.cy || a.x0 - b.x0)) { const u = out.at(-1); if (u && Math.abs(u.cy - i.cy) < 3.2) u.l.push(i); else out.push({ cy: i.cy, l: [i] }); } out.forEach(f => f.l.sort((a, b) => a.x0 - b.x0)); return out; }
  /* ----- Marcas ----- */
  const CAB_M = /^(?:(?:part|device|top|top[- ]?side|package|product|type|smd)\s*)?(?:marking|mark|branding)(?:\s*codes?)?(?:\s*(?:\(?\d\)?|\[\d\]|\*+|†))*$/i, CAB_N = /^(?:lead free finish|(?:orderable |ordering |order |type |product |sales )?(?:part|type|device|product|model|order)(?:able)?(?:\s*(?:number|no\.?|code|name|type))?|type \/ ordering code|ordering (?:number|code)|commercial product code)(?:\s*(?:\(?\d\)?|\[\d\]|\*+|†))*$/i;
  const NO_M = /^(yes|no|tape|reel|rohs|green|active|obsolete|production|sn|call ti|tbd|n\/?a|none|see|note|marking|package|type|number|logo|date|code|lot|year|week|pin ?1|samacsys)$/i;
  const marcaOk = t => /^[A-Z0-9][A-Z0-9 ./+-]{0,14}$/.test(t) && /[A-Z0-9]{2}/.test(t) && !NO_M.test(t) && !/^\d{1,2}$/.test(t) && !/^(SOT|SOIC|TSSOP|MSOP|QFN|DFN|SC-?70|TO-?\d|LEVEL)/.test(t) && !/(.)\1{3}|YWW|YYWW|XXX/.test(t);
  /* nombres: las piezas del catálogo que usan esta hoja. Una marca vale si su renglón nombra una pieza de la misma familia. */
  function marcas(pags, pz, nombres) {
    const raiz = [...new Set(nombres.map(n => { const k = llave(n.split(/x/)[0]); return (/^[A-Z]*\d{2,}/.exec(k) || [k])[0]; }).filter(k => k.length > 3 && /\d/.test(k)))], out = new Map(); if (!raiz.length) return [];
    pz.forEach((l, p) => {
      const F = filas(l); F.forEach((f, i) => {
        const cm = f.l.filter(c => CAB_M.test(menos(c.s))); if (cm.length !== 1) return; const m = cm[0], cn = F.slice(Math.max(0, i - 1), i + 2).filter(g => Math.abs(g.cy - f.cy) < 14).flatMap(g => g.l).filter(c => c !== m && CAB_N.test(menos(c.s))).sort((a, b) => a.x0 - b.x0); if (!cn.length) return; let y = f.cy;
        for (const g of F.slice(i + 1, i + 90)) {
          if (g.cy - y > 70 || g.l.some(c => CAB_M.test(menos(c.s)))) break; const n = g.l.find(c => cn.some(q => Math.abs(c.x0 - q.x0) < 45 || (c.cx > q.x0 - 10 && c.cx < q.x1 + 10)) && raiz.some(r => llave(c.s).startsWith(r)) && !/\s\S+\s/.test(c.s.trim())), v = g.l.filter(c => c !== n && c.x1 > m.x0 - 14 && c.x0 < m.x1 + 14 && !cn.some(q => Math.abs(c.x0 - q.x0) < Math.abs(c.x0 - m.x0) && Math.abs(c.cx - q.cx) < Math.abs(c.cx - m.cx)) && Math.abs(c.cx - m.cx) < 46); if (!n) continue; y = g.cy; if (v.length !== 1) continue;
          const orden = menos(n.s).split(/[\s,(]/)[0], pack = g.l.filter(c => c !== n && c !== v[0]).map(c => menos(c.s)).join(' '), pines = Number((/\)\s*\|?\s*(\d{1,3})\b/.exec(pack) || /\b(\d{1,2})-(?:lead|ld|pin|bump|ball)\b/i.exec(pack) || /\b(?:SOT-?23|TSOT|SC-?70|DFN|SOIC|MSOP|TSSOP|QFN|SOP)-(\d{1,2})\b/i.exec(pack) || [])[1] || 0);
          for (let t of menos(v[0].s).replace(/^\(|\)$/g, '').split(/\s*[,;|]\s*/).map(t => t.replace(/[*†‡#]+$/, '').trim())) {
            /* «%1P» o «*EB»: la primera letra dice en qué fábrica se hizo y cambia de un chip a otro */
            const fab = /^[%*]/.test(t); t = t.replace(/^[%*+.]\s?/, ''); if (!marcaOk(t) || (llave(orden).startsWith(llave(t)) && (llave(t).length > 5 || !/\d/.test(t)))) continue; const k = orden + '|' + t; if (!out.has(k)) out.set(k, { marca: t, fab, orden, pines: pines <= 100 ? pines : 0, pag: pags[p].n }); }
        }
      });
    }); return [...out.values()];
  }
  /* ----- Valores ----- */
  const UN = { V: 'V', Vdc: 'V', VDC: 'V', mV: 'mV', kV: 'kV', A: 'A', Adc: 'A', mA: 'mA', 'µA': 'µA', uA: 'µA', nA: 'nA', pA: 'pA', W: 'W', mW: 'mW', kW: 'kW', '°C': '°C', '°C/W': '°C/W', 'K/W': '°C/W', 'Ω': 'Ω', 'mΩ': 'mΩ', 'kΩ': 'kΩ', 'MΩ': 'MΩ', pF: 'pF', nF: 'nF', 'µF': 'µF', ns: 'ns', 'µs': 'µs', us: 'µs', ms: 'ms', Hz: 'Hz', kHz: 'kHz', MHz: 'MHz', GHz: 'GHz', nC: 'nC', '%': '%', dB: 'dB' };
  const unidad = s => { const t = menos(s).replace(/\s+/g, '').replace(/\u03bc|\u00b5/g, 'µ').replace(/\u2126|\u03a9/g, 'Ω').replace(/[˚º]/g, '°'); return Object.hasOwn(UN, t) ? UN[t] : ''; };
  const NUM = /^([+-]|±)?\s?(\d{1,6}(?:\.\d{1,4})?)$/, numero = s => { const m = NUM.exec(menos(s).replace(/^\+\/-/, '±')); return m ? { v: Number(m[2]) * (m[1] === '-' ? -1 : 1), mm: m[1] === '±' } : null; }, vacio = s => /^(-{1,3}|—|―|\.{1,3}|n\/?a)$/i.test(menos(s));
  /* «-0.3 to 6», «± 20», «150». Devuelve [mínimo, máximo] o null */
  function rango(s) { const t = menos(s).replace(/\s*(?:V|°C|A|mA|W)\s*(?=to\b|$)/g, ' ').trim(), m = /^([+-]?\s?\d+(?:\.\d+)?)\s*(?:to|~|\.{3})\s*([+-]?\s?\d+(?:\.\d+)?)$/i.exec(t); if (m) { const a = numero(m[1].replace(/\s/g, '')), b = numero(m[2].replace(/\s/g, '')); return a && b && a.v < b.v ? [a.v, b.v] : null; } const n = numero(t); return n ? n.mm ? [-n.v, n.v] : [null, n.v] : null; }
  const CLASE = [[/absolute maximum|limiting values|maximum ratings/i, 'max'], [/recommended operating|operating (conditions|ranges?|ratings)/i, 'op'], [/characteristics|specifications/i, 'car']], NOTA = /\bnotes?\b|stress|exceed|see |refer/i;
  /* Un encapsulado, un número de parte o una condición suelta no dicen qué se midió: son renglones que siguen a otro */
  const SOLO = /^(?:(?:SOT|SOD|SOIC|SO|TO|DFN|W?QFN|T?SSOP|MSOP|SC|DSN|WLCSP|PDIP|DIP|LFPAK)-?\d*[\w-]*|[A-Z]{2,}\d{2,}[\w./-]*|[TV][A-Za-z]{0,3}\s*[=<>].*)$/;
  const H = { min: /^min(imum|\.)?$/i, typ: /^(typ(ical|\.)?|nom(inal|\.)?)$/i, max: /^max(imum|\.)?$/i, uno: /^(value|rating|ratings|limit|limits|values)$/i, u: /^units?$/i, nom: /^(parameters?|characteristics?|ratings?|description|symbol\/parameter|item)$/i, sim: /^symbols?$/i };
  /* Un signo menos que el PDF dejó suelto se une con su número; una cifra chica y levantada es una nota, no parte del valor */
  function celdas(f) { const out = []; for (const c of f.l) { const u = out.at(-1), t = menos(c.s); if (u && /^[+-]$/.test(u.t) && /^[\d.]/.test(t) && c.x0 - u.x1 < 7) { u.t += t; u.x1 = c.x1; u.cx = (u.x0 + u.x1) / 2; continue; } if (u && t === '%' && 0) continue; if (u && /^°$/.test(u.t) && /^C(\/W)?$/.test(t) && c.x0 - u.x1 < 4) { u.t += t; u.x1 = c.x1; u.cx = (u.x0 + u.x1) / 2; continue; } out.push({ t, x0: c.x0, x1: c.x1, cx: c.cx, h: c.h }); } return out; }
  function valores(pags, pz) {
    const out = [], ya = new Set();
    pz.forEach((l, p) => {
      if (out.length > 90) return; const F = filas(l).map(f => ({ cy: f.cy, c: celdas(f) })); let clase = '';
      for (let i = 0; i < F.length; i++) {
        const f = F[i], tit = f.c.map(c => c.t).join(' '); if (tit.length < 150 && !NOTA.test(tit)) { const k = CLASE.find(([r]) => r.test(tit)); if (k) clase = k[1]; }
        const uno = k => { const q = f.c.filter(c => H[k].test(c.t.replace(/\s*\(\d\)$/, ''))); return q.length === 1 ? q[0] : q.length ? 'dos' : null; }, u = uno('u'), a = uno('min'), b = uno('typ'), m = uno('max'); /* «Rating | Value | Unit»: el valor es la última de las dos */ let v = f.c.filter(c => H.uno.test(c.t)).at(-1) || null; if (!u || u === 'dos' || !clase || [a, b, m].includes('dos')) continue; if (v && (v.x1 < u.x0 - 260 || v === f.c[0])) v = null; const tres = a && m; if (!tres && !v) continue; const izq = Math.min(...[a, b, m, tres ? null : v].filter(Boolean).map(c => c.x0));
        const nc = f.c.find(c => H.nom.test(c.t) && c.x1 < izq) || (uno('sim') && uno('sim') !== 'dos' ? null : f.c[0]), sc = uno('sim'), col = tres ? [['min', a], ['typ', b], ['max', m]].filter(x => x[1]) : [['uno', v]], paso = tres ? Math.min(...col.slice(1).map((x, j) => x[1].cx - col[j][1].cx)) / 2 : 60; if (!nc || paso < 8) continue; let y = f.cy;
        const abajo = F.slice(i + 1, i + 70); for (const [gi, g] of abajo.entries()) {
          const tg = g.c.map(c => c.t).join(' '); if (g.cy - y > 60 || (g.c.some(c => H.u.test(c.t)) && g.c.length > 2)) break; const ug = g.c.filter(c => Math.abs(c.cx - u.cx) < 16 && unidad(c.t)); if (ug.length !== 1) continue; y = g.cy; const un = unidad(ug[0].t), nom = g.c.filter(c => Math.abs(c.x0 - nc.x0) < 26 || (c.x0 < nc.x1 && c.x1 > nc.x0 && c.x1 < izq)); if (nom.length !== 1 || nom[0].x1 > izq - 2) continue;
          let N = nom[0].t; /* el nombre sigue en el renglón de abajo */ for (const q of abajo.slice(gi + 1, gi + 3)) { const z = q.c[0]; if (!z || q.cy - g.cy > 13 * 2 || !(Math.abs(z.x0 - nom[0].x0) < 3 && /^[a-z(]/.test(z.t) && z.t.length < 40) || q.c.some(c => unidad(c.t) || numero(c.t) || rango(c.t))) break; N += ' ' + z.t; }
          N = N.replace(/\s*[.·…]{3,}.*$/, '').replace(/\s*\((?:notes?\s*)?\d(?:\s*,\s*\d)*\)/gi, '').replace(/\b(current|voltage|resistance|charge|time|dissipation|capacitance)[a-h]\b/gi, '$1').replace(/\s+/g, ' ').trim(); if (N.length < 4 || N.length > 90 || !/[a-z]{3}/i.test(N) || /^(and|or|to|at|with|note)\b/i.test(N) || SOLO.test(N) || (N.match(/\(/g) || []).length !== (N.match(/\)/g) || []).length) continue;
          const zona = g.c.filter(c => c !== ug[0] && c.x1 > izq - (tres ? paso : 40) && c.x0 < u.x0), r = { min: null, typ: null, max: null }; let mal = false, hay = 0;
          for (const c of zona) { if (c === nom[0] || vacio(c.t)) continue; if (tres) { const q = col.map(([k, z]) => [Math.abs(z.cx - c.cx), k]).sort((x, z) => x[0] - z[0])[0], n = numero(c.t); if (!n) { if (c.x0 > izq - paso * .5) mal = true; continue; } if (q[0] > paso * .9) { if (c.cx > izq) mal = true; continue; } if (r[q[1]] !== null) mal = true; if (n.mm && q[1] !== 'min') { if (r.min === null && q[1] === 'max') r.min = -n.v; else mal = true; } r[q[1]] = n.v; hay++; } else { const q = Math.abs(c.cx - v.cx) < 60 && rango(c.t); if (!q) { if (Math.abs(c.cx - v.cx) < 60) mal = true; continue; } if (hay) mal = true; [r.min, r.max] = q; hay++; } }
          if (mal || !hay) continue; const o = [r.min, r.typ, r.max].filter(x => x !== null); if (o.some((x, j) => j && Math.abs(o[j - 1]) > Math.abs(x) && o[j - 1] > x)) continue;
          const S = sc && sc !== 'dos' ? g.c.filter(c => Math.abs(c.cx - sc.cx) < 34 && c !== nom[0] && c.t.length < 16) : [], cond = g.c.filter(c => c !== nom[0] && !S.includes(c) && c !== ug[0] && !zona.includes(c) && c.x0 > nom[0].x1 && c.x1 < izq).map(c => c.t).join(' ').slice(0, 90), k = [clase, N, cond].join('|'); if (ya.has(k)) continue; ya.add(k); if (tg.length > 330) continue;
          out.push({ t: clase, n: N, s: S.length === 1 ? S[0].t.replace(/\s/g, '') : '', c: cond, ...r, u: un, pag: pags[p].n });
        }
      }
      /* Lista con puntos, sin tabla: «Entrada a tierra ........ -0.3V to +80V» */
      let max = false; for (const f of F) { const t = f.c.map(c => c.t).join(' '); if (/absolute maximum ratings/i.test(t) && t.length < 80) { max = true; continue; } if (!max) continue; if (/electrical characteristics|pin configuration|order information/i.test(t)) break;
        for (const m of t.matchAll(/([A-Za-z][A-Za-z0-9 ,/()+-]{2,60}?)\s*[.·…](?:\s?[.·…]){4,}\s*([+-]?\d+(?:\.\d+)?)\s?(V|A|mA)?\s*(?:to\s*([+-]?\d+(?:\.\d+)?)\s?)?(V|°C|A|mA|mW|W)(?![\w/])(?!\s*to\b)(?!\s*\+)/g)) { const v1 = Number(m[2]), v2 = m[4] === undefined ? null : Number(m[4]), N = m[1].replace(/^[\d.)\s]+/, '').trim(); if ((v2 !== null && v1 >= v2) || !/[A-Za-z]{2}/.test(N) || (N.match(/\(/g) || []).length !== (N.match(/\)/g) || []).length || (m[3] && m[3] !== m[5])) continue; const k = 'max|' + N + '|'; if (ya.has(k)) continue; ya.add(k); out.push({ t: 'max', n: N, s: '', c: '', min: v2 === null ? null : v1, typ: null, max: v2 === null ? v1 : v2, u: m[5], pag: pags[p].n }); } }
    }); return out.slice(0, 90);
  }
  /* Algunas hojas escriben µ y Ω con otra letra tipográfica y en el texto salen «m» y «W»: «250 µA» se leería «250 mA», mil veces más.
     Se nota porque la «m» viene suelta, pegada a su «A». Si la hoja también trae «m»+«W» sueltas y ningún µ de verdad, se corrige; si no es seguro, ese dato no se usa. */
  const DUDA = '¤';
  function letras(P) {
    const pares = []; let mu = false, om = false;
    for (const p of P) for (const i of p.items) { if (/[µμ]/.test(i.s)) mu = true; if (i.r || i.s.trim() !== 'm') continue; const j = p.items.find(j => j !== i && !j.r && Math.abs(j.y - i.y) < 1.5 && Math.abs(j.x - i.x - i.w) < 1.5 && /^[AW]\b/.test(j.s)); if (!j) continue; if (j.s[0] === 'W') om = true; pares.push([i, j]); }
    if (!pares.length) return P; const seguro = om && !mu, cambia = new Map(); for (const [i, j] of pares) { if (j.s[0] === 'A') cambia.set(i, seguro ? 'µ' : DUDA); else if (seguro) cambia.set(j, 'Ω' + j.s.slice(1)); else cambia.set(i, DUDA); }
    return P.map(p => ({ ...p, items: p.items.map(i => cambia.has(i) ? { ...i, s: cambia.get(i) } : i) }));
  }
  /* Lo que quedó en duda no se enseña: sin unidad no hay dato, y una resistencia nunca va en watts */
  const limpios = l => l.filter(x => !(x.n + x.s).includes(DUDA) && !(/resistance|r ?ds/i.test(x.n + ' ' + x.s) && /^[mk]?W$/.test(x.u))).map(x => String(x.c || '').includes(DUDA) ? { ...x, c: '' } : x);
  return { filas, marcas, valores, unidad, rango, llave, letras, limpios };
});
