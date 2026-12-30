/* Lector de placas Eagle y Fusion Electronics (.brd en XML, versión 6 o posterior). Entrega lo mismo que el lector de KiCad. */
(function (root) {
  'use strict';
  const K = typeof module !== 'undefined' && module.exports ? require('./kicad.js') : root.KiCad, r3 = v => Math.round(v * 1000) / 1000;
  const ent = s => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(lt|gt|amp|quot|apos));/gi, (_, d, x, n) => n ? { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, d ? Number(d) : parseInt(x, 16))));
  /* XML mínimo: etiquetas y atributos. No resuelve entidades externas ni DTD. */
  function xml(text) {
    const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g, top = { k: [], t: '' }, st = [top]; let m;
    while ((m = re.exec(text))) { if (!m[2]) continue; if (m[1]) { if (st.length > 1) st.pop(); continue; } const n = { t: m[2], a: {}, k: [] }; for (const x of m[3].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) n.a[x[1]] = ent(x[2] ?? x[3]); st.at(-1).k.push(n); if (!m[4]) { st.push(n); if (st.length > 200) throw new Error('El archivo está dañado'); } }
    return top;
  }
  const kids = (n, t) => n ? n.k.filter(x => x.t === t) : [], kid = (n, t) => n && n.k.find(x => x.t === t), N = v => Number(v) || 0;
  function wire(a) {
    const p = [N(a.x1), N(a.y1)], q = [N(a.x2), N(a.y2)], c = N(a.curve) * Math.PI / 180; if (!c || Math.abs(c) >= 2 * Math.PI) return [p, q];
    const dx = q[0] - p[0], dy = q[1] - p[1], t = 1 / (2 * Math.tan(c / 2)), o = [(p[0] + q[0]) / 2 - dy * t, (p[1] + q[1]) / 2 + dx * t], r = Math.hypot(p[0] - o[0], p[1] - o[1]), a0 = Math.atan2(p[1] - o[1], p[0] - o[0]), n = Math.max(3, Math.ceil(Math.abs(c) / .2)); return Array.from({ length: n + 1 }, (_, i) => [o[0] + r * Math.cos(a0 + c * i / n), o[1] + r * Math.sin(a0 + c * i / n)]);
  }
  const circ = a => Array.from({ length: 33 }, (_, i) => [N(a.x) + N(a.radius) * Math.cos(i * Math.PI / 16), N(a.y) + N(a.radius) * Math.sin(i * Math.PI / 16)]);
  const rotOf = s => { const m = /^(S?)(M?)R(-?[\d.]+)/.exec(s || 'R0') || [0, '', '', 0]; return { m: !!m[2], d: N(m[3]) }; };
  function parseBoard(text) {
    const board = kid(kid(kid(xml(text), 'eagle'), 'drawing'), 'board'); if (!board) throw new Error('No es una placa de Eagle: abre el .brd, no el .sch');
    const names = [''], idx = n => { let i = names.indexOf(n); if (i < 0) { names.push(n); i = names.length - 1; } return i; }, F = p => [r3(p[0]), r3(-p[1])], cu = l => l === '1' ? 'F.Cu' : l === '16' ? 'B.Cu' : +l > 1 && +l < 16 ? 'In' + (l - 1) + '.Cu' : null;
    const outline = [], tracks = [], vias = [], zones = [], parts = [], netAt = new Map(), layers = new Set(['F.Cu', 'B.Cu']);
    kids(kid(board, 'plain'), 'wire').filter(w => w.a.layer === '20').forEach(w => outline.push(wire(w.a).map(F))); kids(kid(board, 'plain'), 'circle').filter(w => w.a.layer === '20').forEach(w => outline.push(circ(w.a).map(F)));
    kids(kid(board, 'signals'), 'signal').forEach(s => { const net = idx(s.a.name || '');
      kids(s, 'contactref').forEach(c => netAt.set(c.a.element + '\n' + c.a.pad, net)); kids(s, 'wire').forEach(w => { const l = cu(w.a.layer); if (!l) return; layers.add(l); const p = wire(w.a).map(F); for (let i = 1; i < p.length; i++) tracks.push([...p[i - 1], ...p[i], N(w.a.width), l, net]); });
      kids(s, 'via').forEach(v => vias.push([...F([N(v.a.x), N(v.a.y)]), r3(N(v.a.diameter) || N(v.a.drill) * 1.5 + .1), net])); kids(s, 'polygon').forEach(z => { const l = cu(z.a.layer); if (l) zones.push([net, l]); }); });
    const packs = new Map(); kids(kid(board, 'libraries'), 'library').forEach(l => kids(kid(l, 'packages'), 'package').forEach(p => { packs.set((l.a.urn || '') + '\n' + l.a.name + '\n' + p.a.name, p); if (!packs.has('\n' + l.a.name + '\n' + p.a.name)) packs.set('\n' + l.a.name + '\n' + p.a.name, p); }));
    kids(kid(board, 'elements'), 'element').forEach((e, i) => {
      const pk = packs.get((e.a.library_urn || '') + '\n' + e.a.library + '\n' + e.a.package) || packs.get('\n' + e.a.library + '\n' + e.a.package); if (!pk) return;
      const { m, d } = rotOf(e.a.rot), t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), ox = N(e.a.x), oy = N(e.a.y), tr = p => { const x = p[0] * c - p[1] * s, y = p[0] * s + p[1] * c; return F([ox + (m ? -x : x), oy + y]); };
      const pads = [...kids(pk, 'smd'), ...kids(pk, 'pad')].map(q => { const th = q.t === 'pad', dr = N(q.a.drill), dia = N(q.a.diameter) || dr + 2 * Math.max(.254, dr * .25), ang = rotOf(q.a.rot).d + d; return { n: String(q.a.name), p: tr([N(q.a.x), N(q.a.y)]), s: th ? [q.a.shape === 'long' ? r3(dia * 2) : r3(dia), r3(dia)] : [N(q.a.dx), N(q.a.dy)], a: r3(m ? 180 - ang : ang), r: th && q.a.shape !== 'square' ? 1 : N(q.a.roundness) >= 100 ? 1 : 0, l: th ? 2 : (q.a.layer === '16') !== m ? 1 : 0, h: th ? 1 : 0, net: netAt.get(e.a.name + '\n' + q.a.name) || 0, f: '' }; });
      const line = k => kids(pk, 'wire').filter(w => k.includes(w.a.layer)).map(w => wire(w.a)).concat(kids(pk, 'circle').filter(w => k.includes(w.a.layer)).map(w => circ(w.a))), silk = line(['21', '22']); kids(pk, 'wire').filter(w => w.a.layer === '20').forEach(w => outline.push(wire(w.a).map(tr)));
      if (!pads.length && !silk.length) return; const own = [...kids(pk, 'smd'), ...kids(pk, 'pad')].flatMap(q => { const z = Math.max(N(q.a.dx), N(q.a.dy), N(q.a.diameter), N(q.a.drill) * 1.5) / 2, x = N(q.a.x), y = N(q.a.y); return [[x - z, y - z], [x + z, y + z]]; }); let pts = line(['51', '52']).flat().concat(own); if (!pts.length) pts = silk.flat();
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), lo = Math.min, hi = Math.max, x0 = xs.reduce((a, b) => lo(a, b)), x1 = xs.reduce((a, b) => hi(a, b)), y0 = ys.reduce((a, b) => lo(a, b)), y1 = ys.reduce((a, b) => hi(a, b)), at = {}; kids(e, 'attribute').forEach(z => { at[String(z.a.name).toUpperCase()] = z.a.value || ''; });
      parts.push({ id: i, ref: e.a.name || '?', val: e.a.value || '', fp: e.a.package || '', back: m, mpn: at.MPN || at.PROD_ID && '' || '', desc: at.DESCRIPTION || '', sheet: '', at: F([ox, oy]), box: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(tr), pads, silk: silk.map(l => l.map(tr)) });
    });
    const all = outline.length ? outline.flat() : parts.flatMap(p => p.box); if (!all.length) throw new Error('La placa no tiene contorno ni componentes'); const f = (k, g) => all.map(p => p[k]).reduce((a, b) => g(a, b));
    return { v: 1, bounds: [f(0, Math.min), f(1, Math.min), f(0, Math.max), f(1, Math.max)], layers: [...layers], nets: names, outline, tracks, vias, zones, parts };
  }
  const isEagle = t => /^\uFEFF?\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE eagle[^>]*>\s*)?<eagle[\s>]/i.test(String(t).slice(0, 2000));
  /* KiCad o Eagle, por su contenido */
  const parse = t => { if (isEagle(t)) return parseBoard(t); if (/^\s*<|^\s*[\x00-\x08]/.test(String(t).slice(0, 50))) throw new Error('No es una placa de KiCad ni de Eagle'); return K.parseBoard(t); };
  root.Cad = { parse, isEagle, parseEagle: parseBoard }; if (typeof module !== 'undefined') module.exports = root.Cad;
})(typeof window !== 'undefined' ? window : globalThis);
