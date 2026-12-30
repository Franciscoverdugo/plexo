/* Hojas de un esquemático para el visor: de KiCad o Eagle (con redes y pines), PDF (con el texto que traiga) o imagen. */
(function () {
  'use strict';
  const C = { papel: '#fffefb', tinta: '#17181a', hilo: '#0f7a45', bus: '#17181a', texto: '#5b5f63', etiqueta: '#c2241b', luz: '#ffd22e', relleno: '#fff6d8' };
  const REF = /^[A-Z]{1,4}\d{1,4}[A-Z]?$/, cerca = (w, x, y) => { const dx = w[2] - w[0], dy = w[3] - w[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - w[0]) * dx + (y - w[1]) * dy) / L)) : 0; return Math.hypot(x - w[0] - t * dx, y - w[1] - t * dy); };
  UI.esRef = s => REF.test(String(s || ''));

  /* ----- KiCad y Eagle ----- */
  function vector(d) {
    const piezas = new Map(), redes = d.nets.map((n, id) => n ? { id, name: n.name || '', pins: n.pins, i: -1 } : null);
    d.hojas.forEach((H, i) => H.partes.forEach(p => { let x = piezas.get(p.ref); if (!x) piezas.set(p.ref, x = { ref: p.ref, val: p.val, fp: p.fp, mpn: p.mpn, desc: p.desc, url: p.url, lugares: [], pins: [] }); x.lugares.push({ i, box: p.box }); p.pins.forEach((q, k) => { const n = redes[p.nets[k]]; x.pins.push({ n: q[0], name: q[1] === '~' ? '' : q[1], net: n ? n.id : 0, i, x: q[2], y: q[3] }); }); }));
    const de = (H, id) => ({ hilos: H.wires.filter(w => w[4] === id), pines: H.partes.flatMap(p => p.pins.filter((q, k) => p.nets[k] === id).map(q => [q[2], q[3]])), et: H.etiq.filter(e => e.n === id) });
    const trazos = H => { if (H._t) return H._t; const t = new Map(); H.l.forEach(([p, s, r]) => { const k = s + r; if (!t.has(k)) t.set(k, new Path2D()); const c = t.get(k); p.forEach((q, j) => j ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); }); const w = new Path2D(), b = new Path2D(); H.wires.forEach(x => { const c = x[4] === -1 ? b : w; c.moveTo(x[0], x[1]); c.lineTo(x[2], x[3]); }); return H._t = { t, w, b }; };
    const src = {
      vector: true, n: d.hojas.length, piezas, redes, faltan: d.faltan || [], titulo: i => [d.hojas[i].titulo, d.hojas[i].name].find(s => s && !/\$\{/.test(s)) || 'Hoja ' + (i + 1),
      redPorNombre: s => redes.find(n => n && n.name === s) || null,
      async img(i) { const H = d.hojas[i]; return { naturalWidth: H.w, naturalHeight: H.h, pinta: (g, v) => dibuja(g, v, H, src.luz, trazos(H), de) }; },
      /* Dónde está una red: hojas y centro */
      lugaresRed(id) { return d.hojas.map((H, i) => { const x = de(H, id), P = [...x.hilos.flatMap(w => [[w[0], w[1]], [w[2], w[3]]]), ...x.pines, ...x.et.map(e => [e.x, e.y])]; if (!P.length) return null; const a = P.map(p => p[0]), b = P.map(p => p[1]); return { i, box: [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)] }; }).filter(Boolean); },
      toca(i, [x, y], m) {
        const H = d.hojas[i]; let r = null, d0 = m; H.partes.forEach(p => p.pins.forEach((q, k) => { const e = Math.hypot(q[2] - x, q[3] - y); if (e < d0) { d0 = e; r = { ref: p.ref, pin: q[0], net: p.nets[k] }; } })); if (r) return r;
        const dentro = p => x >= p.box[0] - m / 2 && x <= p.box[2] + m / 2 && y >= p.box[1] - m / 2 && y <= p.box[3] + m / 2, area = b => (b[2] - b[0]) * (b[3] - b[1]), p = H.partes.filter(dentro).sort((a, b) => area(a.box) - area(b.box))[0];
        let w0 = m, net = 0; H.wires.forEach(w => { if (w[4] > 0) { const e = cerca(w, x, y); if (e < w0) { w0 = e; net = w[4]; } } }); if (p && !(net && w0 < m / 3)) return { ref: p.ref }; if (net) return { net };
        const e = H.etiq.filter(q => q.n > 0 && Math.hypot(q.x - x, q.y - y) < m * 1.6)[0]; if (e) return { net: e.n };
        const s = H.subs.find(q => q.i >= 0 && x >= q.box[0] && x <= q.box[2] && y >= q.box[1] && y <= q.box[3]); return s ? { hoja: s.i } : null;
      }
    }; return src;
  }
  function dibuja(g, v, H, luz, T, de) {
    const k = v.k, lw = (mm, px) => Math.max(mm, px / k); g.fillStyle = C.papel; g.fillRect(0, 0, H.w, H.h); g.lineWidth = lw(.1, 1); g.strokeStyle = '#d9d6cc'; g.strokeRect(0, 0, H.w, H.h); g.lineJoin = g.lineCap = 'round';
    if (luz && luz.net) { const x = de(H, luz.net); g.strokeStyle = C.luz; g.lineWidth = lw(1.5, 8); g.beginPath(); x.hilos.forEach(w => { g.moveTo(w[0], w[1]); g.lineTo(w[2], w[3]); }); g.stroke(); g.fillStyle = C.luz; x.pines.forEach(p => { g.beginPath(); g.arc(p[0], p[1], lw(1.1, 7), 0, 7); g.fill(); }); x.et.forEach(p => { g.beginPath(); g.arc(p.x, p.y, lw(.9, 6), 0, 7); g.fill(); }); }
    if (luz && luz.ref) { H.partes.filter(p => p.ref === luz.ref).forEach(p => { const b = p.box, m = lw(1, 6); g.fillStyle = 'rgba(255,210,46,.38)'; g.fillRect(b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m); g.strokeStyle = C.tinta; g.lineWidth = lw(.15, 1.6); g.strokeRect(b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m); }); }
    T.t.forEach((p, id) => { const s = id[0], r = id[1]; if (r === '1') { g.fillStyle = s === 's' ? C.tinta : C.texto; g.fill(p); } if (r === '2' && !(luz && luz.ref)) { g.fillStyle = C.relleno; g.fill(p); } });
    T.t.forEach((p, id) => { const s = id[0]; g.strokeStyle = s === 'e' ? C.etiqueta : s === 'x' ? C.texto : s === 'o' ? '#9a978d' : C.tinta; g.lineWidth = lw(.15, s === 'o' ? .8 : 1.05); g.stroke(p); });
    g.strokeStyle = C.hilo; g.lineWidth = lw(.16, 1.2); g.stroke(T.w); g.strokeStyle = C.bus; g.lineWidth = lw(.5, 2.4); g.stroke(T.b); g.fillStyle = C.hilo; H.d.forEach(p => { g.beginPath(); g.arc(p[0], p[1], lw(.45, 1.4), 0, 7); g.fill(); });
    const x0 = -v.x / k, y0 = -v.y / k, x1 = x0 + v.w / k, y1 = y0 + v.h / k;
    for (const [s, x, y, a, h, ha, va, c] of H.t) { if (h * k < 3.6 || x < x0 - 80 || x > x1 + 80 || y < y0 - 60 || y > y1 + 60) continue; g.save(); g.translate(x, y); if (a) g.rotate(-a * Math.PI / 180); g.scale(h / 10, h / 10); g.font = (c === 'r' ? '700' : '500') + ' 13.5px "Barlow Semi Condensed", system-ui'; g.fillStyle = c === 'r' ? C.tinta : c === 'e' ? C.etiqueta : c === 'n' ? C.texto : c === 'v' ? '#3b3e41' : C.texto; g.textAlign = ha < 0 ? 'left' : ha > 0 ? 'right' : 'center'; g.textBaseline = va < 0 ? 'top' : va > 0 ? 'bottom' : 'middle'; String(s).split('\n').forEach((l, j, all) => g.fillText(l, 0, (va > 0 ? j - all.length + 1 : va < 0 ? j : j - (all.length - 1) / 2) * 16)); g.restore(); }
  }

  /* ----- PDF: se ve como es; de su texto salen las referencias y los nombres de las redes ----- */
  async function pdf(bytes, avance) {
    const doc = await UI.abrirPdf(bytes), n = Math.min(120, doc.numPages), piezas = new Map(), palabras = new Map(), pag = [];
    for (let i = 0; i < n; i++) {
      const p = await doc.getPage(i + 1), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(), l = []; pag.push({ w: v.width, h: v.height, l });
      const M = v.transform; t.items.forEach(x => { if (!x.str || !x.str.trim()) return; const a = x.transform, m = [M[0] * a[0] + M[2] * a[1], M[1] * a[0] + M[3] * a[1], M[0] * a[4] + M[2] * a[5] + M[4], M[1] * a[4] + M[3] * a[5] + M[5]], L = Math.hypot(m[0], m[1]) || 1, u = [m[0] / L, m[1] / L], alto = x.height || L; let c = 0; x.str.split(/(\s+)/).forEach(s => { const s0 = c / x.str.length * x.width, s1 = (c + s.length) / x.str.length * x.width; c += s.length; if (s.trim().length < 2) return; const P = [[m[2] + u[0] * s0, m[3] + u[1] * s0], [m[2] + u[0] * s1, m[3] + u[1] * s1]].flatMap(([X, Y]) => [[X, Y], [X + u[1] * alto, Y - u[0] * alto]]), X = P.map(q => q[0]), Y = P.map(q => q[1]); l.push({ s: s.trim(), box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }); }); });
      l.forEach(q => { const e = { i, box: q.box }; if (REF.test(q.s)) { if (!piezas.has(q.s)) piezas.set(q.s, { ref: q.s, val: '', lugares: [], pins: [] }); piezas.get(q.s).lugares.push(e); } if (!palabras.has(q.s)) palabras.set(q.s, []); palabras.get(q.s).push(e); }); if (avance) avance(i + 1, n);
    }
    const src = {
      n, piezas, palabras, redes: [], faltan: [], sinTexto: !pag.some(p => p.l.length > 8), titulo: i => 'Hoja ' + (i + 1), lugaresTexto: s => palabras.get(s) || [],
      async img(i) {
        const p = await doc.getPage(i + 1), v1 = p.getViewport({ scale: 1 }), esc = Math.min(4, Math.sqrt(9e6 / (v1.width * v1.height))), v = p.getViewport({ scale: esc }), cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height); await p.render({ canvas: cv, viewport: v }).promise;
        let fino = null, t = 0, tarea = null, clave = '';
        const im = { naturalWidth: v1.width, naturalHeight: v1.height, suelta() { clearTimeout(t); if (tarea) tarea.cancel(); im.muerta = true; }, pinta(g, V) {
          g.fillStyle = '#fff'; g.fillRect(0, 0, v1.width, v1.height); const px = V.k * V.d, x0 = Math.max(0, -V.x / V.k), y0 = Math.max(0, -V.y / V.k), x1 = Math.min(v1.width, x0 + V.w / V.k), y1 = Math.min(v1.height, y0 + V.h / V.k); g.drawImage(cv, 0, 0, v1.width, v1.height); if (fino && fino.px > esc && Math.abs(fino.px / px - 1) < .6) g.drawImage(fino.cv, fino.x, fino.y, fino.cv.width / fino.px, fino.cv.height / fino.px); luces(g, V, i, src);
          /* Al acercarse, vuelve a dibujar solo lo que se ve, nítido */
          const k = [px, x0, y0].map(z => z.toFixed(2)).join(); if (px <= esc * 1.15 || k === clave || x1 <= x0 || y1 <= y0) return; clave = k; clearTimeout(t); t = setTimeout(async () => { if (tarea) { tarea.cancel(); await tarea.promise.catch(() => {}); } if (im.muerta || k !== clave) return; const c2 = document.createElement('canvas'); c2.width = Math.min(4096, Math.ceil((x1 - x0) * px)); c2.height = Math.min(4096, Math.ceil((y1 - y0) * px)); try { tarea = p.render({ canvas: c2, viewport: p.getViewport({ scale: px, offsetX: -x0 * px, offsetY: -y0 * px }) }); await tarea.promise; tarea = null; if (!im.muerta && k === clave) { fino = { cv: c2, x: x0, y: y0, px }; V.draw(); } } catch (e) { /* cancelado */ } }, 220);
        } }; return im;
      },
      toca(i, [x, y], m) { const q = pag[i].l.filter(z => x >= z.box[0] - m / 2 && x <= z.box[2] + m / 2 && y >= z.box[1] - m / 2 && y <= z.box[3] + m / 2).sort((a, b) => Math.hypot((a.box[0] + a.box[2]) / 2 - x, (a.box[1] + a.box[3]) / 2 - y) - Math.hypot((b.box[0] + b.box[2]) / 2 - x, (b.box[1] + b.box[3]) / 2 - y))[0]; return !q ? null : REF.test(q.s) ? { ref: q.s } : { texto: q.s }; },
      cerrar() { (doc.loadingTask || doc).destroy(); }
    }; return src;
  }
  function luces(g, v, i, src) { const z = src.luz, l = !z ? [] : (z.ref && src.piezas.get(z.ref) ? src.piezas.get(z.ref).lugares : z.texto ? src.lugaresTexto(z.texto) : []).filter(e => e.i === i); l.forEach(e => { const m = 5 / v.k, b = e.box; g.fillStyle = 'rgba(255,210,46,.5)'; g.fillRect(b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m); g.strokeStyle = C.tinta; g.lineWidth = 1.6 / v.k; g.strokeRect(b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m); }); }

  const listos = new Map();
  UI.planoUrl = p => '/api/planos/' + encodeURIComponent(p.id) + '/file';
  /* Abre un esquemático una sola vez */
  UI.abrirEsquema = function (p, avance) {
    if (!listos.has(p.id)) listos.set(p.id, (async () => {
      const r = await fetch(UI.planoUrl(p), { credentials: 'same-origin' }); if (!r.ok) throw new Error('No se pudo abrir el archivo.');
      if (p.fmt === 'sch') return vector((await r.json()).data); if (p.fmt === 'pdf') { try { return await pdf(new Uint8Array(await r.arrayBuffer()), avance); } catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'Ese PDF tiene contraseña.' : 'Ese PDF no se pudo leer.'); } }
      const url = URL.createObjectURL(await r.blob()), im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('No se pudo abrir la imagen.')); im.src = url; }); return { n: 1, piezas: new Map(), redes: [], faltan: [], sinTexto: true, titulo: () => p.name, img: async () => im, toca: () => null };
    })().catch(e => { listos.delete(p.id); throw e; })); return listos.get(p.id);
  };
  UI.esquemaVector = vector;
})();
