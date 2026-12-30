/* Leer una hoja de datos: se abre el PDF aquí mismo, se sacan los pines y la persona los compara con la página antes de usarlos */
(function () {
  'use strict';
  const { h, clear, icon, btn, dialog } = UI, BASE = '/js/pdf-6.5.438/'; let lib = null;
  const motor = async () => { if (!lib) { lib = await import(BASE + 'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs'; } return lib; };
  UI.abrirPdf = async bytes => { const L = await motor(); return L.getDocument({ data: bytes, isEvalSupported: false, useWasm: false, enableXfa: false, verbosity: 0, standardFontDataUrl: BASE + 'fuentes/', cMapUrl: BASE + 'cmaps/', cMapPacked: true }).promise; };
  async function texto(pdf, avance) {
    const L = await motor(), out = [], n = Math.min(80, pdf.numPages);
    for (let i = 1; i <= n; i++) { const p = await pdf.getPage(i), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(); out.push({ n: i, w: v.width, h: v.height, items: t.items.filter(x => x.str && x.str.trim()).map(x => { const m = L.Util.transform(v.transform, x.transform); return { s: x.str, x: m[4], y: m[5], w: x.width, h: x.height || Math.hypot(m[2], m[3]), r: Math.abs(m[1]) > Math.abs(m[0]) ? 1 : 0 }; }) }); if (avance && i % 4 === 0) avance(i, n); }
    return out;
  }
  async function bytesDe(fuente) { if (fuente.file) { if (fuente.file.size > 40e6) throw new Error('Ese PDF pesa más de 40 MB.'); return new Uint8Array(await fuente.file.arrayBuffer()); } const r = await fetch('/api/hoja', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1' }, body: JSON.stringify({ url: fuente.url }) }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo abrir ese enlace.'); return new Uint8Array(await r.arrayBuffer()); }
  const abre = async fuente => { const b = await bytesDe(fuente); try { return await UI.abrirPdf(b); } catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'Ese PDF tiene contraseña.' : 'Ese archivo no se pudo leer como PDF.'); } };
  /* Regresa { pins:[{pin,name,desc}], pag } o null. fuente: { url } o { file }. n: terminales que se esperan */
  UI.leerHoja = async function (fuente, n, name) {
    const done = UI.busy(fuente.file ? 'Leyendo la hoja de datos…' : 'Bajando la hoja de datos…'); let pdf, op, pags;
    try {
      pdf = await abre(fuente);
      pags = await texto(pdf); op = HojaPines.leer(pags, { n });
    } finally { done(); }
    const escaneada = pags.reduce((a, p) => a + p.items.length, 0) < 20, pz = pags.map(HojaPines.piezas), parte = HojaPines.parte(pags), maker = HojaPines.fabricante(pags), leido = new Map(), datosDe = o => { const c = o || 'nada'; if (!leido.has(c)) leido.set(c, HojaDatos.lee(pags, pz, o || { pins: [] })); return leido.get(c); }, ajena = !!name && /\d/.test(name) && !escaneada && !HojaPines.nombra(pags, name); let k = 0, pag = op[0] ? op[0].pag : 1, vez = 0, tarea = null;
    const cv = h('canvas', { class: 'hoja-cv', role: 'img', 'aria-label': 'Página de la hoja de datos' }), pies = h('div', { class: 'hoja-pag' }), lado = h('div', { class: 'hoja-lista' });
    async function pinta() {
      const mio = ++vez; clear(pies).append(UI.iconBtn('left', 'Página anterior', () => ir(pag - 1)), h('span', null, 'Página ' + pag + ' de ' + pdf.numPages), UI.iconBtn('right', 'Página siguiente', () => ir(pag + 1)));
      try { const p = await pdf.getPage(pag); if (mio !== vez) return; if (tarea) { tarea.cancel(); await tarea.promise.catch(() => {}); if (mio !== vez) return; } const v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1400 / v1.width }); cv.width = v.width; cv.height = v.height; tarea = p.render({ canvas: cv, viewport: v }); await tarea.promise; if (mio !== vez) return; cv.setAttribute('aria-label', 'Página ' + pag + ' de la hoja de datos'); } catch (e) { if (e && e.name !== 'RenderingCancelledException') console.warn(e); }
    }
    const ir = p => { p = Math.max(1, Math.min(pdf.numPages, p)); if (p !== pag) { pag = p; pinta(); } };
    /* Hojas de una familia: dice en qué pines cambia cada versión para poder elegir */
    const cambia = o => { const x = op.find(q => q !== o && q.n === o.n && q.pins.every((p, i) => p.pin === o.pins[i].pin)); if (!x) return ''; const d = o.pins.filter((p, i) => p.name !== x.pins[i].name); return d.length && d.length < 4 ? d.map(p => p.pin + ' = ' + p.name).join(', ') : ''; };
    /* Lo demás que dice la hoja, junto a los pines: se revisa todo de una vez */
    function resumen(o) {
      const x = datosDe(o), T = x.trans, f = (t, v) => v ? h('div', null, h('dt', null, t), h('dd', { translate: 'no' }, v)) : null, d = x.datos, l = [f('Número de parte', parte), f('Fabricante', maker), x.que ? h('div', null, h('dt', null, 'Qué es'), h('dd', null, x.que)) : null, f('Encapsulado', x.pack)].filter(Boolean);
      T.forEach((t, i) => { const c = [...(x.canal || ' '.repeat(T.length))]; l.push(h('div', null, h('dt', null, 'Canal' + (T.length > 1 ? ' de ' + t.n.G : '')), h('dd', null, h('div', { class: 'canal', role: 'group', 'aria-label': 'Canal' }, ['N', 'P'].map(q => h('button', { type: 'button', 'aria-pressed': String(c[i] === q), onclick: () => { c[i] = q; const s = c.join(''); leido.set(o, Object.assign({}, x, HojaDatos.completa(pags, pz, o, T, Simbolo.limpia(s)), { canal: s })); lista(); } }, q))))));
        if (d) { const v = [d.vds && d.vds[i] + ' V', d.vgs && 'VGS ±' + d.vgs[i] + ' V', d.vth && 'VGS(th) ' + d.vth[i].join(' – ') + ' V'].filter(Boolean).join(' · '); l.push(f('Límites' + (T.length > 1 ? ' de ' + t.n.D : ''), v)); } });
      return l.length ? h('dl', { class: 'hoja-res' }, l) : null;
    }
    function lista() {
      clear(lado); const o = op[k]; if (ajena) lado.append(h('p', { class: 'hoja-ajena', role: 'alert' }, icon('alert', 18), Idioma.en ? h('span', null, 'This datasheet doesn’t mention ', h('b', null, name), '. Check that it’s the right one.') : h('span', { translate: 'no' }, 'Esta hoja no menciona ', h('b', null, name), '. Revisa que sea la correcta.'))); lado.append(resumen(o) || '');
      if (o) lado.append(h('p', { class: 'hint' }, op.length > 1 ? 'Compara con la página y elige la lista de tu pieza.' : 'Compara los pines con la página.'));
      if (!o) { lado.append(h('p', { class: 'marca-paso' }, escaneada ? 'Esta hoja es una imagen y no trae texto.' : 'No encontramos la lista de pines.'), h('p', { class: 'hint' }, 'Llenamos lo demás. Los pines búscalos en las páginas y escríbelos, o pégalos con «Pegar lista».')); return; }
      if (op.length > 1) lado.append(h('div', { class: 'hoja-op', role: 'group', 'aria-label': 'Listas encontradas' }, op.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(i === k), onclick: () => { k = i; lista(); ir(x.pag); } }, h('b', null, x.n + ' pines'), h('small', null, 'Pág. ' + x.pag + (cambia(x) ? ' · ' + cambia(x) : x.titulo && !/to scale/i.test(x.titulo) ? ' · ' + x.titulo : ''))))));
      if (op.some(cambia)) lado.append(h('p', { class: 'hint' }, 'La hoja cubre varias versiones con pines distintos. Elige la que dice tu pieza.'));
      lado.append(n && o.n !== n && o.n !== n + 1 ? h('p', { class: 'hint' }, 'El encapsulado que elegiste tiene ' + n + ' terminales. Revisa cuál lista es la tuya.') : null, UI.tablilla(o.pins.map(p => ({ pin: p.pin, name: p.name, que: p.desc }))));
    }
    lista(); pinta(); const r = await dialog({ title: 'Esto dice la hoja', wide: true, body: h('div', { class: 'hoja-ver' }, h('div', { class: 'hoja-izq' }, pies, h('div', { class: 'hoja-marco' }, cv)), lado), actions: [{ label: 'Cancelar' }, op.length || parte || maker ? { label: op.length ? 'Está bien, llenar todo' : 'Llenar lo que hay', kind: 'primary', before: () => { const x = datosDe(op[k]); return Object.assign({ pins: [], pag: 1, titulo: '' }, op[k], { maker, parte, canal: Simbolo.limpia(x.canal), datos: x.datos, que: x.que, pack: x.pack }); } } : null].filter(Boolean) });
    vez++; if (tarea) tarea.cancel(); (pdf.loadingTask || pdf).destroy(); return r && r.pins ? r : null;
  };
  /* ----- Ver la hoja aquí mismo ----- */
  /* Las últimas hojas abiertas se guardan mientras la página siga abierta: volver a una no la baja otra vez */
  const abiertas = new Map();
  const trae = (clave, fuente) => { let x = abiertas.get(clave); if (x) return x; x = (async () => { const pdf = await abre(fuente), pags = await texto(pdf), pz = pags.map(HojaPines.piezas); return { pdf, pags, pz }; })(); abiertas.set(clave, x); x.catch(() => abiertas.delete(clave)); if (abiertas.size > 3) { const k = abiertas.keys().next().value, v = abiertas.get(k); abiertas.delete(k); v.then(d => (d.pdf.loadingTask || d.pdf).destroy(), () => {}); } return x; };
  const SECCION = [['Límites', /^(\d[\d.]*\s+)?(absolute\s+)?maximum\s+ratings/i, /^(\d[\d.]*\s+)?absolute\s+maximum/i], ['Características', /^(\d[\d.]*\s+)?((static|dc|ac|main)\s+)?(electrical\s+(characteristics|specifications)|specifications)\b/i], ['Circuito típico', /^(\d[\d.]*\s+)?(typical\s+)?application\s+(circuit|diagram|schematic)|^(\d[\d.]*\s+)?typical\s+application/i], ['Gráficas', /^(\d[\d.]*\s+)?typical\s+(performance\s+)?(characteristics|curves)/i], ['Medidas', /^(\d[\d.]*\s+)?((package|mechanical)\s+(outline|dimensions|information|data|drawing)|recommended\s+(minimum\s+)?pads?|land\s+pattern)/i]];
  /* o: url, nombres: los de la pieza, n, listo(datos), toca(nombre). Regresa { el, marca(nombre), para() } */
  UI.visorHoja = function (o) {
    let d = null, pag = 1, z = 1, sel = '', vez = 0, tarea = null, vivo = true, pinP = 1; const el = h('div', { class: 'visor' }), igual = (a, b) => a.toUpperCase().replace(/\s+/g, '') === b.toUpperCase().replace(/\s+/g, ''), NOM = [...new Set(o.nombres.filter(Boolean))];
    const cv = h('canvas', { class: 'hoja-cv', role: 'img' }), capa = h('div', { class: 'visor-capa' }), papel = h('div', { class: 'visor-papel' }, cv, capa), marco = h('div', { class: 'visor-marco', tabindex: 0 }, papel), secs = h('div', { class: 'visor-secs', role: 'group', 'aria-label': 'Partes de la hoja' }), pie = h('div', { class: 'visor-pie' });
    const en = (p, n) => (d.pz[p - 1] || []).filter(i => i.s.length < 24 && i.s.split('/').some(k => igual(k, n))), P = () => d.pags[pag - 1];
    function tam() { papel.style.width = z * 100 + '%'; }
    function marcas() {
      clear(capa); const p = P(); if (!p) return; const pon = (i, c) => { const e = h('i', { class: c }), m = 3; e.style.left = (i.x0 - m) / p.w * 100 + '%'; e.style.top = (i.y0 - m) / p.h * 100 + '%'; e.style.width = (i.x1 - i.x0 + 2 * m) / p.w * 100 + '%'; e.style.height = (i.y1 - i.y0 + 2 * m) / p.h * 100 + '%'; return e; };
      if (sel) en(pag, sel).forEach(i => capa.append(pon(i, 'on')));
    }
    async function pinta() {
      const mio = ++vez; clear(pie).append(h('div', null, UI.iconBtn('left', 'Página anterior', () => ir(pag - 1)), h('span', null, 'Página ' + pag + ' de ' + d.pdf.numPages), UI.iconBtn('right', 'Página siguiente', () => ir(pag + 1))), o.enlace || '', h('div', null, UI.iconBtn('minus', 'Alejar', () => zoom(z / 1.4)), UI.iconBtn('plus', 'Acercar', () => zoom(z * 1.4)))); marcas();
      try { const p = await d.pdf.getPage(pag); if (mio !== vez) return; if (tarea) { tarea.cancel(); await tarea.promise.catch(() => {}); if (mio !== vez) return; } const v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3200, Math.max(1000, marco.clientWidth * z * (devicePixelRatio || 1))) / v1.width }); cv.width = v.width; cv.height = v.height; tarea = p.render({ canvas: cv, viewport: v }); await tarea.promise; cv.setAttribute('aria-label', 'Página ' + pag + ' de la hoja de datos'); } catch (e) { if (e && e.name !== 'RenderingCancelledException') console.warn(e); }
    }
    const alto = () => { const p = P(); papel.style.aspectRatio = p.w + ' / ' + p.h; };
    function ir(p, y) { p = Math.max(1, Math.min(d.pdf.numPages, p)); const otra = p !== pag; pag = p; alto(); tam(); if (otra) pinta(); if (otra || y !== undefined) marco.scrollTop = y ? Math.max(0, y / P().h * papel.clientHeight - 20) : 0; activa(null); }
    const activa = q => { const l = [...secs.children]; q = q || l.find(b => Number(b.dataset.p) === pag); l.forEach(b => b.setAttribute('aria-pressed', String(b === q))); };
    function zoom(n) { n = Math.max(1, Math.min(4, n)); if (n === z) return; const cx = (marco.scrollLeft + marco.clientWidth / 2) / papel.clientWidth, cy = (marco.scrollTop + marco.clientHeight / 2) / papel.clientHeight; z = n; tam(); marco.scrollLeft = cx * papel.clientWidth - marco.clientWidth / 2; marco.scrollTop = cy * papel.clientHeight - marco.clientHeight / 2; pinta(); }
    /* Acerca la zona donde la hoja nombra los pines: el encapsulado y el esquema suelen ir juntos */
    function encuadra(p) { ir(p); const l = NOM.flatMap(n => en(p, n)); if (l.length < 2 || !marco.clientWidth) return; const q = P(), x0 = Math.min(...l.map(i => i.x0)), x1 = Math.max(...l.map(i => i.x1)), y0 = Math.min(...l.map(i => i.y0)), y1 = Math.max(...l.map(i => i.y1)); z = Math.max(1, Math.min(2.6, q.w / (x1 - x0 + 50))); tam(); marco.scrollLeft = (x0 + x1) / 2 / q.w * papel.clientWidth - marco.clientWidth / 2; marco.scrollTop = (y1 - y0 + 60) / q.h * papel.clientHeight > marco.clientHeight ? (y0 - 30) / q.h * papel.clientHeight : (y0 + y1) / 2 / q.h * papel.clientHeight - marco.clientHeight / 2; pinta(); }
    function marca(n) {
      sel = n || ''; if (!d) return; if (!sel) { marcas(); return; } if (!en(pag, sel).length) { const p = en(pinP, sel).length ? pinP : d.pz.findIndex((x, i) => en(i + 1, sel).length) + 1; if (!p) { marcas(); return; } ir(p); } marcas();
      const c = [...capa.children].map(e => [e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2]), ve = ([x, y]) => x > marco.scrollLeft && x < marco.scrollLeft + marco.clientWidth && y > marco.scrollTop && y < marco.scrollTop + marco.clientHeight; if (c.length && !c.some(ve)) marco.scrollTo({ left: c[0][0] - marco.clientWidth / 2, top: c[0][1] - marco.clientHeight / 2 });
    }
    async function carga(clave, fuente) {
      clear(el).append(h('p', { class: 'visor-msj', role: 'status' }, 'Abriendo la hoja de datos…'));
      try { d = await trae(clave, fuente); } catch (e) { if (vivo) falla(e.message); return; } if (!vivo) return;
      const op = HojaPines.leer(d.pags, { n: o.n || 0 }), igualdad = x => x.pins.filter(p => NOM.some(n => igual(n, p.name))).length, buena = op.slice().sort((a, b) => igualdad(b) - igualdad(a))[0]; pinP = buena ? buena.pag : 1;
      const S = [['Pines', pinP, 0]]; SECCION.forEach(([t, ...re]) => { for (const r of re.reverse()) for (let i = 0; i < d.pz.length; i++) { const l = d.pz[i]; if (l.filter(q => /\.{5,}|(\. ){4,}/.test(q.s)).length > 3) continue; const q = l.find(k => k.s.length < 90 && r.test(k.s)); if (q) { S.push([t, i + 1, q.y0]); return; } } });
      clear(secs); if (S.length > 1) secs.append(...S.map(([t, p, y]) => h('button', { type: 'button', 'data-p': p, onclick: e => { const q = e.currentTarget; if (t === 'Pines') encuadra(p); else ir(p, y); activa(q); } }, t)));
      clear(el).append(secs, marco, pie); pag = 0; encuadra(pinP); if (sel) marca(sel); if (o.listo) o.listo(d);
    }
    function falla(t) { clear(el).append(h('div', { class: 'visor-msj' }, h('p', null, t), h('div', { class: 'row' }, /^https:/.test(o.url || '') ? h('a', { class: 'btn', href: o.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrirla en su sitio') : null, btn('Abrir el PDF desde mi equipo', { on: async () => { const f = await UI.pickFile('application/pdf,.pdf'); if (f) carga('f:' + o.url, { file: f }); } })))); }
    /* Con ratón se arrastra, como la foto */
    let ag = null; marco.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; ag = [e.clientX, e.clientY, marco.scrollLeft, marco.scrollTop]; marco.setPointerCapture(e.pointerId); }); marco.addEventListener('pointermove', e => { if (ag) { marco.scrollLeft = ag[2] - e.clientX + ag[0]; marco.scrollTop = ag[3] - e.clientY + ag[1]; } }); ['pointerup', 'pointercancel'].forEach(k => marco.addEventListener(k, () => { ag = null; }));
    return { el, marca, abre: () => carga(abiertas.has('f:' + o.url) ? 'f:' + o.url : o.url, { url: o.url }), para() { vivo = false; vez++; if (tarea) tarea.cancel(); } };
  };
  /* El encapsulado que nombra la hoja, si el catálogo tiene uno con esas terminales (o una más, la de abajo) */
  UI.formaDeHoja = async (t, n) => { let l = []; try { l = (await Api.get('/api/encapsulados?q=' + encodeURIComponent(t))).items || []; } catch (e) { return null; } const k = f => new Set(f.p.map(p => p[0])).size, de = m => l.filter(x => x.p.length && k(x) === m).sort((a, b) => b.c - a.c)[0]; return de(n) || de(n + 1) || null; };
  /* Tablilla de documentación: pin, nombre y para qué sirve. extra(p): botones de validar; onPin(k): verlo en la foto */
  UI.tablilla = (l, o = {}) => h('table', { class: 'tablilla' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Pin'), h('th', { scope: 'col' }, 'Nombre'), h('th', { scope: 'col' }, 'Para qué sirve'), o.extra ? h('th', { scope: 'col' }, h('span', { class: 'sr' }, 'Validar')) : null)),
    h('tbody', null, l.map(p => h('tr', { class: Taller.esTierra(p.name) ? 'gnd' : null, 'data-nivel': p.nivel || null }, h('th', { scope: 'row' }, o.onPin ? h('button', { type: 'button', class: 'pin-n', 'aria-label': 'Ver el pin ' + p.pin + ' en la foto', onclick: () => o.onPin(p.pin) }, p.pin) : p.pin), h('td', null, h('b', null, p.name || '—'), p.nota ? h('small', null, p.nota) : null), h('td', null, p.que || ''), o.extra ? h('td', null, o.extra(p)) : null))));
})();
