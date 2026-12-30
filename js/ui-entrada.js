/* La entrada: el mismo recorrido que se hace en el banco. Una placa real en foto, el componente con sus pines y ese componente en el CAD. */
(function () {
  'use strict';
  const { h, icon } = UI, enl = (t, href) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, t);
  /* Terminales y rangos de la hoja de datos; la lectura es un ejemplo dentro del rango. */
  const ESCENAS = [
    { k: 'foto', t: 'Foto', chip: 'TPS51125', pin: 'VREG5, terminal 17', v: 5.02, r: '4.75 a 5.25 V', box: [800, 2020, 160, 160], rojo: [921, 2094], negro: [415, 1814], marco: [330, 330], mundo: [150, 480, 2100, 2000], ar: .16, an: .8, cred: () => ['Foto: ', enl('Raimond Spekking', 'https://commons.wikimedia.org/wiki/File:Apple_MacBook_Pro,_model_A1278_-_motherboard-8385.jpg'), ', ', enl('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'), ', recortada'] },
    { k: 'pieza', t: 'Componente', chip: 'W25Q80DV', pin: 'VCC, terminal 8', v: 3.29, r: '2.7 a 3.6 V', box: [-130, -230, 260, 460], rojo: [176, -165], negro: [-176, 165], marco: [560, 190], baja: 42, ar: -.3, an: .72, cred: () => ['Terminales de la hoja de datos de Winbond'] },
    { k: 'cad', t: 'CAD', chip: 'U6, W25Q80DV', pin: 'Red +3V3, terminal 8', v: 3.29, r: '2.7 a 3.6 V', box: [186.55, 78.55, 4.9, 3.9], rojo: [187.09, 77.8], negro: [190.91, 83.2], marco: [15, 15], mundo: [100, 40, 100, 100], ar: -.72, an: .24, cred: () => ['Diseño: ', enl('Libre Solar', 'https://github.com/LibreSolar/mppt-2420-hc'), ', ', enl('CERN-OHL-W 2.0', 'https://ohwr.org/cern_ohl_w_v2.txt'), ', recortado'] }
  ];
  const PINES = [['CS', 'Selección'], ['DO', 'Salida de datos'], ['WP', 'Protección'], ['GND', 'Tierra'], ['DI', 'Entrada de datos'], ['CLK', 'Reloj'], ['HOLD', 'Pausa'], ['VCC', 'Alimentación']];
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, VIAJE = 1700, BAJA = 380, LEE = 750, QUEDA = 3000, CORTE = 750, TODO = VIAJE + BAJA + LEE + QUEDA;

  UI.benchScene = function (root) {
    const cv = h('canvas', { role: 'img', 'aria-label': 'Medición de ejemplo: la punta negra en tierra y la roja en la terminal, sobre una foto, un componente y un CAD' }), g = cv.getContext('2d'), im = new Image(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const num = h('b', { class: 'lcd-n' }, '0.00'), name = h('b', null, ''), pin = h('span', null, ''), exp = h('span', { class: 'lcd-e' }, ''), ok = h('span', { class: 'lcd-ok' }, icon('check', 18), 'Bien'), cred = h('p', { class: 'banco-cred' });
    const pause = h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Pausar la animación', onclick: () => { stop = !stop; pause.setAttribute('aria-label', stop ? 'Seguir con la animación' : 'Pausar la animación'); pause.classList.toggle('en-pausa', stop); if (!stop) { t0 = performance.now() - held; loop(); } } }, h('i', { 'aria-hidden': 'true' }));
    const tabs = ESCENAS.map((e, n) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => pasa(n) }, e.t, h('i', { 'aria-hidden': 'true' })));
    root.append(h('div', { class: 'banco-seg', role: 'group', 'aria-label': 'Qué se está midiendo' }, tabs), h('div', { class: 'banco-foto' }, cv, cred), h('div', { class: 'lcd', 'aria-hidden': 'true' }, h('div', { class: 'lcd-v' }, num, h('i', null, 'V')), h('div', { class: 'lcd-t' }, name, pin, exp), ok), still ? null : pause);
    let i = 0, antes = null, t0 = 0, held = 0, stop = still, raf = 0, w = 0, hh = 0, dead = false, dpr = 1, cad = null, shown = -1;
    /* La cámara encuadra las dos puntas y el chip, sin salirse de la foto */
    function cam(p, e) {
      const xs = [p.rojo[0], p.negro[0], p.box[0], p.box[0] + p.box[2]], ys = [p.rojo[1], p.negro[1], p.box[1], p.box[1] + p.box[3]], W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys), m = p.mundo, min = m ? Math.max(w / m[2], hh / m[3]) : 0, k = Math.max(min, Math.min(w / (W + p.marco[0]), hh / (H + p.marco[1])) * mix(p.k === 'pieza' ? .9 : .62, 1, e));
      let x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2 - (p.baja || 0); if (m) { x = Math.max(m[0] + w / 2 / k, Math.min(m[0] + m[2] - w / 2 / k, x)); y = Math.max(m[1] + hh / 2 / k, Math.min(m[1] + m[3] - hh / 2 / k, y)); } return { x, y, k };
    }
    function probe(at, ang, color, lift) {
      const s = Math.max(.62, Math.min(1, Math.min(w, hh) / 620)), d = lift * 46, x = at[0] + Math.cos(ang) * d, y = at[1] + Math.sin(ang) * d;
      const body = (ox, oy, shade) => {
        g.save(); g.translate(x + ox, y + oy); g.rotate(ang); g.scale(s, s); const fill = c => { g.fillStyle = shade ? 'rgba(0,0,0,.28)' : c; g.fill(); };
        g.beginPath(); g.moveTo(286, 0); g.bezierCurveTo(400, 0, 460, 60, 1200, 210); g.lineWidth = 13; g.lineCap = 'round'; g.strokeStyle = shade ? 'rgba(0,0,0,.2)' : color; g.stroke();
        g.beginPath(); g.moveTo(0, 0); g.lineTo(12, -2.6); g.lineTo(58, -4); g.lineTo(58, 4); g.lineTo(12, 2.6); g.closePath(); fill('#d9dcd8');
        g.beginPath(); g.moveTo(54, -7); g.lineTo(100, -13); g.lineTo(100, 13); g.lineTo(54, 7); g.closePath(); fill(color);
        g.beginPath(); g.rect(100, -20, 9, 40); fill(color); g.beginPath(); g.moveTo(109, -14); g.lineTo(272, -12); g.lineTo(290, -7); g.lineTo(290, 7); g.lineTo(272, 12); g.lineTo(109, 14); g.closePath(); fill(color);
        if (!shade) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(112, -10, 156, 5); g.fillStyle = 'rgba(0,0,0,.25)'; for (let q = 0; q < 7; q++) g.fillRect(124 + q * 11, -4, 4, 14); }
        g.restore();
      };
      body(8 + lift * 22, 12 + lift * 30, true); body(0, 0, false);
    }
    const mundo = c => g.setTransform(dpr * c.k, 0, 0, dpr * c.k, dpr * (w / 2 - c.x * c.k), dpr * (hh / 2 - c.y * c.k)), plano = () => g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const FONDO = {
      foto(c, p) { const m = p.mundo; g.fillStyle = '#0c0d0c'; g.fillRect(0, 0, w, hh); if (im.naturalWidth) { mundo(c); g.drawImage(im, m[0], m[1], m[2], m[3]); plano(); } },
      /* El componente se arma: cuerpo, terminales una por una y su nombre */
      pieza(c, p, t) {
        g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, w, hh); mundo(c); const [x, y, bw, bh] = p.box, paso = 110;
        g.strokeStyle = '#dddbd2'; g.lineWidth = 1; g.beginPath(); for (let q = -1650; q <= 1650; q += 55) { g.moveTo(q, -1100); g.lineTo(q, 1100); g.moveTo(-1650, q); g.lineTo(1650, q); } g.stroke();
        PINES.forEach(([n, que], j) => {
          const a = ease((t - 250 - j * 110) / 420); if (!a) return; const izq = j < 4, py = (izq ? j : 7 - j) * paso - 165, x0 = izq ? x : x + bw, s = izq ? -1 : 1, sel = n === 'VCC' && t > VIAJE * .75, col = n === 'GND' ? '#12a150' : sel ? '#ffd22e' : '#c9ccc7';
          g.fillStyle = col; g.fillRect(izq ? x0 - 74 * a : x0, py - 21, 74 * a, 42); g.lineWidth = 3; g.strokeStyle = '#141614'; g.strokeRect(izq ? x0 - 74 * a : x0, py - 21, 74 * a, 42);
          g.globalAlpha = ease((t - 480 - j * 110) / 420); g.textAlign = izq ? 'right' : 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#141614'; g.font = '700 38px "Barlow Condensed", sans-serif'; g.fillText(n, x0 + s * 92, py + 4); g.fillStyle = '#5c625d'; g.font = '500 23px "Barlow Semi Condensed", sans-serif'; g.fillText(que, x0 + s * 92, py + 30); g.globalAlpha = 1;
        });
        g.fillStyle = '#1b1d1b'; g.fillRect(x, y, bw, bh); g.beginPath(); g.arc(x + 34, y + 34, 11, 0, 7); g.fillStyle = '#575c57'; g.fill(); g.fillStyle = '#f1f2ee'; g.font = '600 27px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle'; PINES.forEach((_, j) => { const izq = j < 4; g.textAlign = izq ? 'left' : 'right'; g.fillText(j + 1, izq ? x + 16 : x + bw - 16, (izq ? j : 7 - j) * paso - 165); });
        g.save(); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.font = '700 46px "Barlow Condensed", sans-serif'; g.fillText('W25Q80DV', 0, 0); g.restore(); g.textAlign = 'left'; plano();
      },
      /* El CAD: la red se ilumina desde el pin hacia todo lo que toca */
      cad(c, p, t) {
        g.fillStyle = '#0c0d0c'; g.fillRect(0, 0, w, hh); if (!cad) return; mundo(c); g.lineCap = g.lineJoin = 'round'; g.fillStyle = '#12403f'; g.fill(cad.borde, 'evenodd'); g.save(); g.clip(cad.borde, 'evenodd');
        const pistas = (m, col) => { g.strokeStyle = col; m.forEach((r, an) => { g.lineWidth = an; g.stroke(r); }); }; pistas(cad.atras, 'rgba(63,100,134,.55)'); pistas(cad.frente, '#2f7a70'); g.fillStyle = '#7d948c'; g.fill(cad.vias); g.fillStyle = '#d9a860'; g.fill(cad.pads); g.fillStyle = '#1b2524'; g.fill(cad.cuerpos);
        const luz = ease((t - VIAJE * .8) / 2200) * 34; if (luz > 0) { g.save(); g.beginPath(); g.arc(p.rojo[0], p.rojo[1], luz, 0, 7); g.clip(); pistas(cad.redAtras, 'rgba(255,216,74,.4)'); pistas(cad.red, '#ffd84a'); g.fillStyle = '#ffd84a'; g.fill(cad.redPads); g.restore(); }
        g.fillStyle = '#eef3f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; cad.nombres.forEach(([s, x, y, a, r]) => { if (a * c.k < 6) return; g.save(); g.translate(x, y); if (r) g.rotate(-Math.PI / 2); g.font = '700 10px "Barlow Condensed", sans-serif'; g.scale(a / 10, a / 10); g.fillText(s, 0, 0); g.restore(); }); g.restore(); g.textAlign = 'left'; g.lineCap = 'butt'; plano();
      }
    };
    function paint(p, t) {
      const c = cam(p, ease(t / VIAJE)), S = q => [w / 2 + (q[0] - c.x) * c.k, hh / 2 + (q[1] - c.y) * c.k]; plano(); FONDO[p.k](c, p, t);
      const go = ease((t - 250) / (VIAJE - 250)), touch = ease((t - VIAJE) / BAJA), lift = 1 - touch, llega = (q, a) => { const [x, y] = S(q), l = (1 - go) * Math.max(w, hh) * .8; return [x + Math.cos(a) * l, y + Math.sin(a) * l]; };
      const b = p.k === 'pieza' ? 0 : ease((t - VIAJE * .55) / 700); if (b > 0) { const [x, y] = S([p.box[0], p.box[1]]), bw = p.box[2] * c.k, bh = p.box[3] * c.k, L = 2 * (bw + bh); g.setLineDash([L * b, L]); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeRect(x, y, bw, bh); g.lineWidth = 3; g.strokeStyle = '#ffd84a'; g.strokeRect(x, y, bw, bh); g.setLineDash([]); if (b > .6 && p.k === 'foto') { g.font = '700 17px "Barlow Condensed", sans-serif'; const tw = g.measureText(p.chip).width + 12; g.fillStyle = '#ffd84a'; g.fillRect(x - 1.5, y - 25, tw, 24); g.fillStyle = '#0c0d0c'; g.textBaseline = 'middle'; g.fillText(p.chip, x + 4.5, y - 12); } }
      const ar = (w < 600 && p.k === 'foto' ? -.22 : p.ar) * Math.PI, an = p.an * Math.PI, r = llega(p.rojo, ar), n = llega(p.negro, an), wave = (q, col) => { const a = (t - VIAJE - BAJA * .7) / 620; if (a > 0 && a < 1) { g.beginPath(); g.arc(q[0], q[1], 5 + a * 26, 0, 7); g.lineWidth = 3 * (1 - a) + .5; g.strokeStyle = col; g.globalAlpha = 1 - a; g.stroke(); g.globalAlpha = 1; } };
      wave(n, '#12d06a'); wave(r, p.k === 'pieza' ? '#d6281f' : '#ffd84a'); if (go > 0) { probe(n, an, p.k === 'foto' ? '#161816' : '#2b2e2b', lift); probe(r, ar, '#d6281f', lift); }
    }
    function text(p, t) {
      if (shown !== i) { shown = i; name.textContent = p.chip; pin.textContent = p.pin; exp.textContent = 'Debe dar ' + p.r; UI.clear(cred).append('Lectura de ejemplo. ', ...p.cred()); tabs.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i))); }
      const a = (t - VIAJE - BAJA) / LEE, v = a <= 0 ? 0 : a >= 1 ? p.v : p.v * (1 - Math.pow(1 - a, 3)) + Math.sin(t / 31) * .09 * (1 - a), s = Math.max(0, v).toFixed(2); if (num.textContent !== s) num.textContent = s; ok.classList.toggle('si', a >= 1); tabs[i].lastChild.style.transform = 'scaleX(' + (still ? 0 : Math.min(1, t / TODO)) + ')';
    }
    /* Entre escenas pasa una línea, como el cabezal de un escáner */
    function frame(t) {
      if (!w) return; const p = ESCENAS[i], c = antes ? ease(t / CORTE) : 1; if (c < 1) { paint(antes.p, antes.t); const x = w * c; plano(); g.save(); g.beginPath(); g.rect(0, 0, x, hh); g.clip(); paint(p, t); g.restore(); plano(); g.fillStyle = '#ffd22e'; g.fillRect(x - 2, 0, 4, hh); } else paint(p, t); text(p, t);
    }
    function pasa(n) { if (n === i && !stop) return; antes = still || n === i ? null : { p: ESCENAS[i], t: held }; i = n; held = still ? 1e5 : 0; if (stop && !still) { antes = null; held = TODO - QUEDA; } t0 = performance.now() - held; frame(held); if (!stop) loop(); }
    function loop() { cancelAnimationFrame(raf); raf = requestAnimationFrame(now => { if (dead || stop) return; if (!cv.isConnected) { dead = true; ro.disconnect(); return; } held = now - t0; if (held > TODO) { pasa((i + 1) % ESCENAS.length); return; } frame(held); loop(); }); }
    const ro = new ResizeObserver(() => { const r = cv.parentNode.getBoundingClientRect(); if (!r.width) return; w = r.width; hh = r.height; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); frame(held); }); ro.observe(cv.parentNode);
    function trazaCad(d) {
      const pistas = (l, si) => { const m = new Map(); l.forEach(s => { if (si !== undefined && s[5] !== si) return; if (!m.has(s[4])) m.set(s[4], new Path2D()); const q = m.get(s[4]); q.moveTo(s[0], s[1]); q.lineTo(s[2], s[3]); }); return m; }, o = { borde: new Path2D(), vias: new Path2D(), pads: new Path2D(), cuerpos: new Path2D(), redPads: new Path2D(), frente: pistas(d.frente), atras: pistas(d.atras), red: pistas(d.frente, 1), redAtras: pistas(d.atras, 1), nombres: [] };
      const poli = (q, l) => { l.forEach((z, j) => j ? q.lineTo(z[0], z[1]) : q.moveTo(z[0], z[1])); q.closePath(); }, disco = (q, x, y, r) => { q.moveTo(x + r, y); q.arc(x, y, r, 0, 7); }; d.borde.forEach(l => poli(o.borde, l)); d.vias.forEach(v => { disco(o.vias, v[0], v[1], v[2] / 2); if (v[3]) disco(o.redPads, v[0], v[1], v[2] / 2); });
      d.partes.forEach(p => {
        p.pads.forEach(([x, y, a, b, rot, red, hueco, luz]) => { const r = -rot * Math.PI / 180, C = Math.cos(r), N = Math.sin(r), l = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [x + (u * C - v * N) / 2, y + (u * N + v * C) / 2]); [o.pads, luz ? o.redPads : null].forEach(q => { if (!q) return; if (red && a === b) disco(q, x, y, a / 2); else poli(q, l); }); });
        const X = p.box.map(z => z[0]), Y = p.box.map(z => z[1]), bw = Math.max(...X) - Math.min(...X), bh = Math.max(...Y) - Math.min(...Y); if (/^(TP|FID|MK)/.test(p.ref)) return; const chip = /^[UTQDY]/.test(p.ref); if (chip) poli(o.cuerpos, p.box); const alto = bh > bw * 1.3, a = Math.min(1.5, Math.max(bw, bh) / (p.ref.length * .5 + .4), Math.min(bw, bh) * .8); o.nombres.push([p.ref, (Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2, a, alto]);
      }); return o;
    }
    fetch('data/entrada-cad.json').then(r => r.json()).then(d => { cad = trazaCad(d); if (stop) frame(held); }).catch(() => { /* sin el CAD, la escena sigue con las otras dos */ });
    /* La primera vez las puntas ya están cerca: se ve la medición de inmediato */
    im.onload = () => { root.classList.add('lista'); held = still ? 1e5 : VIAJE * .5; t0 = performance.now() - held; frame(held); if (!still) loop(); }; im.src = 'img/banco.jpg';
  };
})();
