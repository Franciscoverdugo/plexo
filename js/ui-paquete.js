/* El encapsulado dibujado en grande: cuando la foto no alcanza para ver las terminales, se mide sobre el dibujo.
   La foto dice dónde está la pieza; el dibujo, cuál es cada pin, dónde está la tierra y qué debe dar. */
(function () {
  'use strict';
  const { h, icon } = UI, E = Encapsulado, NS = 'http://www.w3.org/2000/svg', P = 40;
  const s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] != null) e.setAttribute(x, a[x]); k.flat().forEach(c => c != null && e.append(c)); return e; };
  UI.pinCorto = n => String(n || '').split(' · ').pop();
  const cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
  /* Reparte las terminales en los lados del cuerpo, con espacio parejo. Conserva el orden y la vuelta que tienen en la foto. */
  function layout(geo) {
    const l = geo.pins.map(p => { const [x, y] = E.poner({ at: [0, 0], w: 1, h: 1, rot: geo.rot || 0 }, p); return { n: p[0], name: p[3] || '', x, y }; }), ex = k => { const v = l.map(p => p[k]), a = Math.min(...v), b = Math.max(...v); return [a, b - a]; }, [x0, xw] = ex('x'), [y0, yh] = ex('y');
    if (l.length > 2 && yh < .12) { const side = y0 > -.05 ? 'b' : 't'; l.forEach(p => { p.k = side; }); } else if (l.length > 2 && xw < .12) { const side = x0 > -.05 ? 'r' : 'l'; l.forEach(p => { p.k = side; }); }
    else {
      l.forEach(p => { const u = xw > .12 ? (p.x - x0) / xw : .5, v = yh > .12 ? (p.y - y0) / yh : .5; p.d = { l: u, r: 1 - u, t: v, b: 1 - v }; }); const count = {}; for (const k of 'lrtb') count[k] = l.filter(p => p.d[k] < .02).length;
      l.forEach(p => { const m = Math.min(...Object.values(p.d)); p.k = m > .12 ? 'g' : [...'lrtb'].filter(k => p.d[k] < m + .01).sort((a, b) => count[b] - count[a])[0]; });
      if (l.filter(p => p.k === 'g').length > l.length * .35) l.forEach(p => { p.k = 'g'; });
    }
    return l;
  }
  /* o: name, sub, geo { pins, rot }, value(pin) → { text, ok }, sel, probe ('roja' | 'negra'), onPin(n), onClose() */
  function dibujar(o) {
    const L = layout(o.geo), by = k => L.filter(p => p.k === k).sort((a, b) => 'lr'.includes(k) ? a.y - b.y : a.x - b.x), [l, r, t, b, g] = ['l', 'r', 't', 'b', 'g'].map(by), grid = g.length === L.length, n = L.length, GX = 172, GY = 172;
    const R = grid ? Math.ceil(Math.sqrt(n)) : 0, bw = grid ? Math.max(260, R * 46) : Math.max(Math.max(t.length, b.length) * P + 26, 180), bh = grid ? bw : Math.max(Math.max(l.length, r.length) * P + 20, t.length || b.length ? 130 : 96);
    const ml = l.length ? GX : 14, mr = r.length ? GX : 14, mt = t.length ? GY : 14, mb = b.length ? GY : 14, W = bw + ml + mr, H = bh + mt + mb, svg = s('svg', { viewBox: `${-ml} ${-mt} ${W} ${H}`, class: 'paq-svg', role: 'group', 'aria-label': 'Encapsulado de ' + o.name }); svg.style.setProperty('--w', W);
    svg.append(s('rect', { class: 'paq-cuerpo', x: 0, y: 0, width: bw, height: bh }));
    const label = (p, v) => (Taller.esTierra(p.name) ? 'Tierra, ' : '') + 'Pin ' + p.n + (p.name ? ', ' + UI.pinCorto(p.name) : '') + (v ? ', ' + v.text : ''), put = (p, x, y, turn, dir) => {
      const v = o.value(p.n), gnd = Taller.esTierra(p.name), on = String(o.sel) === p.n, a = dir > 0 ? 'start' : 'end', e = s('g', { class: 'paq-pin' + (gnd ? ' gnd' : '') + (on ? ' on' : '') + (v && v.ok ? ' ok' : ''), tabindex: 0, role: 'button', 'aria-label': label(p, v), 'aria-pressed': String(on), transform: `translate(${x} ${y})` + (turn ? ' rotate(-90)' : '') });
      e.append(s('rect', { class: 'toque', x: dir > 0 ? 3 : -166, y: -P / 2 + 1, width: 163, height: P - 2 }), s('rect', { class: 'pata', x: dir > 0 ? 0 : -34, y: -12, width: 34, height: 24 }), s('text', { class: 'num', x: dir * 17, y: 5, 'text-anchor': 'middle' }, p.n));
      const nm = UI.pinCorto(p.name); e.append(s('text', { class: 'nom', x: dir * 42, y: 5.5, 'text-anchor': a }, cut(nm, v ? 9 : 15)));
      if (v) { const w = Math.max(38, v.text.length * 8 + 12); e.append(s('rect', { class: 'caja', x: dir > 0 ? 166 - w : -166, y: -12, width: w, height: 24 }), s('text', { class: 'val', x: dir * (166 - w / 2), y: 5.5, 'text-anchor': 'middle' }, v.text)); }
      if (on) e.append(s('circle', { class: 'punta-en ' + (o.probe || ''), cx: dir * 34, cy: 0, r: 7 })); tap(e, p); svg.append(e);
    }, tap = (e, p) => { e.addEventListener('click', () => o.onPin(p.n)); e.addEventListener('keydown', k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); o.onPin(p.n); } }); };
    const line = (list, len, f) => list.forEach((p, i) => f(p, len / 2 + (i - (list.length - 1) / 2) * P));
    line(l, bh, (p, y) => put(p, 0, y, false, -1)); line(r, bh, (p, y) => put(p, bw, y, false, 1)); line(t, bw, (p, x) => put(p, x, 0, true, 1)); line(b, bw, (p, x) => put(p, x, bh, true, -1));
    const xs = L.map(p => p.x), ys = L.map(p => p.y), X0 = Math.min(...xs), XW = Math.max(...xs) - X0 || 1, Y0 = Math.min(...ys), YH = Math.max(...ys) - Y0 || 1;
    g.forEach(p => { const v = o.value(p.n), on = String(o.sel) === p.n, q = grid ? 26 : 60, e = s('g', { class: 'paq-pin bola' + (Taller.esTierra(p.name) ? ' gnd' : '') + (on ? ' on' : '') + (v && v.ok ? ' ok' : ''), tabindex: 0, role: 'button', 'aria-label': label(p, v), transform: `translate(${q + (bw - 2 * q) * (p.x - X0) / XW} ${q + (bh - 2 * q) * (p.y - Y0) / YH})` }); e.append(s('circle', { class: 'pata', r: grid ? 15 : 17 }), s('text', { class: 'num', y: 4.5, 'text-anchor': 'middle' }, p.n), s('title', {}, label(p, v))); tap(e, p); svg.append(e); });
    if (!grid) {
      const one = L.find(p => p.n === '1'); if (one && n > 2) { const i = by(one.k).indexOf(one), c = 'lr'.includes(one.k) ? [one.k === 'l' ? 16 : bw - 16, bh / 2 + (i - (by(one.k).length - 1) / 2) * P] : [bw / 2 + (i - (by(one.k).length - 1) / 2) * P, one.k === 't' ? 16 : bh - 16]; if (one.k !== 'g') svg.append(s('circle', { class: 'uno', cx: c[0], cy: c[1], r: 5 })); }
      if (!g.length) svg.append(s('text', { class: 'tit', x: bw / 2, y: bh / 2 + 2, 'text-anchor': 'middle' }, cut(o.name, Math.max(9, Math.floor((bw - 50) / 11)))), s('text', { class: 'sub', x: bw / 2, y: bh / 2 + 22, 'text-anchor': 'middle' }, Idioma.t(n + ' terminales')));
    }
    return svg;
  }
  /* Se abre encima de la foto, en el mismo lugar */
  UI.packView = function (stage, o) {
    const first = !stage.packEl; if (first) { stage.packEl = h('div', { class: 'paquete' }); stage.host.append(stage.packEl); stage.host.classList.add('con-paquete'); }
    const el = stage.packEl, box = el.querySelector('.paq-lienzo'), at = box ? [box.scrollLeft, box.scrollTop] : null, svg = dibujar(o), next = h('div', { class: 'paq-lienzo' }, svg);
    el.replaceChildren(h('button', { type: 'button', class: 'btn paq-foto', onclick: o.onClose }, icon('left', 18), 'Ver en la foto'), next); if (at) [next.scrollLeft, next.scrollTop] = at; else { next.scrollLeft = 0; next.scrollTop = (next.scrollHeight - next.clientHeight) / 2; }
    return el;
  };
  UI.packClose = stage => { if (stage.packEl) { stage.packEl.remove(); stage.packEl = null; stage.host.classList.remove('con-paquete'); } };
  UI.packLayout = layout; UI.packDraw = dibujar;
})();
