/* Cambio de foto base sin perder lo ubicado: con 4 puntos iguales en ambas fotos, cada marca pasa a su lugar en la nueva. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./enderezar.js')); else root.FotoBase = make(root.Enderezar); })(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2, punto = p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && n >= -2000 && n <= 32000);
  /* pares: [[x,y en la actual], [x,y en la nueva]] × 4 → matriz, o null si no sirven (en línea, en espejo o muy juntos) */
  function alinear(pares) {
    if (!Array.isArray(pares) || pares.length !== 4 || !pares.every(p => Array.isArray(p) && p.length === 2 && p.every(punto))) return null;
    for (const k of [0, 1]) for (let i = 0; i < 4; i++) { const t = pares.filter((_, j) => j !== i).map(p => p[k]); if (area(...t) < 2000) return null; }
    const m = E.matriz(pares.map(p => p[0]), pares.map(p => p[1])); if (!m || !m.every(Number.isFinite)) return null;
    for (const [p] of pares) if (m[6] * p[0] + m[7] * p[1] + m[8] <= .05) return null; const c = pares.reduce((a, [p]) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), o = E.pasar(m, c), x = E.pasar(m, [c[0] + 10, c[1]]), y = E.pasar(m, [c[0], c[1] + 10]);
    return (x[0] - o[0]) * (y[1] - o[1]) - (x[1] - o[1]) * (y[0] - o[0]) > 0 ? m : null;
  }
  const inversa = m => { const [a, b, c, d, e, f, g, h, i] = m, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), r = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map(v => v / D); return r.map(v => v / r[8]); };
  /* Lleva una marca (centro, tamaño y giro) a la otra foto */
  function mover(m, x) {
    const [cx, cy] = x.at, a0 = (x.ang || 0) * Math.PI / 180, wx = Math.cos(a0) * x.w / 2, wy = Math.sin(a0) * x.w / 2, hx = -Math.sin(a0) * x.h / 2, hy = Math.cos(a0) * x.h / 2, c = E.pasar(m, x.at), r = E.pasar(m, [cx + wx, cy + wy]), l = E.pasar(m, [cx - wx, cy - wy]), u = E.pasar(m, [cx - hx, cy - hy]), d = E.pasar(m, [cx + hx, cy + hy]), giro = Math.atan2(r[1] - l[1], r[0] - l[0]) / (Math.PI / 2), q = ((Math.round(giro) % 4) + 4) % 4, resto = Math.round((giro - Math.round(giro)) * 900) / 10, ang = Math.abs(resto) < 1.5 ? 0 : resto, W = Math.hypot(r[0] - l[0], r[1] - l[1]), H = Math.hypot(d[0] - u[0], d[1] - u[1]);
    return Object.assign({}, x, { at: c.map(Math.round), w: Math.max(4, Math.round(q % 2 ? H : W)), h: Math.max(4, Math.round(q % 2 ? W : H)), rot: ((x.rot || 0) + q) % 4, ...(ang || x.ang ? { ang } : {}) });
  }
  return { alinear, inversa, mover, pasar: E.pasar };
});
