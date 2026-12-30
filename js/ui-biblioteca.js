/* Biblioteca: fichas públicas y placas privadas del taller. Alta por número de parte, lectura de archivos y exportación. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, norm, field, input, select, empty, toast, dialog, pickFile, readAs, AREAS, areaOf } = UI;
  const MB = 1048576, MAX_PCB = 24 * MB, MAX_PHOTO = 15 * MB, MAX_DOC = 15 * MB;
  const DOC_TYPES = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WebP' };
  const filter = UI.libFilter = { q: '', scope: '', area: '' };
  const str = (v, max) => typeof v === 'string' ? v.slice(0, max || 300) : '';

  /* El tipo se decide por el contenido del archivo, no por su nombre */
  function sniff(b) {
    const at = (i, ...v) => v.every((x, k) => b[i + k] === x);
    if (at(0, 0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
    if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
    if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
    if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
    return '';
  }
  async function typed(file) { return sniff(new Uint8Array(await readAs(file.slice(0, 16), 'readAsArrayBuffer'))); }
  const toDataURL = async (file, type) => { const u = await readAs(file, 'readAsDataURL'); return 'data:' + type + ';base64,' + u.slice(u.indexOf(',') + 1); };
  const loadImg = url => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('La imagen está dañada o no se puede abrir.')); im.src = url; });

  /* Lee y valida aquí antes de subir, para avisar del problema sin esperar al servidor. Devuelve {name, text} o {name, dataUrl}. */
  async function readBoardFile(file) {
    const name = str(file.name, 120) || 'archivo';
    if (/\.(kicad_pcb|brd)$/i.test(name)) {
      if (file.size > MAX_PCB) throw new Error('El archivo pesa ' + fmt.size(file.size) + '. El máximo para un archivo de diseño es ' + fmt.size(MAX_PCB) + '.');
      const text = await readAs(file, 'readAsText');
      let data;
      try { data = Cad.parse(text); }
      catch (e) { const m = String(e && e.message || ''); throw new Error(/archivo|placa|Paréntesis|kicad/i.test(m) ? m + '.' : 'El archivo no tiene la estructura de una placa de KiCad o Eagle. Guárdalo de nuevo desde tu programa e inténtalo otra vez.'); }
      if (!data.parts.length) throw new Error('La placa no tiene componentes con pines: no hay nada que inspeccionar.');
      return { name, text, kind: 'kicad' };
    }
    const type = await typed(file);
    if (!/^image\//.test(type)) throw new Error(/\.pdf$/i.test(name) ? 'Eso es un PDF. Crea primero la ficha con una foto o con el CAD y agrégalo ahí en «Esquemático».' : /\.(kicad_sch|kicad_pro|sch)$/i.test(name) ? 'Ese es el esquemático. Crea primero la ficha con una foto o con el CAD y agrégalo ahí en «Esquemático».' : /\.(pcbdoc|schdoc)$/i.test(name) ? 'Altium guarda en un formato cerrado. Importa el archivo en KiCad y sube el .kicad_pcb.' : 'Formato no admitido. Usa .kicad_pcb, .brd de Eagle, o una imagen JPG, PNG o WebP.');
    if (file.size > 40 * MB) throw new Error('La foto pesa ' + fmt.size(file.size) + '. Usa una de menos de 40 MB.');
    let url = await toDataURL(file, type);
    const im = await loadImg(url), big = Math.max(im.naturalWidth, im.naturalHeight);
    if (big < 400) throw new Error('La foto es muy pequeña (' + im.naturalWidth + ' × ' + im.naturalHeight + '). Usa una de al menos 400 puntos por lado.');
    if (big > 3200 || file.size > 3 * MB) {
      const k = Math.min(1, 3200 / big), cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
      url = cv.toDataURL('image/jpeg', 0.9);
    }
    if (url.length * 0.75 > MAX_PHOTO) throw new Error('La foto sigue pesando más de ' + fmt.size(MAX_PHOTO) + ' después de reducirla.');
    return { name, dataUrl: url, kind: 'foto' };
  }
  /* Dibujo de cómo debe verse la foto principal */
  const dibFoto = (bien, d, t) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 96 64'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return h('figure', { class: bien ? 'si' : 'no' }, s, h('figcaption', null, icon(bien ? 'check' : 'x', 18), t)); };
  UI.dibujosFoto = () => h('div', { class: 'foto-guia' }, dibFoto(true, 'M2 2h92v60H2zM16 12h64v40H16zM22 18h14v12H22zM44 18h20v18H44zM70 20h6v8h-6zM24 38h8v8h-8zM40 42h10v5H40zM58 42h16v5H58z', 'Tarjeta completa'), dibFoto(false, 'M2 2h92v60H2zM22 14h52v36H22zM10 20h12M10 28h12M10 36h12M10 44h12M74 20h12M74 28h12M74 36h12M74 44h12', 'Solo una parte'));
  /* Antes de subir: la primera foto es la tarjeta completa; las de cerca se ubican sobre ella. Devuelve 'toda', 'cerca' o null */
  UI.guiaFoto = async function (tiene) {
    if (!tiene) return await dialog({ title: 'Primero, la tarjeta completa', body: h('div', { class: 'form' }, UI.dibujosFoto(), h('p', null, 'Que se vea entera, de orilla a orilla. Es la foto principal: ahí queda todo lo que señales y midas.'), h('p', { class: 'hint' }, 'No importa si las piezas chicas no se leen. Después agregas fotos de cerca y las ubicas sobre esta.')), actions: [{ label: 'Cancelar' }, { label: 'Elegir la foto', kind: 'primary', value: 'toda' }] });
    let r = null; const op = (k, t, s) => h('button', { type: 'button', class: 'fila', onclick: e => { r = k; e.currentTarget.closest('dialog').close(); } }, h('b', null, t), h('small', null, s)); await dialog({ title: '¿Qué foto vas a agregar?', body: h('div', { class: 'filas' }, op('cerca', 'De cerca, una parte', 'La ubicas en la tarjeta completa. Sus piezas aparecen en las dos.'), op('toda', 'Otra de la tarjeta completa', 'Por ejemplo, el reverso.')) }); return r;
  };
  /* La foto girada, sin cortar nada: el lienzo crece lo necesario */
  function girada(im, grados, max) { const a = grados * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, w = W * c + H * s, hh = W * s + H * c, k = Math.min(1, max / Math.max(w, hh)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(hh * k); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.translate(cv.width / 2, cv.height / 2); g.rotate(a); g.scale(k, k); g.drawImage(im, -W / 2, -H / 2); return cv; }
  /* Paso 1: girar hasta que quede derecha. Paso 2, solo si se tomó de lado: llevar 4 puntos a las esquinas. Devuelve la foto, o null si se cancela. */
  UI.straighten = async function (url, o = {}) {
    const im = await loadImg(url), chica = girada(im, 0, 1000); let q = 0, a = 0;
    for (;;) {
      const cv = h('canvas', { role: 'img', 'aria-label': 'Tu foto' }), box = h('div', { class: 'gira-foto' }, cv, h('span', { class: 'gira-malla', 'aria-hidden': 'true' })), r = h('input', { type: 'range', min: -45, max: 45, step: .25, value: a, 'aria-label': 'Girar poco a poco' }), n = h('output');
      const dib = () => { const x = girada(chica, q * 90 + a, 1000); cv.width = x.width; cv.height = x.height; cv.getContext('2d').drawImage(x, 0, 0); n.textContent = a + '°'; r.value = a; }; r.addEventListener('input', () => { a = Number(r.value); if (Math.abs(a) < .5) a = 0; dib(); }); dib();
      const v = await dialog({ title: '¿Está derecha?', wide: true, body: h('div', { class: 'form' }, h('p', { class: 'hint' }, o.cerca ? 'Ponla en la misma posición que la tarjeta completa.' : 'Debe verse la tarjeta completa. Gírala hasta que sus orillas sigan las líneas.'), box, h('div', { class: 'inclina' }, icon('girar', 20), r, n), h('div', { class: 'row row-tight' }, btn('Girar a la izquierda', { small: true, on: () => { q = (q + 3) % 4; dib(); } }), btn('Girar a la derecha', { small: true, on: () => { q = (q + 1) % 4; dib(); } }), h('button', { type: 'button', class: 'linkb', onclick: () => { cierra('lado', box); } }, 'Se tomó de lado: ajustar esquinas'))), actions: [{ label: 'Cancelar' }, { label: 'Usar esta foto', kind: 'primary', value: 'ya' }] }).then(x => box.pide || x);
      if (!v) return null; const lista = q || a ? girada(im, q * 90 + a, 3200).toDataURL('image/jpeg', .9) : url; if (v === 'ya') return lista; const e = await esquinas(lista); if (e) return e;
    }
  };
  const cierra = (v, box) => { box.pide = v; box.closest('dialog').close(); };
  /* ¿Está de frente? Si no, se llevan 4 puntos a las esquinas de la placa y queda derecha. Devuelve la foto, o null para regresar. */
  async function esquinas(url) {
    const im = await loadImg(url), W = im.naturalWidth, H = im.naturalHeight, NS = 'http://www.w3.org/2000/svg', s = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    let q = [[.12, .12], [.88, .12], [.88, .88], [.12, .88]].map(([x, y]) => [x * W, y * H]), out = null, giro = 0;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}` }), line = s('polygon', {}), dots = q.map((_, i) => { const g = s('g', { tabindex: 0, role: 'slider', 'aria-label': ['Esquina superior izquierda', 'Esquina superior derecha', 'Esquina inferior derecha', 'Esquina inferior izquierda'][i], 'aria-valuetext': '' }); g.append(s('circle', { class: 'zona' }), s('circle', { class: 'aro' })); return g; }); svg.append(line, ...dots);
    const lupa = h('canvas', { class: 'recta-lupa', width: 220, height: 220, hidden: true }), pic = h('img', { src: url, alt: 'Tu foto' }), box = h('div', { class: 'recta' }, pic, svg, lupa), msg = h('p', { class: 'hint' }), host = h('div', { class: 'form' }, msg, box);
    const paint = () => { const k = W / (svg.clientWidth || 600); line.setAttribute('points', q.map(p => p.join(',')).join(' ')); line.classList.toggle('mal', !Enderezar.valido(q)); line.setAttribute('stroke-width', 2.5 * k); dots.forEach((g, i) => { g.setAttribute('transform', `translate(${q[i]})`); g.children[0].setAttribute('r', 26 * k); g.children[1].setAttribute('r', 10 * k); g.children[1].setAttribute('stroke-width', 3 * k); g.setAttribute('aria-valuetext', Math.round(q[i][0]) + ', ' + Math.round(q[i][1])); }); };
    const near = i => { const g = lupa.getContext('2d'), r = Math.max(W, H) * .035; g.fillStyle = '#fff'; g.fillRect(0, 0, 220, 220); g.drawImage(im, q[i][0] - r, q[i][1] - r, 2 * r, 2 * r, 0, 0, 220, 220); g.strokeStyle = '#d6281f'; g.lineWidth = 2; g.beginPath(); g.moveTo(110, 0); g.lineTo(110, 220); g.moveTo(0, 110); g.lineTo(220, 110); g.stroke(); lupa.hidden = false; lupa.classList.toggle('der', q[i][0] < W / 2); };
    const move = (i, x, y) => { q[i] = [Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y))]; paint(); near(i); };
    dots.forEach((g, i) => {
      g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); const b0 = svg.getBoundingClientRect(), k = W / b0.width, dx = q[i][0] - (e.clientX - b0.left) * k, dy = q[i][1] - (e.clientY - b0.top) * k; near(i);
        const mv = v => { const b = svg.getBoundingClientRect(); move(i, (v.clientX - b.left) * W / b.width + dx, (v.clientY - b.top) * H / b.height + dy); }, up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); lupa.hidden = true; }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up); });
      g.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const n = W / 400 * (e.shiftKey ? 8 : 1); move(i, q[i][0] + d[0] * n, q[i][1] + d[1] * n); });
      g.addEventListener('blur', () => { lupa.hidden = true; });
    });
    const adjust = () => { out = null; pic.src = url; svg.style.display = ''; box.classList.remove('lista'); msg.textContent = 'Lleva cada punto a una esquina de la placa. Si está redondeada, a donde se cruzarían las orillas.'; aft(); };
    const make = () => { const c = Enderezar.aplicar(im, q, { max: 3200 }); if (!c) { UI.toast('Las líneas se cruzan. Acomoda las esquinas.', 'bad'); return null; } if (!giro) return c; const r = document.createElement('canvas'), t = giro % 2; r.width = t ? c.height : c.width; r.height = t ? c.width : c.height; const g = r.getContext('2d'); g.translate(r.width / 2, r.height / 2); g.rotate(giro * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2); return r; };
    const show = () => { const c = make(); if (!c) return; out = c.toDataURL('image/jpeg', .9); pic.src = out; svg.style.display = 'none'; box.classList.add('lista'); msg.textContent = 'Así quedará. Las piezas altas se ven inclinadas; lo que importa son los puntos sobre la placa.'; aft(); };
    const tools = h('div', { class: 'row row-tight' }), aft = () => { clear(tools); if (out) tools.append(btn('Girar', { small: true, icon: 'girar', on: () => { giro = (giro + 1) % 4; show(); } })); const d = host.closest('dialog'), f = d ? d.querySelectorAll('.dlg-foot button') : []; if (f.length) { f[0].textContent = out ? 'Volver a ajustar' : 'Regresar'; f[1].textContent = out ? 'Usar esta foto' : 'Enderezar'; } }; host.append(tools);
    adjust(); requestAnimationFrame(() => requestAnimationFrame(paint)); const ro = new ResizeObserver(paint); ro.observe(box);
    const r = await dialog({ title: 'Lleva los puntos a las esquinas', wide: true, body: host, actions: [{ label: 'Regresar', before: () => out ? (adjust(), false) : null }, { label: 'Enderezar', kind: 'primary', before: () => { if (out) return out; show(); return false; } }] }); ro.disconnect(); return typeof r === 'string' ? r : null;
  }
  UI.files = { readBoardFile, typed, toDataURL, DOC_TYPES, MAX_DOC, str };
  UI.busy = text => { const b = h('div', { class: 'busy', role: 'status' }, h('span', { class: 'spin' }), text); document.body.append(b); return () => b.remove(); };

  /* Alta de una placa: primero el número de parte, para no duplicar una ficha que ya existe */
  async function newBoard(file, pre) {
    const sug = pre && pre.opciones && pre.opciones.length > 1 ? h('datalist', { id: 'pn-opciones' }, pre.opciones.map(o => h('option', { value: o }))) : null;
    const pn = input({ maxlength: 80, placeholder: 'El de la etiqueta o la serigrafía', value: pre ? pre.part : /^\S+$/.test(filter.q.trim()) ? filter.q.trim() : '', list: sug ? 'pn-opciones' : null });
    const ar = select(AREAS, pre && AREAS.includes(pre.area) ? pre.area : AREAS.includes(filter.area) ? filter.area : 'Otra'), conf = h('input', { type: 'checkbox' }), dupBox = h('div', { 'aria-live': 'polite' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    let go = null, made = null;
    const check = () => {
      const dup = Ficha.findDuplicate(Api.all('boards'), pn.value);
      clear(dupBox);
      if (dup) dupBox.append(h('div', { class: 'note warn' }, icon('info', 18), h('div', null, h('b', null, 'Ya existe una ficha pública con este número: ' + (dup.name || dup.part) + '. '), 'Lo mejor es aportar ahí: tus lecturas, fotos y casos se suman a la misma página. Puedes guardar una copia privada para tu taller, pero no se podrá publicar como otra ficha. ',
        h('button', { type: 'button', class: 'btn btn-s btn-primary', onclick: () => { go = dup.id; pn.closest('dialog').close(); } }, 'Aportar a esta ficha'))));
      else if (Ficha.key(pn.value).length >= 3) dupBox.append(h('p', { class: 'note ok' }, icon('check', 18), 'No hay otra ficha pública con este número. Empieza privada; después puedes enviarla a revisión para publicarla.'));
    };
    pn.addEventListener('input', check);
    const p = dialog({ title: pre ? pre.name : 'Nueva placa', body: h('div', { class: 'form' }, sug,
      field('Número de parte', pn, 'Todos trabajan sobre la misma ficha de cada número de parte.'), dupBox, field('Área', ar),
      h('label', { class: 'check' }, conf, h('span', null, h('b', null, 'Es confidencial. '), 'Para placas de clientes que no se pueden compartir: nunca se publica ni se aporta desde ella. Esta versión de prueba guarda los archivos sin cifrar en el servidor: no la uses todavía con placas confidenciales reales.')),
      file ? h('p', null, 'Archivo: ', h('b', null, str(file.name, 80))) : h('p', { class: 'hint' }, 'Sirve la placa de KiCad (.kicad_pcb) o Eagle y Fusion (.brd), una foto de la tarjeta completa, o un esquemático como imagen (PNG o JPG). Las fotos de cerca se agregan después, sobre la completa.'), err),
      actions: [{ label: 'Cancelar' }, { label: file ? 'Guardar placa' : 'Elegir archivo', kind: 'primary', before: async () => {
        if (Ficha.key(pn.value).length < 3) { err.textContent = 'Escribe el número de parte (al menos 3 letras o números).'; err.hidden = false; return false; }
        const f = file || await pickFile('.kicad_pcb,.brd,image/png,image/jpeg,image/webp'); if (!f) return false;
        const done = UI.busy('Leyendo y subiendo ' + (str(f.name, 60) || 'el archivo') + '…');
        try {
          const r = await readBoardFile(f); if (r.dataUrl) { r.dataUrl = await UI.straighten(r.dataUrl); if (!r.dataUrl) return false; } const body = { part: pn.value.trim(), name: pre ? pre.name : r.name.replace(/\.[^.]+$/, ''), area: ar.value, origin: 'desconocido', confidential: conf.checked, points: [], file: r.text ? { name: r.name, text: r.text } : { name: r.name, dataUrl: r.dataUrl } };
          made = await Api.act('POST', '/api/boards', body); done(); return true;
        } catch (e) { done(); err.textContent = e.message || 'No se pudo guardar la placa.'; err.hidden = false; return false; }
      } }] });
    check();
    await p;
    if (go) { UI.go('#/ficha/' + go); return; }
    if (made) { toast('Placa guardada. Es privada de tu taller.'); UI.refreshChrome(); UI.go('#/ficha/' + made.id); }
  }
  UI.pickBoard = pre => newBoard(null, pre && pre.name ? pre : null);

  async function exportData() {
    const secret = new Set(Api.all('boards').filter(b => b.mine && b.confidential).map(b => b.id));
    let keep = true;
    if (secret.size) {
      const inc = h('input', { type: 'checkbox' });
      const ok = await dialog({ title: 'Hay placas confidenciales', body: h('div', { class: 'form' },
        h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, 'La exportación es un archivo sin cifrar: quien lo abra puede leer todo su contenido. Tu taller tiene ' + (secret.size === 1 ? '1 placa confidencial' : secret.size + ' placas confidenciales') + '.')),
        h('label', { class: 'check' }, inc, h('span', null, 'Incluir las placas confidenciales con sus puntos, lecturas y casos')),
        h('p', { class: 'hint' }, 'Si no la marcas, se quedan fuera del archivo y solo se exporta lo demás.')),
        actions: [{ label: 'Cancelar' }, { label: 'Exportar', kind: 'primary', value: true }] });
      if (!ok) return; keep = inc.checked;
    }
    const done = UI.busy('Preparando la exportación…');
    try {
      const o = await Api.get('/api/export');
      if (!keep) ['boards', 'cases', 'contribs', 'units'].forEach(t => { if (Array.isArray(o[t])) o[t] = o[t].filter(r => !secret.has(r.id) && !secret.has(r.boardId)); });
      UI.download('plexo-electronics-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(o)); done(); toast('Exportación descargada');
    } catch (e) { done(); toast(e.message, 'bad'); }
  }

  UI.exportar = exportData;

  const KIND = { foto: 'Foto', kicad: 'Placa interactiva', datos: 'Tabla de valores' };
  let shown = 30;
  UI.scopeBadge = b => b.confidential ? badge('Confidencial', 'ink') : b.public ? badge('Ficha pública', 'ok') : b.inReview ? badge('En revisión', 'warn') : badge('Privada', 'warn');
  /* La marca como la dice quien repara: iPhone, iPad y MacBook van aparte, no todas bajo Apple */
  const FAMILIAS = [[/^iPhone\b/i, 'iPhone'], [/^iPad\b/i, 'iPad'], [/^MacBook\b/i, 'MacBook'], [/^iMac\b/i, 'iMac'], [/^Xbox\b/i, 'Xbox'], [/^(PlayStation|PS\d|PSP)\b/i, 'PlayStation']];
  UI.marca = b => { const f = FAMILIAS.find(([re]) => re.test(String(b.name || ''))); return f ? f[1] : String(b.maker || '').trim() || 'Sin marca'; };
  UI.views.biblioteca = function (root, p = {}) {
    root.className = 'page';
    const boards = Api.all('boards').sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (b.unread || 0) - (a.unread || 0) || (b.map ? 1 : 0) - (a.map ? 1 : 0) || (UI.cover(b) || b.kind === 'kicad' ? 1 : 0) - (UI.cover(a) || a.kind === 'kicad' ? 1 : 0) || (b.score || 0) - (a.score || 0) || b.created - a.created), me = Api.me || {}, marca = p.marca || '', porNombre = (a, b) => String(a.name || a.part).localeCompare(String(b.name || b.part), 'es', { numeric: true });
    root.append(h('header', { class: 'page-head' },
      h('div', null, marca ? h('a', { class: 'back', href: '#/biblioteca' }, icon('left', 18), 'Todas las marcas') : null, h('h1', null, marca || 'Biblioteca')),
      h('div', { class: 'row' }, btn('Agregar', { kind: 'primary', icon: 'plus', on: () => UI.addDialog() }), me.orgRole === 'dueño' ? !marca && btn('Exportar', { kind: 'quiet', icon: 'download', on: exportData }) : null)));
    const q = h('input', { class: 'search-in', type: 'search', value: filter.q, placeholder: marca ? 'Buscar en ' + marca : 'Modelo, número de placa o fabricante', 'aria-label': 'Buscar en la biblioteca', autocomplete: 'off' });
    const fa = select([['', 'Todas las áreas']].concat(AREAS.map(a => [a, a])), filter.area, { 'aria-label': 'Filtrar por área' });
    const fk = select([['', 'Públicas y de mi taller'], ['publica', 'Fichas públicas'], ['privada', 'Privadas de mi taller'], ['confidencial', 'Confidenciales']], filter.scope, { 'aria-label': 'Filtrar por visibilidad' });
    const scopeOf = b => b.confidential ? 'confidencial' : b.public ? 'publica' : 'privada';
    const out = h('div', { 'aria-live': 'polite' }); if (marca) { filter.area = ''; filter.scope = ''; }
    const reset = () => { filter.q = ''; filter.scope = ''; filter.area = ''; q.value = ''; fk.value = ''; fa.value = ''; draw(); };
    /* Portada: lo último que abriste y después las marcas, cada una bajo su tipo de equipo */
    function indice() {
      let r = []; try { r = JSON.parse(localStorage.getItem('placalab-recientes') || '[]'); } catch (e) { r = []; } const vistas = (Array.isArray(r) ? r : []).map(k => Api.one('boards', String(k).slice(2))).filter(Boolean).slice(0, 4), g = AREAS.map(a => [a, Map.groupBy(boards.filter(b => areaOf(b) === a), UI.marca)]).filter(x => x[1].size);
      if (vistas.length) out.append(h('h2', { class: 'sec' }, 'Lo último que viste'), h('ul', { class: 'marcas' }, vistas.map(b => h('li', null, h('a', { href: '#/ficha/' + encodeURIComponent(b.id) }, UI.boardPic(b), h('b', null, b.name || b.part))))));
      g.forEach(([a, m]) => out.append(h('h2', { class: 'sec' }, a), h('ul', { class: 'marcas' }, [...m].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0], 'es')).map(([n, l]) => h('li', null, h('a', { href: '#/biblioteca/' + encodeURIComponent(n) }, UI.boardPic(l.find(b => UI.cover(b)) || l[0]), h('b', null, n), h('span', null, l.length)))))));
    }
    const draw = () => {
      const words = norm(filter.q).split(/\s+/).filter(Boolean), key = Ficha.key(filter.q);
      const list = boards.filter(b => (!marca || UI.marca(b) === marca) && (!filter.scope || scopeOf(b) === filter.scope) && (!filter.area || areaOf(b) === filter.area) && ((key.length >= 3 && Ficha.key(b.part + ' ' + (b.alias || '')).includes(key)) || words.every(w => norm([b.name, b.part, b.alias, b.maker, b.vehicle, b.rev, areaOf(b), (b.tags || []).join(' ')].join(' ')).includes(w))));
      clear(out); if (!marca && !filter.q.trim() && !filter.scope && !filter.area && boards.length) { indice(); return; } if (marca) list.sort(porNombre);
      if (!list.length) {
        const only = filter.area && !filter.q && !filter.scope;
        out.append(!boards.length ? empty('board', 'Aún no hay placas', 'Sube un archivo .kicad_pcb o una foto nítida de la placa (JPG, PNG o WebP).', btn('Nueva placa', { kind: 'primary', icon: 'plus', on: UI.pickBoard }))
          : only ? empty('board', 'Aún no hay placas del área ' + filter.area, 'Sube la primera: un archivo .kicad_pcb o una foto de la placa. Quedará clasificada en esta área.', btn('Nueva placa', { kind: 'primary', icon: 'plus', on: UI.pickBoard }), btn('Ver todas', { on: reset }))
            : empty('search', 'Ninguna placa coincide', filter.q ? 'No hay ficha para «' + filter.q + '». Si tienes esa placa, créala: empieza privada y puedes enviarla a revisión para que sea la ficha pública de ese número.' : 'Quita los filtros para ver todas las placas.', filter.q && btn('Crear esta placa', { kind: 'primary', icon: 'plus', on: UI.pickBoard }), btn('Quitar filtros', { on: reset })));
        if (filter.q) { const mas = h('div', { class: 'idx-list con-lista' }); out.append(mas); UI.conocidas(mas)(filter.q); }
        return;
      }
      /* Dentro de una marca: nombre, número y qué trae. Lo demás está en la ficha. */
      if (marca) {
        const trae = b => b.unread ? b.unread + (b.unread === 1 ? ' mensaje nuevo' : ' mensajes nuevos') : b.kind === 'datos' ? 'Valores' : b.kind === 'kicad' ? 'Interactiva' : (b.points || []).length ? b.points.length + (b.points.length === 1 ? ' punto' : ' puntos') : 'Foto';
        const fila = b => h('li', null, h('a', { href: '#/ficha/' + encodeURIComponent(b.id) }, UI.boardPic(b), h('b', null, b.name || b.part || 'Sin número', b.part && !String(b.name || '').includes(b.part) ? h('small', null, b.part) : null, b.public ? null : UI.scopeBadge(b)), h('span', null, trae(b))));
        const g = AREAS.map(a => [a, list.filter(b => areaOf(b) === a)]).filter(x => x[1].length);
        out.append(h('p', { class: 'result-n' }, list.length === 1 ? '1 placa' : list.length + ' placas'));
        g.forEach(([a, l]) => out.append(g.length > 1 ? h('h2', { class: 'sec' }, a) : null, h('ul', { class: 'marcas' }, l.map(fila))));
        return;
      }
      const nCases = id => Api.all('cases').filter(c => c.boardId === id).length;
      out.append(h('p', { class: 'result-n' }, list.length === 1 ? '1 placa' : list.length + ' placas'),
        h('div', { class: 'lib-head', 'aria-hidden': 'true' }, h('span'), h('span', null, 'Placa'), h('span', null, 'Fabricante y equipo'), h('span', null, 'Estado'), h('span', null, 'Mediciones'), h('span', null, 'Conversación')),
        h('ul', { class: 'lib' }, list.slice(0, shown).map(b => {
          const r = b.rights || Model.rights(b), nc = nCases(b.id), np = (b.points || []).length;
          return h('li', null, h('a', { class: 'lib-row', href: '#/ficha/' + encodeURIComponent(b.id) },
            UI.boardPic(b),
            h('span', { class: 'lib-name' }, h('b', null, b.name || b.part || 'Sin número'), h('small', null, [b.name && b.name !== b.part ? b.part : null, b.rev && 'rev. ' + b.rev, areaOf(b), KIND[b.kind] || 'Sin archivo'].filter(Boolean).join(' · ')),
              b.sample ? h('span', { class: 'tags' }, h('i', null, 'ejemplo')) : null),
            h('span', { class: 'lib-who' }, [b.maker, b.vehicle].filter(Boolean).join(' · ') || h('em', null, 'Sin datos')),
            h('span', { class: 'lib-rights' }, UI.scopeBadge(b), h('small', null, b.confidential ? 'Solo uso interno' : b.public ? (b.mine ? 'La publicó tu taller' : b.credit ? 'Referencia de ' + b.credit : 'De la comunidad') : r.ok ? 'De tu taller' : r.why)),
            h('span', { class: 'lib-ver' }, h('b', null, b.kind === 'datos' ? 'Tabla de valores' : np ? np + (np === 1 ? ' punto' : ' puntos') : 'Sin puntos'), h('small', null, nc ? nc + (nc === 1 ? ' caso' : ' casos') : 'Sin casos')),
            h('span', { class: 'lib-cases' }, b.unread ? badge(b.unread + (b.unread === 1 ? ' mensaje nuevo' : ' mensajes nuevos'), 'accent') : b.talk ? h('small', null, b.talk + (b.talk === 1 ? ' mensaje' : ' mensajes')) : h('em', null, 'Sin mensajes'))));
        })),
        list.length > shown ? h('div', { class: 'more' }, UI.btn('Mostrar 30 más (quedan ' + (list.length - shown) + ')', { on: () => { shown += 30; draw(); } })) : null);
    };
    q.addEventListener('input', () => { filter.q = q.value; shown = 30; draw(); });
    fa.addEventListener('change', () => { filter.area = fa.value; shown = 30; draw(); }); fk.addEventListener('change', () => { filter.scope = fk.value; shown = 30; draw(); });
    root.append(h('div', { class: 'searchbar' }, h('div', { class: 'search' }, icon('search'), q), marca ? null : h('div', { class: 'filters' }, fa, boards.some(b => b.mine) ? fk : null)), out);
    draw();
    const drop = h('div', { class: 'drop', hidden: true }, icon('upload', 28), 'Suelta el archivo para crear la placa');
    root.append(drop);
    let depth = 0;
    root.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drop.hidden = false; } });
    root.addEventListener('dragenter', () => { depth++; });
    root.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; drop.hidden = true; } });
    root.addEventListener('drop', e => { e.preventDefault(); depth = 0; drop.hidden = true; const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) newBoard(f); });
    return { title: marca || 'Biblioteca', nav: 'biblioteca' };
  };
})();
