/* Visor de placas: dibuja un tablero KiCad o una foto, con zoom, selección y redes iluminadas. */
(function () {
  'use strict';
  const C = { mask: '#12403f', edge: '#0a2827', front: '#2f7a70', back: '#3f6486', pad: '#d9a860', hole: '#0b2221', silk: '#dfe9e4', body: '#1b2524', net: '#ffd84a', pick: '#ffffff', mark: '#d6281f', gnd: '#12a150' };

  class BoardView {
    constructor(host, opt = {}) {
      this.host = host; this.opt = opt; this.board = null; this.img = null;
      this.side = 0; this.net = 0; this.part = null; this.marks = []; this.active = -1; this.boxes = []; this.box1 = -1; this.edit = null; this.pinOn = null; this.gnd = null;
      this.k = 1; this.x = 0; this.y = 0;
      this.cv = document.createElement('canvas');
      this.cv.tabIndex = 0;
      this.cv.setAttribute('role', 'img');
      this.cv.setAttribute('aria-label', 'Vista de la placa. Flechas para mover, más y menos para acercar.');
      host.append(this.cv);
      this.g = this.cv.getContext('2d');
      this.ro = new ResizeObserver(() => { if (!this.host.clientWidth) return; const first = !this.w; this.size(); if (first || !this.moved) this.fit(); else this.draw(); });
      this.ro.observe(host);
      this.events();
    }
    destroy() { this.ro.disconnect(); this.cv.remove(); this.dead = true; }

    setBoard(b) { this.board = b; this.img = null; this.net = 0; this.part = null; this.fit(); }
    setPhoto(url) {
      return new Promise((ok, bad) => {
        const im = new Image();
        im.onload = () => { this.img = im; this.board = null; this.fit(); ok(); };
        im.onerror = () => bad(new Error('No se pudo abrir la imagen'));
        im.src = url;
      });
    }
    /* Hoja que se dibuja sola: {naturalWidth, naturalHeight, pinta(g, visor)} */
    setHoja(im) { if (this.img && this.img.suelta) this.img.suelta(); this.img = im; this.board = null; this.size(); this.fit(); }
    box() { return this.board ? this.board.bounds : this.img ? [0, 0, this.img.naturalWidth, this.img.naturalHeight] : [0, 0, 1, 1]; }
    size() {
      const r = this.host.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      this.w = r.width; this.h = r.height; this.d = d;
      this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d);
    }
    get mir() { return this.board && this.side === 1 ? -1 : 1; }
    fit() {
      if (!this.w) this.size();
      if (!this.w) return;
      const b = this.box(), bw = b[2] - b[0], bh = b[3] - b[1];
      this.k = Math.min((this.w - 32) / bw, (this.h - 32) / bh); this.k0 = this.k;
      this.x = this.w / 2 - this.mir * this.k * (b[0] + b[2]) / 2; this.y = this.h / 2 - this.k * (b[1] + b[3]) / 2;
      this.moved = false; this.draw();
    }
    toScreen(p) { return [this.x + this.mir * this.k * p[0], this.y + this.k * p[1]]; }
    toWorld(sx, sy) { return [(sx - this.x) / (this.mir * this.k), (sy - this.y) / this.k]; }
    zoom(f, sx = this.w / 2, sy = this.h / 2) {
      const k = Math.max(this.k0 * 0.6, Math.min(this.k0 * 40, this.k * f)), r = k / this.k;
      this.x = sx - (sx - this.x) * r; this.y = sy - (sy - this.y) * r; this.k = k; this.moved = true; this.draw();
    }
    focus(p, factor = 4) {
      if (!this.w) return;
      this.k = Math.max(this.k, this.k0 * factor);
      this.x = this.w / 2 - this.mir * this.k * p[0]; this.y = this.h / 2 - this.k * p[1]; this.moved = true; this.draw();
    }
    setSide(s) { this.side = s; this.fit(); }
    pickPart(part, net = 0) { this.part = part; this.net = net; this.draw(); }

    hit(sx, sy) {
      const w = this.toWorld(sx, sy);
      if (!this.board) return { at: w };
      let part = null, pad = null, best = Infinity;
      for (const p of this.board.parts) {
        for (const q of p.pads) {
          if (q.l !== 2 && q.l !== this.side) continue;
          const t = q.a * Math.PI / 180, dx = w[0] - q.p[0], dy = w[1] - q.p[1];
          const lx = Math.abs(dx * Math.cos(t) - dy * Math.sin(t)), ly = Math.abs(dx * Math.sin(t) + dy * Math.cos(t)), m = 4 / this.k;
          if (lx <= q.s[0] / 2 + m && ly <= q.s[1] / 2 + m) { const d = Math.hypot(dx, dy); if (d < best) { best = d; pad = q; part = p; } }
        }
      }
      if (!pad) {
        let area = Infinity;
        for (const p of this.board.parts) {
          if ((p.back ? 1 : 0) !== this.side) continue;
          let inside = false; const b = p.box;
          for (let i = 0, j = 3; i < 4; j = i++) if ((b[i][1] > w[1]) !== (b[j][1] > w[1]) && w[0] < (b[j][0] - b[i][0]) * (w[1] - b[i][1]) / (b[j][1] - b[i][1]) + b[i][0]) inside = !inside;
          const a = Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) * Math.hypot(b[2][0] - b[1][0], b[2][1] - b[1][1]);
          if (inside && a < area) { area = a; part = p; }
        }
      }
      return { at: w, part, pad };
    }

    events() {
      const c = this.cv, pts = new Map(); let start = null, dist = 0, drag = false, multi = false, when = 0, from = [0, 0];
      const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); if (pts.size === 1) { start = pos(e); drag = false; multi = false; when = performance.now(); from = [this.x, this.y]; this.probe = this.hitProbe(start); this.grab = !this.probe && this.edit ? this.grip(start) : null; /* Con el dedo se mueve la foto; el recuadro se pone con un toque. Con ratón o lápiz se arrastra. trazo: dibujar pines, ahí el dedo sí traza */ this.lazo = this.lasso && (e.pointerType !== 'touch' || this.trazo) && !this.probe && !this.grab ? this.toWorld(...start) : null; if (this.probe && this.opt.onProbe) this.opt.onProbe(this.probe, 'toma'); } else { drag = true; multi = true; this.grab = null; this.probe = null; this.lazo = null; this.rect = null; } dist = 0; });
      c.addEventListener('pointermove', e => {
        this.mira = e.pointerType === 'mouse' && this.lasso ? pos(e) : null;
        if (!pts.has(e.pointerId) && e.pointerType === 'mouse' && this.lasso) { const s = this.edit && this.grip(pos(e)); c.style.cursor = s ? 'move' : ''; this.draw(); return; }
        if (!pts.has(e.pointerId) && e.pointerType === 'mouse' && this.edit) { const s = this.grip(pos(e)), z = Array.isArray(s) ? s : s && s.c; c.style.cursor = s && s.gira ? 'grab' : !z ? '' : !z[0] && !z[1] ? 'move' : z[0] === z[1] ? 'nwse-resize' : 'nesw-resize'; return; }
        if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse' && this.img && !this.edit) { const m = this.boxes[this.hitBox(this.hit(...pos(e)).at)] || null; if (m !== this.over) { this.over = m; c.style.cursor = m ? 'pointer' : ''; this.draw(); } } return; }
        const p = pos(e), o = pts.get(e.pointerId);
        pts.set(e.pointerId, p);
        if (pts.size === 1) {
          if (!drag && Math.hypot(p[0] - start[0], p[1] - start[1]) < 5) return;
          drag = true; if (this.probe) { this.moveProbe(this.probe, p[0] - o[0], p[1] - o[1]); return; } if (this.grab) { this.pull((p[0] - o[0]) / this.k, (p[1] - o[1]) / this.k, p); return; } if (this.lazo) { const a = this.lazo, z = this.toWorld(...p); this.rect = { at: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], w: Math.abs(a[0] - z[0]), h: Math.abs(a[1] - z[1]) }; this.draw(); return; } this.x += p[0] - o[0]; this.y += p[1] - o[1]; this.moved = true; this.draw();
        } else {
          const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (dist) { this.x += mid[0] - this.mid[0]; this.y += mid[1] - this.mid[1]; this.zoom(d / dist, ...mid); }
          dist = d; this.mid = mid;
        }
      });
      const up = e => {
        /* Un clic con un poco de movimiento sigue siendo un clic */
        if (this.probe) { const w = this.probe; this.probe = null; pts.delete(e.pointerId); dist = 0; if (this.opt.onProbe) this.opt.onProbe(w, drag ? 'suelta' : 'toque'); return; }
        if (this.lazo) { const r = this.rect; this.lazo = null; this.rect = null; if (r && drag && Math.min(r.w, r.h) * this.k > 7 && Math.max(r.w, r.h) * this.k > 14 && e.type === 'pointerup') { pts.delete(e.pointerId); dist = 0; this.draw(); if (this.opt.onLasso) this.opt.onLasso(r); return; } this.draw(); }
        if (this.grab && drag && this.opt.onEditEnd) this.opt.onEditEnd();
        if (pts.has(e.pointerId) && drag && !multi && !this.grab && performance.now() - when < 450) { const p = pos(e); if (Math.hypot(p[0] - start[0], p[1] - start[1]) < 16) { drag = false; [this.x, this.y] = from; this.draw(); } }
        if (pts.has(e.pointerId) && pts.size === 1 && !drag && e.type === 'pointerup' && this.opt.onPick) this.opt.onPick(this.hit(...pos(e)));
        pts.delete(e.pointerId); dist = 0;
      };
      c.addEventListener('pointerleave', () => { if (this.mira) { this.mira = null; this.draw(); } }); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), ...pos(e)); }, { passive: false });
      c.addEventListener('keydown', e => {
        const s = 50, m = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
        if (m) { this.x += m[0]; this.y += m[1]; this.moved = true; this.draw(); }
        else if (e.key === '+' || e.key === '=') this.zoom(1.3); else if (e.key === '-') this.zoom(1 / 1.3); else if (e.key === '0') this.fit(); else return;
        e.preventDefault();
      });
    }

    /* Puntas del multímetro: {roja, negra, activa}. Cada una es {at} en la foto o {en:[x,y]} guardada en la orilla de la pantalla.
       Se toman por el mango para que el dedo no tape la punta. */
    tipOf(k) {
      const p = this.probes[k]; if (p.at) return this.toScreen(p.at); if (this.probes.solo) return [this.w / 2, this.h / 2];
      /* Sin colocar espera abajo, pero nunca detrás de los botones, el mapa o el crédito de la foto */
      const x = this.probes.centro ? this.w * (k === 'negra' ? .4 : .58) : k === 'negra' ? 60 : this.w - 60, a = k === 'negra' ? x - 54 : x - 10, techo = this.opt.techo ? this.opt.techo(a, a + 64) : this.h;
      return [x, Math.max(Math.min(60, this.h - 96), Math.min(this.h - 96, techo - 92))];
    }
    dirOf(k) { return k === 'negra' ? [-.5, .866] : [.5, .866]; }
    hitProbe(s) {
      if (!this.probes) return null; let best = null, d0 = 24;
      for (const k of this.probes.solo ? [this.probes.solo] : ['negra', 'roja']) { const [x, y] = this.tipOf(k), [a, b] = this.dirOf(k), t = Math.max(26, Math.min(92, (s[0] - x) * a + (s[1] - y) * b)), d = Math.hypot(s[0] - x - a * t, s[1] - y - b * t); if (d < d0) { d0 = d; best = k; } } return best;
    }
    moveProbe(k, dx, dy) { const [x, y] = this.tipOf(k); this.probes[k].at = this.toWorld(x + dx, y + dy); this.draw(); }
    paintProbes(g) {
      const P = this.probes; if (!P) return; const l = P.solo ? [P.solo] : ['negra', 'roja'].sort(k => k === P.activa ? 1 : -1);
      if (!P.solo && P.negra.at && P.roja.at) { const a = this.tipOf('negra'), b = this.tipOf('roja'); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.setLineDash([3, 5]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.setLineDash([]); }
      for (const k of l) {
        const [x, y] = this.tipOf(k), [a, b] = this.dirOf(k), at = t => [x + a * t, y + b * t], red = k === 'roja', seg = (t0, t1, w, c, cap) => { g.beginPath(); g.moveTo(...at(t0)); g.lineTo(...at(t1)); g.lineCap = cap || 'butt'; g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
        g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 7; g.shadowOffsetY = 3; seg(24, 88, 19, '#fff', 'round'); g.restore();
        seg(1, 30, 6, '#fff', 'round'); seg(0, 30, 3.2, '#8d9296', 'round'); seg(24, 88, 15.5, red ? '#d6281f' : '#141614', 'round'); seg(30, 34, 21, red ? '#a81c15' : '#33373a'); seg(42, 44, 15.5, 'rgba(255,255,255,.35)'); seg(48, 50, 15.5, 'rgba(255,255,255,.35)');
        const at0 = this.probes[k].at; if (at0) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = 2; g.strokeStyle = C.net; g.stroke(); }
        if (P.tierra === k && P[k].at) this.earth(g, at(-20), 9); /* el símbolo va en la placa, no en la punta */
      } g.lineCap = 'butt';
      const z = this.probe || (P.solo && P[P.solo].at ? P.solo : null); if (z && this.img) this.loupe(g, this.tipOf(z));
    }
    /* Lupa junto a la punta: se ve de cerca lo que toca, sin que el dedo lo tape */
    loupe(g, [x, y]) {
      const n = Math.min(150, this.w * .34), gap = 26, l = Math.max(6, Math.min(this.w - n - 6, x - n - gap)), under = l + n > x - 8, t = Math.max(6, Math.min(this.h - n - 6, under ? y - n - gap : y - n * .8)), zoom = Math.max(1.7, Math.min(5, 14 / (this.k / this.k0))), s = n / (this.k * zoom), [wx, wy] = this.toWorld(x, y);
      g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 12; g.fillStyle = '#0c0d0c'; g.fillRect(l - 3, t - 3, n + 6, n + 6); g.restore(); g.save(); g.beginPath(); g.rect(l, t, n, n); g.clip(); g.fillStyle = '#222'; g.fillRect(l, t, n, n); g.drawImage(this.img, wx - s / 2, wy - s / 2, s, s, l, t, n, n);
      const cx = l + n / 2, cy = t + n / 2; for (const [w, c] of [[4, 'rgba(0,0,0,.55)'], [2, C.net]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(cx, t); g.lineTo(cx, cy - 9); g.moveTo(cx, cy + 9); g.lineTo(cx, t + n); g.moveTo(l, cy); g.lineTo(cx - 9, cy); g.moveTo(cx + 9, cy); g.lineTo(l + n, cy); g.stroke(); g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.stroke(); } g.restore();
    }
    /* Valores ya medidos, escritos sobre su punto. Si no caben, se ven al acercarse. */
    paintTags(g) {
      /* Los puntos van debajo de los letreros. Si el lugar de arriba está ocupado, el valor busca otro lado de su punto */
      const used = [], vis = (this.tags || []).map(t => [t, ...this.toScreen(t.at)]).filter(([, x, y]) => x >= 0 && y >= 0 && x <= this.w && y <= this.h), choca = r => used.some(u => r[0] < u[0] + u[2] + 2 && u[0] < r[0] + r[2] + 2 && r[1] < u[1] + u[3] + 2 && u[1] < r[1] + r[3] + 2);
      vis.forEach(([t, x, y]) => { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = t.ok ? C.gnd : C.net; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#0c0d0c'; g.stroke(); });
      vis.forEach(([t, x, y]) => {
        g.font = '700 14px "Barlow Semi Condensed", system-ui'; const w = g.measureText(t.text).width + 10, r = [[x - w / 2, y - 28], [x - w / 2, y + 8], [x + 8, y - 10], [x - w - 8, y - 10]].map(p => [...p, w, 20]).find(p => p[1] >= 2 && !choca(p)); if (!r) return; used.push(r);
        g.fillStyle = t.ok ? C.gnd : C.net; g.fillRect(...r); g.fillStyle = t.ok ? '#fff' : '#0c0d0c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.text, r[0] + w / 2, r[1] + 10.5);
      });
    }
    draw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; if (!this.dead) this.paint(); }); }
    paint() {
      this.host.classList.toggle('movida', !!this.moved); const g = this.g, d = this.d;
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
      g.setTransform(d * this.k * this.mir, 0, 0, d * this.k, d * this.x, d * this.y);
      if (this.img) { if (this.img.pinta) this.img.pinta(g, this); else g.drawImage(this.img, 0, 0); }
      if (this.board) this.paintBoard(g);
      g.setTransform(d, 0, 0, d, 0, 0);
      if (this.board) this.labels(g);
      this.paintBoxes(g); if (this.gnd) this.gnd.forEach(p => this.earth(g, this.toScreen(p), 11));
      if (this.opt.onDraw) this.opt.onDraw();
      this.paintTags(g); if (this.dot) this.spot(g, this.toScreen(this.dot), '', true); this.paintProbes(g); this.cv.classList.toggle('encierra', !!this.lasso); if (this.lasso && this.mira) this.paintMira(g);
      this.marks.forEach((m, i) => {
        if (!m) return;
        const [sx, sy] = this.toScreen(m), on = i === this.active;
        g.beginPath(); g.arc(sx, sy, on ? 15 : 11, 0, 7); g.fillStyle = on ? C.net : C.mark; g.fill();
        g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.fillStyle = on ? '#101418' : '#fff'; g.font = '700 13px "Barlow Semi Condensed", system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, sx, sy + .5);
      });
    }
    /* Al marcar un componente: esquinas para ajustar el recuadro, centro para moverlo */
    /* Manija para inclinar: sale del lado de arriba, o del de abajo si arriba ya no cabe */
    manija(e) { const hh = e.h * this.k / 2, y = this.toScreen(e.at)[1], d = 36; return y - hh - d < 14 ? hh + d : -hh - d; }
    grip(s) {
      const e = this.edit; if (e.fijo && !e.patas) return null;
      const g0 = this.toScreen(e.at), [lx, ly] = Encapsulado.inclina(e, s[0] - g0[0], s[1] - g0[1], true); if (!e.fijo && !e.recto && !e.patas && !e.tierra && !e.red && this.img && Math.hypot(lx, ly - this.manija(e)) < 22) return { gira: true, abajo: this.manija(e) > 0 };
      if (e.patas) {
        const box = p => { const r = Encapsulado.pata(e, p), [a, b] = this.toScreen([r.x, r.y]); const [u, v] = Encapsulado.inclina(e, s[0] - a, s[1] - b, true); return [s[0] - u, s[1] - v, r.w * this.k / 2, r.h * this.k / 2]; }, t = e.terms[e.sel];
        if (t && t[4]) { const [a, b, w, h2] = box(t); let best = null, d0 = matchMedia('(pointer: fine)').matches ? 9 : 20; /* con ratón, un pin nuevo puede empezar junto al anterior */ for (const c of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const d = Math.hypot(s[0] - a - c[0] * (w + 5), s[1] - b - c[1] * (h2 + 5)); if (d < d0) { d0 = d; best = c; } } if (best) return { pad: e.sel, c: best }; }
        for (let i = e.terms.length - 1; i >= 0; i--) { if (!e.terms[i][4]) continue; const [a, b, w, h2] = box(e.terms[i]); if (Math.abs(s[0] - a) <= Math.max(w, 9) && Math.abs(s[1] - b) <= Math.max(h2, 9)) { e.sel = i; return { pad: i, c: [0, 0] }; } }
        if (e.fijo) return null;
      }
      const w = e.w * this.k / 2, hh = e.h * this.k / 2, near = 26; let best = null, d0 = near;
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const d = Math.hypot(lx - i * w, ly - j * hh); if (d < d0) { d0 = d; best = [i, j]; } }
      return best || (!e.patas && Math.abs(lx) < w && Math.abs(ly) < hh ? [0, 0] : null);
    }
    pull(dx, dy, p) {
      const e = this.edit, E = Encapsulado; if (this.grab.gira) { const [x, y] = this.toScreen(e.at); this.inclinar(Math.atan2(p[1] - y, p[0] - x) * 180 / Math.PI + (this.grab.abajo ? -90 : 90)); return; }
      const [ux, uy] = E.inclina(e, dx, dy, true); if (this.grab.pad !== undefined) { const t = e.terms[this.grab.pad], [i, j] = this.grab.c, r = Encapsulado.pata(e, t), min = 3 / this.k; if (!i) { r.x += dx; r.y += dy; } else { const w = Math.max(min, r.w + i * ux), h = Math.max(min, r.h + j * uy), [sx, sy] = E.inclina(e, i * (w - r.w) / 2, j * (h - r.h) / 2); r.x += sx; r.y += sy; r.w = w; r.h = h; } [t[1], t[2], t[4], t[5]] = Encapsulado.dePata(e, r); this.draw(); return; }
      const [i, j] = this.grab; if (!i) { e.at = [e.at[0] + dx, e.at[1] + dy]; } else { const w = Math.max(8 / this.k, e.w + i * ux), hh = Math.max(8 / this.k, e.h + j * uy); e.at = E.desde(e, i * (w - e.w) / 2, j * (hh - e.h) / 2); e.w = w; e.h = hh; }
      if (this.opt.onEdit) this.opt.onEdit(); this.draw();
    }
    /* Inclina el recuadro que se edita. Cerca de cero se queda derecho; los puntos sueltos no se mueven de su lugar en la foto. */
    inclinar(a) {
      const e = this.edit; if (!e || e.fijo) return; a = ((a + 180) % 360 + 360) % 360 - 180; a = Math.max(-45, Math.min(45, a)); if (Math.abs(a) < 1.2) a = 0; const l = (e.terms || []).filter(p => /^P\d+$/.test(p[0])).map(p => [p, Encapsulado.poner(e, p)]);
      e.ang = Encapsulado.angulo(a); l.forEach(([p, at]) => { [p[1], p[2]] = Encapsulado.quitar(e, at); }); if (this.opt.onEdit) this.opt.onEdit(); this.draw();
    }
    /* Pinta algo que sigue la inclinación de la pieza, girando alrededor de un punto de la pantalla */
    ladeado(g, m, x, y, fn) { if (!m.ang) { fn(); return; } g.save(); g.translate(x, y); g.rotate(m.ang * Math.PI / 180); g.translate(-x, -y); fn(); g.restore(); }
    /* Al encerrar: dos líneas que se cruzan justo donde empieza el recuadro */
    paintMira(g) {
      const [x, y] = this.mira, l = () => { g.beginPath(); g.moveTo(0, y); g.lineTo(x - 9, y); g.moveTo(x + 9, y); g.lineTo(this.w, y); g.moveTo(x, 0); g.lineTo(x, y - 9); g.moveTo(x, y + 9); g.lineTo(x, this.h); g.stroke(); };
      g.save(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.35)'; l(); g.lineWidth = 1; g.strokeStyle = C.net; l(); g.restore();
    }
    /* Símbolo de tierra en verde */
    earth(g, [x, y], r) {
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = C.gnd; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
      g.beginPath(); g.moveTo(x, y - r * .6); g.lineTo(x, y - r * .05); for (const [k, w] of [[-.05, .55], [.25, .36], [.55, .16]]) { g.moveTo(x - r * w, y + r * k); g.lineTo(x + r * w, y + r * k); } g.lineWidth = Math.max(1.4, r * .15); g.stroke();
    }
    /* Punto exacto de una medición */
    spot(g, [x, y], text, on) {
      const r = on ? 9 : 4.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = on ? 6 : 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = on ? 3.5 : 1.5; g.strokeStyle = on ? C.net : '#fff'; g.stroke(); if (!text) return;
      g.font = '600 15px "Barlow Semi Condensed", system-ui'; const tw = g.measureText(text).width + 10, l = Math.max(2, Math.min(this.w - tw - 2, x - tw / 2)), t = y - 38 < 2 ? y + 16 : y - 38; g.fillStyle = C.net; g.fillRect(l, t, tw, 22); g.fillStyle = '#0c0d0c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, l + 5, t + 11.5);
    }
    /* Encuadra varias marcas a la vez */
    focusAll(l) {
      if (!l.length || !this.w) return; const x0 = Math.min(...l.map(m => m.at[0] - m.w / 2)), x1 = Math.max(...l.map(m => m.at[0] + m.w / 2)), y0 = Math.min(...l.map(m => m.at[1] - m.h / 2)), y1 = Math.max(...l.map(m => m.at[1] + m.h / 2)), k0 = this.k0;
      this.k = Math.max(k0, Math.min(k0 * (l.length === 1 && l[0].red ? 6 : 9), Math.min(this.w / (x1 - x0), this.h / (y1 - y0)) * .5)); this.x = this.w / 2 - this.k * (x0 + x1) / 2; this.y = this.h / 2 - this.k * (y0 + y1) / 2; this.moved = this.k > k0 * 1.02; this.draw();
    }
    /* Terminales numeradas de un componente marcado */
    paintPins(g, m) {
      if (m.cuerpo) { const c = m.cuerpo, r = Encapsulado.pata(m, ['', (c[0] + c[2]) / 2, (c[1] + c[3]) / 2, '', c[2] - c[0], c[3] - c[1]]), [x, y] = this.toScreen([r.x, r.y]), w = r.w * this.k, h = r.h * this.k; if (Math.min(w, h) > 14) this.ladeado(g, m, x, y, () => { g.setLineDash([5, 4]); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.5)'; g.strokeRect(x - w / 2, y - h / 2, w, h); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.strokeRect(x - w / 2, y - h / 2, w, h); g.setLineDash([]); }); }
      const all = m.terms || []; g.textAlign = 'center'; g.textBaseline = 'middle';
      /* Terminal con medida: su recuadro real sobre el metal */
      all.forEach((p, i) => {
        if (!p[4]) return; const r = Encapsulado.pata(m, p), [x, y] = this.toScreen([r.x, r.y]), w = Math.max(3, r.w * this.k), h = Math.max(3, r.h * this.k), ed = m === this.edit && m.patas && m.sel === i, on = ed || this.pinOn === p[0], c = on ? C.net : Taller.esTierra(p[3]) ? C.gnd : C.mark;
        this.ladeado(g, m, x, y, () => { g.globalAlpha = on ? .45 : .22; g.fillStyle = c; g.fillRect(x - w / 2, y - h / 2, w, h); g.globalAlpha = 1; if (Math.min(w, h) > 7) { g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeRect(x - w / 2, y - h / 2, w, h); } g.lineWidth = on ? 2.5 : 1.5; g.strokeStyle = c; g.strokeRect(x - w / 2, y - h / 2, w, h);
        const f = Math.min(15, Math.max(w, h) * .6, Math.min(w, h) * 1.05); if (f >= 7.5) { g.font = `700 ${Math.round(f)}px "Barlow Semi Condensed", system-ui`; const tw = g.measureText(p[0]).width + 6; g.fillStyle = c; g.fillRect(x - tw / 2, y - f * .6, tw, f * 1.2); g.fillStyle = on ? '#101418' : '#fff'; g.fillText(p[0], x, y + .5); }
        if (ed) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.rect(x + a * (w / 2 + 5) - 5, y + b * (h / 2 + 5) - 5, 10, 10); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0c0d0c'; g.stroke(); } });
      });
      const P = all.filter(p => !p[4]); if (!P.length) return; const S = P.map(p => this.toScreen(Encapsulado.poner(m, p))); let gap = 60;
      for (let i = 1; i < S.length; i++) { const d = Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]); if (d > .5 && d < gap) gap = d; }
      const r = Math.max(2.5, Math.min(11, gap * .44)); g.textAlign = 'center'; g.textBaseline = 'middle';
      P.forEach((p, i) => { const on = this.pinOn === p[0], q = on ? Math.max(r, 11) : r, [x, y] = S[i]; if (Taller.esTierra(p[3]) && !on && m !== this.edit) { if (r >= 6) { this.earth(g, S[i], r); return; } } g.beginPath(); g.arc(x, y, q, 0, 7); g.fillStyle = on ? C.net : Taller.esTierra(p[3]) ? C.gnd : C.mark; g.fill(); g.lineWidth = q > 5 ? 1.5 : 1; g.strokeStyle = '#fff'; g.stroke(); if (q >= 6.5) { g.font = `700 ${Math.round(q * 1.15)}px "Barlow Semi Condensed", system-ui`; g.fillStyle = on ? '#101418' : '#fff'; g.fillText(p[0], x, y + .5); } });
    }
    hitPin(at) {
      const m = this.boxes[this.box1]; if (!m || !(m.terms || []).length) return null; const s = this.toScreen(at); let best = null, d0 = 16;
      m.terms.forEach(p => { const q = this.toScreen(Encapsulado.poner(m, p)); let d = Math.hypot(q[0] - s[0], q[1] - s[1]); if (p[4]) { const r = Encapsulado.pata(m, p), z = Encapsulado.inclina(m, at[0] - r.x, at[1] - r.y, true); if (Math.abs(z[0]) <= r.w / 2 && Math.abs(z[1]) <= r.h / 2) d = Math.min(d, 1); } if (d < d0) { d0 = d; best = p[0]; } }); return best;
    }
    /* Recuadros sobre una foto: chips ubicados. Cada uno {t, at:[x,y], w, h} en puntos de la imagen */
    /* Piezas del CAD llevadas a la foto: contorno fino y su referencia, para distinguirlas de lo que ya señaló la gente */
    paintGuia(g) {
      g.font = '600 12px "Barlow Semi Condensed", system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
      this.guia.forEach(p => { const q = p.box.map(z => this.toScreen(z)), xs = q.map(z => z[0]), ys = q.map(z => z[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x1 < 0 || y1 < 0 || x0 > this.w || y0 > this.h || Math.max(x1 - x0, y1 - y0) < 5) return; const on = p.ref === this.guiaOn; g.beginPath(); q.forEach((z, i) => i ? g.lineTo(...z) : g.moveTo(...z)); g.closePath(); g.lineWidth = on ? 5 : 3; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = on ? 3 : 1.2; g.strokeStyle = on ? C.net : '#7fe3ff'; g.stroke(); const w = g.measureText(p.ref).width; if (on || w + 4 < x1 - x0 || y1 - y0 > 26) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; g.fillStyle = on ? C.net : 'rgba(12,13,12,.78)'; g.fillRect(cx - w / 2 - 3, cy - 8, w + 6, 16); g.fillStyle = on ? '#0c0d0c' : '#cdf5ff'; g.fillText(p.ref, cx, cy + .5); } });
    }
    paintBoxes(g) {
      if (this.guia && this.guia.length && !this.edit) this.paintGuia(g);
      const puestos = []; /* letreros rojos ya escritos: si dos chocan, el segundo va abajo o se omite */
      const one = (m, on) => {
        if (m.toda && (this.lasso || this.edit)) return;
        if (m.tierra) { this.earth(g, this.toScreen(m.at), on ? 15 : 10); return; } if (m.red) { this.spot(g, this.toScreen(m.at), on ? m.t : '', on); return; }
        const [x, y] = this.toScreen(m.at), w = Math.max(8, m.w * this.k), hh = Math.max(8, m.h * this.k), l = x - w / 2, t = y - hh / 2, over = m === this.over, alto = m.ang ? (Math.abs(w * Math.sin(m.ang * Math.PI / 180)) + hh * Math.cos(m.ang * Math.PI / 180)) / 2 : hh / 2;
        this.ladeado(g, m, x, y, () => { g.lineWidth = on ? 6 : 3.5; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeRect(l, t, w, hh); if (m.mala) { g.fillStyle = 'rgba(226,35,26,.34)'; g.fillRect(l, t, w, hh); } else if (m.status === 'revision') g.setLineDash([6, 4]);
          g.lineWidth = on || over || m.mala ? 3.5 : 1.5; g.strokeStyle = on || over ? C.net : m.mala ? '#ff4a3d' : '#fff'; g.strokeRect(l, t, w, hh); g.setLineDash([]); if (m.mala && Math.min(w, hh) > 12) { g.lineWidth = 2; g.strokeStyle = '#ff4a3d'; g.beginPath(); g.moveTo(l, t); g.lineTo(l + w, t + hh); g.moveTo(l + w, t); g.lineTo(l, t + hh); g.stroke(); } }); if (on) this.paintPins(g, m);
        if (m.mala && Math.max(w, hh) < 26) { g.beginPath(); g.arc(x, y, 15, 0, 7); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#e2231a'; g.stroke(); }
        if (!on && !over && !m.mala && w < 46) return;
        g.font = `600 ${on ? 15 : 13}px "Barlow Semi Condensed", system-ui`; const rot = m.mala ? m.t + ' · ' + (m.defecto || 'Dañada') : m.t, tw = g.measureText(rot).width + 10, th = on ? 22 : 18, choca = q => puestos.some(p => l - 1 < p[0] + p[2] && l - 1 + tw > p[0] && q < p[1] + th && q + th > p[1]); let top = y - alto - th < 2 ? y + alto : y - alto - th;
        if (!on && !over && !m.mala && tw > w * 1.9) return; if (m.mala) { if (!on && choca(top)) { top = y + alto; if (choca(top)) return; } puestos.push([l - 1, top, tw]); }
        g.fillStyle = on ? C.net : m.mala ? '#c22a1f' : '#0c0d0c'; g.fillRect(l - 1, top, tw, th); g.fillStyle = on ? '#0c0d0c' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(rot, l + 4, top + th / 2 + .5);
      };
      const lit = i => i === this.box1 || !!(this.lit && this.lit.includes(this.boxes[i])); this.boxes.forEach((m, i) => { if (!lit(i)) one(m, false); }); this.boxes.forEach((m, i) => { if (lit(i)) one(m, true); });
      this.zonaEt = []; if (!this.edit) (this.zonas || []).forEach(z => { const [x, y] = this.toScreen(z.at), w = Math.max(24, z.w * this.k), hh = Math.max(24, z.h * this.k), l = x - w / 2, t = y - hh / 2, s = z.t || 'De cerca'; g.setLineDash([3, 4]); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeRect(l, t, w, hh); g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(l, t, w, hh); g.setLineDash([]);
        g.font = '600 15px "Barlow Semi Condensed", system-ui'; const tw = g.measureText('Foto: ' + s).width + 16, by = t + hh; g.fillStyle = '#fff'; g.fillRect(l, by, tw, 28); g.strokeStyle = '#0c0d0c'; g.lineWidth = 1.5; g.strokeRect(l, by, tw, 28); g.fillStyle = '#0c0d0c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Foto: ' + s, l + 8, by + 15); this.zonaEt.push([l, by - 8, tw, 44, z]); });
      if (this.ask) { const [x, y] = this.toScreen(this.ask.at), w = this.ask.w * this.k, hh = this.ask.h * this.k; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeRect(x - w / 2, y - hh / 2, w, hh); g.setLineDash([7, 5]); g.lineWidth = 2.5; g.strokeStyle = C.net; g.strokeRect(x - w / 2, y - hh / 2, w, hh); g.setLineDash([]); }
      if (this.rect) { const [x, y] = this.toScreen(this.rect.at), w = this.rect.w * this.k, hh = this.rect.h * this.k; g.fillStyle = 'rgba(255,210,46,.18)'; g.fillRect(x - w / 2, y - hh / 2, w, hh); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeRect(x - w / 2, y - hh / 2, w, hh); g.lineWidth = 2.5; g.strokeStyle = C.net; g.strokeRect(x - w / 2, y - hh / 2, w, hh); }
      const e = this.edit; if (!e) return; const [x, y] = this.toScreen(e.at), w = e.w * this.k, hh = e.h * this.k; if (e.tierra) { this.earth(g, [x, y], 15); return; } if (e.red) { this.spot(g, [x, y], e.red, true); return; }
      { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const d = Encapsulado.inclina(e, i * w / 2, j * hh / 2); return [x + d[0], y + d[1]]; }), c = () => { q.forEach((z, i) => i ? g.lineTo(...z) : g.moveTo(...z)); g.closePath(); }; g.beginPath(); g.rect(0, 0, this.w, this.h); c(); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill('evenodd'); g.beginPath(); c(); g.lineWidth = 3; g.strokeStyle = C.net; g.stroke(); } this.paintPins(g, e);
      this.ladeado(g, e, x, y, () => { if (!e.fijo && !e.recto && !e.patas && this.img) { const m = y + this.manija(e), b = y + Math.sign(m - y) * hh / 2; g.beginPath(); g.moveTo(x, b); g.lineTo(x, m); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = 2; g.strokeStyle = C.net; g.stroke(); g.beginPath(); g.arc(x, m, 12, 0, 7); g.fillStyle = C.net; g.fill(); g.strokeStyle = '#0c0d0c'; g.stroke(); g.beginPath(); g.arc(x, m, 5.5, -2.5, 1.9); g.stroke(); g.beginPath(); g.moveTo(x - 7.5, m - 5.5); g.lineTo(x - 4.2, m - 3); g.lineTo(x - 3, m - 7); g.stroke(); }
      if (!e.fijo) for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const cx = x + i * w / 2, cy = y + j * hh / 2; g.fillStyle = '#fff'; g.strokeStyle = '#0c0d0c'; g.lineWidth = 2; g.beginPath(); g.rect(cx - 7, cy - 7, 14, 14); g.fill(); g.stroke(); } });
    }
    hitBox(at) {
      let best = -1, area = Infinity; const pad = 10 / this.k;
      this.boxes.forEach((m, i) => { const d = Encapsulado.dentro(m, at); if (Math.abs(d[0]) <= m.w / 2 + pad && Math.abs(d[1]) <= m.h / 2 + pad && m.w * m.h < area) { area = m.w * m.h; best = i; } }); return best;
    }
    focusBox(i) {
      const m = this.boxes[i]; if (!m || !this.w) return; this.box1 = i;
      const f = Math.max(1.4, Math.min(16, (this.opt.aire || .26) * Math.min(this.w, this.h) / (Math.max(m.w, m.h) * this.k0))); this.k = this.k0; this.focus(m.at, f);
    }
    outlinePath(g) {
      /* Une los tramos sueltos del borde en contornos cerrados */
      if (this.pathFor === this.board) return this.path;
      const segs = this.board.outline.map(s => s.slice()), path = new Path2D(), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
      while (segs.length) {
        let run = segs.shift(), grew = true;
        while (grew) {
          grew = false;
          for (let i = 0; i < segs.length; i++) {
            const e = run[run.length - 1], s = segs[i];
            if (near(e, s[0]) || near(e, s[s.length - 1])) { run = run.concat(near(e, s[0]) ? s.slice(1) : s.slice().reverse().slice(1)); segs.splice(i, 1); grew = true; break; }
          }
        }
        run.forEach((p, i) => i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])); path.closePath();
      }
      if (!this.board.outline.length) { const b = this.board.bounds; path.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); }
      this.pathFor = this.board; this.path = path; return path;
    }
    pad(g, q) {
      if (q.r && q.s[0] === q.s[1]) { g.beginPath(); g.arc(q.p[0], q.p[1], q.s[0] / 2, 0, 7); g.fill(); return; }
      g.save(); g.translate(q.p[0], q.p[1]); g.rotate(-q.a * Math.PI / 180); g.fillRect(-q.s[0] / 2, -q.s[1] / 2, q.s[0], q.s[1]); g.restore();
    }
    paintBoard(g) {
      const b = this.board, top = this.side ? 'B.Cu' : 'F.Cu', px = 1 / this.k, dim = this.net > 0;
      const path = this.outlinePath(g);
      g.fillStyle = C.mask; g.fill(path, 'evenodd'); g.lineWidth = 1.5 * px; g.strokeStyle = C.edge; g.stroke(path);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const run = (test, color, alpha, extra = 0) => {
        const by = new Map();
        b.tracks.forEach(t => { if (test(t)) { if (!by.has(t[4])) by.set(t[4], []); by.get(t[4]).push(t); } });
        g.strokeStyle = color; g.globalAlpha = alpha;
        by.forEach((l, w) => { g.lineWidth = w + extra; g.beginPath(); l.forEach(t => { g.moveTo(t[0], t[1]); g.lineTo(t[2], t[3]); }); g.stroke(); });
        g.globalAlpha = 1;
      };
      run(t => t[5] !== top, this.side ? C.front : C.back, .35);
      run(t => t[5] === top, this.side ? C.back : C.front, dim ? .6 : 1);
      g.globalAlpha = dim ? .5 : .9; g.fillStyle = '#8aa39b';
      b.vias.forEach(v => { g.beginPath(); g.arc(v[0], v[1], v[2] / 2, 0, 7); g.fill(); });
      g.globalAlpha = 1;
      b.parts.forEach(p => {
        if ((p.back ? 1 : 0) !== this.side || !p.pads.length) return;
        g.beginPath(); p.box.forEach((c, i) => i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1])); g.closePath();
        g.fillStyle = C.body; g.globalAlpha = /^(U|IC|Q|A|D|C|R|F|L)\d/.test(p.ref) ? .92 : .45; g.fill(); g.globalAlpha = 1;
      });
      g.strokeStyle = C.silk; g.globalAlpha = .55; g.lineWidth = Math.max(.12, .6 * px); g.beginPath();
      b.parts.forEach(p => { if ((p.back ? 1 : 0) === this.side) p.silk.forEach(l => l.forEach((c, i) => i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1]))); });
      g.stroke(); g.globalAlpha = 1;
      const pads = (fn, color) => { g.fillStyle = color; b.parts.forEach(p => p.pads.forEach(q => { if ((q.l === 2 || q.l === this.side) && fn(q)) this.pad(g, q); })); };
      g.globalAlpha = dim ? .75 : 1; pads(() => true, C.pad); g.globalAlpha = 1;
      if (this.net) {
        run(t => t[6] === this.net && t[5] !== top, C.net, .45, px);
        run(t => t[6] === this.net && t[5] === top, C.net, 1, px);
        g.fillStyle = C.net; b.vias.forEach(v => { if (v[3] === this.net) { g.beginPath(); g.arc(v[0], v[1], v[2] / 2 + px, 0, 7); g.fill(); } });
        pads(q => q.net === this.net, C.net);
      }
      g.fillStyle = C.hole; b.parts.forEach(p => p.pads.forEach(q => { if (q.h) { g.beginPath(); g.arc(q.p[0], q.p[1], Math.min(...q.s) * .28, 0, 7); g.fill(); } }));
      if (this.part) {
        g.beginPath(); this.part.box.forEach((c, i) => i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1])); g.closePath();
        g.strokeStyle = C.pick; g.lineWidth = 2.5 * px; g.stroke();
      }
    }
    labels(g) {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      this.board.parts.forEach(p => {
        if ((p.back ? 1 : 0) !== this.side || !p.pads.length || /\*/.test(p.ref)) return;
        const s = p.box.map(c => this.toScreen(c)), xs = s.map(c => c[0]), ys = s.map(c => c[1]);
        const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), f = Math.min(15, Math.max(w, h) / (p.ref.length * .75), Math.min(w, h) * .8);
        if (f < 8) return;
        const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
        g.save(); g.translate(cx, cy); if (h > w * 1.4) g.rotate(-Math.PI / 2);
        g.font = `600 ${f}px "Barlow Semi Condensed", system-ui`; g.lineWidth = 3; g.strokeStyle = C.body; g.strokeText(p.ref, 0, 0); g.fillStyle = '#fff'; g.fillText(p.ref, 0, 0); g.restore();
      });
    }
  }
  window.BoardView = BoardView;
})();
