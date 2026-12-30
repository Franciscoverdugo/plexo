/* Endereza la foto de una placa tomada en ángulo. La placa es plana: con sus 4 esquinas basta para verla de frente.
   Las piezas altas siguen inclinadas, pero las soldaduras y los chips quedan en su lugar. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Enderezar = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /* Matriz que lleva los 4 puntos a → b (8 ecuaciones, eliminación de Gauss) */
  function matriz(a, b) {
    const M = []; a.forEach(([x, y], i) => { const [u, v] = b[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-9) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; } }
    return M.map((r, i) => r[8] / r[i]).concat(1);
  }
  const pasar = (m, [x, y]) => { const d = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
  const lejos = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /* Las esquinas van en orden: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda. Deben formar un cuadro sin cruces. */
  function valido(q) { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(z) < 400 || (s && Math.sign(z) !== s)) return false; s = Math.sign(z); } return s > 0; }
  /* Proporción real ancho/alto a partir de la perspectiva, con el centro de la foto como centro del lente */
  function proporcion(q, w, h) {
    const lados = (lejos(q[0], q[1]) + lejos(q[3], q[2])) / (lejos(q[0], q[3]) + lejos(q[1], q[2])), c = q.map(p => [p[0] - w / 2, p[1] - h / 2]), m = matriz([[0, 0], [1, 0], [1, 1], [0, 1]], c); if (!m) return lados;
    const den = m[6] * m[7]; if (Math.abs(den) < 1e-6) return lados; const f2 = -(m[0] * m[1] + m[3] * m[4]) / den, big = Math.max(w, h); if (!(f2 > big * big * .2 && f2 < big * big * 400)) return lados;
    const r = Math.sqrt(((m[0] * m[0] + m[3] * m[3]) / f2 + m[6] * m[6]) / ((m[1] * m[1] + m[4] * m[4]) / f2 + m[7] * m[7])); return r > lados * .5 && r < lados * 2 ? r : lados;
  }
  /* im: imagen; q: esquinas en puntos de la imagen; o: { max, margen, razon } → canvas */
  function aplicar(im, q, o = {}) {
    if (!valido(q)) return null; const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, r = o.razon || proporcion(q, W, H), mar = o.margen === undefined ? .05 : o.margen;
    let w = Math.max(lejos(q[0], q[1]), lejos(q[3], q[2])), h = Math.max(lejos(q[0], q[3]), lejos(q[1], q[2])); if (w / h > r) h = w / r; else w = h * r;
    const k = Math.min(1, (o.max || 3200) / (Math.max(w, h) * (1 + 2 * mar))); w *= k; h *= k; const mg = mar * Math.max(w, h), ow = Math.round(w + 2 * mg), oh = Math.round(h + 2 * mg);
    const inv = matriz([[mg, mg], [mg + w, mg], [mg + w, mg + h], [mg, mg + h]], q); if (!inv) return null;
    const src = document.createElement('canvas'); src.width = W; src.height = H; const sg = src.getContext('2d', { willReadFrequently: true }); sg.fillStyle = '#fff'; sg.fillRect(0, 0, W, H); sg.drawImage(im, 0, 0); const S = sg.getImageData(0, 0, W, H).data;
    const cv = document.createElement('canvas'); cv.width = ow; cv.height = oh; const g = cv.getContext('2d'), out = g.createImageData(ow, oh), D = out.data;
    for (let y = 0, j = 0; y < oh; y++) for (let x = 0; x < ow; x++, j += 4) {
      const d = inv[6] * x + inv[7] * y + 1, u = (inv[0] * x + inv[1] * y + inv[2]) / d, v = (inv[3] * x + inv[4] * y + inv[5]) / d; D[j + 3] = 255;
      if (!(d > 0) || u < 0 || v < 0 || u >= W - 1 || v >= H - 1) { D[j] = D[j + 1] = D[j + 2] = 255; continue; }
      const a = u | 0, b = v | 0, fx = u - a, fy = v - b, i = (b * W + a) * 4, n = i + W * 4, p = (1 - fx) * (1 - fy), s = fx * (1 - fy), t = (1 - fx) * fy, z = fx * fy;
      D[j] = S[i] * p + S[i + 4] * s + S[n] * t + S[n + 4] * z; D[j + 1] = S[i + 1] * p + S[i + 5] * s + S[n + 1] * t + S[n + 5] * z; D[j + 2] = S[i + 2] * p + S[i + 6] * s + S[n + 2] * t + S[n + 6] * z;
    }
    g.putImageData(out, 0, 0); cv.razon = r; return cv;
  }
  return { matriz, pasar, valido, proporcion, aplicar };
});
