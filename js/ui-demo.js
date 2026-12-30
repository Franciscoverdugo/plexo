/* Gancho de la entrada: una placa real que no enciende y tres puntos para medir. Quien llega encuentra la falla con sus propias manos.
   Los pines y rangos son los de la hoja de TI (TPS51125, página 7); las lecturas son de ejemplo y así se dice. */
(function () {
  'use strict';
  const { h, clear, icon } = UI, NS = 'http://www.w3.org/2000/svg', X0 = 150, Y0 = 1640, AN = 1750, AL = 1060, CHIP = [879, 2110];
  const PUNTOS = [
    { t: 'Entrada', pin: 'VIN, terminal 16', at: [923, 2105], v: 12.6, r: '5.5 a 28 V', ok: true, dice: 'Le llega voltaje.', lado: [1, .27], ang: 84 },
    { t: '3.3 V', pin: 'VREG3, terminal 8', at: [863, 2153], v: 3.31, r: '3.13 a 3.5 V', ok: true, dice: 'Esta salida está bien.', lado: [-1, .27], ang: 160 },
    { t: '5 V', pin: 'VREG5, terminal 17', at: [923, 2094], v: .3, r: '4.75 a 5.25 V', ok: false, dice: 'Aquí se pierde.', lado: [1, -.27], ang: 76 }
  ];
  const svg = (t, a, ...c) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };
  let contada = false;
  UI.demo = function () {
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; let cual = null, hechos = new Set(), viva = true, cuenta = 0;
    const im = h('img', { src: '/img/reto.jpg', alt: 'Placa de MacBook con la fuente TPS51125 al centro', draggable: 'false' }), lineas = PUNTOS.map(() => svg('path', { class: 'reto-l' }));
    const punta = svg('g', { class: 'reto-p' }, svg('path', { d: 'M0 0L-2 -30H2Z', fill: '#d9dcd9', stroke: '#0c0d0c', 'stroke-width': .8 }), svg('path', { d: 'M0 -146C0 -230 -40 -300 -30 -900', fill: 'none', stroke: '#e2231a', 'stroke-width': 7 }), svg('path', { d: 'M-5 -30H5L11 -50V-138Q11 -148 0 -148Q-11 -148 -11 -138V-50Z', fill: '#e2231a', stroke: '#fff', 'stroke-width': 2 }), svg('path', { d: 'M-11 -62H11M-11 -70H11M-11 -78H11', stroke: '#fff', 'stroke-opacity': .5, 'stroke-width': 2 }));
    const capa = svg('svg', { 'aria-hidden': 'true' }, ...lineas, punta), num = h('b', { class: 'reto-n' }, '0.00'), txt = h('div', { class: 'reto-d', 'aria-live': 'polite' }), tit = h('h2'), sub = h('p'), pie = h('div', { class: 'reto-b' });
    const bot = PUNTOS.map((p, i) => h('button', { type: 'button', class: 'reto-pt', 'aria-pressed': 'false', onclick: () => mide(i) }, h('i', { 'aria-hidden': 'true' }, i + 1), p.t));
    const foto = h('div', { class: 'reto-foto' }, im, capa, bot), med = h('div', { class: 'reto-med' }, h('div', { class: 'reto-v' }, num, h('span', null, 'V')), txt);
    /* El chip al centro, sin dejar ver fuera de la foto */
    function pon() {
      const w = foto.clientWidth, a = foto.clientHeight; if (!w || !a) return; const s = Math.max(w / AN, a / AL, Math.min(1.5, Math.max(.95, Math.min(w / 800, a / 480)))), x = Math.min(0, Math.max(w - AN * s, w / 2 - (CHIP[0] - X0) * s)), y = Math.min(0, Math.max(a - AL * s, a / 2 - (CHIP[1] - Y0) * s)), P = q => [x + (q[0] - X0) * s, y + (q[1] - Y0) * s];
      im.style.width = AN * s + 'px'; im.style.transform = `translate(${x}px,${y}px)`; const c = P(CHIP);
      PUNTOS.forEach((p, i) => { const q = P(p.at), bx = c[0] + p.lado[0] * Math.max(125, w * .2), by = c[1] + p.lado[1] * a; bot[i].style.left = bx + 'px'; bot[i].style.top = by + 'px'; lineas[i].setAttribute('d', `M${q[0]} ${q[1]}L${bx} ${by}`); });
      const p = cual === null ? null : PUNTOS[cual], q = p ? P(p.at) : [w + 60, a * .62]; punta.style.transform = `translate(${q[0]}px,${q[1]}px) rotate(${p ? p.ang : 80}deg) scale(${w < 600 ? .72 : 1})`;
    }
    const acaba = () => hechos.size === PUNTOS.length;
    function pinta() {
      const fin = acaba(), sig = PUNTOS.findIndex((p, i) => !hechos.has(i)), p = cual === null ? null : PUNTOS[cual]; el.classList.toggle('fin', fin);
      tit.textContent = Idioma.t(fin ? 'La encontraste: no salen los 5 V' : 'Esta MacBook no enciende. Encuentra la falla'); sub.textContent = Idioma.t(fin ? 'Entra voltaje y los 3.3 V están bien. Revisa si la salida de 5 V está en corto; si no, sospecha del TPS51125.' : 'Toca los tres puntos para medirlos.');
      bot.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === cual)); b.classList.toggle('sig', i === sig); b.classList.toggle('ok', hechos.has(i) && PUNTOS[i].ok); b.classList.toggle('mal', hechos.has(i) && !PUNTOS[i].ok); lineas[i].classList.toggle('mal', hechos.has(i) && !PUNTOS[i].ok); });
      med.classList.toggle('mal', !!p && !p.ok); clear(txt).append(p ? h('b', null, p.dice) : h('b', null, 'Empieza por la entrada'), p ? h('span', null, h('span', null, 'Debe dar'), ' ' + Idioma.t(p.r)) : h('span', null, 'Fuente TPS51125'), p ? h('small', { translate: 'no' }, p.pin.replace('terminal', Idioma.en ? 'pin' : 'terminal')) : '');
      clear(pie).append(UI.btn(fin ? 'Ahora busca la tuya' : 'Buscar mi placa', { kind: 'primary', icon: 'search', on: () => { const q = document.querySelector('.home .search-in'); if (q) { q.scrollIntoView({ block: 'center' }); q.focus({ preventScroll: true }); } } }), fin ? UI.btn('Medir la mía paso a paso', { on: () => UI.measure() }) : '', fin ? h('button', { type: 'button', class: 'linkb', onclick: () => { hechos = new Set(); cual = null; num.textContent = '0.00'; pinta(); pon(); } }, 'Otra vez') : '');
    }
    function mide(i) {
      cual = i; const v = PUNTOS[i].v, n = ++cuenta, t0 = performance.now(); if (!contada) { contada = true; UI.mide('invita', 'demo'); } pon();
      const lee = () => { if (!viva || n !== cuenta) return; hechos.add(i); pinta(); }; if (quieto) { num.textContent = v.toFixed(2); lee(); return; }
      num.textContent = '0.00'; const sube = t => { if (!viva || n !== cuenta) return; const a = Math.min(1, Math.max(0, (t - t0 - 420) / 420)); num.textContent = (v * a).toFixed(2); if (a < 1) requestAnimationFrame(sube); else lee(); }; requestAnimationFrame(sube);
    }
    const enl = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t);
    const el = h('section', { class: 'reto', 'aria-label': 'Prueba con una placa real' }, h('div', { class: 'reto-t' }, tit, sub), foto, med, h('div', { class: 'reto-pie' }, pie, h('small', null, h('span', null, 'Lecturas de ejemplo.'), ' ', h('span', null, 'Rangos:'), ' ', enl('Texas Instruments', 'https://www.ti.com/lit/ds/symlink/tps51125.pdf'), '. ', h('span', null, 'Foto:'), ' ', enl('Raimond Spekking', 'https://commons.wikimedia.org/wiki/File:Apple_MacBook_Pro,_model_A1278_-_motherboard-8385.jpg'), ', ', enl('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'), ', ', h('span', null, 'recortada'))));
    const ro = new ResizeObserver(() => requestAnimationFrame(pon)); ro.observe(foto); pinta(); return { el, cierra: () => { viva = false; ro.disconnect(); } };
  };
})();
