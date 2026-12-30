/* Lector de archivos .kicad_pcb (KiCad 5 a 9). Funciona en el navegador y en Node. */
(function (root) {
  'use strict';

  function parseSexpr(text) {
    const re = /"((?:[^"\\]|\\.)*)"|([()])|([^\s()"]+)/g;
    const stack = [];
    let current = null, result = null, m;
    while ((m = re.exec(text))) {
      if (m[2] === '(') {
        const node = [];
        if (current) { current.push(node); stack.push(current); }
        current = node;
      } else if (m[2] === ')') {
        if (!current) throw new Error('Paréntesis de cierre inesperado');
        if (stack.length) current = stack.pop();
        else { result = current; current = null; break; }
      } else if (current) {
        current.push(m[1] !== undefined ? m[1].replace(/\\(["\\])/g, '$1') : m[3]);
      }
    }
    if (!result) throw new Error('El archivo está incompleto o no es un .kicad_pcb');
    return result;
  }

  const kids = (n, k) => n.filter(x => Array.isArray(x) && x[0] === k);
  const kid = (n, k) => n.find(x => Array.isArray(x) && x[0] === k);
  const r3 = v => Math.round(v * 1000) / 1000;
  const xy = n => n ? [Number(n[1]), Number(n[2])] : [0, 0];

  function arcPoints(s, m, e) {
    const d = 2 * (s[0] * (m[1] - e[1]) + m[0] * (e[1] - s[1]) + e[0] * (s[1] - m[1]));
    if (Math.abs(d) < 1e-9) return [s, e];
    const q = p => p[0] * p[0] + p[1] * p[1];
    const cx = (q(s) * (m[1] - e[1]) + q(m) * (e[1] - s[1]) + q(e) * (s[1] - m[1])) / d;
    const cy = (q(s) * (e[0] - m[0]) + q(m) * (s[0] - e[0]) + q(e) * (m[0] - s[0])) / d;
    const rad = Math.hypot(s[0] - cx, s[1] - cy), T = 2 * Math.PI;
    const ang = p => Math.atan2(p[1] - cy, p[0] - cx), mod = a => ((a % T) + T) % T;
    const a0 = ang(s), am = mod(ang(m) - a0), ae = mod(ang(e) - a0);
    const sweep = am <= ae ? ae : ae - T;
    const n = Math.max(4, Math.ceil(Math.abs(sweep) / 0.2)), out = [];
    for (let i = 0; i <= n; i++) out.push([cx + rad * Math.cos(a0 + sweep * i / n), cy + rad * Math.sin(a0 + sweep * i / n)]);
    return out;
  }

  /* Arco de KiCad 5: (start = centro) (end = inicio) (angle) */
  function legacyArc(c, p, deg) {
    const rad = Math.hypot(p[0] - c[0], p[1] - c[1]), a0 = Math.atan2(p[1] - c[1], p[0] - c[0]);
    const sw = deg * Math.PI / 180, n = Math.max(4, Math.ceil(Math.abs(sw) / 0.2)), out = [];
    for (let i = 0; i <= n; i++) out.push([c[0] + rad * Math.cos(a0 + sw * i / n), c[1] + rad * Math.sin(a0 + sw * i / n)]);
    return out;
  }

  function graphic(node) {
    const t = node[0].replace(/^(gr|fp)_/, ''), s = kid(node, 'start'), e = kid(node, 'end');
    if (t === 'line') return [xy(s), xy(e)];
    if (t === 'rect') { const a = xy(s), b = xy(e); return [a, [b[0], a[1]], b, [a[0], b[1]], a]; }
    if (t === 'circle') {
      const c = xy(kid(node, 'center')), p = xy(e), rad = Math.hypot(p[0] - c[0], p[1] - c[1]), out = [];
      for (let i = 0; i <= 32; i++) out.push([c[0] + rad * Math.cos(i * Math.PI / 16), c[1] + rad * Math.sin(i * Math.PI / 16)]);
      return out;
    }
    if (t === 'arc') {
      const mid = kid(node, 'mid');
      if (mid) return arcPoints(xy(s), xy(mid), xy(e));
      const an = kid(node, 'angle');
      return legacyArc(xy(s), xy(e), an ? Number(an[1]) : 90);
    }
    if (t === 'poly') { const pts = kids(kid(node, 'pts') || [], 'xy').map(xy); if (pts.length) pts.push(pts[0]); return pts; }
    return null;
  }

  /* Algunas placas renombran las capas (Top, Bottom): se regresan a su nombre estándar */
  let alias = new Map();
  const canon = l => alias.get(l) || l;
  function layerOf(n) { const l = kid(n, 'layer'); return l ? canon(l[1]) : ''; }

  function parseBoard(text) {
    const tree = parseSexpr(text);
    if (tree[0] !== 'kicad_pcb') throw new Error('No es un archivo .kicad_pcb');
    const table = (kid(tree, 'layers') || []).filter(Array.isArray), backId = table.some(l => l[0] === '31') ? '31' : '2';
    alias = new Map(table.filter(l => /^(signal|power|mixed|jumper)$/.test(l[2]) && !/\.Cu$/.test(l[1])).map(l => [l[1], l[0] === '0' ? 'F.Cu' : l[0] === backId ? 'B.Cu' : l[1] + '.Cu']));
    const names = [''], byName = new Map([['', 0]]), byId = new Map([['0', 0]]);
    const netIndex = name => {
      if (!byName.has(name)) { byName.set(name, names.length); names.push(name); }
      return byName.get(name);
    };
    kids(tree, 'net').forEach(n => { if (n[2] !== undefined) byId.set(String(n[1]), netIndex(n[2])); });
    /* KiCad 5-8: (net 12 "GND") · KiCad 9+: puede venir solo el nombre */
    const netOf = n => {
      const x = kid(n, 'net');
      if (!x) return 0;
      if (x[2] !== undefined) return netIndex(x[2]);
      return byId.has(String(x[1])) ? byId.get(String(x[1])) : netIndex(String(x[1]));
    };
    const copper = l => /\.Cu$/.test(l);
    const outline = [], tracks = [], vias = [], parts = [], zones = [];

    tree.forEach(n => {
      if (Array.isArray(n) && /^gr_(line|arc|rect|circle|poly)$/.test(n[0]) && layerOf(n) === 'Edge.Cuts') {
        const g = graphic(n); if (g) outline.push(g.map(p => p.map(r3)));
      }
    });
    kids(tree, 'segment').forEach(n => tracks.push([...xy(kid(n, 'start')), ...xy(kid(n, 'end'))].map(r3).concat(Number(kid(n, 'width')[1]), layerOf(n), netOf(n))));
    kids(tree, 'arc').forEach(n => {
      const p = arcPoints(xy(kid(n, 'start')), xy(kid(n, 'mid')), xy(kid(n, 'end')));
      for (let i = 1; i < p.length; i++) tracks.push([...p[i - 1], ...p[i]].map(r3).concat(Number(kid(n, 'width')[1]), layerOf(n), netOf(n)));
    });
    kids(tree, 'via').forEach(n => vias.push([...xy(kid(n, 'at')).map(r3), Number(kid(n, 'size')[1]), netOf(n)]));
    kids(tree, 'zone').forEach(n => { const l = layerOf(n) || canon((kid(n, 'layers') || [])[1]); if (netOf(n)) zones.push([netOf(n), l || '']); });

    [...kids(tree, 'footprint'), ...kids(tree, 'module')].forEach((f, i) => {
      const at = kid(f, 'at') || ['at', 0, 0], ox = Number(at[1]), oy = Number(at[2]), rot = Number(at[3] || 0);
      const a = -rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
      const tr = p => [r3(ox + p[0] * cos - p[1] * sin), r3(oy + p[0] * sin + p[1] * cos)];
      const back = layerOf(f) === 'B.Cu', props = {};
      kids(f, 'property').forEach(p => { props[p[1]] = p[2]; });
      kids(f, 'fp_text').forEach(t => { if (t[1] === 'reference') props.Reference = t[2]; if (t[1] === 'value') props.Value = t[2]; });
      const lines = [], body = [];
      f.forEach(n => {
        if (!Array.isArray(n) || !/^fp_(line|arc|rect|circle|poly)$/.test(n[0])) return;
        const l = layerOf(n), g = graphic(n);
        if (!g) return;
        if (/\.Fab$/.test(l)) body.push(...g);
        if (/\.SilkS$/.test(l)) lines.push(g.map(tr));
      });
      const pads = kids(f, 'pad').map(p => {
        const pa = kid(p, 'at'), sz = kid(p, 'size'), ls = (kid(p, 'layers') || []).slice(1).map(canon);
        const side = ls.some(l => /^\*|F&B/.test(l)) || (ls.includes('F.Cu') && ls.includes('B.Cu')) ? 2 : ls.includes('B.Cu') ? 1 : 0;
        const fn = kid(p, 'pinfunction');
        return { n: String(p[1]), p: tr(xy(pa)), s: [Number(sz[1]), Number(sz[2])], a: Number(pa[3] || 0), r: /circle|oval/.test(p[3]) ? 1 : 0, l: side, h: /thru_hole/.test(p[2]) ? 1 : 0, net: netOf(p), f: fn ? fn[1] : '', cu: ls.some(copper) };
      }).filter(p => p.cu).map(p => { delete p.cu; return p; });
      if (!pads.length && !lines.length) return;
      let pts = body.slice();
      if (!pts.length) kids(f, 'pad').forEach(p => { const c = xy(kid(p, 'at')), z = kid(p, 'size'), h = Math.max(Number(z[1]), Number(z[2])) / 2; pts.push([c[0] - h, c[1] - h], [c[0] + h, c[1] + h]); });
      if (!pts.length) return;
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      parts.push({
        id: i, ref: props.Reference || '?', val: props.Value || '', fp: String(f[1]).split(':').pop(), back,
        mpn: props.Manufacturer_Part_Number || props.MPN || '', desc: props.ki_description || props.Description || '',
        sheet: props.Sheetname || '', at: [r3(ox), r3(oy)], box: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(tr), pads, silk: lines
      });
    });

    const all = outline.length ? outline.flat() : parts.flatMap(p => p.box);
    if (!all.length) throw new Error('La placa no tiene contorno ni componentes');
    const X = all.map(p => p[0]), Y = all.map(p => p[1]);
    const layers = (kid(tree, 'layers') || []).filter(l => Array.isArray(l) && copper(canon(l[1]))).map(l => canon(l[1]));
    const lo = (v, f) => v.reduce((a, b) => f(a, b));
    return { v: 1, bounds: [lo(X, Math.min), lo(Y, Math.min), lo(X, Math.max), lo(Y, Math.max)], layers, nets: names, outline, tracks, vias, zones, parts };
  }

  root.KiCad = { parseBoard, parseSexpr };
  if (typeof module !== 'undefined') module.exports = root.KiCad;
})(typeof window !== 'undefined' ? window : globalThis);
