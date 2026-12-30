/* Reconoce el encapsulado por el metal que se ve: compara las terminales de la foto con las medidas reales de cada uno.
   Sin red ni IA: es una comparación de formas, y siempre la confirma una persona. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Reconocer = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const N = 84, MAR = 1.24;
  /* Qué tanto parece metal cada punto: claro y sin el verde, azul o rojo de la placa */
  function metal(d, n = N) {
    const m = new Float32Array(n * n); for (let i = 0; i < m.length; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], lum = (.3 * r + .5 * g + .2 * b) / 255, tinte = Math.max(0, g - Math.max(r, b), b - Math.max(r, g), r - 1.7 * Math.max(g, b)) / 255; m[i] = Math.max(0, lum - 1.9 * tinte); }
    /* El 5% y el 95% quedan en 0 y 1: así no importa la luz de la foto */
    const s = [...m].sort((a, b) => a - b), a = s[Math.floor(s.length * .05)], z = Math.max(a + .12, s[Math.floor(s.length * .96)]); for (let i = 0; i < m.length; i++) m[i] = Math.max(0, Math.min(1, (m[i] - a) / (z - a))); return m;
  }
  const gira = ([x, y, w, h], rot) => { for (let i = 0; i < rot; i++) [x, y, w, h] = [-y, x, h, w]; return [x, y, w, h]; };
  /* Plantilla en una rejilla: 1 terminal, 0 cuerpo y huecos entre terminales, -1 fuera (no cuenta) */
  function plantilla(f, rot, G = 40) {
    const t = new Int8Array(G * G).fill(-1), fill = ([x, y, w, h], v) => { const x0 = Math.max(0, Math.round((x - w / 2 + .5) * G)), x1 = Math.min(G, Math.max(x0 + 1, Math.round((x + w / 2 + .5) * G))), y0 = Math.max(0, Math.round((y - h / 2 + .5) * G)), y1 = Math.min(G, Math.max(y0 + 1, Math.round((y + h / 2 + .5) * G))); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) t[j * G + i] = v; };
    t.fill(0); const b = f.b; fill(gira([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]], rot), 0); f.p.forEach(p => { if (!p[5]) fill(gira([p[1], p[2], p[3], p[4]], rot), 1); }); return t;
  }
  /* Parecido (-1 a 1) entre la plantilla y la foto, con el recuadro movido o estirado un poco: q = [cx, cy, w, h] en la rejilla */
  function parecido(M, t, q, G = 40) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let j = 0; j < G; j++) { const y = Math.round(q[1] + ((j + .5) / G - .5) * q[3]); if (y < 0 || y >= N) continue; for (let i = 0; i < G; i++) { const v = t[j * G + i]; if (v < 0) continue; const x = Math.round(q[0] + ((i + .5) / G - .5) * q[2]); if (x < 0 || x >= N) continue; const m = M[y * N + x]; n++; sa += v; sb += m; aa += v; bb += m * m; ab += v * m; } }
    const da = aa - sa * sa / n, db = bb - sb * sb / n; return n && da > 0 && db > 1e-6 ? (ab - sa * sb / n) / Math.sqrt(da * db) : 0;
  }
  /* M: metal de la zona (el recuadro ampliado MAR veces); ratio: ancho/alto del recuadro. Devuelve los mejores, sin repetir formas iguales. */
  function buscar(M, ratio, formas, max = 4) {
    const base = N / MAR, c = N / 2 - .5, out = [];
    for (const f of formas) { if (!f.p.some(p => !p[5])) continue; for (let rot = 0; rot < 4; rot++) { const r = rot % 2 ? 1 / f.r : f.r, off = Math.abs(Math.log(ratio / r)); if (off > .36) continue; const t = plantilla(f, rot), s = parecido(M, t, [c, c, base, base]); out.push({ f, rot, t, off, s }); } }
    out.sort((a, b) => (b.s - b.off * .5) - (a.s - a.off * .5)); const top = out.slice(0, 36);
    top.forEach(o => { let q = [c, c, base, base], s = o.s; for (const paso of [.06, .03, .015]) for (let v = 0; v < 3; v++) { let hit = false; for (const [k, d] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1], [3, 1], [3, -1]]) { const z = q.slice(); z[k] += d * paso * base; if (Math.abs(z[0] - c) > .1 * base || Math.abs(z[1] - c) > .1 * base || z[2] < .82 * base || z[3] < .82 * base || z[2] > 1.16 * base || z[3] > 1.16 * base) continue; const e = parecido(M, o.t, z); if (e > s + .002) { s = e; q = z; hit = true; } } if (!hit) break; }
      o.s = s; o.q = [(q[0] - c) / base, (q[1] - c) / base, q[2] / base, q[3] / base]; o.total = s - Math.abs(Math.log(ratio * o.q[2] / o.q[3] / (o.rot % 2 ? 1 / o.f.r : o.f.r))) * .45 + Math.min(.05, Math.log10(1 + (o.f.c || 0)) * .017); });
    top.sort((a, b) => b.total - a.total); const seen = new Set(), res = []; for (const o of top) { const k = o.f.g + '|' + o.f.p.length; if (seen.has(k)) continue; seen.add(k); res.push({ forma: o.f, rot: o.rot, s: o.s, total: o.total, ajuste: o.q }); if (res.length >= max) break; } return res;
  }
  /* Pieza de dos terminales: metal corrido en las dos puntas y casi nada a lo largo. ratio: ancho/alto del recuadro.
     franja: la raya clara que marca un lado del cuerpo, como la de los capacitores de tantalio. */
  function dosLados(M, ratio) {
    if (ratio > .8 && ratio < 1.25) return null; const at = ratio > 1 ? (l, a) => M[Math.round(a) * N + Math.round(l)] : (l, a) => M[Math.round(l) * N + Math.round(a)], base = N / MAR, o = (N - base) / 2, pro = (l0, l1, a0, a1) => { let s = 0, n = 0; for (let l = o + l0 * base; l <= o + l1 * base; l++) for (let a = o + a0 * base; a <= o + a1 * base; a++) { s += at(Math.min(N - 1, l), Math.min(N - 1, a)); n++; } return n ? s / n : 0; };
    /* En cada punta: el tramo más claro, y su parte más oscura para no confundirlo con varias patas separadas */
    const punta = lado => { let b = { m: 0, hueco: 0 }; for (let p = -.02; p <= .1; p += .02) { const q = lado ? 1 - p - .05 : p, z = [.3, .38, .46, .54, .62].map(a => pro(q, q + .05, a, a + .08)), m = z.reduce((x, y) => x + y) / 5; if (m > b.m) b = { m, hueco: Math.min(...z) }; } return b; }, A = punta(0), B = punta(1), cuerpo = pro(.35, .65, .15, .85), orilla = Math.max(pro(.3, .7, -.02, .05), pro(.3, .7, .95, 1.02));
    const si = Math.min(A.m, B.m) > .45 && Math.min(A.hueco / A.m, B.hueco / B.m) > .78 && cuerpo < .5 && Math.min(A.m, B.m) - orilla > .15; if (!si) return null;
    const f = [pro(.17, .27, .2, .8), pro(.73, .83, .2, .8)], medio = pro(.4, .6, .2, .8); return { franja: Math.abs(f[0] - f[1]) > .12 && Math.max(...f) - medio > .08, d: [A.m, A.hueco, B.m, B.hueco, cuerpo, orilla, ...f, medio].map(x => +x.toFixed(2)) };
  }
  /* Todos, del más al menos parecido: para la ventana donde se escoge viendo */
  function ordenar(M, ratio, formas) {
    const base = N / MAR, c = N / 2 - .5; return formas.map(f => { let s = -1; if (f.p.some(p => !p[5])) for (let rot = 0; rot < 4; rot++) { const off = Math.abs(Math.log(ratio / (rot % 2 ? 1 / f.r : f.r))); if (off <= .5) s = Math.max(s, parecido(M, plantilla(f, rot), [c, c, base, base]) - off * .5); } return { f, s: s + Math.min(.05, Math.log10(1 + (f.c || 0)) * .017) }; }).sort((a, b) => b.s - a.s).map(x => x.f);
  }
  /* Capacitor de tantalio o polímero con su valor en clave: letra del voltaje, letra del valor y potencia de diez en pF. «CN7»: 16 V, 3.3 × 10⁷ pF = 33 µF.
     La e chica es 2.5 V y la E grande 25 V; al leer una foto se confunden, así que ahí no se dice el voltaje. */
  const VCL = { e: 2.5, G: 4, J: 6.3, A: 10, C: 16, D: 20, E: 25, V: 35 }, CCL = { A: 1, E: 1.5, J: 2.2, N: 3.3, S: 4.7, W: 6.8 };
  function clave(t, leido) {
    const m = /^([eGJACDEV])([AEJNSW])([5-9])$/.exec(String(t || '').trim().replace(/^[^e]/, x => x.toUpperCase()).replace(/^(.)(.)/, (_, a, b) => a + b.toUpperCase())); if (!m) return null;
    const c = Number((CCL[m[2]] * 10 ** (Number(m[3]) - 6)).toPrecision(2)), v = leido && /e/i.test(m[1]) ? '' : ' ' + VCL[m[1]] + ' V'; return { dice: m[0], name: c + ' µF' + v };
  }
  return { clave, ordenar, dosLados, N, MAR, metal, buscar, plantilla, parecido };
});
