/* Escenario de la placa: envuelve BoardView con buscador, caras, zoom e inspector de componente y red. */
(function () {
  'use strict';
  const { h, clear, icon, iconBtn, btn, norm } = UI;
  const netCache = new WeakMap();

  /* Los archivos de placa se piden aparte y quedan en memoria */
  UI.boardData = b => { const f = Api.cached(b); return f && f.kind === 'kicad' ? f.data : null; };
  UI.netName = (data, n) => { const s = data && data.nets[n]; return !n || !s ? 'Sin red' : /^unconnected-/.test(s) ? 'Sin conexión' : s; };
  UI.padOf = (part, pin) => part && pin != null ? part.pads.find(q => q.n === String(pin)) || null : null;
  UI.partOf = (data, ref) => data && ref ? data.parts.find(p => p.ref === ref) || null : null;
  function netMap(data) {
    if (!netCache.has(data)) {
      const m = new Map();
      data.parts.forEach(part => part.pads.forEach(pad => { if (!pad.net) return; if (!m.has(pad.net)) m.set(pad.net, []); m.get(pad.net).push({ part, pad }); }));
      netCache.set(data, m);
    }
    return netCache.get(data);
  }

  /* Trabajo diferido hasta que el elemento se acerca a la pantalla (listas largas) */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const f = e.target._lazy; e.target._lazy = null; if (f) f(); } }), { rootMargin: '300px' }) : null;
  UI.lazy = (el, fn) => { if (io) { el._lazy = fn; io.observe(el); } else fn(); };
  /* Recuadro de la placa en listas: miniatura real si hay dibujo o foto; si es una ficha de datos, lo dice */
  /* Fotos completas de una ficha (las de un solo chip no son portada) */
  const docUrl = d => /^\/api\/docs\/[\w-]{1,40}$/.test(d.url || '') ? d.url : null;
  UI.cover = b => ((b && b.docs) || []).find(d => (d.public || b.unit) && !d.chip && !d.zona && /^image\//.test(d.type || '') && docUrl(d)) || null;
  /* «Maxim 15092G» y «MAX15092G» son el mismo chip */
  const same = (chip, t) => { const k = Ficha.key(t).replace(/^(CSD|TPS|ISL|SI|MAX|AT|CS|PS)(?=\d)/, ''), last = Ficha.key(String(chip).split(' ').pop()); return Ficha.key(chip).includes(k) || (last.length >= 5 && k.includes(last)); };
  /* Vistas de la placa: fotos públicas con sus chips ubicados y, al final, las tuyas del diario */
  UI.photosOf = function (b) {
    const map = Array.isArray(b.map) ? b.map : [], full = (b.docs || []).filter(d => (d.public || b.unit) && !d.chip && !d.zona && /^image\//.test(d.type || '') && docUrl(d)), chips = (b.docs || []).filter(d => d.chip && docUrl(d));
    const own = b.kind === 'foto' && !b.credit, put = (doc, marks) => UI.marksOn(b, doc, marks);
    /* Fotos de cerca de una zona, subidas por la gente: se abren desde su recuadro en la foto grande */
    const zonas = () => (b.docs || []).filter(d => d.zona && docUrl(d) && /^image\//.test(d.type || '')).map(d => { const marks = put(d.id, []); marks.forEach(m => { m.cerca = d.id; }); return { label: d.zona.t || 'De cerca', chip: d.zona.t || 'Foto de cerca', zona: d.zona, espera: !d.public && b.public, doc: d.id, url: docUrl(d), credit: d.credit, marks }; });
    /* Los zooms de tus proyectos, solo en su proyecto */
    const misZooms = () => ((Api.state && Api.state.units) || []).filter(u => u.boardId === b.id && u.zooms).flatMap(u => u.zooms.map((z, i) => { const marks = put('n:' + z.id, []); marks.forEach(m => { m.cerca = 'n:' + z.id; }); return { label: 'Zoom ' + (i + 1), chip: 'Zoom ' + (i + 1), unit: u.id, zona: z.zona, nat: z.zona.n, doc: 'n:' + z.id, url: '/api/notas/' + encodeURIComponent(z.id) + '/file', marks }; }));
    if (own) return [{ label: 'Foto', doc: '', marks: put('', []), load: async () => (await Api.file(b)).photo }, ...zonas(), ...misZooms()];
    full.sort((x, y) => (x.credit && x.credit.ref ? 1 : 0) - (y.credit && y.credit.ref ? 1 : 0)); const out = full.map((d, i) => { const m = map.find(x => x.doc === d.id) || {}; return { label: m.label || (d.credit && d.credit.label) || 'Foto ' + (i + 1), ref: !!(d.credit && d.credit.ref), doc: d.id, url: docUrl(d), credit: d.credit, marks: put(d.id, (m.marks || []).map(x => ({ t: x.t, maker: x.maker, what: x.what, at: x.at, w: x.w, h: x.h, nets: x.nets, pins: x.pins, terms: x.terms, tierra: x.tierra, sheet: x.sheet, doc: chips.find(c => same(c.chip, x.t)) }))) }; });
    ((Api.state && Api.state.units) || []).filter(u => u.mine && u.boardId === b.id && u.hasPhoto).forEach(u => out.push({ label: 'Mi foto', unit: u.id, doc: 'u:' + u.id, marks: put('u:' + u.id, []), load: async function () {
      const id = encodeURIComponent(u.id), [p, full1] = await Promise.all([Api.get('/api/units/' + id + '/photo'), Api.get('/api/units/' + id)]); if (!/^data:image\/(png|jpeg|webp);base64,/.test(p.photo || '')) throw new Error('foto');
      this.dots = (full1.readings || []).filter(r => Array.isArray(r.at) && (!r.doc || r.doc === 'u:' + u.id)).map(r => r.at); return p.photo; } }));
    /* Foto de cerca de una pieza: se abre en el mismo lienzo y ahí también se mide */
    chips.filter(d => /^image\//.test(d.type || '')).forEach(d => { const marks = put(d.id, []); marks.sort((x, y) => (Ficha.key(y.t) === Ficha.key(d.chip)) - (Ficha.key(x.t) === Ficha.key(d.chip))); if (!marks.some(m => !m.red && !m.tierra && same(d.chip, m.t))) marks.unshift({ t: d.chip, toda: true }); marks.forEach(m => { m.cerca = d.id; if (!m.red && !m.tierra) m.pic = docUrl(d) + '/mini'; }); out.push({ label: d.chip, chip: d.chip, doc: d.id, url: docUrl(d), credit: d.credit, marks }); });
    out.push(...zonas());
    out.push(...misZooms());
    return out;
  };
  /* En la foto de cerca de un chip, el recuadro que cubre el centro es casi siempre ese chip: se propone su nombre */
  UI.nombreDeFoto = (stage, r) => { const f = (stage.photos || [])[stage.pi], im = stage.view.img; if (!f || !f.chip || f.zona || !im || !r) return ''; const x = im.naturalWidth / 2, y = im.naturalHeight / 2; return Math.abs(r.at[0] - x) < r.w / 2 && Math.abs(r.at[1] - y) < r.h / 2 && r.w * r.h > im.naturalWidth * im.naturalHeight * .05 ? f.chip : ''; };
  /* Lo que la gente marcó sobre una foto. Si cae sobre un chip que ya estaba ubicado, le suma sus terminales. */
  /* Si la hoja dice 8 terminales y la marca trae una novena que nadie nombró, es del encapsulado que se propuso antes: no se muestra */
  UI.sinSobra = (t, l) => { const pn = (UI.partesDe || {})[UI.pnKey(t)], f = pn && pn.sheet && pn.forma; if (!f || !Array.isArray(l)) return l; const van = new Set(f.nums), n = new Set(l.map(p => String(p[0]))), con = new Set(pn.pins.map(p => p.pin)); return f.nums.every(k => n.has(k)) ? l.filter(p => van.has(String(p[0])) || con.has(String(p[0])) || p[3] || !/^\d+$/.test(p[0])) : l; };
  UI.marksOn = function (b, doc, marks) {
    const salud = UI.piezasDe(b);
    Api.all('contribs').filter(c => c.kind === 'componente' && c.boardId === b.id && c.status !== 'devuelto' && c.payload.doc === doc).sort((a, c) => a.created - c.created).forEach(c => {
      const p = c.payload, x = { t: p.t, what: p.what, maker: p.maker, at: p.at, w: p.w, h: p.h, rot: p.rot, ang: p.ang || 0, ref: p.ref, terms: UI.sinSobra(p.t, p.pins), pack: p.pack, cat: p.cat, cuerpo: p.cuerpo, vals: (c.vals || {}).pins || {}, comp: c.id, status: c.status, tierra: p.tierra, red: p.red, tipo: p.tipo, solo: p.solo, sheet: (c.vals || {}).sheet || null };
      const m = p.tierra || p.red ? null : marks.find(k => !k.tierra && !k.red && !k.comp && Math.abs(k.at[0] - p.at[0]) < k.w / 2 && Math.abs(k.at[1] - p.at[1]) < k.h / 2); if (m) Object.assign(m, x, { t: m.t, what: m.what || p.what, maker: m.maker || p.maker, sheet: m.sheet || x.sheet }); else marks.push(x);
    }); marks.forEach(m => { const e = !m.tierra && !m.red && !m.toda && salud[Diario.claveDe(m)]; m.mala = !!e && e.estado === 'mala'; m.defecto = m.mala && e.defecto ? Diario.DEFECTOS[e.defecto] : ''; }); return marks;
  };
  /* Recorte de la foto con la pieza encerrada, para saber de qué se habla sin abrir la placa */
  const fotosR = new Map();
  UI.recorte = function (b, p) {
    const c = h('canvas', { width: 192, height: 192 }), box = h('span', { class: 'recorte' }, c); if (!b || !p || !Array.isArray(p.at)) return null;
    UI.lazy(box, async () => { try {
      const f = UI.photosOf(b).find(x => x.doc === (p.doc || '')); if (!f) throw new Error('sin foto'); const k = b.id + '|' + f.doc;
      if (!fotosR.has(k)) { if (fotosR.size > 11) fotosR.delete(fotosR.keys().next().value); fotosR.set(k, (async () => { const im = new Image(); im.src = f.url || await f.load(); await im.decode(); return im; })()); }
      const im = await fotosR.get(k), lado = Math.min(Math.max(p.w, p.h, im.naturalWidth / 28) * 2.6, im.naturalWidth, im.naturalHeight), lim = (v, max) => Math.max(0, Math.min(max - lado, v)), x = lim(p.at[0] - lado / 2, im.naturalWidth), y = lim(p.at[1] - lado / 2, im.naturalHeight), z = 192 / lado, g = c.getContext('2d');
      g.drawImage(im, x, y, lado, lado, 0, 0, 192, 192); const w = Math.max(p.w * z, 22), a = Math.max(p.h * z, 22), cx = (p.at[0] - x) * z, cy = (p.at[1] - y) * z; g.translate(cx, cy); g.rotate((p.ang || 0) * Math.PI / 180); for (const [t, q] of [['#111', 8], ['#ffd02e', 4]]) { g.strokeStyle = t; g.lineWidth = q; g.strokeRect(-w / 2, -a / 2, w, a); }
    } catch (e) { box.closest('.conf')?.classList.add('sin'); box.remove(); } }); return box;
  };
  UI.boardPic = function (b, step) {
    const cov = !step && UI.cover(b); if (cov) return h('span', { class: 'lib-pic' }, h('img', { alt: '', src: cov.url + '/mini', loading: 'lazy' }));
    if (!b || b.kind === 'datos' || !b.hasFile) return h('span', { class: 'lib-pic data' }, !b ? 'Sin placa' : b.kind === 'datos' ? 'Sin foto' : 'Sin archivo');
    const img = h('img', { alt: '', hidden: true }), box = h('span', { class: 'lib-pic' }, img);
    UI.lazy(box, () => UI.thumb(b, step).then(u => { if (u) { img.src = u; img.hidden = false; } }));
    return box;
  };
  /* Miniatura: la placa completa o acercada a un paso que ya es visible. */
  const thumbs = new Map();
  UI.thumb = async function (b, step) {
    if (!b || b.hasFile === false || b.kind === 'datos') return null;
    let f; try { f = await Api.file(b); } catch (e) { return null; }
    if (f.kind === 'foto') return typeof f.photo === 'string' && /^data:image\/(png|jpeg|webp);/.test(f.photo) ? f.photo : null;
    const data = f.data; if (!data || !Array.isArray(data.parts)) return null;
    const key = Api.fileKey(b) + '|' + (step ? step.ref + '.' + step.pin : '');
    if (thumbs.has(key)) return thumbs.get(key);
    let url = null;
    const host = h('div', { style: 'position:fixed;left:-3000px;top:0;width:480px;height:300px' });
    document.body.append(host);
    try {
      const v = new BoardView(host); v.board = data; v.size(); v.fit();
      const part = step && UI.partOf(data, step.ref), pad = UI.padOf(part, step && step.pin);
      if (part) { v.part = part; v.net = pad ? pad.net : 0; v.k = v.k0 * 3.2; const p = pad ? pad.p : part.at; v.x = v.w / 2 - v.k * p[0]; v.y = v.h / 2 - v.k * p[1]; }
      v.paint();
      const out = document.createElement('canvas'); out.width = v.cv.width; out.height = v.cv.height;
      const g = out.getContext('2d'); g.drawImage(v.cv, 0, 0); // sin fondo: lo pone el tema
      url = out.toDataURL('image/webp', 0.86); v.destroy();
    } catch (e) { url = null; }
    host.remove(); thumbs.set(key, url); return url;
  };

  function crop(im, m) {
    const s = m.red || m.tierra ? Math.max(m.w * 6, (im.naturalWidth || im.width) * .07) : Math.max(m.w, m.h) * 1.12, cv = document.createElement('canvas'), n = cv.width = cv.height = Math.min(320, Math.round(s));
    try { Encapsulado.derecha(cv.getContext('2d'), im, m, s, s, n, n); return cv.toDataURL('image/webp', .85); } catch (e) { return null; }
  }
  UI.cropMark = crop;
  /* Foto de una pieza dentro de un mensaje: se llena sola cuando la placa termina de cargar */
  UI.piezaPic = (de, donde, grande) => { const e = h('span', { class: 'pz-pic' + (grande ? ' g' : ''), hidden: true }); e._pon = () => { const s = de(), u = s && s.photos ? s.foto(donde()) : null; if (!u || !e.hidden) return; e.append(h('img', { src: u, alt: '' })); e.hidden = false; }; e._pon(); return e; };
  class Stage {
    /* opt: onPick(hit) → true si ya lo atendió; actions(sel) → nodos extra en el inspector; hint */
    constructor(host, opt = {}) {
      this.host = host; this.opt = opt; this.data = null; this.sel = null; this.board = null;
      host.classList.add('stage');
      this.cvHost = h('div', { class: 'stage-canvas' });
      this.msg = h('div', { class: 'stage-msg', role: 'status' });
      this.top = h('div', { class: 'stage-top' });
      this.insp = h('div', { class: 'stage-insp', hidden: true });
      this.hint = h('p', { class: 'stage-hint', hidden: true });
      this.zoomBox = h('div', { class: 'stage-zoom' },
        iconBtn('plus', 'Acercar', () => this.view.zoom(1.5)), iconBtn('minus', 'Alejar', () => this.view.zoom(1 / 1.5)), iconBtn('fit', 'Ver la placa completa', () => this.view.fit()));
      /* Marco de plano: columnas 1-8 y renglones A-F para ubicar un punto al hablar de él */
      const zone = (cls, list) => h('div', { class: 'zonas ' + cls, 'aria-hidden': 'true' }, list.map(x => h('span', null, x)));
      this.box = h('div', { class: 'cajetin', hidden: true });
      host.append(zone('t', [1, 2, 3, 4, 5, 6, 7, 8]), zone('b', [1, 2, 3, 4, 5, 6, 7, 8]), zone('l', [...'ABCDEF']), zone('r', [...'ABCDEF']));
      host.append(this.cvHost, this.box, this.top, this.zoomBox, this.hint, this.insp, this.msg);
      this.photos = null; this.cred = h('p', { class: 'stage-cred', hidden: true }); host.append(this.cred);
      this.mapa = h('button', { type: 'button', class: 'stage-mapa', hidden: true, 'aria-label': 'Ver la placa completa', onclick: () => this.salir() }, h('canvas'), h('span', null, 'Placa completa')); host.append(this.mapa);
      this.view = new BoardView(this.cvHost, { aire: opt.aire, onDraw: () => { const antes = this.mapa.hidden; this.pintaMapa(); if (antes !== this.mapa.hidden && this.view && this.view.probes) requestAnimationFrame(() => { if (!this.view.dead) this.view.draw(); }); }, techo: (a, b) => this.techo(a, b), onPick: hit => this.onPick(hit), onLasso: r => { if (this.onLasso) this.onLasso(r); }, onEditEnd: () => { if (this.onEditEnd) this.onEditEnd(); }, onProbe: (k, how) => { if (this.onProbe) this.onProbe(k, how); } });
    }
    /* Ilumina las marcas donde está una medición, sin salir de la lista */
    async light(i, ms) { if (this.pi !== i) { if (!await this.showPhoto(i)) return; } else this.pickMark(-1); const now = this.photos[i].marks, l = ms.map(m => now.find(x => x === m || (x.t === m.t && x.at[0] === m.at[0]))).filter(Boolean); this.view.lit = l; this.view.size(); this.view.focusAll(l); }
    /* Desde qué altura, en la franja a–b, hay algo encima de la parte baja de la foto */
    techo(a, b) {
      const c = this.cvHost.getBoundingClientRect(); let y = c.height;
      for (const e of [this.zoomBox, this.mapa, this.cred, ...this.top.children, ...this.host.querySelectorAll('.lazo')]) { const r = e.getBoundingClientRect(); if (r.width && r.height && r.right - c.left > a && r.left - c.left < b && r.top - c.top > c.height / 2) y = Math.min(y, r.top - c.top); }
      return y;
    }
    destroy() { this.view.destroy(); }
    say(text, bad) { clear(this.msg); this.msg.hidden = !text; this.msg.classList.toggle('bad', !!bad); if (text) this.msg.append(bad ? icon('alert', 24) : h('span', { class: 'spin' }), h('span', null, text)); }

    /* Una ficha con fotos: pestañas de cara, chips tocables y crédito del autor a la vista */
    async loadPhotos(board, photos, i = 0) {
      this.board = board; this.data = null; this.sel = null; this.photos = photos; this.box.hidden = true; this.hint.hidden = true;
      if (!photos.length) return false; const ok = await this.showPhoto(Math.min(i, photos.length - 1));
      await this.recortes(); return ok;
    }
    /* Cada chip lleva su foto: la de cerca si existe; si no, un recorte de la placa */
    async recortes() {
      const photos = this.photos; if (!photos) return;
      for (const p of photos) if ((p.url || p.src) && (!p.chip || p.zona) && p.marks.length && !p.cut) { const im = await new Promise(d => { const x = new Image(); x.onload = () => d(x); x.onerror = () => d(null); x.src = p.url || p.src; }); if (this.view.dead || this.photos !== photos) return; if (im) { this.medidas(p, im); p.marks.forEach(m => { if (m.at) m.pic = crop(im, m); }); } p.cut = true; }
      this.ecos(); this.view.draw(); if (this.opt.onCrops) this.opt.onCrops();
    }
    /* Tamaño real de la foto y una copia chica para el mapa */
    medidas(p, im) { const W = im.naturalWidth, H = im.naturalHeight; if (!W || p.mini) return; p.nat = [W, H]; const s = 360 / Math.max(W, H), c = p.mini = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * s)); c.height = Math.max(1, Math.round(H * s)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); }
    /* Lo señalado en una foto de cerca también se ve en la foto grande, en su lugar. «eco» dice de qué foto viene. */
    ecos() {
      const F = this.photos; if (!F) return; F.forEach(p => { if (p.marks.some(m => m.eco)) p.marks = p.marks.filter(m => !m.eco); });
      const z = F.filter(p => p.zona && p.nat && (!p.unit || p.unit === UI.unidadOn)), hijo = p => z.some(q => q.doc === p.zona.doc); z.sort((a, c) => hijo(c) - hijo(a)).forEach(p => {
        const g = F.find(x => x.doc === p.zona.doc), q = p.zona; if (!g || g === p) return; const fx = q.w / p.nat[0], fy = q.h / p.nat[1];
        p.marks.forEach(m => { if (m.toda || !m.at || !m.comp) return; const e = Object.assign({}, m, { at: [q.at[0] - q.w / 2 + m.at[0] * fx, q.at[1] - q.h / 2 + m.at[1] * fy], w: m.w * fx, h: m.h * fy, eco: m.eco || p.doc, cerca: undefined }); if (!g.marks.some(k => !k.red && !k.tierra && !e.red && !e.tierra && k.at && UI.pnKey(k.t) === UI.pnKey(e.t) && Math.abs(k.at[0] - e.at[0]) < k.w / 2 && Math.abs(k.at[1] - e.at[1]) < k.h / 2)) g.marks.push(e); });
      });
      const p = F[this.pi]; if (p) this.view.boxes = p.marks;
    }
    /* De la foto grande a la de cerca: mismas coordenadas que usa la marca original */
    aCerca(m) { const p = m && m.eco && this.photos.find(x => x.doc === m.eco), o = p && p.marks.find(x => x.comp === m.comp && !x.eco); return o ? { p, m: o, i: this.photos.indexOf(p), at: q => [(q[0] - m.at[0]) / m.w * o.w + o.at[0], (q[1] - m.at[1]) / m.h * o.h + o.at[1]] } : null; }
    /* Dónde está una pieza, siempre primero en la foto grande. Devuelve [foto, marca]. */
    enGrande(i, m) { const F = this.photos, d = F[i].doc, w = UI.pnKey(m.t || ''); for (let j = 0; j < F.length; j++) if (!F[j].chip) { let k = F[j].marks.findIndex(x => x.doc && x.doc.id === d); if (k < 0 && w && !m.red && !m.tierra) k = F[j].marks.findIndex(x => !x.red && !x.tierra && UI.pnKey(x.t) === w); if (k >= 0) return [j, k]; } return null; }
    lugar(comp) { const F = this.photos || []; let cerca = null; for (let i = 0; i < F.length; i++) { const k = F[i].marks.findIndex(m => m.comp === comp); if (k < 0) continue; if (!F[i].chip) return [i, k]; cerca = cerca || [i, k]; } return cerca && (this.enGrande(cerca[0], F[cerca[0]].marks[cerca[1]]) || cerca); }
    porNombre(t) { const w = UI.pnKey(t || ''), F = this.photos || []; if (!w) return null; for (const ok of [m => UI.pnKey(m.t) === w, m => w.length > 4 && UI.pnKey(m.t).startsWith(w)]) for (let i = 0; i < F.length; i++) { const k = F[i].marks.findIndex(m => !m.red && !m.tierra && ok(m)); if (k >= 0) return [i, k]; } return null; }
    /* La pieza o el punto donde se tomó una lectura */
    deLectura(x) {
      const id = x.payload.pointId || '', k = /^m:([\w-]+)\./.exec(id), c = /^c:(.+)\.[^.|]+\|/.exec(id), e = /^(.+) pin (.+)$/.exec(x.payload.en || ''), n = /^[nr]:([^|]+)\|/.exec(id), F = this.photos; if (!F) return null;
      if (k) return this.lugar(k[1]); if (c || e) return this.porNombre((c || e)[1]); if (n) for (let i = 0; i < F.length; i++) { const j = F[i].marks.findIndex(m => m.red === n[1]); if (j >= 0) return [i, j]; } return null;
    }
    /* La foto de cerca de una pieza, si alguien la subió */
    deCerca(m) { const F = this.photos || [], id = m && (m.eco || (m.doc && m.doc.id)); let i = id ? F.findIndex(x => x.doc === id) : -1; if (i < 0 && m && !m.red && !m.tierra) i = F.findIndex(x => x.chip && !x.zona && UI.pnKey(x.chip) === UI.pnKey(m.t)); return i < 0 || i === this.pi ? null : [i, Math.max(0, F[i].marks.findIndex(x => m.comp ? x.comp === m.comp : !x.red && !x.tierra))]; }
    foto(at) { const m = at && this.photos[at[0]].marks[at[1]]; if (!m) return null; if (!m.pic && !m.doc && at[0] === this.pi && this.view.img) m.pic = crop(this.view.img, m); return m.doc ? m.doc.url + '/mini' : m.pic || null; }
    /* Mapa: al acercarte o abrir una foto de cerca, dice en qué parte de la placa estás y regresa a ella */
    base() { const F = this.photos || [], p = F[this.pi]; if (!p) return null; if (!p.chip) return { i: this.pi, r: null }; if (p.zona) { const i = F.findIndex(x => x.doc === p.zona.doc); return i < 0 ? null : { i, r: p.zona }; } const at = this.enGrande(this.pi, { t: p.chip }), i = at ? at[0] : F.findIndex(x => !x.chip); return i < 0 ? null : { i, r: at ? F[i].marks[at[1]] : null, k: at ? at[1] : -1 }; }
    salir() { const b = this.base(); if (!b) return; if (b.i === this.pi) { this.view.fit(); return; } this.showPhoto(b.i); }
    pintaMapa() {
      const v = this.view, B = this.photos && v && v.img && !v.lasso && !v.edit && !v.board ? this.base() : null, dentro = B && B.i === this.pi, p = B && this.photos[B.i]; if (p && !p.mini && dentro) this.medidas(p, v.img);
      if (!B || (dentro && !(v.k > v.k0 * 1.35))) { this.mapa.hidden = true; return; }
      if (!p.mini) { this.mapa.hidden = true; if (!p.pide && (p.url || p.src)) { p.pide = true; const x = new Image(); x.onload = () => { this.medidas(p, x); if (!v.dead) v.draw(); }; x.src = p.url || p.src; } return; }
      const c = this.mapa.firstChild, W = v.w < 520 ? 96 : 150, H = Math.min(W, Math.round(W * p.mini.height / p.mini.width)), ww = Math.round(H * p.mini.width / p.mini.height), d = v.d || 1, g = c.getContext('2d'); if (c.width !== ww * d || c.height !== H * d) { c.width = ww * d; c.height = H * d; c.style.width = ww + 'px'; c.style.height = H + 'px'; }
      g.setTransform(d, 0, 0, d, 0, 0); g.drawImage(p.mini, 0, 0, ww, H); const k = ww / p.nat[0]; let r = B.r && [B.r.at[0] - B.r.w / 2, B.r.at[1] - B.r.h / 2, B.r.at[0] + B.r.w / 2, B.r.at[1] + B.r.h / 2]; if (dentro) r = [...v.toWorld(0, 0), ...v.toWorld(v.w, v.h)];
      if (r) { let x0 = Math.max(1, r[0] * k), y0 = Math.max(1, r[1] * k), x1 = Math.min(ww - 1, r[2] * k), y1 = Math.min(H - 1, r[3] * k); if (x1 - x0 < 8) { x0 -= 4; x1 += 4; } if (y1 - y0 < 8) { y0 -= 4; y1 += 4; } g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.rect(0, 0, ww, H); g.rect(x0, y0, x1 - x0, y1 - y0); g.fill('evenodd'); g.lineWidth = 2; g.strokeStyle = '#ffd22e'; g.strokeRect(x0, y0, x1 - x0, y1 - y0); }
      this.mapa.hidden = false;
    }
    async showPhoto(i, mark = -1) {
      const p = this.photos[i], v = this.view, run = this.run = (this.run || 0) + 1; if (!p) return false;
      if (this.pi !== i || !v.img) {
        this.pi = i; this.closeInsp(); this.say('Abriendo la foto…'); v.boxes = []; v.marks = []; v.box1 = -1;
        try { if (!p.src) p.src = p.url || await p.load(); if (this.run !== run || v.dead) return false; await v.setPhoto(p.src); }
        catch (e) { if (this.run === run) this.say('No se pudo abrir la foto.', true); return false; }
        if (this.run !== run || v.dead) return false;
        const nueva = p.zona && !p.nat; this.medidas(p, v.img); if (nueva) this.ecos(); v.size(); v.fit(); this.llenar(p); v.boxes = p.marks; this.ponZonas(); v.marks = p.dots || []; this.say(''); this.zoomBox.hidden = false; this.paintTabs();
      }
      this.pickMark(mark, true); return true;
    }
    /* En la foto de cerca, la pieza ocupa casi todo el cuadro mientras nadie la señale mejor */
    ponZonas() { const p = (this.photos || [])[this.pi]; this.view.zonas = p ? this.photos.filter(x => x.zona && x.zona.doc === p.doc && (!x.unit || x.unit === UI.unidadOn)).map(x => Object.assign({ foto: x.doc }, x.zona, x.unit ? { t: x.label } : null)) : []; }
    llenar(p) { const im = this.view.img; if (im && p.marks.some(m => m.toda) && p.marks.some(m => !m.toda && !m.red && !m.tierra && m.w * m.h > im.naturalWidth * im.naturalHeight * .08 && Math.abs(m.at[0] - im.naturalWidth / 2) < m.w / 2 && Math.abs(m.at[1] - im.naturalHeight / 2) < m.h / 2)) p.marks = p.marks.filter(m => !m.toda); if (im) p.marks.forEach(m => { if (m.toda) { m.at = [im.naturalWidth / 2, im.naturalHeight / 2]; m.w = im.naturalWidth * .92; m.h = im.naturalHeight * .92; } }); }
    paintTabs() {
      clear(this.top); const web = u => /^https?:\/\//.test(u || '') ? u : null, c = this.photos[this.pi].credit;
      const full = this.photos.filter(x => !x.chip); if (this.photos[this.pi].chip) { if (full.length) this.top.append(h('button', { type: 'button', class: 'btn', onclick: () => { const id = this.photos[this.pi].doc, z = this.photos[this.pi].zona; if (z) { this.showPhoto(Math.max(0, this.photos.findIndex(x => x.doc === z.doc))); return; } for (let i = 0; i < full.length; i++) { const k = full[i].marks.findIndex(m => m.doc && m.doc.id === id); if (k >= 0) { this.showPhoto(i, k); return; } } this.showPhoto(0); } }, icon('left', 18), 'Ver la placa')); }
      else if (full.length > 1) this.top.append(h('div', { class: 'seg seg-dark', role: 'group', 'aria-label': 'Fotos de la placa' }, full.slice(0, 5).map((p, i) => h('button', { type: 'button', 'aria-pressed': String(i === this.pi), onclick: () => { if (i === this.pi) this.view.fit(); this.showPhoto(i); } }, p.label))));
      clear(this.cred); this.cred.hidden = !c; if (c) this.cred.append('Foto: ', web(c.page) ? h('a', { href: web(c.page), target: '_blank', rel: 'noopener noreferrer' }, String(c.author || 'autor en la fuente')) : String(c.author || 'sin autor'), c.license ? [' · ', web(c.licenseUrl) ? h('a', { href: web(c.licenseUrl), target: '_blank', rel: 'noopener noreferrer' }, String(c.license)) : String(c.license)] : null, c.mod ? ' · ' + c.mod : null);
      if (this.photos[this.pi].espera) this.top.append(h('span', { class: 'solo-ref' }, 'Falta que la aprueben. Mientras, solo la ves tú'));
      if (this.photos[this.pi].ref) this.top.append(h('span', { class: 'solo-ref' }, 'Tomada en ángulo: solo referencia'));
    }
    /* Vuelve a leer las marcas sin recargar la foto */
    refreshMarks(photos) { if (!this.photos) return; { const va = this.photos[this.pi], sigue = this.photos.filter(x => !(x.unit && x.zona) || photos.some(n => n.doc === x.doc)); if (sigue.length < this.photos.length) { this.photos.splice(0, this.photos.length, ...sigue); const k = sigue.indexOf(va); if (k >= 0) this.pi = k; else { this.pi = -1; this.showPhoto(Math.max(0, sigue.findIndex(x => x.doc === va.zona.doc))); this.pi = Math.max(0, sigue.findIndex(x => x.doc === va.zona.doc)); } } } photos.forEach(n => { const o = this.photos.find(x => x.doc === n.doc); if (o) { n.marks.forEach(m => { const w = o.marks.find(k => k.t === m.t && k.at && m.at && k.at[0] === m.at[0]); if (w) m.pic = w.pic; }); o.marks = n.marks; } else if (n.zona) this.photos.push(n); }); this.ecos(); this.ponZonas(); this.llenar(this.photos[this.pi]); if (this.view.img) this.photos[this.pi].marks.forEach(m => { if (!m.pic && !m.doc && m.at) m.pic = crop(this.view.img, m); }); this.view.boxes = this.photos[this.pi].marks; this.view.box1 = -1; this.view.draw(); }
    pickMark(i, focus) {
      const v = this.view, m = v.boxes[i]; v.lit = null; v.box1 = m ? i : -1; v.pinOn = null; if (m && !m.pic && v.img) m.pic = crop(v.img, m);
      if (!m) { this.closeInsp(); v.draw(); } else {
        if (focus) { v.size(); v.focusBox(i); } else v.draw();
        const box = clear(this.insp); box.hidden = false; box.classList.add('insp-chip');
        const big = m.doc ? m.doc.url : m.pic || crop(v.img, m), link = h('span', { class: 'insp-link' });
        Api.get('/api/components?q=' + encodeURIComponent(m.t)).then(x => { if (m.tierra || m.red) return; const c = (x.items || []).find(y => y.how === 'exacto' || y.how === 'empieza'); if (c && link.isConnected) link.append(h('a', { href: '#/componentes/' + c.id }, 'Ver sus ' + c.terminales + ' terminales')); }, () => {});
        box.append(big ? h('button', { type: 'button', class: 'insp-pic', 'aria-label': 'Ampliar ' + m.t, onclick: () => UI.dialog({ title: m.t, wide: true, body: h('img', { class: 'doc-img', src: big, alt: 'Chip ' + m.t }) }) }, h('img', { src: m.doc ? big + '/mini' : big, alt: '' })) : null,
          h('div', { class: 'insp-txt' }, h('strong', null, m.t), h('span', null, [m.what, m.maker].filter(Boolean).join(' · ')), link),
          iconBtn('x', 'Quitar la selección', () => this.pickMark(-1)));
      }
      if (this.opt.onMark) this.opt.onMark(m ? i : -1);
    }

    async load(board) {
      this.board = board; this.data = null; this.sel = null; this.closeInsp(); clear(this.top); this.view.marks = []; this.view.active = -1;
      if (!board) { this.say('Elige una placa para verla aquí.', true); this.zoomBox.hidden = true; return false; }
      this.say('Cargando la placa…');
      try {
        const f = await Api.file(board);
        if (this.board !== board || this.view.dead) return false;
        if (f.kind === 'foto') {
          if (!/^data:image\/(png|jpeg|webp);/.test(f.photo || '')) throw new Error('foto');
          this.view.side = 0; await this.view.setPhoto(f.photo);
        } else {
          const d = f.data;
          if (!d || !Array.isArray(d.parts) || !Array.isArray(d.bounds)) throw new Error('datos');
          this.data = d; this.view.side = 0; this.view.size(); this.view.setBoard(d);
        }
      } catch (e) { this.say(e && e.status === 0 ? e.message : 'No se pudo abrir el archivo de esta placa. Puede que no tenga uno o que esté dañado.', true); this.zoomBox.hidden = true; return false; }
      this.view.size(); this.view.fit();
      const cell = (k, v) => v ? h('div', null, h('span', null, k), h('i', null, v)) : null, rows = [cell('Fabricante', board.maker), cell('Revisión', board.rev), cell('Área', UI.areaOf(board)), cell('Licencia', board.license)].filter(Boolean);
      clear(this.box); this.box.append(h('div', { class: 'n' }, h('b', null, board.name || board.part), board.part && board.part !== board.name ? h('span', null, board.part) : null), rows.slice(0, rows.length - rows.length % 2)); this.box.hidden = !!this.opt.noFind;
      this.say(''); this.zoomBox.hidden = false; this.buildTop();
      this.hint.textContent = this.opt.hint || (this.data ? 'Toca un componente para ver a qué está conectado' : 'Arrastra para mover, pellizca o usa la rueda para acercar');
      this.hint.hidden = false;
      return true;
    }

    buildTop() {
      if (!this.data) return; this.insp.classList.remove('insp-chip');
      const list = h('ul', { class: 'find-list', role: 'listbox', id: 'find-list', hidden: true });
      const inp = h('input', { class: 'find-in', type: 'search', placeholder: 'Buscar componente: U15, D40…', 'aria-label': 'Buscar componente por referencia o valor', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'find-list', autocomplete: 'off', spellcheck: 'false' });
      let hits = [], cur = -1;
      const paint = () => {
        clear(list); list.hidden = !inp.value.trim(); inp.setAttribute('aria-expanded', String(!list.hidden));
        if (list.hidden) return;
        if (!hits.length) { list.append(h('li', { class: 'find-none' }, 'Ningún componente coincide')); return; }
        hits.forEach((p, i) => list.append(h('li', { role: 'option', 'aria-selected': String(i === cur), class: i === cur ? 'on' : '', onpointerdown: e => { e.preventDefault(); go(p); } }, h('b', null, p.ref), h('span', null, p.val || p.fp))));
      };
      const go = p => { inp.value = ''; hits = []; paint(); this.select(p, null, true); this.view.cv.focus({ preventScroll: true }); };
      inp.addEventListener('input', () => {
        const q = norm(inp.value.trim()); cur = 0;
        const a = [], b = [];
        if (q) this.data.parts.forEach(p => { if (!p.pads.length || /\*/.test(p.ref)) return; const r = norm(p.ref); if (r === q) a.unshift(p); else if (r.startsWith(q)) a.push(p); else if (norm(p.val + ' ' + p.mpn).includes(q)) b.push(p); });
        hits = a.concat(b).slice(0, 8); paint();
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) { cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; paint(); } }
        else if (e.key === 'Enter') { e.preventDefault(); if (hits[cur]) go(hits[cur]); }
        else if (e.key === 'Escape') { inp.value = ''; hits = []; paint(); }
      });
      inp.addEventListener('blur', () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); });
      inp.addEventListener('focus', () => { if (inp.value.trim()) paint(); });
      if (!this.opt.noFind) this.top.append(h('div', { class: 'find' }, icon('search', 18), inp, list));
      const two = this.data.parts.some(p => p.back) || (this.data.layers || []).length > 1;
      if (two) {
        const mk = (s, t) => h('button', { type: 'button', 'aria-pressed': String(this.view.side === s), onclick: () => this.setSide(s) }, t);
        this.sideBox = h('div', { class: 'seg seg-dark', role: 'group', 'aria-label': 'Cara de la placa' }, mk(0, 'Frente'), mk(1, 'Reverso'));
        this.top.append(this.sideBox);
      }
    }
    setSide(s) {
      this.view.setSide(s);
      if (this.sideBox) [...this.sideBox.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === s)));
    }

    onPick(hit) {
      this.hint.hidden = true;
      if (this.tap) { this.tap(hit.at); return; }
      if (this.opt.onPick && this.opt.onPick(hit) === true) return;
      if (this.photos) {
        const e = this.view.toScreen(hit.at), z = (this.view.zonaEt || []).find(r => e[0] >= r[0] && e[0] <= r[0] + r[2] && e[1] >= r[1] && e[1] <= r[1] + r[3]); if (z) { this.showPhoto(this.photos.findIndex(x => x.doc === z[4].foto)); return; }
        const pin = this.view.hitPin(hit.at); if (pin !== null && this.opt.onPin) { this.view.pinOn = pin; this.view.draw(); this.opt.onPin(pin); return; }
        const i = this.view.hitBox(hit.at); if (i < 0 && this.onGuia && this.onGuia(hit.at)) return; if (i >= 0 || !this.opt.actions || !this.opt.actions({ at: hit.at })) { this.pickMark(i, i >= 0); return; }
        this.pickMark(-1); this.sel = { at: hit.at }; this.renderInsp(); return;
      }
      if (!this.data) { if (this.opt.actions) { this.sel = { at: hit.at }; this.renderInsp(); } return; }
      if (hit.part) this.select(hit.part, hit.pad || null, false);
      else { this.sel = null; this.closeInsp(); if (this.opt.onClear) this.opt.onClear(); else this.view.pickPart(null, 0); }
    }
    /* La tierra más cercana y fácil de tocar: capacitor, conector o punto de prueba antes que la pata de un chip */
    nearGnd(at, me) {
      const d = this.data; let best = null, d0 = Infinity; d.parts.forEach(p => { if (/\*/.test(p.ref)) return; const many = p.pads.length > 8 && !/^(J|P|CN|X)/.test(p.ref); p.pads.forEach(q => { if ((q.l !== 2 && q.l !== this.view.side) || !Taller.esTierra(d.nets[q.net])) return; const x = Math.hypot(q.p[0] - at[0], q.p[1] - at[1]) + (many ? 25 : 0) + (p === me ? 1 : 0); if (x < d0) { d0 = x; best = { part: p, pad: q }; } }); }); return best;
    }
    /* Centra un punto con un acercamiento acorde al tamaño de la pieza */
    center(p, part) {
      const v = this.view; if (!v.k0) return;
      let f = 3;
      if (part) { const xs = part.box.map(c => c[0]), ys = part.box.map(c => c[1]), dim = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1; f = Math.max(3, Math.min(14, 90 / (dim * v.k0))); }
      v.k = v.k0; v.focus(p, f);
    }
    sideOf(part, pad) { return pad && pad.l !== 2 ? pad.l : part && part.back ? 1 : 0; }
    select(part, pad, focus) {
      this.hint.hidden = true;
      this.sel = { part, pad, net: pad ? pad.net : 0 };
      const s = this.sideOf(part, pad);
      if (focus && s !== this.view.side) this.setSide(s);
      this.view.active = -1; this.view.pickPart(part, this.sel.net);
      if (focus) this.center(pad ? pad.p : part.at, part);
      this.renderInsp();
    }
    /* Ilumina el objetivo de una medición sin abrir el inspector */
    showStep(step, index) {
      this.closeInsp(); this.sel = null; this.hint.hidden = true;
      const v = this.view, part = UI.partOf(this.data, step.ref), pad = UI.padOf(part, step.pin);
      if (part) {
        const s = this.sideOf(part, pad); if (s !== v.side) this.setSide(s);
        v.active = index; v.pickPart(part, pad ? pad.net : 0); this.center(pad ? pad.p : part.at, part);
        return { part, pad, net: pad ? pad.net : 0 };
      }
      const s = this.data ? (step.side ? 1 : 0) : 0; if (s !== v.side) this.setSide(s);
      v.active = index; v.pickPart(null, 0);
      if (Array.isArray(step.at)) this.center(step.at, null);
      return null;
    }
    overview() { this.closeInsp(); this.sel = null; this.view.active = -1; this.view.pickPart(null, 0); this.view.fit(); }
    closeInsp() { this.view.gnd = null; this.insp.hidden = true; clear(this.insp); }

    renderInsp() {
      const s = this.sel, box = clear(this.insp); if (!s) { box.hidden = true; return; }
      if (this.opt.onSel) { box.hidden = true; const at = s.pad ? s.pad.p : s.part.at, g = Taller.esTierra(this.data.nets[s.net]) ? null : this.nearGnd(at, s.part); this.view.gnd = g ? [g.pad.p] : null; this.view.draw(); this.opt.onSel(s); return; }
      box.hidden = false;
      const extra = this.opt.actions ? this.opt.actions(s) : null;
      const close = iconBtn('x', 'Cerrar el inspector', () => { this.closeInsp(); });
      if (!s.part) {
        box.append(h('div', { class: 'insp-head' }, h('div', null, h('strong', { class: 'insp-ref' }, 'Punto en la foto'), h('span', { class: 'insp-val' }, 'x ' + Math.round(s.at[0]) + ' · y ' + Math.round(s.at[1]))), close), extra && h('div', { class: 'insp-act' }, extra));
        return;
      }
      const d = this.data, p = s.part;
      box.append(h('div', { class: 'insp-head' }, h('div', null, h('strong', { class: 'insp-ref' }, p.ref), h('span', { class: 'insp-val' }, p.val || 'Sin valor')), close));
      const facts = [p.desc, p.mpn && 'Número de parte: ' + p.mpn, p.fp && 'Encapsulado: ' + p.fp].filter(Boolean);
      if (facts.length) box.append(h('p', { class: 'insp-facts' }, facts.join(' · ')));
      if (extra) box.append(h('div', { class: 'insp-act' }, extra));
      if (s.net) {
        const nom = Taller.nominal(d.nets[s.net]), peers = (netMap(d).get(s.net) || []).filter(x => x.part !== p), shown = peers.slice(0, 18);
        box.append(h('div', { class: 'insp-net' },
          h('p', { class: 'insp-label' }, h('i', { class: 'dot-net' }), 'Red iluminada ', h('b', null, UI.netName(d, s.net)), s.pad && h('span', null, ' · pin ' + s.pad.n + (s.pad.f ? ' (' + s.pad.f + ')' : ''))),
          nom === null ? null : h('p', { class: 'insp-nom' }, 'Debe dar ', h('b', null, UI.val(nom) + ' V'), h('span', null, ' · por el nombre de la red')),
          peers.length
            ? h('div', { class: 'chips' }, shown.map(x => h('button', { type: 'button', class: 'chip', title: x.part.val, onclick: () => this.select(x.part, x.pad, true) }, x.part.ref + '·' + x.pad.n)), peers.length > shown.length && h('span', { class: 'chip-more' }, 'y ' + (peers.length - shown.length) + ' más'))
            : h('p', { class: 'insp-none' }, 'Este pin no llega a ningún otro componente.')));
      }
      const g = Taller.esTierra(d.nets[s.net]) ? null : this.nearGnd(s.pad ? s.pad.p : p.at, p); this.view.gnd = g ? [g.pad.p] : null; this.view.draw();
      if (g) box.append(h('p', { class: 'tierra' }, icon('tierra', 18), h('span', null, 'Tierra más cercana: ', h('button', { type: 'button', class: 'linkb', onclick: () => this.center(g.pad.p, null) }, g.part.ref + ', terminal ' + g.pad.n), '. ' + Taller.puntas('V') + '.')));
      const seen = new Set(), pins = p.pads.filter(q => { const k = q.n + '|' + q.net; if (seen.has(k)) return false; seen.add(k); return true; });
      box.append(h('p', { class: 'insp-label' }, s.net ? 'Otros pines' : 'Elige un pin para iluminar su red'),
        h('div', { class: 'pins' }, pins.map(q => h('button', { type: 'button', class: 'pin', 'aria-pressed': String(!!s.pad && q.n === s.pad.n && q.net === s.net), onclick: () => this.select(p, q, false) }, h('b', null, q.n), h('span', null, UI.netName(d, q.net))))));
    }
  }
  UI.Stage = Stage;
})();
