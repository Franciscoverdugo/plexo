/* Ficha de una placa: una página por número de parte. Mediciones con consenso, conversación, casos, archivos, aportes y datos. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, area, select, empty, toast, dialog, confirm, pickFile, AREAS, areaOf } = UI;
  const ORIGINS = Object.keys(Model.ORIGIN), enc = encodeURIComponent;

  UI.views.placa = function (root, p) {
    let b = Api.one('boards', p.id);
    const F = UI.files;
    if (!b) {
      root.className = 'page';
      root.append(empty('alert', 'No encontramos esta ficha', 'Puede que sea privada de otro taller, que se haya borrado o que el enlace esté incompleto.', h('a', { class: 'btn btn-primary', href: '#/biblioteca' }, 'Ir a la biblioteca')));
      return { title: 'Ficha no encontrada', nav: 'biblioteca' };
    }
    const url = '/api/boards/' + enc(b.id), refresh = () => { b = Api.one('boards', p.id) || b; };
    const data = () => UI.boardData(b), usedBy = () => Api.all('cases').filter(c => c.boardId === b.id), contribs = () => UI.boardContribs(b.id);
    const scope = () => b.confidential ? 'confidencial' : b.public ? 'publica' : 'privada', editable = () => b.mine && !b.public && !b.inReview;
    let sel = -1, tab = 'placa';
    /* Una placa, una pantalla: la foto, un buscador y la lista. Todo lo demás está en «Más». */
    const sheet = b.kind === 'datos', gallery = sheet || !!b.unit || (b.kind === 'foto' && !!b.credit);
    root.className = 'placa';
    const q = h('input', { class: 'search-in', type: 'search', value: p.net || '', placeholder: innerWidth < 821 ? 'Buscar en ' + (b.name || b.part) : 'Número de parte, componente o red', 'aria-label': 'Buscar un componente o una medición en esta placa', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', enterkeyhint: 'search' });
    const top = h('div', { class: 'placa-head' }), stageHost = h('div', { class: 'placa-foto' }), panel = h('div', { class: 'placa-lista' });
    root.append(top, stageHost, panel);
    const stage = new UI.Stage(stageHost, {
      noFind: true, onCrops: () => { body.querySelectorAll('.pz-pic').forEach(e => e._pon && e._pon()); if (tab === 'placa' && !body.querySelector('details[open]')) drawMain(); }, onMark: i => { if (tab === 'revisar') { if (i >= 0 && rev) rev.pieza(stage.view.boxes[i]); return; } if (tab === 'marcar') { if (marker) marker.reset(); return; } const was = chipOn; chipOn = i < 0 ? '' : stage.pi + '.' + i; if (was === chipOn) return; if (chipOn) q.value = ''; chipMode = ''; chipHoja = false; chipShown = 12; stage.view.tags = null; stage.view.dot = null; if (chipOn && tab !== 'placa') show('placa'); else if (tab === 'placa') drawMain(); if (!chipOn) paintOn(); },
      onPin: n => { chipMode = chipMode || ''; if (tab !== 'placa') return; drawMain(); const r = body.querySelector('.medir.sel'); if (r) { if (innerWidth > 820) r.querySelector('input').focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); } },
      actions: s => s.part && s.part.pads.length && canMedir() ? [btn('Medir ' + s.part.ref + (s.pad ? ', pin ' + s.pad.n : ''), { kind: 'primary', icon: 'pencil', on: () => medir(s) }), s.part.pads.length > 2 && UI.pnKey(s.part.mpn || s.part.val).length > 3 && /\d/.test(s.part.mpn || s.part.val) ? btn('Pines y hoja de datos', { on: () => editar(cadMark(s.part)) }) : null, planos && planos.tiene(s.part.ref).esquema ? btn('Ver en el esquemático', { icon: 'file', on: () => planos.ir('esquema', { ref: s.part.ref, pin: s.pad && s.pad.n }) }) : null] : null,
      onPick: hit => { const v = stage.view, s = v.toScreen(hit.at); for (let k = 0; k < v.marks.length; k++) { const m = v.marks[k]; if (m) { const t = v.toScreen(m); if (Math.hypot(t[0] - s[0], t[1] - s[1]) < 20) { pick(k); return true; } } } return false; }
    });
    let chipOn = '', marker = null, planos = null, rev = null, revKey = '', volver = false;
    /* Marcar: el panel cambia por los pasos y la foto recibe los toques */
    const canMedir = () => canMark() || !!(stage.data && (b.mine || b.public));
    const cadMark = (x, d = data()) => { const xs = x.pads.map(q => q.p[0]), ys = x.pads.map(q => q.p[1]), z = Math.max(...x.pads.map(q => Math.min(...q.s))), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), g = { cad: true, part: x, t: x.mpn || x.val, what: x.ref, at: [(x0 + x1) / 2, (y0 + y1) / 2], w: x1 - x0 + z, h: y1 - y0 + z, rot: 0, pack: x.fp }, seen = new Set(); g.terms = x.pads.filter(q => q.n && !seen.has(q.n) && seen.add(q.n)).slice(0, 400).map(q => [q.n, ...Encapsulado.quitar(g, q.p), q.f || UI.netName(d, q.net)]); return g; };
    const canMark = () => !!(stage.photos && stage.photos.length && (b.mine || b.public)), modeB = (on, t, ic, fn) => h('button', { type: 'button', 'aria-pressed': String(on), onclick: fn }, icon(ic, 18), h('span', null, t)), markB = h('div', { class: 'modos', hidden: true, role: 'group', 'aria-label': 'Modo de la foto' }); stageHost.append(markB);
    const paintMode = () => { const now = root.classList.contains('midiendo') ? 'med' : root.classList.contains('marcando') ? 'sel' : 'ver'; clear(markB).append(modeB(now === 'ver', 'Ver', 'ojo', () => { if (now !== 'ver') show('placa'); }), canMark() ? modeB(now === 'sel', 'Seleccionar', 'recuadro', () => { if (now !== 'sel') marcar(); }) : null, modeB(now === 'med', 'Medir', 'pencil', () => { if (now !== 'med') medir(); })); };
    const stopMark = () => { if (marker) { marker.stop(); marker = null; } root.classList.remove('marcando', 'midiendo'); markB.hidden = !canMedir(); paintMode(); };
    /* Medir: puntas sobre la foto. Editar: pines, encapsulado y hoja de datos de un número de parte */
    let partes = {}, unitOn = null, pedido = null; const infoOf = m => UI.pinInfo(m, partes), loadPartes = async () => { try { partes = (await Api.get(url + '/parts')).partes || {}; } catch (e) { partes = {}; } UI.partesDe = partes; if (stage && stage.photos && Object.values(partes).some(p => p.sheet && p.forma)) stage.refreshMarks(UI.photosOf(b)); };
    const afterSave = () => { refresh(); UI.refreshChrome(); drawHead(); if (stage.photos) stage.refreshMarks(UI.photosOf(b)); };
    /* Dibujo de una pieza: sus terminales colocadas, su ficha de pines o el catálogo, en ese orden */
    const geos = new Map();
    async function geoOf(m) {
      const info = infoOf(m), named = l => l.map(p => [p[0], p[1], p[2], (info.get(String(p[0])) || {}).name || p[3] || '']), T = (m.terms || []).filter(p => !/^P\d+$/.test(p[0])), pn = partes[UI.pnKey(m.t)];
      if (T.length > 1) return { pins: named(T), rot: m.rot || 0 }; if (pn && /^f:/.test(pn.fam || '')) { try { const f = (await Api.get('/api/encapsulados?n=' + enc(pn.fam.slice(2)))).items[0]; if (f && f.p.length > 1) { const seen = new Set(); return { pins: named(f.p.filter(x => !seen.has(x[0]) && seen.add(x[0])).map(x => [x[0], x[1], x[2], ''])), rot: 0 }; } } catch (e) { /* sin esa forma */ } } else if (pn && pn.fam && pn.fam !== 'bolas') return { pins: named(Encapsulado.pins(pn.fam, pn.num)), rot: 0 }; if (m.solo || !/\d/.test(m.t)) return null;
      if (!geos.has(m.t)) { let g = null; try { let id = m.cat; if (!id) { const c = ((await Api.get('/api/components?q=' + enc(m.t))).items || []).find(x => x.how === 'exacto' || x.how === 'empieza'); id = c && c.id; } if (id) { const c = Encapsulado.deCatalogo(await Api.get('/api/components/' + id)), seen = new Set(); if (c) g = c.pins.filter(p => !seen.has(p[0]) && seen.add(p[0])); } } catch (e) { return null; } geos.set(m.t, g && g.length > 1 ? g : null); }
      const g = geos.get(m.t); return g ? { pins: named(g), rot: 0 } : null;
    }
    const netInfo = (name, mode) => { const r = name && rows.find(x => x.net === name); return r ? itemsOf(r).find(x => x.mode === mode) || null : null; };
    /* Valor de un pin en el dibujo: lo confirmado, lo que dice la fuente o lo último que alguien midió */
    function pinValue(m, p, mode) {
      const n = netInfo(p[3], mode), i = infoOf(m).get(p[0]), pid = n ? n.pid : m.comp ? 'm:' + m.comp + '.' + p[0] + '|' + mode : null, l = pid ? lecturas(pid).filter(c => c.status !== 'devuelto').sort((a, c) => c.created - a.created) : [], ok = l.find(c => c.status === 'publicado'), txt = c => !COMUNES.includes(mode) ? Diario.show({ mode, value: c.payload.value, text: c.payload.text }) : Number.isFinite(c.payload.value) ? UI.val(c.payload.value) : String(c.payload.text || '');
      if (ok) return { text: txt(ok), ok: true }; if (n && n.exp) return { text: expText(n).replace(/ [VΩ]$/, '') }; if (mode === 'V' && i && Number.isFinite(i.min)) return { text: UI.val(i.min) + (i.max !== i.min ? '–' + UI.val(i.max) : '') }; return l[0] ? { text: txt(l[0]) } : null;
    }
    /* Si los pines quedan más juntos que un dedo, conviene el dibujo */
    const tight = m => { const T = (m.terms || []).filter(p => !/^P\d+$/.test(p[0])).map(p => Encapsulado.poner(m, p)); if (T.length < 3) return false; let d = Infinity; T.forEach((a, i) => T.forEach((c, j) => { if (j > i) d = Math.min(d, Math.hypot(a[0] - c[0], a[1] - c[1])); })); return d * stage.view.k0 * 5 < 26; };
    function medir(pre, o = {}) {
      if (UI.pideCuenta('medir')) return; UI.mide('medir');
      if (!canMedir()) { UI.measure(b); return; } const c = pre || chipNow() || (stage.data && stage.sel) || null; const front = !pre && !chipNow() && stage.photos && (stage.photos[stage.pi] || {}).ref ? stage.photos.findIndex(x => !x.ref && !x.chip) : -1; if (front >= 0) { stage.showPhoto(front).then(() => medir()); return; } if (stage.photos) stage.pickMark(-1); stage.closeInsp(); sel = -1; stage.view.marks = []; show('marcar'); root.classList.add('marcando', 'midiendo'); markB.hidden = false; paintMode(); q.value = '';
      marker = UI.measurePanel({ stage, board: () => b, host: body, tema: p.tema || null, pedido, unit: unitOn, pre: c, info: infoOf, edit: editar, geo: geoOf, value: pinValue, net: netInfo, pack: o.pack !== undefined ? o.pack : !!(c && !c.cad && c.at && !stage.data && (tight(c) || (stage.photos && (stage.photos[stage.pi] || {}).ref))), pin: o.pin, mark: x => marcar({ box: x }), saved: afterSave, cancel: () => show('placa') });
    }
    /* La pieza sola, sin la foto: dibujo limpio, pines y hoja de datos */
    async function pieza(m, o = {}) {
      const std = Plantillas.de(m.t, m.what), info = new Map([...infoOf(m)].map(([k, x]) => [k, Object.assign({}, x)])), pn = partes[UI.pnKey(m.t)], c = std || m.solo ? null : await UI.delCatalogo(m.t, m.cat), sinP = n => String(n || '').replace(/~\{([^}]*)\}/g, '$1'); let geo = await geoOf(m), origen = null;
      if (!geo && std) geo = Plantillas.geo(std); if (std && geo && geo.pins.length === std.pins.length) { const falta = std.pins.some(p => !(info.get(p.pin) || {}).name); std.pins.forEach(p => { const x = info.get(p.pin) || { pin: p.pin }; if (!x.name) x.name = p.name; if (!x.que && UI.pinCorto(x.name) === p.name) x.que = p.que; info.set(p.pin, x); }); origen = { t: (falta ? 'Orden estándar de ' : 'Es un ') + std.t + '.', href: '#/componentes/std/' + std.k }; }
      if (c && !geo) { const g = Encapsulado.deCatalogo(c), v = new Set(); if (g) geo = { pins: g.pins.filter(p => !v.has(p[0]) && v.add(p[0])), rot: 0 }; }
      if (c && geo) { const l = new Map(c.pins.map(p => [String(p.num), sinP(p.name)])), cabe = geo.pins.every(p => l.has(p[0])); if (cabe) geo.pins.forEach(p => { const x = info.get(p[0]) || { pin: p[0] }; if (!x.name && l.get(p[0])) { x.name = l.get(p[0]); info.set(p[0], x); } }); origen = { t: (c.exacto ? 'Pines del catálogo' : 'Se parece a ' + c.name + ' del catálogo') + ', por confirmar con su hoja.', href: '#/componentes/' + c.id }; }
      if (geo) geo = Object.assign({}, geo, { pins: geo.pins.map(p => [p[0], p[1], p[2], (info.get(p[0]) || {}).name || p[3] || '']) });
      const sheet = pn && pn.sheet || m.sheet || (c && c.exacto && /^https:/.test(c.sheet || '') ? { url: c.sheet, de: c.maker } : null), enFoto = new Set((m.terms || []).map(p => String(p[0]))), can = canMark();
      UI.pieza({ t: pn && pn.key !== UI.pnKey(m.t) ? pn.name : m.t, what: [m.what && !/^chip$/i.test(m.what) ? m.what : (pn && pn.what) || m.what, m.maker || (pn && pn.maker)].filter(Boolean).join(' · '), pack: pn && pn.sheet && pn.forma ? pn.forma.l : m.pack || (c && c.exacto && c.form ? Encapsulado.codigo(c.form) : ''), pic: m.cerca ? null : m.doc ? m.doc.url + '/mini' : m.pic, tipo: m.tipo, geo, info, origen, sheet, canal: (pn && pn.canal) || (c && c.exacto ? c.canal : ''), datos: (pn && pn.datos) || (c && c.exacto ? c.datos : null), hoja: !!o.hoja, editar: can ? () => editar(m) : null, medir: can ? pin => medir(m, { pack: true, pin }) : null,
        foto: enFoto.size ? n => { const t = (m.terms || []).find(p => String(p[0]) === n); if (!t) return; stage.view.pinOn = n; stage.view.focus(Encapsulado.poner(m, t), 5); if (innerWidth < 821) window.scrollTo(0, 0); } : null,
        valores: n => { const p = (geo && geo.pins.find(z => z[0] === n)) || [n, 0, 0, (info.get(n) || {}).name || '']; return [['V', 'Encendida'], ['diodo', 'En diodo']].map(([k, t]) => { const v = pinValue(m, p, k); return v ? [t, v.text + (/^[\d.–-]+$/.test(v.text) ? ' V' : '')] : null; }).filter(Boolean); } });
    }
    /* Lo señalado en una foto de cerca se corrige en esa foto */
    const irACerca = async (m, fn) => { const z = stage.aCerca(m); if (!z) return; await stage.showPhoto(z.i); toast('Se corrige en la foto de cerca'); fn(z.m); };
    function editar(m, hoja) {
      if (m.eco) { irACerca(m, x => editar(x, hoja)); return; }
      if (UI.pideCuenta('marcar')) return;
      if (m.toda) { marcar(); toast('Encierra ' + m.t + ' en la foto para configurarlo'); return; }
      if (stage.photos) stage.pickMark(-1); stage.closeInsp(); if (m.cad) { const s0 = stage.sideOf(m.part, null); if (s0 !== stage.view.side) stage.setSide(s0); } show('marcar'); root.classList.add('marcando'); markB.hidden = true;
      const aRev = volver; volver = false; /* Sobre la foto se edita en la misma ventana donde se reconoce. En el CAD no hay foto que reconocer: ahí sigue la lista de pines. */ marker = (m.cad ? UI.partPanel : UI.markPanel)({ stage, board: b, host: body, mark: m, pre: m.cad ? null : m, edita: true, foco: hoja === true ? 'hoja' : hoja || '', partes, cancel: () => { if (aRev) { show('revisar'); return; } show('placa'); if (m.cad) { stage.select(m.part, null, true); return; } const k = stage.view.boxes.findIndex(x => x === m || (m.comp && x.comp === m.comp)); if (k >= 0) stage.pickMark(k, true); }, done: async (r, leyo) => { const id = r && r.id || (typeof r === 'string' ? r : m.comp); await loadPartes(); afterSave(); if (aRev) { show('revisar'); return; } show('placa'); if (m.cad) { stage.select(m.part, null, true); return; } const k = stage.view.boxes.findIndex(x => id ? x.comp === id : x.t === m.t && x.at[0] === m.at[0]); if (k >= 0) stage.pickMark(k, true); else drawMain(); /* Recién leída su hoja: se abre ya dibujada */ const x = k >= 0 && stage.view.boxes[k]; if (leyo && x && !x.solo) pieza(x); } });
    }
    function marcar(o = {}) {
      if (UI.pideCuenta('marcar')) return;
      if (o.pre && o.pre.eco) { irACerca(o.pre, x => marcar(Object.assign({}, o, { pre: x }))); return; }
      if (!canMark()) return; stage.pickMark(-1); show('marcar'); root.classList.add('marcando'); markB.hidden = !!(o.red || o.tierra || o.pre); paintMode(); q.value = '';
      const back = () => { show('placa'); if (o.chip) stage.pickMark(stage.view.boxes.findIndex(x => x.t === o.chip.t && x.at[0] === o.chip.at[0])); };
      marker = UI.markPanel(Object.assign({ stage, board: b, host: body, cancel: back, zona: async id => { refresh(); stage.refreshMarks(UI.photosOf(b)); show('placa'); const i = stage.photos.findIndex(x => x.doc === id); if (i >= 0) await stage.showPhoto(i); toast('Foto lista. Encierra una pieza para empezar.'); marcar(); }, ya: x => { show('placa'); stage.pickMark(stage.view.boxes.indexOf(x), true); toast(x.t + ' ya está en la placa'); }, done: (r, seguir) => { if (seguir) { refresh(); drawHead(); stage.refreshMarks(UI.photosOf(b)); const m = stage.view.boxes.find(x => x.comp === r.id); toast(r.payload.t + ' quedó en la placa'); medir(m); return; } refresh(); drawHead(); show('placa'); if (o.chip) { stage.refreshMarks(UI.photosOf(b)); chipOn = ''; const k = stage.view.boxes.findIndex(x => x.t === o.chip.t && x.at[0] === o.chip.at[0]); stage.pickMark(k); } else if (o.red) { netOn = ''; stage.refreshMarks(UI.photosOf(b)); drawMain(o.red); } else reMark(r.id); toast(o.red ? 'Punto guardado. Está en el chat para que otros lo confirmen.' : r.payload.tierra ? 'Punto de tierra guardado' : r.status === 'revision' ? 'Guardado. Otras personas podrán confirmarlo.' : 'Componente guardado'); } }, o));
    }
    /* La flecha regresa un paso: primero a la placa completa y solo desde ahí a la biblioteca */
    async function atras() {
      const suyo = b.unit || p.unit, alPanel = () => UI.go('#/diario/' + enc(suyo)); if (tab === 'revisar') { alPanel(); return; } if (suyo && tab === 'marcar' && root.classList.contains('midiendo')) { if (!(marker && marker.esc && marker.esc())) alPanel(); return; }
      const libre = tab === 'placa' && !planos.activa() && !chipOn && !netOn && !q.value && !stage.sel && !(stage.photos && (stage.photos[stage.pi] || {}).zona); if (libre) { if (suyo) alPanel(); else UI.go('#/biblioteca'); return; }
      if (marker && marker.sucio && marker.sucio() && !await UI.confirm('Salir sin guardar', 'Se pierden los cambios de esta pieza.', 'Salir')) return;
      q.value = ''; netOn = ''; show('placa'); if (stage.photos) { stage.pickMark(-1); if ((stage.photos[stage.pi] || {}).zona) await stage.showPhoto(0); } else stage.select(null, null); stage.closeInsp(); stage.view.fit(); drawMain(); if (innerWidth < 821) window.scrollTo(0, 0);
    }
    /* Esc quita la selección; si no hay nada seleccionado, vuelve a Ver */
    const alEsc = e => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return; if (!root.isConnected) { document.removeEventListener('keydown', alEsc); return; } if (document.querySelector('dialog[open]')) return;
      if (planos.activa()) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); planos.esc(); return; }
      const a = document.activeElement, campo = a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); if (a === q && q.value) { q.value = ''; q.dispatchEvent(new Event('input')); e.preventDefault(); return; } if (campo || (a && a.tagName === 'CANVAS')) a.blur();
      if (tab === 'marcar') { e.preventDefault(); if (marker && marker.esc && marker.esc()) return; if (marker && marker.sucio && marker.sucio()) { if (!campo) UI.confirm('Salir sin guardar', 'Se pierden los cambios de esta pieza.', 'Salir').then(x => { if (x) marker.reset(); }); return; } if (marker && marker.sucio) marker.reset(); else show('placa'); return; }
      if (tab === 'placa' && (chipOn || netOn || stage.sel)) { e.preventDefault(); netOn = ''; if (stage.photos) stage.pickMark(-1); else stage.select(null, null); drawMain(); }
    };
    document.addEventListener('keydown', alEsc);
    const reMark = id => { stage.refreshMarks(UI.photosOf(b)); chipOn = ''; const k = id ? stage.view.boxes.findIndex(m => id.at ? !m.comp && m.t === id.t && String(m.at) === String(id.at) : m.comp === id) : -1; if (k >= 0) stage.pickMark(k, true); else drawMain(); };
    /* En el celular nada flota sobre la foto: lo que se toca se describe debajo */
    const slot = h('div', { class: 'insp-slot' }), phone = matchMedia('(max-width: 820px)'), place = () => { if (phone.matches) slot.append(stage.insp); else stageHost.append(stage.insp); }; phone.addEventListener('change', place);
    const found = () => { q.blur(); root.classList.remove('buscando'); if (innerWidth < 821) window.scrollTo(0, 0); }; // la foto vuelve antes de acercarse al resultado
    const paintOn = () => panel.querySelectorAll('[data-chip]').forEach(x => { const on = x.dataset.chip === chipOn; x.classList.toggle('on', on); if (on) x.scrollIntoView({ block: 'nearest' }); });
    /* En el celular el teclado tapa media pantalla: mientras escribes, la foto se guarda y se ven los resultados */
    q.addEventListener('focus', () => root.classList.add('buscando')); q.addEventListener('blur', () => setTimeout(() => root.classList.remove('buscando'), 150));
    q.addEventListener('input', () => { if (planos.activa()) { planos.buscar(); return; } netOn = ''; netShown = 80; partShown = 80; if (chipOn) stage.pickMark(-1); if (tab !== 'placa') show('placa'); else drawMain(); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = (planos.activa() ? planos.body : body).querySelector('button.fila'); if (f && q.value.trim()) f.click(); q.blur(); } });
    const setMarks = () => { if (gallery) return; const d = data(); stage.view.marks = (b.points || []).map(pt => Array.isArray(pt.at) && !(pt.ref && UI.partOf(d, pt.ref)) ? pt.at : null); stage.view.draw(); };
    const head = h('div', { class: 'placa-aviso' }), body = h('div', { class: 'tab-body' });
    panel.append(head, slot, body); place();
    const run = async (fn, msg) => { const ok = await UI.act(fn, msg); if (ok) { refresh(); drawHead(); } return ok; };
    const save = (patch, msg) => run(() => Api.act('PUT', url, patch), msg);
    const copyLink = async pt => { const link = location.origin + (pt || !/^[\w-]{6,40}$/.test(b.id) ? '/#/ficha/' + enc(b.id) + (pt ? '/punto/' + enc(pt.id) : '') : '/f/' + b.id); await UI.copiar(link, 'Enlace copiado'); };

    /* El nombre dice qué equipo es; el PN dice qué placa es. Un mismo equipo puede llevar varias. */
    const pnsOf = () => [...(b.pns || []).map(x => Object.assign({ firme: true }, x)), ...contribs().filter(c => c.kind === 'version' && c.status !== 'devuelto').map(c => ({ pn: c.payload.pn, nota: c.payload.nota, c, firme: c.status === 'publicado' }))];
    function pnLine() { const l = pnsOf(), one = l[0], own = !l.length && b.part && b.part !== b.name; return h('button', { type: 'button', class: 'pn-linea' + (one || own ? '' : ' falta'), onclick: versionesPn }, h('span', null, 'PN'), h('b', null, one ? one.pn : own ? b.part : 'sin registrar'), one && !one.firme ? h('i', null, 'por validar') : null, l.length > 1 ? h('u', null, '+' + (l.length - 1)) : one || own ? null : h('u', null, 'Agregar')); }
    function versionesPn() {
      const pn = input({ maxlength: 40, placeholder: '820-3486-A', autocapitalize: 'characters', spellcheck: 'false' }), nota = input({ maxlength: 120, placeholder: 'Ej. Qualcomm, modelo A1549' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), box = h('div', { class: 'pn-vers' });
      const paint = () => { clear(box); const l = pnsOf(); if (b.part && b.part !== b.name && !l.length) box.append(h('div', { class: 'pn-ver' }, h('b', null, b.part), h('small', null, 'Número de esta ficha'))); l.forEach(x => box.append(x.c ? h('div', { class: 'pn-ver' }, UI.markCard(x.c, () => { refresh(); drawHead(); paint(); }, { name: true })) : h('div', { class: 'pn-ver' }, h('b', null, x.pn), h('small', null, x.nota || null, /^https:/.test(x.fuente || '') ? [x.nota ? ' · ' : '', h('a', { href: x.fuente, target: '_blank', rel: 'noopener noreferrer' }, 'Fuente')] : null)))); }; paint();
      const can = !!Api.me && (b.public || b.mine); dialog({ title: 'PN de ' + (b.name || b.part), body: h('div', { class: 'form' }, h('p', { class: 'hint' }, 'Un mismo equipo puede traer placas distintas. Compara con el número impreso en la tuya.'), box, can ? h('div', { class: 'form' }, h('h3', { class: 'grupo' }, '¿La tuya dice otro número?'), field('Número impreso en la placa', pn), field('Versión o modelo (opcional)', nota), err) : Api.me ? null : UI.entraPara('Entrar para agregar otro PN')), actions: [{ label: 'Cerrar' }, can ? { label: 'Agregar PN', kind: 'primary', before: async () => { try { await Api.act('POST', url + '/versiones', { pn: pn.value.trim(), nota: nota.value.trim() }); refresh(); drawHead(); toast(b.public ? 'PN agregado. Otros técnicos lo van a confirmar.' : 'PN agregado'); return true; } catch (e) { err.textContent = e.message; err.hidden = false; pn.focus(); return false; } } } : null].filter(Boolean) });
    }

    function drawHead() {
      const s = scope(), r = b.rights || Model.rights(b);
      clear(top).append(h('div', { class: 'placa-tit' }, h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Atrás', title: 'Atrás', onclick: atras }, icon('left', 22)),
        h('div', null, h('h1', null, b.name || b.part || 'Sin número de parte'), pnLine(), h('small', null, [b.maker, b.rev && 'rev. ' + b.rev, areaOf(b)].filter(Boolean).join(' · '))),
        btn('Medir', { kind: 'primary', cls: 'solo-pc', icon: 'pencil', on: () => planos.activa() ? planos.medir() : medir() }), btn([h('span', { class: 'solo-pc' }, 'Más'), h('span', { class: 'solo-cel' }, icon('dots', 24), h('span', { class: 'sr' }, 'Más opciones')), b.unread ? h('span', { class: 'count count-warn' }, ' ' + b.unread) : null], { on: more })), h('div', { class: 'search' }, icon('search'), q), planos.el); planos.pestanas();
      clear(head).append(
        b.unit ? h('p', { class: 'tarj-de' }, icon('lock', 16), h('span', null, 'Tarjeta privada de tu proyecto. ', h('a', { href: '#/diario/' + enc(b.unit) + '/tarjeta' }, 'Volver al proyecto'))) : s === 'confidencial' ? h('p', { class: 'note' }, icon('lock', 18), h('span', null, h('b', null, 'Solo uso interno de tu taller. '), 'Tienes todas las herramientas, pero nada de esta placa se publica ni se envía a revisión. Versión de prueba sin cifrado: no la uses todavía con placas confidenciales reales.'))
          : b.inReview ? h('p', { class: 'note' }, icon('clock', 18), h('span', null, h('b', null, 'En revisión para publicarse. '), 'No se puede cambiar hasta que un revisor decida.'))
            : s === 'privada' ? h('p', { class: 'note warn' }, icon('lock', 18), h('span', null, h('b', null, 'Privada de tu taller. '), r.ok ? 'Puedes enviarla a revisión para que sea la ficha pública de este número de parte. ' : r.why + '. ', h('button', { type: 'button', class: 'linkb', onclick: () => show('datos') }, r.ok ? 'Ver requisitos' : 'Completar origen'))) : null);
    }
    const TABS = [['guias', 'Guías de diagnóstico'], ['validar', 'Completar entre todos'], ['conversacion', 'Conversación'], ['casos', 'Casos resueltos'], ['archivos', 'Fotos y archivos'], ['aportes', 'Quién aportó'], ['datos', 'Datos y correcciones']].filter(t => (t[0] !== 'conversacion' || !b.unit) && (t[0] !== 'guias' || sheet) && (t[0] !== 'validar' || b.public));
    function more() {
      const n = { validar: porValidar().length, casos: usedBy().length, archivos: (b.docs || []).length, conversacion: b.talk || 0 }, shut = (e, fn) => { e.currentTarget.closest('dialog').close(); fn(); };
      const item = (label, fn, count) => h('button', { type: 'button', class: 'fila', onclick: e => shut(e, fn) }, h('b', null, label), count ? h('span', null, count) : null);
      if (b.unit) { dialog({ title: b.name || b.part, body: h('div', { class: 'filas' }, item('Volver al proyecto', () => UI.go('#/diario/' + enc(b.unit) + '/tarjeta')), canMark() ? item('Señalar un componente', () => marcar()) : null, canMark() ? item('Señalar una tierra', () => marcar({ tierra: true })) : null, item('Agregar otra foto', () => fotoTarjeta()), canMark() ? item('Subir una foto de cerca', () => marcar({ zonaYa: true })) : null, item('CAD y esquemáticos', () => planos.archivos(), (b.planos || []).length)) }); return; }
      dialog({ title: b.name || b.part, body: h('div', { class: 'filas' }, item('Medir otro equipo en un proyecto', () => UI.measure(b)), canMark() && stage.photos ? item('Marcar un componente o una tierra', () => marcar()) : null, canMark() ? item('Subir una foto de cerca', () => { if (!(tab === 'marcar' && marker && marker.zoom && marker.zoom())) marcar({ zonaYa: true }); }) : null, item('CAD y esquemáticos', () => planos.archivos(), (b.planos || []).length), TABS.map(([k, t]) => item(t, () => show(k), n[k])), item(sheet ? 'Agregar mi foto de esta placa' : 'Agregar foto', () => sheet ? myPhoto() : show('archivos')), item('Copiar enlace', () => copyLink(null))) });
    }
    function show(t) {
      if (t === 'mediciones') t = 'placa'; if (planos && planos.activa()) planos.fuera();
      stopMark(); if (rev) { rev.stop(); rev = null; } tab = t; clear(body); root.classList.toggle('revisando', t === 'revisar');
      if (t === 'revisar') { root.classList.remove('seccion', 'charla'); markB.hidden = true; if (sheet) withFile(() => { if (tab === 'revisar') revisar(); }); else revisar(); return; } if (t === 'marcar') { root.classList.remove('seccion', 'charla'); return; } root.classList.toggle('seccion', t !== 'placa'); root.classList.remove('charla');
      if (t === 'placa') { drawMain(); return; }
      if (t === 'conversacion') { conversacion(); return; }
      body.append(h('button', { type: 'button', class: 'back', onclick: () => show('placa') }, icon('left', 18), 'Volver a la placa'));
      if (t !== 'archivos' && t !== 'aportes' && t !== 'datos') body.append(h('h2', { class: 'sec' }, TABS.find(x => x[0] === t)[1]));
      ({ validar, casos, archivos, aportes, datos, guias })[t]();
    }
    /* Revisar la placa de un proyecto contra lo que dice esta ficha */
    function revisar() {
      clear(body); mapNets(); const vistos = new Set(), cs = contribs().filter(c => c.kind === 'lectura'), d = data(), con = it => { const k = it.key; if (!it.exp || vistos.has(k)) return false; vistos.add(k); return true; };
      const items = () => {
        const out = (b.points || []).map(pt => { const g = Ficha.consensus(pt, cs, 'buena'), pad = UI.padOf(UI.partOf(d, pt.ref), pt.pin), nom = pt.mode === 'V' && pad && pad.net ? Taller.nominal(d.nets[pad.net]) : null; return { key: 'p:' + pt.id, punto: pt.id, pid: pt.id, name: pt.name, mode: pt.mode, u: UI.unit(pt.mode), ref: pt.ref, pin: pt.pin, exp: g.people ? { value: g.median } : nom !== null ? { value: nom } : null, nominal: !g.people, src: g.people ? (g.people === 1 ? 'Medido por 1 persona' : 'Confirmado por ' + g.people + ' personas') : 'Por el nombre de la red', marca: pt }; }).filter(it => it.mode !== 'onda' && con(it));
        rows.forEach(r => itemsOf(r).forEach(it => { if (con(it)) out.push(Object.assign({}, it, { net: r.net })); }));
        (stage.photos || []).forEach((ph, i) => ph.marks.forEach(m => { if (m.eco || m.red || m.tierra) return; [...chipItems(m).filter(it => it.sheet), ...termItems(m).filter(it => !it.gnd)].forEach(it => { if (con(it)) out.push(Object.assign({}, it, { titulo: it.name, en: { i, m } })); }); })); return out;
      };
      const donde = it => {
        if (it.marca) { const pt = it.marca; return { orden: 0, exacto: true, t: pt.ref ? pt.ref + (pt.pin ? ', pin ' + pt.pin : '') : 'Señalado en la placa' }; }
        if (it.en) return { orden: spotOf(it.en.m, it) ? 0 : 1, exacto: !!spotOf(it.en.m, it), t: it.pin && !/^P\d+$/.test(it.pin) ? 'Terminal ' + it.pin + ' de ' + it.en.m.t : 'En ' + it.en.m.t };
        const l = places.get(it.name) || [], a = l[0]; if (!a) return { orden: 2, t: '' }; if (a.how < 2) return { orden: 0, exacto: true, t: a.m.red ? '' : 'En ' + a.m.t };
        const n = [...new Set(l.map(y => y.m.t))]; return { orden: 1, t: 'Llega a ' + n.slice(0, 3).join(', ') + (n.length > 3 ? ' y ' + (n.length - 3) + ' más' : '') };
      };
      const deQue = m => m.comp ? Api.one('contribs', m.comp) : null, no = c => c && c.voz && c.voz.mio === false;
      /* Dónde va la punta: el punto señalado o la terminal con ese nombre; si no, donde el técnico lo midió antes */
      const lugar = it => {
        if (it.marca) { const pt = it.marca, pad = UI.padOf(UI.partOf(d, pt.ref), pt.pin), at = pad ? pad.p : Array.isArray(pt.at) ? pt.at : null; return at ? { at, t: pt.ref ? pt.ref + (pt.pin ? ' pin ' + pt.pin : '') : '', i: 0 } : null; }
        if (it.en) { const at = spotOf(it.en.m, it); return at ? { at, i: it.en.i, m: it.en.m, t: it.pin && !/^P\d+$/.test(it.pin) ? 'Terminal ' + it.pin : '', c: deQue(it.en.m) } : null; }
        const l = (places.get(it.name) || []).filter(y => y.how < 2 && !no(deQue(y.m))), w = y => (y.m.red ? 0 : 2) + (y.m.status === 'revision' ? 1 : 0), a = l.sort((y, z) => w(y) - w(z))[0];
        if (a) { const t = a.m.red ? null : (a.m.terms || []).find(z => z[3] === it.name); return { at: t ? Encapsulado.poner(a.m, t) : a.m.at, i: a.i, m: a.m, t: t ? 'Terminal ' + t[0] : '', c: deQue(a.m), votable: !!a.m.red }; }
        if (it.r && Array.isArray(it.r.at)) { const i = (stage.photos || []).findIndex(f => f.doc === (it.r.doc || '')); if (i >= 0) return { at: it.r.at, gnd: it.r.gnd, i, mio: true }; } return null;
      };
      /* La tierra más cercana de esa foto, del mismo chip o señalada por alguien */
      const tierraCerca = (it, at) => {
        if (['cont', 'F', 'Fs', 'A', 'Aca'].includes(it.mode)) { const T = it.en ? (it.en.m.terms || []).filter(z => !/^P\d+$/.test(z[0])) : [], o = T.length === 2 ? T.find(z => z[0] !== String(it.pin)) : null; return o ? { at: Encapsulado.poner(it.en.m, o), t: 'Terminal ' + o[0] } : null; }
        if (d) { const g = at && stage.nearGnd(at, it.marca ? UI.partOf(d, it.marca.ref) : null); return g ? { at: g.pad.p, t: g.part.ref + ' pin ' + g.pad.n } : null; } const f = (stage.photos || [])[stage.pi]; if (!f) return null;
        const l = f.marks.flatMap(m => m.tierra ? no(deQue(m)) ? [] : [{ at: m.at, t: m.what || '', c: deQue(m), votable: true }] : m.red ? [] : (m.terms || []).filter(z => Taller.esTierra(z[3])).map(z => ({ at: Encapsulado.poner(m, z), t: 'Terminal ' + z[0] + ' de ' + m.t, c: deQue(m) }))), q = at || (v => v.toWorld(v.w / 2, v.h / 2))(stage.view);
        const g = l.sort((y, z) => Math.hypot(y.at[0] - q[0], y.at[1] - q[1]) - Math.hypot(z.at[0] - q[0], z.at[1] - q[1]))[0]; if (g) return g; const y = lugar(it); return y && y.mio && Array.isArray(y.gnd) ? { at: y.gnd, mio: true } : null;
      };
      const ver = async it => {
        const v = stage.view; v.dot = null; if (!it) { if (v.lit) { v.lit = null; v.fit(); } return; } if (it.marca) { stage.showStep(it.marca, (b.points || []).indexOf(it.marca)); return; } if (!stage.photos || !stage.photos.length) return;
        const y = lugar(it); if (y) { if (y.m && !y.m.red) await stage.light(y.i, [y.m]); else { if (stage.pi !== y.i) { if (!await stage.showPhoto(y.i)) return; } else stage.pickMark(-1); v.lit = null; } if (v.k < v.k0 * 5) v.k = v.k0 * 5; v.focus(y.at, 1); return; }
        if (it.en) { await stage.light(it.en.i, [it.en.m]); return; } const l = spots(it.name); if (l.length) { await stage.light(l[0].i, l.map(z => z.m)); return; } if (v.lit) { v.lit = null; v.fit(); }
      };
      const foto = () => (stage.photos || [])[stage.pi], publica = () => { const f = foto(); return !!(f && b.public && !d && f.doc !== undefined && !/^[un]:/.test(String(f.doc)) && UI.photosOf(b).some(y => y.doc === f.doc)); }, relee = () => { refresh(); UI.refreshChrome(); stage.refreshMarks(UI.photosOf(b)); mapNets(); };
      const agrega = async (que, it, at, reg) => { const z = Math.max(4, Math.round(24 / stage.view.k)), body = { doc: foto().doc, at: at.map(Math.round), w: z, h: z, ...(que === 'tierra' ? { tierra: true } : { red: it.net }) }, r = await UI.act(() => reg && reg.mine ? Api.act('PUT', '/api/marks/' + enc(reg.id), body) : Api.act('POST', url + '/marks', body), que === 'tierra' ? 'Tierra agregada, por validar' : 'Punto agregado, por validar'); if (r) relee(); return !!r; };
      const vota = async (c, ok) => { const r = await UI.act(() => Api.act('POST', '/api/contribs/' + enc(c.id) + '/verdict', ok ? { ok: true } : { ok: false, reason: 'lugar' }), ok ? 'Confirmado, gracias' : 'Anotado. Si sabes dónde va, señálalo'); if (r) relee(); return !!r; };
      /* Lo que trae el proyecto y las piezas donde otros la encontraron: por ahí se empieza */
      const foco = async u => {
        if (!fallas || !u.symptom) return null; const f = Sintomas.dentro(u.symptom), k = Sintomas.norma(u.symptom), g = (await Api.get(url + '/averias')).fallas.find(z => !z.nueva && (z.falla === f || Sintomas.norma(z.falla) === k)); if (!g) return null;
        const piezas = g.pistas.filter(z => !z.revisa).map(z => { const r = marcaDe(z.clave); if (!r) return null; const m = r.m, ref = r.x ? r.x.ref : m.t; return { t: m.what || ref, n: ref, clave: z.clave, es: it => (it.en ? it.en.m === m || (m.comp && it.en.m.comp === m.comp) : false) || (it.ref && it.ref === ref) || (!it.en && !it.marca && (m.nets || []).includes(it.net || it.name)) }; }).filter(Boolean); return piezas.length ? { falla: g.falla, piezas } : null;
      };
      rev = UI.revisar({ stage, foco, host: body, unit: p.unit, items, donde, ver, texto: expText, fuente: b.credit ? 'Según ' + b.credit : '', foto: myPhoto, inicio: revKey, lugar, tierra: tierraCerca, publica, agrega, vota, compartir: b.public && !b.confidential ? photoForAll : null, terminales: canMark() ? it => { revKey = it.key; volver = true; editar(it.en.m); } : null, medir: canMedir() ? () => location.replace('#/ficha/' + enc(b.id) + '/medir/' + enc(p.unit)) : null, salir: () => UI.go('#/diario/' + enc(p.unit) + '/mediciones') }); revKey = '';
    }
    /* La foto propia queda en el diario: privada desde el inicio y lista para marcar mediciones */
    async function myPhoto() {
      if (UI.pideCuenta('foto')) return;
      if (b.unit) return fotoTarjeta(); const f = await pickFile('image/png,image/jpeg,image/webp'); if (!f) return; let done = () => {};
      try {
        const r = await F.readBoardFile(f); if (!r.dataUrl) throw new Error('Elige una foto JPG, PNG o WebP.'); r.dataUrl = await UI.straighten(r.dataUrl); if (!r.dataUrl) return; done = UI.busy('Guardando la foto…');
        const u = ((Api.state && Api.state.units) || []).filter(x => x.mine && x.boardId === b.id && !x.hasPhoto).sort((x, y) => (y.id === p.unit) - (x.id === p.unit))[0];
        if (u) await Api.act('PUT', '/api/units/' + enc(u.id), { photo: r.dataUrl }); else await Api.act('POST', '/api/units', { boardId: b.id, photo: r.dataUrl, state: 'duda', label: 'Mi ' + (b.name || b.part) });
        done(); refresh(); toast('Foto guardada en tus proyectos. Solo tú la ves.'); await openStage(-1); if (tab === 'revisar') show('revisar');
      } catch (e) { done(); dialog({ title: 'No se guardó la foto', body: String(e.message) }); }
    }
    /* Tarjeta de un proyecto: la foto se queda en ella, privada */
    async function fotoTarjeta() {
      const que = await UI.guiaFoto(!!(stage.photos || []).some(x => !x.chip)); if (!que) return; if (que === 'cerca') { marcar({ zonaYa: true }); return; }
      const f = await pickFile('image/png,image/jpeg,image/webp'); if (!f) return; let done = () => {};
      try { const r = await F.readBoardFile(f); if (!r.dataUrl) throw new Error('Elige una foto JPG, PNG o WebP.'); const d = await UI.straighten(r.dataUrl); if (!d) return; done = UI.busy('Guardando la foto…'); await Api.act('POST', url + '/docs', { name: f.name, dataUrl: d }); done(); refresh(); show('placa'); await openStage(-1); await stage.showPhoto(stage.photos.filter(x => !x.zona).length - 1); } catch (e) { done(); dialog({ title: 'No se guardó la foto', body: String(e.message) }); }
    }
    /* Una mejor foto base para todos: de frente, revisada antes de publicarse */
    async function photoForAll() {
      if (UI.pideCuenta('foto')) return;
      try {
        const f = await pickFile('image/png,image/jpeg,image/webp'); if (!f) return; const r = await F.readBoardFile(f); if (!r.dataUrl) throw new Error('Elige una foto JPG, PNG o WebP.'); r.dataUrl = await UI.straighten(r.dataUrl); if (!r.dataUrl) return;
        const mine = h('input', { type: 'checkbox' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
        const ok = await dialog({ title: 'Compartir la foto en esta ficha', body: h('div', { class: 'form' }, h('img', { class: 'doc-img', src: r.dataUrl, alt: 'Foto que se va a compartir' }), h('label', { class: 'check' }, mine, h('span', null, 'Yo tomé esta foto y puedo compartirla.')), h('p', { class: 'hint' }, 'Se publica con tu nombre cuando un revisor la aprueba.'), err),
          actions: [{ label: 'Cancelar' }, { label: 'Enviar a revisión', kind: 'primary', before: async () => { if (!mine.checked) { err.textContent = 'Confirma que la foto es tuya.'; err.hidden = false; return false; } try { await UI.sendContrib(b, 'foto', { url: r.dataUrl, name: 'Foto de ' + (b.name || b.part), declared: true }, ''); return true; } catch (e) { err.textContent = e.message; err.hidden = false; return false; } } }] });
        if (ok) { refresh(); toast('Foto enviada a revisión'); UI.refreshChrome(); }
      } catch (e) { dialog({ title: 'No se pudo leer la foto', body: String(e.message) }); }
    }
    /* En una revisión también se ven las fotos que el técnico ya subió a la tarjeta de su proyecto, y no las de sus otros equipos */
    const fotos = () => { const l = UI.photosOf(b); if (!p.revisar) return l; const t = unitOn && unitOn.tarjeta && Api.one('boards', unitOn.tarjeta), mias = t ? UI.photosOf(t).filter(x => !x.chip && !x.unit) : []; return [...l.filter(x => !x.unit || x.unit === p.unit), ...mias.map((x, i) => Object.assign(x, { label: mias.length > 1 ? 'Mi placa ' + (i + 1) : 'Mi placa' }))]; };
    async function openStage(i = 0) {
      if (!gallery) { await stage.load(b); if (b.kind === 'foto' && stage.view.img) { stage.photos = UI.photosOf(b); stage.photos[0].src = stage.view.img.src; stage.pi = 0; stage.view.boxes = stage.photos[0].marks; stage.view.draw(); } markB.hidden = !canMedir(); if (stage.photos) { stage.ponZonas(); stage.recortes(); } paintMode(); setMarks(); return; }
      const ph = fotos(); stage.pi = -1; stage.view.img = null; stageHost.classList.toggle('sin-foto', !ph.length);
      if (ph.length) { stage.photos = ph; markB.hidden = !canMark(); paintMode(); const mia = ph.map(x => !!x.unit).lastIndexOf(true); await stage.loadPhotos(b, ph, i < 0 ? Math.max(0, mia) : i); if (tab === 'placa') drawMain(); return; }
      clear(stage.msg).append(icon('board', 34), h('b', null, 'Falta la foto de esta placa'), h('span', null, 'Toma una de la tuya. Queda privada y podrás marcar en ella dónde mediste.'), btn('Agregar mi foto', { kind: 'primary', icon: 'upload', on: myPhoto })); stage.msg.hidden = false; stage.zoomBox.hidden = true;
    }
    function pick(k) {
      if (tab === 'revisar') { const x = (b.points || [])[k]; if (x && rev) rev.punto(x.id); return; }
      sel = k; const pt = (b.points || [])[k];
      if (tab === 'conversacion') show('conversacion'); else { if (k >= 0) { q.value = ''; what = 'med'; } show('placa'); }
      if (pt) stage.showStep(pt, k); else stage.overview();
      setMarks(); const on = body.querySelector('.point.on input'); if (on) on.focus({ preventScroll: true });
    }

    /* ----- Mediciones ----- */
    /* Las del proyecto se leen de su registro; en una ficha, las de todos */
    let regU = null;
    function porPieza() {
      if (!b.unit) { const l = UI.lecturasDe(b); return l.length ? UI.medidas({ l, boards: [b] }) : null; }
      const box = h('div', { 'aria-live': 'polite' }), pon = u => { if (box.isConnected || !box.firstChild) clear(box).append(UI.medidas({ l: u.readings || [], boards: [b, u.boardId && Api.one('boards', u.boardId)], u, cambia: () => { afterSave(); drawMain(); } })); }; if (regU) pon(regU);
      Api.get('/api/units/' + enc(b.unit)).then(u => { regU = u; pon(u); }, e => { if (!regU) clear(box).append(h('p', { class: 'note warn' }, e.message)); }); return box;
    }
    function mediciones() {
      if (b.unit) { body.append(porPieza()); return; } const deP = porPieza(); if (deP && !(b.points || []).length) { body.append(deP); return; } if (deP) body.append(deP);
      const pts = b.points || [], d = data(), cs = contribs().filter(c => c.kind === 'lectura');
      const line = { publica: 'Cada lectura la confirma o la rechaza la comunidad. Con dos confirmaciones suma a la ficha.', privada: 'Placa privada: las lecturas se guardan al momento y solo las ve tu taller.', confidencial: 'Placa confidencial: las lecturas se quedan en tu taller y nunca se envían a revisión.' }[scope()];
      body.append(h('p', { class: 'hint' }, line));
      if (!pts.length) body.append(h('div', { class: 'none' }, h('b', null, 'Esta placa aún no tiene puntos de medición. '), 'Pulsa «Medir», toca un pin y escribe lo que marca tu multímetro.'));
      else body.append(h('ul', { class: 'points' }, pts.map((pt, k) => {
        const part = UI.partOf(d, pt.ref), pad = UI.padOf(part, pt.pin), on = k === sel, u = UI.unit(pt.mode), nom = pt.mode === 'V' && pad && pad.net ? Taller.nominal(d.nets[pad.net]) : null;
        const good = Ficha.consensus(pt, cs, 'buena'), fail = Ficha.consensus(pt, cs, 'falla');
        const texts = cs.filter(c => c.status === 'publicado' && c.payload.pointId === pt.id && !Number.isFinite(c.payload.value) && c.payload.text);
        const wait = cs.filter(c => c.status === 'revision' && c.payload.pointId === pt.id && c.mine).length;
        const where = pt.ref ? pt.ref + (pt.pin ? ' · pin ' + pt.pin : '') + (pad && pad.net ? ' · red ' + UI.netName(d, pad.net) : '') : 'Punto ' + (k + 1) + ' marcado';
        const li = h('li', { class: 'point' + (on ? ' on' : '') },
          h('button', { type: 'button', class: 'point-b', 'aria-expanded': String(on), onclick: () => pick(on ? -1 : k) },
            h('span', { class: 'point-main' }, h('b', null, pt.name), h('small', null, where + ' · ' + UI.modeName(pt.mode)), pt.condition && h('small', null, pt.condition)),
            h('span', { class: 'point-val' + (good.people ? '' : ' none') },
              good.people ? h('b', null, UI.medido(pt.mode, good.median)) : texts.length ? h('b', null, texts.length + (texts.length === 1 ? ' descripción' : ' descripciones')) : nom !== null ? [h('b', null, UI.val(nom) + ' V'), h('small', null, 'nominal, sin lecturas')] : h('b', null, 'Sin lecturas'),
              good.people ? h('small', null, good.label + ' · ' + good.people + (good.people === 1 ? ' persona' : ' personas') + (good.people > 1 ? ' · de ' + UI.medido(pt.mode, good.min) + ' a ' + UI.medido(pt.mode, good.max) : '')) : null,
              fail.people ? h('small', { class: 'fail' }, 'Con falla: ' + UI.medido(pt.mode, fail.median) + ' (' + fail.people + ')') : null,
              wait ? h('small', { class: 'wait' }, wait === 1 ? '1 lectura tuya en revisión' : wait + ' lecturas tuyas en revisión') : null)));
        const cl = comLine({ pid: pt.id, name: pt.name }); if (cl) li.append(cl);
        if (on) li.append(readingForm(pt, texts));
        return li;
      })));
      const by = new Map(); cs.filter(c => /^[rk]:/.test(c.payload.pointId) && c.status !== 'devuelto').forEach(c => { const k = c.payload.pointId; if (!by.has(k)) by.set(k, []); by.get(k).push(c); });
      if (by.size) body.append(h('h3', { class: 'grupo' }, 'Medidas en la placa', h('span', null, by.size)), h('div', { class: 'filas' }, [...by].map(([k, l]) => { const c = l[0], i = UI.readingInfo(c), e = /^(.+) pin (.+)$/.exec(c.payload.en || ''); return h('button', { type: 'button', class: 'fila', onclick: () => { if (e && d) { const x = UI.partOf(d, e[1]); if (x) stage.select(x, UI.padOf(x, e[2]), true); } verLecturas({ pid: k, name: i.name }); } }, h('b', null, i.name), h('small', null, [i.sub, UI.modeName(i.mode), l.length > 1 ? l.length + ' lecturas' : c.status === 'revision' ? 'por validar' : 'confirmada'].filter(Boolean).join(' · '), h('span', { class: 'cuantas' }, i.text))); })));
    }
    function readingForm(pt, texts) {
      const wave = pt.mode === 'onda', u = UI.unit(pt.mode);
      const v = wave ? input({ maxlength: 120, 'data-cuenta': 'medir', placeholder: 'Ej. pulso de 0 a 5 V, 3 ms', 'aria-label': 'Descripción de la forma de onda' }) : input({ type: 'number', step: 'any', inputmode: 'decimal', placeholder: '0.00', 'data-cuenta': 'medir', 'aria-label': 'Valor medido en' + (u || ' unidades'), class: 'in in-big' });
      let state = 'buena';
      const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Estado de la placa medida' });
      const drawSeg = () => { clear(seg); [['buena', 'Placa buena'], ['falla', 'Placa con falla']].forEach(([k, t]) => seg.append(h('button', { type: 'button', 'aria-pressed': String(state === k), onclick: () => { state = k; drawSeg(); } }, t))); };
      drawSeg();
      const err = h('div', { role: 'alert' }), go = btn('Guardar', { kind: 'primary', type: 'submit' });
      return h('form', { class: 'reading', onsubmit: async e => {
        e.preventDefault(); clear(err);
        const payload = { pointId: pt.id, state }; if (wave) payload.text = v.value.trim(); else if (v.value.trim() !== '') payload.value = Number(v.value);
        const list = Ficha.checks({ kind: 'lectura', payload }, Object.assign({}, b, { confidential: false }), []);
        if (!Ficha.ready(list)) { err.append(UI.checkList(list)); v.focus(); return; }
        go.disabled = true;
        const ok = await run(() => UI.sendContrib(b, 'lectura', payload, ''), scope() === 'publica' ? 'Lectura compartida: falta que otros la confirmen' : 'Lectura guardada');
        go.disabled = false; if (!ok) return;
        show('placa'); const next = body.querySelector('.point.on input'); if (next) next.focus({ preventScroll: true });
      } }, h('div', { class: 'reading-row' }, h('div', { class: 'reading-in' }, v, u && h('span', null, u.trim())), go), seg, err,
        texts.length ? h('p', { class: 'hint' }, 'Última descripción: ' + String(texts[texts.length - 1].payload.text)) : null,
        h('div', { class: 'row row-tight' }, btn('Conversación de este punto', { small: true, kind: 'quiet', on: () => show('conversacion') }), btn('Copiar enlace al punto', { small: true, kind: 'quiet', on: () => copyLink(pt) }), scope() === 'publica' ? btn('Proponer mejora', { small: true, kind: 'quiet', on: () => UI.improveDialog({ board: b, point: pt }) }) : null));
    }

    /* ----- Ficha de datos: el valor es lo que se mira ----- */
    let file = null, rows = [], what = '', netShown = 80, partShown = 80, mine = {};
    const mineKey = 'placalab-mio-' + b.id, MODES = ['diodo', 'V', 'ohm', 'F', 'Fs', 'cont', 'A', 'Aca', 'Vca', 'Hz', 'pct', 'C'].map(k => [k, k === 'Fs' ? 'Capacitancia, desoldado' : Diario.INFO[k].n, k === 'ohm' ? ' Ω' : ' V']), COMUNES = ['diodo', 'V', 'ohm'];
    try { mine = JSON.parse(localStorage.getItem(mineKey) || '{}') || {}; } catch (e) { mine = {}; }
    Object.keys(mine).forEach(k => { if (!mine[k] || typeof mine[k].raw !== 'string' || !Diario.MODES[mine[k].mode]) delete mine[k]; });
    function withFile(fn) {
      if (file) { fn(); return; }
      const wait = h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Cargando los valores…'); body.append(wait);
      Api.file(b).then(f => {
        file = { nets: Array.isArray(f.nets) ? f.nets : [], parts: Array.isArray(f.parts) ? f.parts : [], guides: Array.isArray(f.guides) ? f.guides : [], how: typeof f.how === 'string' ? f.how : '' };
        const m = new Map();
        file.nets.forEach(n => { if (!n || typeof n.net !== 'string') return; const r = m.get(n.net) || { net: n.net, notes: [] }; if (n.mode === 'nota') r.notes.push(String(n.text || n.note || '')); else { r[n.mode] = Taller.better(r[n.mode], n); [n.note].forEach(x => { if (x && !r.notes.includes(String(x))) r.notes.push(String(x)); }); } m.set(n.net, r); });
        const rail = r => /^PP/i.test(r.net) ? 0 : 1;
        rows = [...m.values()].sort((a, c) => rail(a) - rail(c) || a.net.localeCompare(c.net, 'en', { numeric: true }));
        if (wait.isConnected) { wait.remove(); fn(); }
      }, e => { if (wait.isConnected) wait.replaceWith(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); });
    }
    const shown = n => n && Number.isFinite(n.value) ? UI.val(n.value) : n && n.text ? String(n.text) : null;
    /* Todo lo que se puede buscar en la placa, en dos listas: componentes y mediciones */
    function comps() {
      const out = [], d = data(), seen = new Set(), ya = new Set();
      (stage.photos || []).forEach((ph, i) => ph.marks.forEach((m, k) => { if (m.comp && ya.has(m.comp)) return; if (m.comp) ya.add(m.comp); if (m.red || (ph.chip && seen.has(ph.doc) && (!m.comp || UI.pnKey(m.t) === UI.pnKey(ph.chip)))) return; if (m.doc) seen.add(m.doc.id); if (ph.chip) seen.add(ph.doc); out.push({ name: m.tierra ? 'Tierra' : m.t, sub: [m.tierra ? 'Punto para la punta de tierra' : m.red ? 'Punto de medición' : '', m.what, m.maker, ph.chip ? 'Foto de cerca' : '', m.status === 'revision' ? 'por validar' : ''].filter(Boolean).join(' · '), mala: m.mala, defecto: m.defecto, n: m.tierra ? 0 : (file ? chipItems(m).length : 0) + Object.keys(m.vals || {}).length, chip: i + '.' + k, doc: m.doc || (ph.chip && !ph.zona && !m.comp ? { url: ph.url } : null), pic: m.pic, go: () => stage.showPhoto(i, k) }); }));
      (b.docs || []).filter(x => x.chip && !seen.has(x.id) && /^\/api\/docs\/[\w-]{1,40}$/.test(x.url || '')).forEach(x => out.push({ name: x.chip, sub: 'Foto de cerca, sin ubicar en la placa', doc: x, go: () => { const pn = partes[UI.pnKey(x.chip)]; dialog({ title: x.chip, wide: true, body: h('img', { class: 'doc-img', src: x.url, alt: 'Chip ' + x.chip }), actions: pn ? [{ label: 'Cerrar' }, { label: 'Esquema y hoja', kind: 'primary', value: 'pieza' }] : undefined }).then(r => { if (r === 'pieza') pieza({ t: x.chip, doc: x, terms: [] }); }); } }));
      if (d) d.parts.filter(x => x.pads.length && !/\*/.test(x.ref)).sort((a, c) => (/^(U|IC)\d/.test(c.ref) ? 1 : 0) - (/^(U|IC)\d/.test(a.ref) ? 1 : 0) || a.ref.localeCompare(c.ref, 'en', { numeric: true })).forEach(x => out.push({ name: x.ref, sub: x.val || x.fp, more: x.mpn, go: () => stage.select(x, null, true) }));
      if (file) { const by = new Map(); file.parts.forEach(x => { if (!Array.isArray(x) || !x[0]) return; const o = by.get(x[0]) || {}; o[x[1]] = x[2]; by.set(x[0], o); }); [...by].sort((a, c) => a[0].localeCompare(c[0], 'en', { numeric: true })).forEach(([ref, o]) => out.push({ name: ref, sub: [o.v, o.r, o.p && 'encapsulado ' + o.p].filter(Boolean).join(' · ') })); }
      return out;
    }
    const compRow = c => c.go ? h('button', { type: 'button', class: 'fila' + (c.chip && c.chip === chipOn ? ' on' : ''), 'data-chip': c.chip || null, onclick: () => { found(); c.go(); } }, c.doc || c.pic ? h('img', { src: c.doc ? c.doc.url + '/mini' : c.pic, alt: '', loading: 'lazy' }) : null, h('b', null, c.name), h('small', null, c.mala ? [UI.badge(c.defecto || 'Dañada', 'bad'), ' '] : null, c.sub || '', c.n ? h('span', { class: 'cuantas' }, c.n + (c.n === 1 ? ' valor' : ' valores')) : null)) : h('div', { class: 'fila' }, h('b', null, c.name), h('small', null, c.sub || ''));
    /* ----- Medir: lo que debe dar, lo que te dio y qué significa ----- */
    const got = m => m ? Diario.value(m.raw, m.mode) : null, persist = () => { try { localStorage.setItem(mineKey, JSON.stringify(mine)); } catch (e) { /* sin almacenamiento local */ } };
    const expText = it => !it.exp ? '' : Number.isFinite(it.exp.min) ? UI.val(it.exp.min) + ' a ' + UI.val(it.exp.max) + it.u : Number.isFinite(it.exp.value) ? COMUNES.includes(it.mode) ? UI.val(it.exp.value) + it.u : Diario.show({ mode: it.mode, value: it.exp.value }) : String(it.exp.text || '');
    const lecturas = pid => contribs().filter(c => c.kind === 'lectura' && c.payload.pointId === pid), porValidar = () => UI.toValidate().filter(c => c.boardId === b.id);
    const confirmed = (pid, mode) => { if (!b.public) return null; const l = lecturas(pid).filter(c => c.status === 'publicado'); if (!l.length) return null; const m = Ficha.consensus({ id: pid }, l); return m.people ? m : null; };
    /* Una red da un renglón por tipo de medición. Si nadie midió el voltaje, vale el que dice su nombre. */
    const itemsOf = r => MODES.map(([mode, label, u]) => {
      const n = r[mode], base = { key: r.net + '|' + mode, name: r.net, mode, label, u, pid: Taller.pid(r.net, mode, n && !Taller.altered(n) ? n.cond : '') }, ok = confirmed(base.pid, mode);
      if (ok) return Object.assign(base, { exp: { value: ok.median }, src: 'Confirmado por ' + ok.people + (ok.people === 1 ? ' persona' : ' personas') });
      if (n && Taller.altered(n)) return Object.assign(base, { exp: null, src: shown(n) + ' con otra condición: ' + n.cond });
      if (n) return Object.assign(base, { exp: { value: n.value, text: n.text }, src: n.cond ? 'Condición: ' + n.cond : '' });
      const nom = mode === 'V' ? Taller.nominal(r.net) : null; return nom === null ? (!COMUNES.includes(mode) && lecturas(base.pid).some(c => c.status === 'revision') ? Object.assign(base, { exp: null, src: 'Por validar' }) : null) : Object.assign(base, { exp: { value: nom }, nominal: true, src: 'Por el nombre de la red' });
    }).filter(Boolean);
    /* Una sola fila por punto: valor, y debajo qué dice la comunidad */
    const say = it => { const v = got(mine[it.key]); return v ? Object.assign({ raw: Diario.show(Object.assign({ mode: it.mode }, v)) }, Taller.verdict(it.mode, it.exp, v, it.name)) : null; };
    function comLine(it) {
      if (!it.pid || !b.public) return null; const l = lecturas(it.pid).filter(c => c.status !== 'devuelto'); if (!l.length) return null; const p = l.filter(c => c.status === 'revision'), d = p.filter(c => c.voz && c.voz.no).length;
      return h('button', { type: 'button', class: 'com', onclick: () => verLecturas(it) }, l.length - p.length ? (l.length - p.length) + (l.length - p.length === 1 ? ' confirmada' : ' confirmadas') : null, l.length - p.length && p.length ? ' · ' : null, p.length ? h('b', null, p.length + ' por validar') : null, d ? ' · ' + d + ' en duda' : null, icon('right', 16));
    }
    function verLecturas(it) {
      const box = h('div', { class: 'lecturas' }), paint = () => { clear(box); const l = lecturas(it.pid).sort((a, c) => c.created - a.created), live = l.filter(c => c.status !== 'devuelto'), no = l.filter(c => c.status === 'devuelto'); live.forEach(c => box.append(UI.readingCard(c, () => { refresh(); paint(); }))); if (no.length) box.append(h('details', null, h('summary', null, 'Rechazadas (' + no.length + ')'), no.map(c => UI.readingCard(c, () => { refresh(); paint(); })))); if (!l.length) box.append(h('p', { class: 'none' }, 'Ya no hay lecturas de este punto.')); };
      paint(); dialog({ title: it.name, body: box }).then(() => { if (tab === 'placa') drawMain(); else show(tab); });
    }
    function medRow(it, after) {
      const out = h('p', { class: 'dicho', role: 'status' }), m0 = mine[it.key];
      const inp = h('input', { class: 'in', type: 'text', inputmode: 'decimal', enterkeyhint: 'next', autocomplete: 'off', maxlength: 14, placeholder: 'Mide', 'data-cuenta': 'medir', 'aria-label': 'Tu medición en ' + it.name + ', ' + it.label.toLowerCase(), value: m0 ? m0.raw : '' });
      const paint = () => { const s2 = say(it), bad = inp.value.trim() && !s2; box.dataset.nivel = s2 ? s2.level : ''; out.textContent = bad ? (COMUNES.includes(it.mode) ? 'Escribe un número, por ejemplo 0.452, o OL' : it.mode === 'cont' ? 'Escribe pita o no pita' : 'Escribe el número con su unidad, por ejemplo ' + Diario.INFO[it.mode].ej + ' ' + Diario.INFO[it.mode].u[0]) : s2 ? Taller.WORD[s2.level] + '. ' + s2.why : ''; };
      const put = () => { const raw = inp.value.trim(); if (!raw) delete mine[it.key]; else mine[it.key] = { raw, mode: it.mode, name: it.name, ref: it.ref, pin: it.pin, chip: it.chip, pid: it.pid }; persist(); paint(); drawBar(); if (after) after(); };
      inp.addEventListener('input', put);
      inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const all = [...body.querySelectorAll('.medir input')], next = all[all.indexOf(inp) + 1]; if (next) next.focus(); else inp.blur(); });
      const ol = it.mode === 'V' ? null : h('button', { type: 'button', class: 'ol', 'data-cuenta': 'medir', 'aria-label': 'Marcar abierto, OL', onpointerdown: e => e.preventDefault(), onclick: () => { inp.value = 'OL'; put(); } }, 'OL');
      const box = h('div', { class: 'medir' }, h('div', { class: 'medir-n' }, h('b', null, it.title || it.name), it.src ? h('small', null, it.src) : null), h('div', { class: 'medir-e' }, h('small', null, it.nominal ? 'Nominal' : 'Debe dar'), h('b', null, expText(it) || 'Sin valor')), h('div', { class: 'medir-i' }, inp, ol), out, comLine(it));
      if (it.sel) box.classList.add('sel'); paint(); return box;
    }
    function netRow(r) {
      const its = itemsOf(r), notes = r.notes.filter(Boolean), sum = h('small', { class: 'mio' });
      const paint = () => { const s2 = its.map(say).find(Boolean); sum.textContent = s2 ? 'Tú: ' + s2.raw + ' · ' + Taller.WORD[s2.level] : ''; sum.className = 'mio ' + (s2 ? { bien: 'near', fuera: 'far' }[s2.level] || '' : ''); }; paint();
      const where = places.get(r.net) || [], dondeBox = h('div', { class: 'donde' });
      const det = h('details', { class: 'fila-med', 'data-net': r.net, open: openNet ? r.net === openNet : !!q.value.trim() && UI.norm(r.net) === UI.norm(q.value.trim()), ontoggle: e => { if (!e.currentTarget.isConnected) return; if (e.currentTarget.open) { body.querySelectorAll('.fila-med[open]').forEach(x => { if (x !== e.currentTarget) x.open = false; }); netOn = r.net; drawDonde(r.net, dondeBox); goNet(r.net); } else if (netOn === r.net) { netOn = ''; if (stage.view.lit) { stage.view.lit = null; stage.view.fit(); } } } }, h('summary', { class: 'fila' }, h('b', null, r.net, where.length ? h('span', { class: 'con-lugar', title: 'Ubicada en la foto' }, icon('lugar', 16), h('span', { class: 'sr' }, 'Ubicada en la foto')) : null), h('span', { class: 'vals' }, its.filter(x => x.exp).slice(0, 2).map(x => h('span', null, h('i', null, x.nominal ? 'Nominal' : x.label), expText(x)))), sum),
        h('div', { class: 'med-abierta' }, dondeBox, its.map(x => medRow(Object.assign({}, x, { title: x.label }), paint)), notes.length ? h('p', { class: 'hint' }, notes.join(' · ')) : null)); return det;
    }
    /* Dónde está cada medición: punto marcado, terminal con ese nombre o, si no, el componente al que llega */
    let places = new Map(), netOn = '', openNet = '';
    function mapNets() {
      const known = new Set(rows.map(r => r.net)), add = (n, x) => { if (!known.has(n)) return; const l = places.get(n) || []; l.push(x); places.set(n, l); }, ya = new Set(); places = new Map();
      (stage.photos || []).forEach((ph, i) => ph.marks.forEach(m => { if (m.eco) ya.add(m.comp); else if (ph.zona && ya.has(m.comp)) return; if (m.red) add(m.red, { i, m, how: 0 }); (m.terms || []).forEach(p => { if (p[3]) add(p[3], { i, m, how: 1 }); }); (m.nets || []).forEach(n => add(n, { i, m, how: 2 })); }));
      places.forEach(l => l.sort((a, c) => a.how - c.how || (a.m.nets || []).length - (c.m.nets || []).length));
    }
    /* Si hay punto exacto se va a él; si no, se iluminan los componentes de esa cara */
    const spots = net => { const l = places.get(net) || [], a = l[0]; return a ? l.filter(x => x.i === a.i && (a.how === 2 ? x.how === 2 : x.how < 2)) : []; };
    function goNet(net, only) { const l = only ? [only] : spots(net); if (l.length && stage.photos) stage.light(l[0].i, l.map(x => x.m)); else if (stage.view.lit) { stage.view.lit = null; stage.view.fit(); } }
    function drawDonde(net, box) {
      const l = places.get(net) || [], a = l[0], set = btn(a ? 'Marcar el punto exacto' : 'Marcar dónde está', { small: true, icon: 'lugar', on: () => marcar({ red: net }) }); clear(box);
      if (!stage.photos || !stage.photos.length) return;
      if (a && a.how < 2) { const c = a.m.red && Api.one('contribs', a.m.comp); box.append(h('p', null, icon('lugar', 18), h('span', null, a.m.red ? 'Señalada en la foto' : ['En ', h('b', null, a.m.t), ', señalado en la foto'], a.m.status === 'revision' ? ', por validar.' : '.')), c ? UI.markCard(c, () => { refresh(); UI.refreshChrome(); stage.refreshMarks(UI.photosOf(b)); mapNets(); drawDonde(net, box); goNet(net); }) : null); return; }
      if (a) { box.append(h('p', null, icon('lugar', 18), h('span', null, l.length === 1 ? 'Llega a ' : 'Llega a estos componentes: ', l.map((x, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'linkb', onclick: () => goNet(net, x) }, x.m.t), x.m.what && l.length < 3 ? ' (' + x.m.what[0].toLowerCase() + x.m.what.slice(1) + ')' : null]), '. Según el nombre de la red.')), canMark() ? set : null); return; }
      box.append(h('p', null, h('span', null, 'Nadie ha señalado dónde está. Si la conoces, márcala y le sirve a todos.')), canMark() ? set : null);
    }
    /* Hoja de un chip: primero con la placa apagada, luego encendida, como se trabaja en el banco */
    const chipItems = m => { const by = new Map(rows.map(r => [r.net, r])), nets = (m.nets || []).map(n => by.get(n)).filter(Boolean).flatMap(itemsOf).filter(x => x.exp), pins = (m.pins || []).map(x => ({ key: m.t + '.' + x.pin + '|V', name: x.name + ' en ' + m.t, title: x.name + ' · terminal ' + x.pin, ref: m.t, pin: x.pin, chip: m.t, mode: 'V', pid: 'c:' + m.t + '.' + x.pin + '|V', u: ' V', label: 'Voltaje', exp: x, src: x.nota || '', sheet: true })); return pins.concat(nets); };
    /* Fallas: la pieza se busca por su clave, en la foto grande si se puede */
    const marcaDe = k => { const d = data(), x = d && d.parts.find(z => Diario.claveDe({ t: z.ref }) === k); if (x) return { x, m: cadMark(x) }; let r = null; (stage.photos || []).forEach((f, i) => f.marks.forEach((m, j) => { if (!m.red && !m.tierra && Diario.claveDe(m) === k && (!r || (r.chip && !f.chip))) r = { i, j, m, chip: !!f.chip }; })); return r; };
    const fallas = UI.conFallas(b) ? UI.fallas({ board: () => b, cambio: () => { refresh(); drawMain(); }, info: k => { const r = marcaDe(k); return r ? { t: r.m.t, what: r.m.what } : null; }, mide: f => UI.mideFalla(b, f),
      valores: k => { const r = marcaDe(k); if (!r || r.x) return []; const l = [...termItems(r.m).filter(z => !z.gnd), ...chipItems(r.m)].filter(z => z.exp && ['diodo', 'V'].includes(z.mode)); const m = l.some(z => z.mode === 'diodo') ? 'diodo' : 'V'; return l.filter(z => z.mode === m && Number.isFinite(z.exp.value !== undefined ? z.exp.value : z.exp.min)).sort((a, c) => /^PP/.test(c.name) - /^PP/.test(a.name)).map(z => { /* Lo que la gente midió ahí en placas con falla */ const x = lecturas(z.pid || z.key).filter(c => c.payload.state === 'falla' && c.status !== 'devuelto' && Number.isFinite(c.payload.value)).map(c => c.payload.value).sort((p, q) => p - q), u = x.length ? UI.val(x[0]) + (x[x.length - 1] !== x[0] ? ' a ' + UI.val(x[x.length - 1]) : '') + ' V' : ''; return [z.name.replace(' en ' + r.m.t, ''), expText(z) + (m === 'diodo' ? ' en diodo' : ''), u]; }).sort((a, c) => !!c[2] - !!a[2]); },
      ver: async k => { const r = marcaDe(k); if (!r) return; if (innerWidth < 821) window.scrollTo(0, 0); if (r.x) stage.select(r.x, null, true); else await stage.light(r.i, [r.m]); }, abre: k => { const r = marcaDe(k); if (!r) return; found(); if (r.x) stage.select(r.x, null, true); else stage.showPhoto(r.i, r.j); } }) : null;
    const chipNow = () => { const [i, k] = chipOn.split('.'), ph = chipOn && stage.photos && stage.photos[i]; return ph ? ph.marks[k] || null : null; };
    let chipMode = '', chipShown = 12, chipHoja = false;
    /* Terminales marcadas por la gente: valor de fuente confiable, luego el confirmado, luego nada */
    const termItems = m => {
      const seen = new Set(), T = (m.terms || []).filter(p => !seen.has(p[0]) && seen.add(p[0])), on = stage.view.pinOn, know = infoOf(m);
      return T.flatMap(p => MODES.filter(([k], i) => i < 2 || lecturas('m:' + m.comp + '.' + p[0] + '|' + k).some(c => c.status !== 'devuelto')).map(([mode, label, u]) => { const pid = 'm:' + m.comp + '.' + p[0] + '|' + mode, v0 = mode === 'V' ? (m.vals || {})[p[0]] : null, ok = confirmed(pid, mode), kn = know.get(p[0]), nm = (kn && kn.name) || p[3] || (v0 && v0.name) || 'Terminal ' + p[0], maybe = mode === 'V' && kn && !kn.firme && Number.isFinite(kn.min) ? 'La hoja dice ' + UI.val(kn.min) + ' a ' + UI.val(kn.max) + ' V, por validar' : '', gnd = Taller.esTierra(nm);
        return { key: pid, pid: b.public && !/^[un]:/.test(String((stage.photos[stage.pi] || {}).doc)) ? pid : null, name: nm + ' en ' + m.t, named: !!kn, title: nm + (/^P\d+$/.test(p[0]) ? '' : nm !== 'Terminal ' + p[0] ? ' · pin ' + p[0] : ''), ref: m.t, pin: p[0], chip: m.t, mode, label, u, sel: on === p[0], gnd, exp: v0 ? v0 : ok ? { value: ok.median } : null, src: gnd ? 'Es tierra: aquí va la otra punta' : v0 ? v0.nota || 'Hoja de datos' : ok ? 'Confirmado por ' + ok.people + (ok.people === 1 ? ' persona' : ' personas') : maybe }; }))
        .filter(x => x.sel || !x.gnd && (T.length <= 10 || x.named || x.exp || mine[x.key] || lecturas(x.key).length)).sort((a, c) => (c.sel ? 1 : 0) - (a.sel ? 1 : 0));
    };
    /* Dónde tomar la tierra: en el mismo chip, en el punto marcado más cercano o, si no hay, cómo encontrarla */
    function tierra(m, mode) {
      const box = h('div', { class: 'tierra' }, icon('tierra', 20)), marks = (stage.photos && stage.photos[stage.pi] || {}).marks || [], reach = p => Math.max(Math.abs(p[1]), Math.abs(p[2])) > .3, own = (m.terms || []).filter(p => Taller.esTierra(p[3]) && reach(p)), g = marks.filter(x => x.tierra).sort((a, c) => Math.hypot(a.at[0] - m.at[0], a.at[1] - m.at[1]) - Math.hypot(c.at[0] - m.at[0], c.at[1] - m.at[1]))[0];
      const see = (at, t) => h('button', { type: 'button', class: 'linkb', onclick: () => { const v = stage.view, pts = [at, m.at], w = Math.abs(at[0] - m.at[0]) + m.w * 1.5, hh = Math.abs(at[1] - m.at[1]) + m.h * 1.5; v.k = Math.min(v.w / w, v.h / hh, v.k0 * 12) * .85; v.x = v.w / 2 - v.k * (pts[0][0] + pts[1][0]) / 2; v.y = v.h / 2 - v.k * (pts[0][1] + pts[1][1]) / 2; v.moved = true; v.draw(); if (innerWidth < 821) window.scrollTo(0, 0); } }, t);
      box.append(h('div', null, h('b', null, Taller.puntas(mode) + '. '), own.length ? ['Tierra en ' + (own.every(p => /^P\d+$/.test(p[0])) ? 'el punto ' : own.length === 1 ? 'la terminal ' : 'las terminales ') + [...new Set(own.map(p => p[0]))].slice(0, 4).join(', ') + ' de este chip, en verde.', g ? [' También en ', see(g.at, g.what || 'el punto marcado'), '.'] : null]
        : g ? ['Tierra más cercana: ', see(g.at, g.what || 'punto verde en la foto'), g.status === 'revision' ? ', por validar. Comprueba continuidad.' : '.']
          : ['Tierra: un tornillo, un blindaje o la carcasa de un conector. Comprueba que pite contra el negativo de la batería. ', canMark() ? h('button', { type: 'button', class: 'linkb', onclick: () => marcar({ tierra: true }) }, 'Marcarla en la foto') : null])); return box;
    }
    /* Quien lo ve puede confirmarlo, agregarle puntos o, si es suyo, corregirlo */
    function markTools(m) {
      const c = m.comp && Api.one('contribs', m.comp), again = () => { refresh(); UI.refreshChrome(); const id = m.comp; reMark(id); }, row = h('div', { class: 'row row-tight' });
      if (!c) { if (canMark() && !m.tierra && !m.red) row.append(btn('Marcar sus terminales', { icon: 'pencil', on: () => marcar({ pre: m }) })); body.append(row); return; }
      body.append(UI.markCard(c, again)); const alone = c.mine && !(c.voz && (c.voz.si || c.voz.no || c.voz.revisor));
      if (!m.tierra && !m.red) row.append(btn('Agregar punto', { small: true, icon: 'plus', on: () => newPin(m) }));
      if (alone) row.append(m.tierra || m.red ? null : btn('Corregir', { small: true, on: () => marcar({ pre: m }) }), btn('Quitar', { small: true, on: async () => { if (await dialog({ title: '¿Quitar ' + (m.tierra ? 'este punto de tierra' : m.red ? 'este punto de ' + m.red : m.t) + '?', body: 'También se quitan las lecturas que compartiste en él.', actions: [{ label: 'Cancelar' }, { label: 'Quitar', kind: 'primary', value: true }] }) && await UI.act(() => Api.act('DELETE', '/api/contribs/' + enc(c.id)), 'Marca quitada')) { m.comp = null; stage.pickMark(-1); again(); } } }));
      body.append(row);
    }
    function newPin(m) {
      show('marcar'); root.classList.add('marcando'); markB.hidden = true; const v = stage.view; body.append(h('div', { class: 'hoja-t' }, h('div', null, h('h2', null, 'Nuevo punto en ', m.t)), UI.iconBtn('x', 'Cancelar', () => { show('placa'); })), h('p', { class: 'marca-paso' }, 'Toca en la foto dónde se mide.'));
      marker = { reset() { show('placa'); }, stop() { stage.tap = null; } };
      stage.tap = async at => { const p = Encapsulado.quitar(m, at); if (p.some(x => Math.abs(x) > 6)) { toast('Ese punto está muy lejos de ' + m.t, 'bad'); return; } v.gnd = null; const name = input({ maxlength: 40, placeholder: 'Ej. salida de 3.3 V, GND' }); let r = null;
        const ok = await dialog({ title: 'Punto en ' + m.t, body: h('div', { class: 'form' }, field('¿Qué es ese punto?', name)), actions: [{ label: 'Cancelar' }, { label: 'Guardar punto', kind: 'primary', before: async () => { if (name.value.trim().length < 2) { name.focus(); return false; } r = await UI.act(() => Api.act('POST', '/api/marks/' + enc(m.comp) + '/points', { name: name.value.trim(), x: p[0], y: p[1] }), 'Punto agregado'); return !!r; } }] });
        if (ok) { refresh(); show('placa'); reMark(m.comp); } };
    }
    /* Lugar de una medición en la foto que se está viendo: su terminal, o el punto que alguien señaló */
    const spotOf = (m, it) => { const t = (m.terms || []).find(p => it.pin ? p[0] === String(it.pin) : p[3] === it.name); if (t) return Encapsulado.poner(m, t); const r = ((stage.photos && stage.photos[stage.pi] || {}).marks || []).find(x => x.red && x.red === it.name); return r ? r.at : null; };
    /* Ubicar solo lleva la vista: al punto si alguien ya lo marcó o, si no, a la pieza donde está. Marcarlo es otra acción y siempre se pide aparte. */
    function llevar(m, red, row) {
      body.querySelectorAll('.medir-donde').forEach(x => x.remove()); stage.view.dot = null; const i = stage.view.boxes.indexOf(m), otro = (places.get(red) || []).find(x => x.how < 2); if (i >= 0) { stage.view.size(); stage.view.focusBox(i); }
      row.append(h('p', { class: 'medir-donde', role: 'status' }, 'Está en ', h('b', null, m.t), '. ', otro ? ['El punto exacto está marcado en otra parte. ', h('button', { type: 'button', class: 'linkb', onclick: () => goNet(red, otro) }, 'Ir al punto')] : ['Nadie ha marcado el punto exacto. ', canMark() ? h('button', { type: 'button', class: 'linkb', onclick: () => marcar({ red, chip: m }) }, 'Marcarlo') : null]));
    }
    const chipTags = (m, its) => { stage.view.tags = its.map(it => ({ it, at: spotOf(m, it) })).filter(x => x.at).map(({ it, at }) => ({ at, text: (got(mine[it.key]) && mine[it.key].raw) || (expText(it) || '').replace(/ [VΩ]$/, '') || (it.title || it.name).split(' · ')[0], ok: false })); stage.view.draw(); };
    /* Qué es la pieza y su hoja, siempre a la vista: es lo primero que se busca al repararla */
    const sabidas = new Map();
    function quien(m, pn, web, can) {
      if (m.toda && !m.t || ['capacitor', 'resistencia', 'bobina', 'diodo', 'conector'].includes(m.tipo) && !(pn && pn.sheet) && !web) return; const caja = h('div', { class: 'quien' }), k = UI.pnKey(m.t); body.append(caja); if (!/\d/.test(m.t) || k.length < 3) { caja.remove(); return; }
      const pinta = x => { const url = (pn && pn.sheet && pn.sheet.url) || web || (x && x.hoja) || ''; clear(caja).append(...[x && x.tipo ? h('p', { class: 'pza-t' }, h('b', null, x.tipo), h('i', null, x.bloque)) : null, x && x.datos.length ? h('dl', null, x.datos.slice(0, 4).map(d => h('div', null, h('dt', { title: d.n || '' }, d.s || d.n), h('dd', null, UI.valorCorto(d))))) : null,
        /^https:/.test(url) ? h('a', { class: 'quien-h', href: url, target: '_blank', rel: 'noopener noreferrer' }, icon('file', 20), h('span', null, h('b', null, 'Hoja de datos'), h('small', { translate: 'no' }, url.replace(/^https:\/\/(www\.)?/, '')))) : x === undefined ? null : h('div', { class: 'quien-no' }, h('span', null, x && x.buscada ? 'No la encontramos con el fabricante.' : 'Todavía no tenemos su hoja.'), can ? h('button', { type: 'button', class: 'linkb', onclick: () => editar(m, true) }, 'Agregar enlace') : null)].filter(Boolean)); };
      if (sabidas.has(k)) { pinta(sabidas.get(k)); return; } pinta(undefined); Api.get('/api/piezas/busca?q=' + enc(m.t)).then(r => { const x = r.items.find(i => UI.pnKey(i.name) === k) || null; sabidas.set(k, x); if (caja.isConnected) pinta(x); }, () => pinta(null));
    }
    /* Una acción principal y las demás en un renglón */
    function acciones(m, { can, web, pn, cer, ph1, gr }) {
      const a = (t, ic, on) => h('button', { type: 'button', class: 'acc', onclick: on }, icon(ic, 20), h('span', null, t)), l = [];
      if (can) l.push(a(m.toda ? 'Encerrar' : 'Editar', 'pencil', () => editar(m))); if (!m.solo) l.push(a('Esquema', 'chip', () => pieza(m))); if (cer) l.push(a('De cerca', 'plus', () => stage.showPhoto(...cer)));
      if (ph1.chip && !ph1.zona) { if (gr && gr[0] !== stage.pi) l.push(a('En la placa', 'lugar', () => stage.showPhoto(...gr))); else if (!gr && can && stage.photos.some(x => !x.chip)) l.push(a('Señalar', 'recuadro', async () => { const t = m.t, what = m.what, tipo = m.tipo; await stage.showPhoto(stage.photos.findIndex(x => !x.chip)); marcar({ sug: { t, what, tipo } }); toast('Encierra ' + t + ' en la placa'); })); }
      if (!b.unit && (can || b.public || b.mine)) l.push(a('Preguntar', 'chat', () => pedir(m)));
      body.append(h('div', { class: 'accs' }, can ? btn('Medir', { kind: 'primary', icon: 'pencil', cls: 'chip-medir', on: () => medir(m) }) : null, l.length ? h('div', { class: 'accs-l' }, l) : null));
    }
    function drawChip(m) {
      const hermanas = (stage.photos || []).flatMap(x => x.marks).filter(x => x !== m && x.comp && !x.red && !x.tierra && (x.cerca || m.cerca) && UI.pnKey(x.t) === UI.pnKey(m.t)), visto = new Set(), mk = [...(m.comp ? termItems(m) : []), ...hermanas.flatMap(termItems).filter(x => x.exp || lecturas(x.key).length)].filter(x => { const k = x.pin + '|' + x.mode; return !visto.has(k) && visto.add(k); }).filter(x => !(m.nets || []).some(n => x.name === n + ' en ' + m.t)), list = mk.concat(chipItems(m).filter(x => !(x.sheet && m.comp && (m.terms || []).some(p => p[0] === x.pin)))), count = k => list.filter(x => x.mode === k).length;
      const mode = count(chipMode) ? chipMode : (MODES.find(([k]) => list.some(x => x.mode === k && (x.exp || lecturas(x.key).length))) || MODES.find(([k]) => count(k)) || ['diodo'])[0], its = list.filter(x => x.mode === mode), web = /^https:\/\//.test((m.sheet || {}).url || '') ? m.sheet.url : null, pn = partes[UI.pnKey(m.t)], can = canMark();
      const pic = m.cerca ? null : m.doc ? m.doc.url : m.pic, off = () => { stage.pickMark(-1); stage.view.fit(); };
      body.append(h('div', { class: 'hoja-t' }, pic ? h('button', { type: 'button', class: 'hoja-pic', 'aria-label': 'Ampliar ' + m.t, onclick: () => { const i = m.doc ? stage.photos.findIndex(x => x.doc === m.doc.id) : -1; if (i >= 0) { stage.showPhoto(i, 0); if (innerWidth < 821) window.scrollTo(0, 0); } else dialog({ title: m.t, wide: true, body: h('img', { class: 'doc-img', src: pic, alt: m.t }), actions: [{ label: 'Cerrar' }, can ? { label: 'Medir', kind: 'primary', value: 'medir' } : null].filter(Boolean) }).then(x => { if (x === 'medir') medir(m); }); } }, h('img', { src: m.doc ? pic + '/mini' : pic, alt: '' })) : null,
        h('div', null, h('h2', null, m.red ? 'Punto de ' + m.red : m.tierra ? 'Punto de tierra' : m.t), h('small', null, [m.what, m.maker || (pn && pn.maker)].filter(Boolean).join(' · '))), h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Cerrar y ver todos', title: 'Ver todos', onclick: off }, icon('x', 22))));
      if (m.red) { stage.view.tags = null; const r = rows.find(x => x.net === m.red); body.append(h('div', { class: 'medidas' }, r ? itemsOf(r).map(x => medRow(Object.assign({}, x, { title: x.label }))) : null), tierra(m, 'diodo')); markTools(m); return; }
      if (m.tierra) { stage.view.tags = null; body.append(h('p', { class: 'hint' }, 'Aquí va la punta de tierra. En volts, la negra; en diodo, la roja.')); markTools(m); return; }
      const cer = stage.deCerca(m), ph1 = (stage.photos || [])[stage.pi] || {}, gr = ph1.chip ? m.comp ? stage.lugar(m.comp) : stage.enGrande(stage.pi, m) : null; quien(m, pn, web, can); acciones(m, { can, web, pn, cer, ph1, gr });
      const info = infoOf(m), conNombre = [...info.values()].filter(x => x.name), docs = !m.solo;
      if (docs) body.append(h('div', { class: 'seg dos-hojas', role: 'group', 'aria-label': 'Qué quieres ver' }, [[false, 'Mediciones', list.filter(x => x.exp || lecturas(x.key).length).length], [true, 'Documentación', conNombre.length]].map(([k, t, n]) => h('button', { type: 'button', 'aria-pressed': String(chipHoja === k), onclick: () => { chipHoja = k; drawMain(); if (innerWidth > 820) body.scrollTop = panel.scrollTop = 0; } }, t, n ? h('span', { class: 'count' }, n) : null))));
      if (docs && chipHoja) { documentacion(m, pn, info, conNombre, web, can); return; }
      const publicos = list.filter(x => x.exp || lecturas(x.key).length).length;
      if (can && m.comp && !m.tipo && !m.toda) body.append(UI.tipoLinea(m, r => { refresh(); drawHead(); reMark(r.id); }));
      if (fallas) body.append(h('button', { type: 'button', class: 'completar', onclick: () => fallas.agrega({ clave: Diario.claveDe(m) }) }, h('span', null, '¿Aquí estaba la falla?'), h('span', { class: 'accion' }, 'Avisar a los demás', icon('right', 18))));
      const enl = planos.enlaces(m); if (enl) body.append(enl); const hs = hilos.filter(t => t.comp && UI.pnKey(t.comp) === UI.pnKey(m.t) && !t.solved).slice(0, 3); hs.forEach(t => body.append(h('a', { class: 'aviso-val', href: '#/comunidad/hilo/' + enc(t.id) }, h('span', null, h('b', null, t.mine ? 'Tú preguntaste' : t.byName + (t.kind === 'pide' ? ' pide mediciones' : ' pregunta')), ': ' + t.title + (t.replies ? ' · ' + t.replies + (t.replies === 1 ? ' respuesta' : ' respuestas') : '')), icon('right', 18))));
      const uP = !m.tierra && !m.red && !m.toda && (b.unit || UI.unidadOn), uX = uP && ((Api.state && Api.state.units) || []).find(x => x.id === uP && (b.unit || x.boardId === b.id)); if (uX) body.append(h('div', { class: 'salud-chip' }, UI.saludPieza((uX.piezas || {})[Diario.claveDe(m)], async (e, d) => { if (await UI.guardaPieza(uX.id, Diario.claveDe(m), e, d, m.t)) { refresh(); reMark(m.comp || m); } }), b.unit ? null : h('small', null, 'Solo en tu proyecto ' + UI.unitTitle(uX))));
      if (list.length) if (m.solo) body.append(h('h3', { class: 'grupo' }, 'Sus mediciones', h('span', null, publicos || '')));
      if (list.length) {
        body.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Cómo está la placa' }, [['diodo', 'Apagada, en diodo'], ['V', 'Encendida, en volts'], ...MODES.slice(2).filter(([k]) => count(k)).map(([k, t]) => [k, t])].filter(([k]) => count(k) || (k === 'diodo' && !list.length)).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { chipMode = k; chipShown = 12; drawMain(); } }, t, count(k) ? h('span', { class: 'count' }, count(k)) : null))));
        chipTags(m, its); if (its.length) body.append(h('div', { class: 'medidas' }, its.slice(0, chipShown).map(x => { const at = spotOf(m, x), row = medRow(x), inp = row.querySelector('input'); if (at) { row.classList.add('ubicada'); inp.addEventListener('focus', () => { stage.view.dot = at; stage.view.draw(); }); row.querySelector('.medir-n').append(h('button', { type: 'button', class: 'linkb ubicar', onclick: () => { body.querySelectorAll('.medir-donde').forEach(z => z.remove()); stage.view.dot = at; stage.view.focus(at, 5); } }, icon('lugar', 15), 'Ubicar')); } else if (!x.pin && stage.photos && rows.some(r => r.net === x.name)) row.querySelector('.medir-n').append(h('button', { type: 'button', class: 'linkb ubicar', onclick: () => llevar(m, x.name, row) }, icon('lugar', 15), 'Ubicar')); return row; })), its.length > chipShown ? h('div', { class: 'more' }, btn('Mostrar las ' + its.length, { on: () => { chipShown = 999; drawMain(); } })) : null);
        else body.append(h('p', { class: 'none' }, 'No hay valores de este tipo.'));
        body.append(h('details', { class: 'chip-mas' }, h('summary', null, icon('tierra', 18), Taller.puntas(mode)), tierra(m, mode)));
      } else { stage.view.tags = null; body.append(h('p', { class: 'none' }, 'Nadie la ha medido todavía. Mídela tú o pídele sus mediciones a otros técnicos.')); }
      if (list.length) body.append(UI.invita('¿Tienes esta placa?', 'Guarda lo que midas y compáralo con estos valores.') || '');
      const c = m.comp && Api.one('contribs', m.comp); if (c && c.status === 'revision' && !c.mine) markVote(m, c);
      body.append(h('div', { class: 'chip-links' }, can && m.solo ? h('button', { type: 'button', class: 'linkb', onclick: () => editar(m, 'pn') }, 'Ponerle su número de parte') : null, b.unit ? null : h('button', { type: 'button', class: 'linkb', onclick: () => { sel = -1; quote = null; if (!draft.includes(m.t)) draft = m.t + ': ' + draft; show('conversacion'); const t = body.querySelector('.chat textarea'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } } }, 'Escribir en el chat'), c && c.mine ? h('button', { type: 'button', class: 'linkb', onclick: () => dialog({ title: m.t, body: h('div', { class: 'form' }, h('p', { class: 'hint' }, c.status === 'revision' ? 'Tú lo señalaste. Falta que otros lo confirmen.' : 'Tú lo señalaste.')), actions: [{ label: 'Cerrar' }, { label: 'Quitar de la placa', value: true }] }).then(async v => { if (v && await UI.act(() => Api.act('DELETE', '/api/contribs/' + enc(c.id)), 'Marca quitada')) { m.comp = null; stage.pickMark(-1); refresh(); UI.refreshChrome(); reMark(); } }) }, 'Quitar') : null));
      if ((m.nets || []).length) body.append(h('p', { class: 'hint' }, 'Los valores se ligan a esta pieza por el nombre de la red.'));
    }
    /* Documentación: lo que dice el fabricante. Nada de esto es una medición */
    function documentacion(m, pn, info, l, web, can) {
      stage.view.tags = null; stage.view.draw(); const onPin = n => { stage.view.pinOn = n; stage.view.draw(); if (innerWidth < 821) window.scrollTo(0, 0); }, sheet = pn && pn.sheet, conPn = !!(pn && (pn.pins.length || sheet)), otros = l.filter(x => !(pn && pn.pins.some(p => p.pin === x.pin))).map(x => ({ pin: x.pin, name: x.name, que: x.que || '', nota: x.hoja ? 'De la hoja de datos' : '' }));
      if (conPn) body.append(UI.partSheet(pn, { onPin, otros, abre: () => pieza(m, { hoja: true }), after: async () => { await loadPartes(); refresh(); drawMain(); } }));
      if (!sheet && web) body.append(h('div', { class: 'pn-doc' }, h('a', { href: web, target: '_blank', rel: 'noopener noreferrer' }, icon('file', 20), h('span', null, h('b', null, 'Hoja de datos'), h('small', null, new URL(web).hostname.replace(/^www\./, ''))))));
      if (otros.length && !conPn) body.append(UI.tablilla(otros, { onPin }));
      if (!l.length) body.append(h('p', { class: 'none' }, can ? 'Falta decir qué es cada pin. Pega el enlace de su hoja de datos y traemos la lista.' : 'Todavía no tiene lista de pines.'));
      if (can) body.append(h('div', { class: 'chip-dos' }, btn(l.length ? 'Editar documentación' : 'Traer sus pines', { kind: l.length ? '' : 'primary', icon: l.length ? 'pencil' : 'file', cls: 'chip-medir', on: () => editar(m, true) }), btn(sheet || web ? 'Esquema y hoja' : 'Ver la pieza', { icon: 'chip', cls: 'chip-medir', on: () => pieza(m) })));
    }
    let hilos = [], sitioP = null;
    /* Lo que la comunidad necesita de esta placa: una sola cosa a la vez, primero lo que alguien está esperando */
    function ponPedidos() {
      if (!sitioP || !b.public) return; const l = hilos.filter(t => t.kind === 'pide' && !t.solved && !t.mine && (!t.modos.length || t.faltan.length)), t = l[0], n = porValidar().length; clear(sitioP);
      if (t && canMedir()) sitioP.append(h('a', { class: 'aviso-val', href: '#/ficha/' + enc(b.id) + '/medir-hilo/' + enc(t.id) + (t.comp ? '/' + enc(t.comp) : '') }, h('span', null, h('b', null, t.byName + ' pide medir ' + (t.comp || 'esta placa')), t.faltan.length ? ': ' + UI.nombraModos(t.faltan) : ''), h('span', { class: 'accion' }, 'Medir', icon('right', 18))));
      else if (n) sitioP.append(h('button', { type: 'button', class: 'aviso-val', onclick: () => show('validar') }, h('span', null, h('b', null, n + (n === 1 ? ' aporte espera' : ' aportes esperan')), ' tu confirmación'), icon('right', 18)));
      if (l.length > 1) sitioP.append(h('a', { class: 'mios-mas', href: '#/comunidad/p/' + enc(b.id) }, 'Ver los ' + l.length + ' pedidos de esta placa'));
      root.classList.toggle('con-pedido', !!sitioP.childNodes.length);
    }
    const loadHilos = async () => { try { hilos = (await Api.get(url + '/comments')).temas || []; if (tab === 'placa' && chipNow() && hilos.length) drawMain(); else ponPedidos(); } catch (e) { hilos = []; } };
    /* Preguntar por una pieza: pedir mediciones concretas o abrir un hilo de lo que sea. Los dos quedan en el chat de esta placa. */
    async function pedir(m) {
      if (UI.pideCuenta('preguntar')) return;
      const F2 = ['V', 'diodo', 'ohm', 'F', 'cont', 'Hz'], on = new Set(['capacitor'].includes(m.tipo) ? ['F'] : ['V', 'diodo']); let que = 'pide', r = null;
      const cual = h('div', { class: 'seg', role: 'group', 'aria-label': 'Qué quieres hacer' }), seg = h('div', { class: 'med-tipos med-func', role: 'group', 'aria-label': 'Qué necesitas' }), titulo = input({ maxlength: 140, placeholder: 'Ej. ¿Alguien sabe qué número de parte lleva?' }), t = area({ rows: 3, maxlength: 1000 }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
      const fSeg = h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Qué necesitas saber?'), seg), fTit = field('¿De qué quieres hablar?', titulo), paint = () => {
        clear(cual).append(...[['pide', 'Pedir mediciones'], ['duda', 'Abrir un hilo']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(que === k), onclick: () => { que = k; err.hidden = true; paint(); } }, n))); fSeg.hidden = que !== 'pide'; fTit.hidden = que === 'pide'; t.placeholder = que === 'pide' ? 'Ej. mi placa no enciende y en el pin 3 me da 0.2 V' : 'Da el contexto que ayude a responderte';
        clear(seg).append(...F2.map(k => h('button', { type: 'button', 'aria-pressed': String(on.has(k)), onclick: () => { on.has(k) ? on.delete(k) : on.add(k); paint(); } }, UI.funcIcon(k), Diario.INFO[k].n)));
      }; paint(); const liga = UI.ligaProyecto(b), falla = x => { err.textContent = x; err.hidden = false; return false; };
      const ok = await dialog({ title: 'Preguntar por ' + m.t, body: h('div', { class: 'form' }, cual, fSeg, fTit, field('Cuenta tu caso (opcional)', t), liga.el, h('p', { class: 'hint' }, b.public ? 'Aparece en el chat de ' + (b.name || b.part) + ' y en Comunidad, con tu nombre.' : 'Solo lo ve tu taller.'), err),
        actions: [{ label: 'Cancelar' }, { label: 'Publicar', kind: 'primary', before: async () => {
          let title = titulo.value.trim(); if (que === 'pide') { const l = F2.filter(k => on.has(k)); if (!l.length) return falla('Elige al menos una medición.'); title = ('¿Quién puede medir ' + m.t + '? Necesito ' + UI.nombraModos(l)).slice(0, 140); }
          try { r = await Api.act('POST', url + '/temas', { kind: que, comp: m.t.slice(0, 60), title, text: t.value.trim(), modos: que === 'pide' ? F2.filter(k => on.has(k)) : undefined, unit: liga.valor() }); return true; } catch (e) { return falla(e.message); } } }] });
      if (ok && r) { if (que === 'duda') { UI.go('#/comunidad/hilo/' + enc(r.tema.id)); return; } toast('Pedido enviado. Ya está en el chat de esta placa.'); await loadHilos(); drawMain(); }
    }
    const markVote = (m, c) => body.append(UI.markCard(c, () => { refresh(); UI.refreshChrome(); reMark(m.comp); }));
    /* Lo escrito vive en este equipo hasta guardarlo en el diario */
    const bar = h('div', { class: 'guardar', hidden: true }); panel.append(bar);
    const pend = () => Object.keys(mine).filter(k => !mine[k].saved && got(mine[k]));
    const paraUnit = () => (UI.destino.de(b) || {}).unit || null;
    function drawBar() {
      const n = pend().length, done = Object.values(mine).filter(x => x.saved), wipe = btn('Empezar otra placa', { small: true, on: () => { mine = {}; persist(); drawMain(); } });
      clear(bar); bar.hidden = !n && !done.length; if (bar.hidden) return;
      if (n) bar.append(btn('Guardar ' + n + (n === 1 ? ' medición' : ' mediciones') + (paraUnit() ? ' en ' + UI.unitTitle(paraUnit()) : ' en un proyecto'), { kind: 'primary', on: saveMine }), shareN() ? btn('Compartir', { on: shareMine }) : null); else bar.append(h('a', { href: '#/diario/' + enc(done[done.length - 1].saved) + '/mediciones' }, 'Guardado. Ver el proyecto'), shareN() ? btn('Compartir ' + shareN(), { small: true, on: shareMine }) : null, wipe);
    }
    /* Compartir: la lectura sale con tu nombre y la comunidad la confirma o la rechaza */
    const shareable = () => b.public && !b.confidential ? Object.keys(mine).filter(k => mine[k].pid && !mine[k].shared && got(mine[k])) : [], shareN = () => shareable().length;
    async function shareMine() {
      let state = ''; const keys = shareable(), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Estado de la placa' }); if (!keys.length) return;
      const checks = keys.map(k => ({ k, box: h('input', { type: 'checkbox', checked: true }) })), drawSeg = () => { clear(seg); [['buena', 'Funciona bien'], ['falla', 'Tiene falla']].forEach(([k, t]) => seg.append(h('button', { type: 'button', 'aria-pressed': String(state === k), onclick: () => { state = k; err.hidden = true; drawSeg(); } }, t))); }; drawSeg(); let res = null;
      const ok = await dialog({ title: 'Compartir con la comunidad', body: h('div', { class: 'form' }, h('div', { class: 'field' }, h('label', null, '¿Cómo está la placa que mediste?'), seg), h('div', null, checks.map(({ k, box }) => h('label', { class: 'check' }, box, h('span', null, mine[k].name + ': ', h('b', null, Diario.show(Object.assign({ mode: mine[k].mode }, got(mine[k])))))))), h('p', { class: 'hint' }, 'Se ven tu nombre, el valor y el estado de la placa. Con dos confirmaciones quedan en la ficha. Tus proyectos siguen privados.'), err),
        actions: [{ label: 'Cancelar' }, { label: 'Compartir', kind: 'primary', before: async () => { const l = checks.filter(x => x.box.checked).map(x => x.k); const say2 = t => { err.textContent = t; err.hidden = false; return false; }; if (!state) return say2('Elige si la placa funciona bien o tiene falla.'); if (!l.length) return say2('Elige al menos una lectura.'); try { res = await Api.act('POST', url + '/readings', { state, items: l.map(k => Object.assign({ pointId: mine[k].pid }, got(mine[k]))) }); const de = new Map(); l.forEach((k, i) => { mine[k].shared = res.ids[i]; const { saved, rid } = mine[k]; if (saved && rid) de.set(saved, Object.assign(de.get(saved) || {}, { [rid]: res.ids[i] })); }); persist(); for (const [x, lecturas] of de) await Api.post('/api/units/' + enc(x) + '/publicado', { lecturas }); return true; } catch (e) { return say2(e.message); } } }] });
      if (!ok) return; refresh(); toast(res.sent + (res.sent === 1 ? ' lectura compartida' : ' lecturas compartidas') + (res.confirmed ? ', ' + res.confirmed + ' ya confirmadas' : '')); if (tab === 'placa') drawMain();
    }
    /* Trabajo en equipo sobre esta placa: qué está confirmado, qué espera tu voz y qué falta medir */
    function validar() {
      const all = contribs().filter(c => c.kind === 'lectura'), wait = porValidar(), ids = f => new Set(all.filter(f).map(c => c.payload.pointId)), okN = ids(c => c.status === 'publicado').size, again = () => { refresh(); UI.refreshChrome(); show('validar'); };
      const people = new Map(); all.filter(c => c.status === 'publicado').forEach(c => people.set(c.by, { name: UI.who(c), n: ((people.get(c.by) || {}).n || 0) + 1 }));
      const build = () => {
        const total = rows.reduce((a, x) => a + itemsOf(x).filter(y => y.exp).length, 0) || (b.points || []).length, have = ids(c => c.status !== 'devuelto');
        const inPhoto = (stage.photos || []).length ? rows.filter(r => (places.get(r.net) || []).length).length : 0, chips = (stage.photos || []).reduce((a, p) => a + p.marks.filter(m => !m.red && !m.tierra && !m.toda).length, 0);
        if (canMark()) body.append(h('p', { class: 'avance' }, h('b', null, chips), chips === 1 ? ' componente señalado en la foto' : ' componentes señalados en la foto'), h('div', { class: 'row' }, btn('Señalar un componente', { kind: 'primary', icon: 'plus', on: () => marcar() })), rows.length ? [h('p', { class: 'avance' }, h('b', null, inPhoto), ' de ' + rows.length + ' mediciones con lugar en la foto'), h('div', { class: 'bar' }, h('i', { style: 'width:' + inPhoto / rows.length * 100 + '%' }))] : null);
        body.append(h('p', { class: 'avance' }, h('b', null, okN), ' de ' + total + ' puntos confirmados por la comunidad'), h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.min(100, okN / Math.max(1, total) * 100) + '%' })));
        body.append(h('h3', { class: 'grupo' }, 'Esperan tu voz', h('span', null, wait.length)), wait.length ? [h('p', { class: 'hint' }, 'Confirma solo lo que hayas medido tú.'), h('div', { class: 'lecturas' }, wait.map(c => UI.readingCard(c, again, { name: m => h('b', null, m.name), see: c.kind === 'componente' ? async () => { show('placa'); const at = stage.lugar(c.id); if (at) await stage.showPhoto(...at); } : null })))] : h('p', { class: 'none' }, 'No hay lecturas de otros por validar en esta placa.'));
        const mineW = all.filter(c => c.mine && c.status !== 'publicado'); if (mineW.length) body.append(h('h3', { class: 'grupo' }, 'Tuyas en proceso', h('span', null, mineW.length)), h('div', { class: 'lecturas' }, mineW.map(c => UI.readingCard(c, again, { name: m => h('b', null, m.name) }))));
        const sinLugar = canMark() ? rows.filter(r => /^P[PN]/.test(r.net) && !(places.get(r.net) || []).length).slice(0, 6) : []; if (sinLugar.length) body.append(h('h3', { class: 'grupo' }, 'Falta decir dónde están'), h('div', { class: 'filas' }, sinLugar.map(r => h('button', { type: 'button', class: 'fila', onclick: () => marcar({ red: r.net }) }, h('b', null, r.net), h('span', { class: 'accion' }, icon('lugar', 18), 'Marcar')))));
        const falta = rows.flatMap(itemsOf).filter(x => x.exp && !have.has(x.pid) && (/^P[PN]/.test(x.name))).slice(0, 8);
        if (falta.length) body.append(h('h3', { class: 'grupo' }, 'Falta que alguien las mida'), h('div', { class: 'medidas' }, falta.map(x => medRow(Object.assign({}, x, { src: x.label + (x.src ? ' · ' + x.src : '') })))), h('div', { class: 'row' }, btn('Pedir ayuda en el chat', { icon: 'chat', on: () => { sel = -1; draft = '¿Alguien puede medir ' + falta.slice(0, 3).map(x => x.name).join(', ') + '?'; show('conversacion'); } })));
        if (people.size) body.append(h('h3', { class: 'grupo' }, 'Quiénes la construyen'), h('div', { class: 'filas' }, [...people.values()].sort((a, c) => c.n - a.n).slice(0, 10).map(x => h('div', { class: 'fila gente' }, h('b', null, x.name), h('small', null, x.n + (x.n === 1 ? ' lectura confirmada' : ' lecturas confirmadas'))))));
      };
      if (sheet) withFile(() => { mapNets(); build(); }); else build();
    }
    async function saveMine() {
      const keys = pend(); let unit = paraUnit(); if (!keys.length) return;
      if (!unit && !UI.enCurso(b).length) { unit = await UI.proyectoRapido(b); if (!unit) return; UI.destino.pon(b, { unit }); }
      if (!unit) { let d = null; const box = h('div', null); box.append(UI.eligeDestino(b, x => { d = x; box.closest('dialog').close(); }, { sinCom: true })); await dialog({ title: '¿De qué placa son?', body: box, actions: [{ label: 'Cancelar' }] }); if (!d) return; unit = d.unit; UI.destino.pon(b, d); }
      const items = keys.map(k => { const m = mine[k]; return { name: m.name, ref: m.pin ? m.ref : undefined, pin: m.pin, pointId: m.pid || undefined, mode: m.mode, raw: m.raw, sent: !!m.shared, lec: typeof m.shared === 'string' ? m.shared : undefined }; });
      try {
        const r = await Api.act('POST', '/api/units/' + enc(unit.id) + '/readings', { items }), nuevas = (r.readings || []).slice(-items.length); keys.forEach((k, i) => { if (mine[k]) { mine[k].saved = unit.id; mine[k].rid = (nuevas[i] || {}).id; } }); persist(); drawBar(); toast('Guardadas en «' + (unit.label || 'tu proyecto') + '»');
      } catch (e) { dialog({ title: 'No se guardaron las mediciones', body: String(e.message) + ' Lo que escribiste sigue aquí.' }); }
    }
    /* En el celular el teclado y la foto no caben juntos: la foto se aparta mientras escribes un valor */
    const typing = e => !!(e && e.matches && e.matches('.med-valor input, .med-form .in[aria-label^="Número"], .pin-f input, .medir input, .medir-libre input, .marcando .field input'));
    panel.addEventListener('focusin', e => { if (typing(e.target) && innerWidth < 821 && !root.classList.contains('buscando')) { root.classList.add('buscando'); requestAnimationFrame(() => e.target.scrollIntoView({ block: 'center' })); } });
    panel.addEventListener('focusout', e => { if (typing(e.target)) setTimeout(() => { if (!typing(document.activeElement)) root.classList.remove('buscando'); }, 150); });
    function drawMain(net) {
      openNet = typeof net === 'string' ? net : netOn; if (sheet && !file) { clear(body); withFile(() => { if (tab === 'placa') drawMain(); }); return; }
      drawBar(); mapNets(); const chip = chipNow(); if (chip) netOn = ''; if (chip) { clear(body); drawChip(chip); return; }
      clear(body); const words = UI.norm(q.value).split(/\s+/).filter(Boolean), hit = t => { const x = UI.norm(t); return words.every(w => x.includes(w)) || (Idioma.en && words.every(w => UI.norm(Idioma.t(t)).includes(w))); }, all = comps(), pts = b.points || [], nPie = b.unit ? (((Api.state && Api.state.units) || []).find(x => x.id === b.unit) || {}).count || 0 : UI.cuentaMedidas(UI.lecturasDe(b)), nMed = b.unit ? nPie : rows.length + pts.length + nPie;
      const listC = l => [l.slice(0, partShown).map(compRow), l.length > partShown ? h('div', { class: 'more' }, btn('Mostrar más (quedan ' + (l.length - partShown) + ')', { on: () => { partShown += 200; drawMain(); } })) : null];
      if (openNet) { const i = rows.findIndex(r => r.net === openNet); if (i >= netShown && !words.length) netShown = i + 20; if (typeof net === 'string') { what = 'med'; requestAnimationFrame(() => { const x = [...body.querySelectorAll('.fila-med')].find(y => y.dataset.net === net); if (x) x.scrollIntoView({ block: 'nearest' }); }); } }
      const listN = l => [l.slice(0, netShown).map(netRow), l.length > netShown ? h('div', { class: 'more' }, btn('Mostrar más (quedan ' + (l.length - netShown) + ')', { on: () => { netShown += 200; drawMain(); } })) : null];
      if (!words.length) body.append(h('div', { class: 'pn-movil' }, h('b', null, b.name || b.part), pnLine()));
      if (words.length) {
        const c = all.filter(x => hit([x.name, x.sub, x.more].join(' '))), n = rows.filter(r => hit(r.net)), pp = pts.map((x, k) => [x, k]).filter(([x]) => hit([x.name, x.ref, x.condition].join(' ')));
        const exact = x => UI.norm(x.name).startsWith(words[0]) ? 0 : 1; c.sort((a, z) => exact(a) - exact(z));
        const head2 = (t, k) => h('h2', { class: 'grupo' }, t, h('span', null, k));
        const k = Ficha.key(q.value), others = k.length >= 3 ? Api.all('boards').filter(x => x.id !== b.id && (Ficha.key(x.part + ' ' + (x.alias || '')).includes(k) || Ficha.key(x.name).includes(k))).slice(0, 5) : [], more = h('div', { class: 'filas' });
        const none = !c.length && !n.length && !pp.length; if (none) body.append(h('p', { class: 'none' }, '«' + q.value.trim() + '» no aparece en esta placa.'));
        /* El número de parte puede ser de otra placa o de un chip del catálogo: se llega desde aquí mismo */
        if (others.length) more.append(head2('Otras placas', others.length), ...others.map(x => h('a', { class: 'fila', href: '#/ficha/' + enc(x.id) }, h('b', null, x.name || x.part), h('small', null, [x.maker, areaOf(x)].filter(Boolean).join(' · ')))));
        if (!c.length && k.length >= 3) { const asked = q.value; Api.get('/api/components?q=' + enc(q.value.trim())).then(x => { const l = (x.items || []).filter(y => y.how !== 'texto').slice(0, 5); if (l.length && q.value === asked && more.isConnected) more.append(head2('Catálogo de componentes', l.length), ...l.map(y => h('a', { class: 'fila', href: '#/componentes/' + y.id }, h('b', null, y.name), h('small', null, [y.maker, y.terminales + ' terminales', y.how === 'parecido' && 'parecido, no exacto'].filter(Boolean).join(' · '))))); }, () => {}); }
        body.append(h('div', { class: 'filas' }, c.length ? [head2('Componentes', c.length), listC(c)] : null, n.length + pp.length ? [head2('Mediciones', n.length + pp.length), pp.map(([x, k]) => h('button', { type: 'button', class: 'fila', onclick: () => { found(); pick(k); } }, h('b', null, x.name), h('small', null, [x.ref, UI.modeName(x.mode)].filter(Boolean).join(' · ')))), listN(n)] : null), more);
        return;
      }
      if (!what && fallas && (p.fallas || b.fallas)) what = 'falla'; if (!what) what = all.some(x => x.chip) || !nMed ? 'comp' : 'med';
      body.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Qué ver' }, [...(fallas ? [['falla', 'Fallas', b.fallas || '']] : []), ['comp', 'Componentes', all.length], ['med', 'Mediciones', nMed]].map(([k, t, n]) => h('button', { type: 'button', 'aria-pressed': String(what === k), onclick: () => { what = k; drawMain(); } }, t, n === '' ? null : h('span', { class: 'count' }, n))), h('button', { type: 'button', class: 'seg-chat', onclick: () => { sel = -1; show('conversacion'); } }, 'Chat', b.talk ? h('span', { class: 'count' + (b.unread ? ' count-warn' : '') }, b.unread || b.talk) : null)));
      const rotas = all.filter(c => c.mala); if (rotas.length) body.append(h('div', { class: 'rotas' }, h('b', null, rotas.length === 1 ? '1 pieza dañada' : rotas.length + ' piezas dañadas', (x => x ? h('small', null, ' en ' + UI.unitTitle(x)) : null)(!b.unit && UI.misProyectos(b).find(x => x.id === UI.unidadOn))), h('div', { class: 'row row-tight' }, rotas.map(c => h('button', { type: 'button', onclick: () => { found(); c.go(); } }, c.name, c.defecto ? h('small', null, c.defecto) : null)))));
      if (what === 'falla') fallas.pinta(body);
      const mios = b.unit ? [] : UI.misProyectos(b); if (!b.unit) body.append(h('div', { class: 'mios' }, mios.slice(0, 2).map(x => h('div', { class: 'mio' }, icon('lock', 18), h('span', null, h('a', { href: '#/diario/' + enc(x.id) }, UI.unitTitle(x)), h('small', null, 'Tu proyecto · ' + (x.count === 1 ? '1 medición' : (x.count || 0) + ' mediciones'))), h('a', { class: 'btn btn-s', href: '#/ficha/' + enc(b.id) + (rows.length || pts.length ? '/revisar/' : '/medir/') + enc(x.id) }, 'Seguir midiendo'))), mios.length > 2 ? h('a', { class: 'mios-mas', href: '#/diario' }, 'Ver tus ' + mios.length + ' proyectos de esta placa') : null, btn('Nuevo proyecto con esta placa', { icon: 'plus', cls: 'mio-nuevo', on: () => UI.nuevoAqui(b, canMedir() && !!(stage.photos || stage.data)) })));
      if (what === 'falla') return;
      sitioP = h('div', { class: 'pedidos' }); body.append(sitioP); ponPedidos();
      if (b.public && !b.confidential && stage.photos && stage.photos.length && stage.photos.every(x => x.ref || x.chip)) body.append(h('button', { type: 'button', class: 'completar', onclick: photoForAll }, h('span', null, 'Falta una foto de frente para medir'), h('span', { class: 'accion' }, 'Subir la mía', icon('right', 18))));
      if (canMark() && b.public) { const n = rows.filter(r => (places.get(r.net) || []).length).length; body.append(h('button', { type: 'button', class: 'completar', onclick: () => what === 'med' && rows.length ? show('validar') : marcar() }, h('span', null, what === 'med' && rows.length ? [h('b', null, n), ' de ' + rows.length + ' ya tienen lugar en la foto'] : '¿Ves una pieza sin nombre? Selecciónala en la foto.'), h('span', { class: 'accion' }, what === 'med' && rows.length ? 'Completar entre todos' : 'Seleccionar', icon('right', 18)))); }
      const gui = planos.aviso() || planos.guia(); if (gui) body.append(gui);
      if (what === 'comp') body.append(all.length ? h('div', { class: 'filas' }, listC(all)) : h('p', { class: 'none' }, nMed ? 'Todavía no hay componentes ubicados. Revisa sus mediciones.' : 'Todavía no hay componentes ni mediciones de esta placa. Si la tienes, pulsa «Medir» y empieza tú.'));
      else if (sheet && nPie) { const deP = porPieza(); body.append(deP, h('h2', { class: 'grupo' }, 'Por su red', h('span', null, rows.length)), h('div', { class: 'filas' }, listN(rows))); }
      else if (sheet) body.append(rows.length ? h('div', { class: 'filas' }, listN(rows)) : h('p', { class: 'none' }, 'Esta ficha todavía no tiene mediciones.'));
      else mediciones();
      /* Desde la segunda placa, después de los primeros renglones: primero el contenido */
      const inv = UI.placasVistas() > 1 && UI.invita('¿Tienes esta placa?', 'Guarda tus mediciones y pregunta a otros técnicos.'), filas = inv && body.querySelector('.filas'); if (inv) if (filas && filas.children[4]) filas.children[3].after(inv); else body.append(inv);
      if (file && file.how) body.append(h('p', { class: 'hint' }, 'Cómo se midió: ' + file.how));
      if (b.credit && sheet) body.append(h('p', { class: 'hint' }, 'Valores de ' + b.credit + (b.license ? ', licencia ' + b.license : '') + '. ', /^https?:\/\//.test(b.source || '') ? h('a', { href: b.source, target: '_blank', rel: 'noopener noreferrer' }, 'Ver la fuente') : null, ' Plexo Electronics no los ha verificado.'));
      if (b.public && !b.confidential && what === 'med' && ((sheet && /^ODbL/i.test(b.license || '')) || UI.boardContribs(b.id).some(c => c.kind === 'lectura' && c.status === 'publicado' && c.payload.state === 'buena'))) body.append(h('p', { class: 'hint' }, h('a', { class: 'linkb', style: 'display:inline;padding:0', href: url + '/datos', download: '' }, 'Descargar mediciones'), ' en el formato de OpenBoardData, con licencia ODbL.'));
    }
    /* [n:RED] y [p:U7701:3] dentro del texto de una guía se vuelven enlaces a esa red o componente */
    function linked(text) {
      const out = [], re = /\[(n|p):([^\]\s]{1,60})\]/g; let last = 0, m;
      while ((m = re.exec(text))) {
        out.push(text.slice(last, m.index)); last = re.lastIndex;
        const v = m[2], ref = v.split(':')[0];
        if (m[1] === 'n') out.push(h('a', { href: '#/ficha/' + enc(b.id) + '/red/' + enc(v), onclick: e => { e.preventDefault(); q.value = v; show('placa'); window.scrollTo(0, 0); } }, v));
        else out.push(h('a', { href: '#/ficha/' + enc(b.id), onclick: e => { e.preventDefault(); q.value = ref; show('placa'); window.scrollTo(0, 0); } }, ref + (v.includes(':') ? ' pin ' + v.split(':')[1] : '')));
      }
      out.push(text.slice(last)); return out;
    }
    function guias() { withFile(() => {
      if (!file.guides.length) { body.append(h('p', { class: 'none' }, 'Esta ficha no tiene guías de diagnóstico todavía. Si resolviste una falla en esta placa, documenta el caso.')); return; }
      const bySec = new Map(); file.guides.forEach(g => { const k = String(g.section || 'General'); if (!bySec.has(k)) bySec.set(k, []); bySec.get(k).push(g); });
      body.append(h('p', { class: 'hint' }, 'Guías de ' + (b.credit || 'la fuente') + (b.lang === 'en' ? ', en inglés como en el original' : '') + '. Las redes y componentes resaltados llevan a su valor.'),
        h('div', { class: 'guides' }, [...bySec.entries()].map(([sec, gs]) => [h('h2', { class: 'sec' }, sec), gs.map(g => h('details', { class: 'guide' }, h('summary', null, String(g.title || 'Guía')), h('p', { lang: b.lang === 'en' ? 'en' : null }, linked(String(g.text || '')))))])));
    }); }
    /* ----- Conversación: un chat por placa. Los números de chips y redes que se escriben llevan a la placa. ----- */
    let draft = '', quote = null, edita = null, salto = p.msg;
    const goTo = name => { const c = comps().find(x => x.go && UI.norm(x.name) === UI.norm(name)); q.value = c ? '' : name; show('placa'); if (c) { found(); c.go(); } else window.scrollTo(0, 0); };
    function refs(text) {
      const known = new Map(); comps().forEach(c => { if (c.go) known.set(UI.norm(c.name), c.name); }); rows.forEach(r => known.set(UI.norm(r.net), r.net));
      const out = [], re = /[A-Za-z0-9+][\w+.\-]{1,59}/g; let last = 0, m;
      while ((m = re.exec(text))) { const w = m[0].replace(/[.\-]+$/, ''), hit = known.get(UI.norm(w)); if (!hit || !/\d|_/.test(w)) continue; out.push(text.slice(last, m.index), h('button', { type: 'button', class: 'ref', title: 'Ver en la placa', onclick: () => goTo(hit) }, w)); last = m.index + w.length; }
      out.push(text.slice(last)); return out;
    }
    function conversacion() {
      const pt = (b.points || [])[sel], small = () => innerWidth < 821, near = () => list.scrollHeight - list.scrollTop - list.clientHeight < 80, bottom = () => { list.scrollTop = list.scrollHeight; };
      let data2 = null, sig = '', seen = null, sending = false;
      const list = h('div', { class: 'chat-lista', role: 'log', 'aria-label': 'Mensajes', tabindex: '0' }, h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Cargando la conversación…'));
      const fresh = h('button', { type: 'button', class: 'btn btn-s chat-nuevos', hidden: true, onclick: () => { fresh.hidden = true; bottom(); } }, 'Mensajes nuevos', icon('down', 16));
      const followB = h('button', { type: 'button', class: 'btn btn-s', hidden: true, onclick: async () => { try { await Api.post(url + '/follow', { on: !data2.following }); data2.following = !data2.following; drawFollow(); toast(data2.following ? 'Te avisaremos aquí cuando haya mensajes nuevos' : 'Dejaste de seguir esta placa'); await Api.load(); refresh(); } catch (e) { toast(e.message, 'bad'); } } });
      const drawFollow = () => { followB.hidden = false; followB.setAttribute('aria-pressed', String(!!data2.following)); clear(followB).append(data2.following ? icon('check', 16) : icon('plus', 16), h('span', null, data2.following ? 'Siguiendo' : 'Seguir')); };
      const text = area({ rows: 1, maxlength: 2000, placeholder: pt ? 'Escribe sobre «' + pt.name + '»' : 'Escribe un mensaje', 'aria-label': 'Tu mensaje' }); text.value = draft;
      const send = h('button', { type: 'submit', class: 'chat-enviar', 'aria-label': 'Enviar mensaje' }, icon('send', 22)), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), cita = h('div', { class: 'chat-cita', hidden: true });
      const grow = () => { draft = text.value; text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight + 2, 140) + 'px'; send.disabled = sending || !draft.trim(); };
      const put = t => { text.value = (text.value.trim() ? text.value.replace(/\s*$/, '\n') : '') + t; grow(); text.focus(); text.setSelectionRange(text.value.length, text.value.length); };
      const drawQuote = () => { clear(cita); cita.hidden = !quote && !edita; if (edita) cita.append(h('div', null, h('b', null, 'Editar mensaje'), h('span', null, edita.text)), UI.iconBtn('x', 'Cancelar la edición', () => { text.value = edita.antes; edita = null; drawQuote(); grow(); })); else if (quote) cita.append(h('div', null, h('b', null, quote.mine ? 'Tú' : quote.byName), h('span', null, UI.chatTexto(quote))), UI.iconBtn('x', 'Quitar la respuesta', () => { quote = null; drawQuote(); })); };
      const readings = () => Object.values(mine).filter(got), cite = h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Agregar mis mediciones', title: 'Agregar mis mediciones', hidden: !readings().length, onclick: () => {
        const checks = readings().slice(0, 60).map(m => ({ m, box: h('input', { type: 'checkbox', checked: true }) }));
        dialog({ title: 'Agregar mis mediciones', body: h('div', { class: 'form' }, checks.map(({ m, box }) => h('label', { class: 'check' }, box, h('span', null, m.name + ': ' + Diario.show(Object.assign({ mode: m.mode }, got(m))) + (m.mode === 'diodo' ? ' en diodo' : ''))))), actions: [{ label: 'Cancelar' }, { label: 'Agregar al mensaje', kind: 'primary', before: async () => { const l = checks.filter(x => x.box.checked).map(({ m }) => m.name + ': ' + Diario.show(Object.assign({ mode: m.mode }, got(m))) + (m.mode === 'diodo' ? ' en diodo' : '')); if (l.length) setTimeout(() => put(l.join('\n')), 60); return true; } }] });
      } }, icon('chart', 22));
      const form = h('form', { class: 'chat-caja', onsubmit: async e => {
        e.preventDefault(); const v = text.value.trim(); if (!v || sending) return; sending = true; grow(); err.hidden = true;
        try { const ed = edita, r = ed ? await Api.put('/api/comments/' + enc(ed.id), { text: v }) : await Api.post(url + '/comments', Object.assign({ text: v }, quote ? { parent: UI.chatId(quote) } : pt ? { point: pt.id } : {})); quote = null; edita = null; drawQuote(); sending = false; if (text.value.trim() === v) text.value = ed ? ed.antes : ''; grow(); paint(r, !ed); text.focus(); Api.load().then(refresh, () => {}); }
        catch (x) { sending = false; grow(); err.textContent = 'No se envió: ' + x.message; err.hidden = false; }
      } }, cita, err, h('div', { class: 'chat-fila' }, cite, UI.chatIconos(text), text, send)); if (!Api.me) clear(form).append(UI.entraPara('Entrar para escribir'));
      text.addEventListener('input', grow); text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); } });
      const day = ms => { const d = new Date(ms), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1); return d.toDateString() === n.toDateString() ? 'Hoy' : d.toDateString() === y.toDateString() ? 'Ayer' : fmt.date(ms); }, hour = ms => new Intl.DateTimeFormat(Idioma.loc, { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
      const jump = id => UI.chatSalta(list, id), reacciona = async (id, e) => { try { const r = await Api.post('/api/reacciones/' + enc(id), { e }); data2.reac[id] = r.reac; paint(Object.assign({}, data2.res, { reac: Object.assign({}, data2.res.reac, { [id]: r.reac }) })); } catch (x) { toast(x.message, 'bad'); } };
      const dentroChat = c => { const id = UI.chatId(c), r = (data2.reac || {})[id]; return [UI.chatReacciones(id, r, reacciona), UI.chatAcciones({ id, c, publica: !!b.public, reac: r, reaccionar: reacciona, responder: () => { edita = null; quote = c; drawQuote(); text.focus(); }, texto: UI.chatTexto(c), compartir: () => UI.compartir({ ruta: '#/ficha/' + enc(b.id) + '/conversacion/' + enc(id), texto: UI.chatTexto(c), publica: scope() === 'publica', asunto: b.name || b.part, placa: b.name || b.part }),
        editar: c.canEdit ? () => { quote = null; edita = { id: c.id, text: c.text, antes: edita ? edita.antes : text.value }; text.value = c.text; drawQuote(); grow(); text.focus(); } : null, borrar: c.canDelete ? async () => { if (!await confirm('Borrar el mensaje', 'Se borra para todos.', 'Borrar', true)) return; try { await Api.del('/api/comments/' + enc(c.id)); if (quote && quote.id === c.id) { quote = null; drawQuote(); } paint(await Api.get(url + '/comments')); } catch (e) { toast(e.message, 'bad'); } } : null })]; };
      /* Lo que alguien señala en la foto llega al chat como tarjeta: ahí mismo se confirma o se rechaza */
      const markAt = m => { const at = stage.lugar(m.id); return at && [at[0], stage.photos[at[0]].marks[at[1]]]; };
      const picOf = m => { const at = markAt(m); if (!at) return null; const [i, x] = at; if (x.doc) return x.doc.url + '/mini'; if (!x.pic && stage.pi === i && stage.view.img) x.pic = UI.cropMark(stage.view.img, x); return x.pic || null; };
      const seeMark = m => { const at = markAt(m); if (!at) { toast('Esa foto no está disponible'); return; } if (small()) { show('placa'); stage.showPhoto(at[0], stage.photos[at[0]].marks.indexOf(at[1])); } else stage.light(at[0], [at[1]]); };
      const markBubble = (c, first) => { const m = c.mark, again = async () => { refresh(); UI.refreshChrome(); stage.refreshMarks(UI.photosOf(b)); paint(await Api.get(url + '/comments')); };
        return h('div', { class: 'burbuja' + (c.mine ? ' mia' : '') + (first ? ' primera' : ''), 'data-id': c.id }, first && !c.mine ? h('b', { class: 'quien' }, c.byName) : null,
          h('div', { class: 'globo globo-marca' }, h('button', { type: 'button', class: 'marca-ver', onclick: () => seeMark(m) }, UI.piezaPic(() => stage, () => stage.lugar(m.id), true), h('span', null, h('small', null, m.payload.red ? 'Señaló dónde se mide' : m.payload.tierra ? 'Señaló una tierra' : 'Dice que este es'), h('b', null, m.payload.red || (m.payload.tierra ? m.payload.what || 'Punto de tierra' : m.payload.t)), h('span', { class: 'accion' }, 'Ver en la foto', icon('right', 16)))), UI.markCard(m, again, { chat: true }), h('time', { datetime: new Date(c.created).toISOString() }, hour(c.created))), dentroChat(c)); };
      /* «Marta guardó una medición nueva»: una tanda por persona cada diez minutos, no un mensaje por valor */
      const seeRead = l => { const c = l.payload, k = /^m:([\w-]+)\./.exec(c.pointId), e = /^(.+) pin (.+)$/.exec(c.en || ''); if (k) { const m = Api.one('contribs', k[1]); if (m) seeMark(m); return; } if (e && data()) { const x = UI.partOf(data(), e[1]); if (x) { if (small()) show('placa'); stage.select(x, UI.padOf(x, e[2]), true); } return; } const n = new RegExp('^n:(.+)\\|(?:' + Diario.TIPOS + ')\\|').exec(c.pointId); if (n) { show('placa'); drawMain(n[1]); } };
      const readBubble = (c, first) => { const l = c.reads, voted = l.filter(x => !x.mine && x.status === 'revision'), again = async () => { refresh(); UI.refreshChrome(); paint(await Api.get(url + '/comments')); };
        return h('div', { class: 'burbuja' + (c.mine ? ' mia' : '') + (first ? ' primera' : ''), 'data-id': c.id, 'data-ids': UI.chatIds(c) }, first && !c.mine ? h('b', { class: 'quien' }, c.byName) : null,
          h('div', { class: 'globo globo-med' }, h('p', null, h('b', null, c.mine ? 'Guardaste ' : c.byName + ' guardó '), l.length === 1 ? 'una medición nueva' : l.length + ' mediciones nuevas'), h('ul', null, l.slice(0, 6).map((x, j) => { const i = UI.readingInfo(x), at = stage.deLectura(x), an = j && stage.deLectura(l[j - 1]), mk = at && stage.photos[at[0]].marks[at[1]]; return h('li', null, mk && String(at) !== String(an) ? h('button', { type: 'button', class: 'pz', onclick: () => seeRead(x) }, UI.piezaPic(() => stage, () => stage.deLectura(x)), h('span', null, h('b', null, mk.red || (mk.tierra ? 'Punto de tierra' : mk.t)), h('small', null, 'Ver en la placa'))) : null, h('button', { type: 'button', onclick: () => seeRead(x) }, h('span', null, i.name, i.sub ? h('small', null, i.sub) : null), h('b', null, i.text))); }), l.length > 6 ? h('li', { class: 'mas' }, 'y ' + (l.length - 6) + ' más') : null),
            h('small', null, 'Placa ' + (l[0].payload.state === 'falla' ? 'con falla' : 'buena') + ' · ' + (l.every(x => x.status === 'publicado') ? 'confirmada' : 'por validar')), voted.length ? h('button', { type: 'button', class: 'linkb', onclick: () => UI.pideCuenta('validar') || dialog({ title: '¿A ti qué te da?', body: h('div', { class: 'lecturas' }, voted.map(x => UI.readingCard(x, again, { name: i => h('b', null, i.name) }))) }).then(again) }, 'Validar') : null, h('time', { datetime: new Date(c.created).toISOString() }, hour(c.created))), dentroChat(c)); };
      const eventBubble = c => c.hilo ? h('a', { class: 'chat-evento', 'data-id': c.id, href: '#/comunidad/hilo/' + enc(c.hilo.id) }, h('b', null, c.mine ? 'Tú abriste un hilo' : c.byName + ' abrió un hilo'), c.hilo.comp ? ' de ' + c.hilo.comp : '', ': ' + c.hilo.title + ' ', h('u', null, c.hilo.replies ? c.hilo.replies + (c.hilo.replies === 1 ? ' respuesta' : ' respuestas') : 'Responder')) : h('button', { type: 'button', class: 'chat-evento', 'data-id': c.id, onclick: () => { if (c.hecho) return; const all = (stage.photos || []).flatMap((ph, i) => ph.marks.map(m => [i, m])).find(([, m]) => UI.pnKey(m.t) === UI.pnKey(c.name)); if (all) { chipHoja = true; show('placa'); stage.showPhoto(all[0], stage.photos[all[0]].marks.indexOf(all[1])).then(() => { chipHoja = true; drawMain(); }); } } }, c.hecho ? [h('b', null, c.mine ? 'Tú: ' : c.byName + ' '), c.verb + ' ' + (c.names || []).slice(0, 4).join(', ') + ((c.names || []).length > 4 ? ' y ' + (c.names.length - 4) + ' más' : '')] : [h('b', null, c.mine ? 'Tú completaste ' : c.byName + ' completó ', c.name), ' con ' + c.text + '. ', h('u', null, 'Revisar')]);
      const pnBubble = (c, first) => h('div', { class: 'burbuja' + (c.mine ? ' mia' : '') + (first ? ' primera' : ''), 'data-id': c.id }, first && !c.mine ? h('b', { class: 'quien' }, c.byName) : null, h('div', { class: 'globo globo-marca' }, h('div', { class: 'pn-chat' }, h('small', null, 'Agregó un número de placa'), h('b', null, 'PN ' + c.mark.payload.pn)), UI.markCard(c.mark, async () => { refresh(); drawHead(); paint(await Api.get(url + '/comments')); }, { chat: true }), h('time', { datetime: new Date(c.created).toISOString() }, hour(c.created))), dentroChat(c));
      const extras = res => { const g = new Map(); (res.lecturas || []).filter(x => x.status !== 'devuelto').forEach(x => { const k = x.by + '-' + Math.floor(x.created / 6e5) + '-' + x.payload.state; if (!g.has(k)) g.set(k, { id: 'l' + k, reads: [], created: x.created, mine: x.mine, byName: UI.who(x) }); const o = g.get(k); o.reads.push(x); o.created = Math.max(o.created, x.created); }); return [...g.values(), ...(res.eventos || []).map(e => Object.assign({ evento: true }, e)), ...(res.temas || []).map(t => ({ id: 't' + t.id, evento: true, hilo: t, created: t.created, mine: t.mine, byName: t.byName }))]; };
      const bubble = (c, first, by) => {
        if (c.reads) return readBubble(c, first); if (c.evento) return eventBubble(c); if (c.mark) return c.mark.kind === 'version' ? pnBubble(c, first) : markBubble(c, first);
        const pa = c.parent && by.get(c.parent), k = c.point ? (b.points || []).findIndex(x => x.id === c.point) : -1;
        return h('div', { class: 'burbuja' + (c.mine ? ' mia' : '') + (first ? ' primera' : ''), 'data-id': c.id },
          first && !c.mine ? h('b', { class: 'quien' }, String(c.byName || 'Mensaje borrado')) : null,
          h('div', { class: 'globo' }, pa ? h('button', { type: 'button', class: 'citado', onclick: () => jump(pa.id) }, h('b', null, pa.deleted ? '' : pa.mine ? 'Tú' : pa.byName), h('span', null, pa.deleted ? 'Mensaje borrado' : UI.chatTexto(pa))) : null,
            k >= 0 && !pt ? h('button', { type: 'button', class: 'ref', onclick: () => { show('placa'); pick(k); } }, b.points[k].name) : null,
            h('p', { class: c.deleted ? 'borrado' : null }, c.deleted ? 'Mensaje borrado' : refs(String(c.text))), h('time', { datetime: new Date(c.created).toISOString() }, c.editado && !c.deleted ? 'editado · ' : '', hour(c.created))),
          c.deleted ? null : dentroChat(c));
      };
      const START = ['Mi placa no enciende. Ya medí: ', '¿Cuánto les da en diodo ', 'Lo resolví así: '];
      const paint = (res, toEnd) => {
        if (!list.isConnected) return; const all = (Array.isArray(res.comments) ? res.comments : []).filter(c => !pt || c.point === pt.id).concat(pt ? [] : (res.marks || []).map(m => ({ id: m.id, mark: m, created: m.created, mine: m.mine, byName: UI.who(m) })), pt ? [] : extras(res)).sort((a, c) => a.created - c.created), s2 = all.map(c => c.id + (c.deleted ? '-' : '') + (c.editado ? c.text : '') + JSON.stringify((res.reac || {})[UI.chatId(c)] || 0) + (c.mark ? c.mark.status + JSON.stringify(c.mark.voz || 0) + (picOf(c.mark) ? 1 : 0) : '') + (c.reads ? c.reads.map(x => x.id + x.status).join('.') : '') + (c.hilo ? c.hilo.replies : '')).join(), was = near(), firstTime = !data2, grew = data2 && all.length > data2.count;
        data2 = { following: res.following, count: all.length, reac: Object.assign({}, res.reac), res }; drawFollow(); if (firstTime) seen = res.seen; if (s2 === sig && !firstTime) return; sig = s2;
        const top2 = list.scrollTop, by = UI.chatMapa(all); clear(list);
        if (!all.length) list.append(h('div', { class: 'chat-vacio' }, icon('chat', 34), h('b', null, pt ? 'Nadie ha hablado de este punto' : 'Empieza la conversación'), h('span', null, scope() === 'publica' ? 'La ve todo el que abra esta placa. Si escribes un chip o una red, se vuelve un enlace a su lugar.' : 'Solo la ve tu taller.'), h('div', { class: 'chat-ideas' }, START.map(t => h('button', { type: 'button', class: 'btn btn-s', onclick: () => put(t) }, t.trim().replace(/:$/, '') + '…')))));
        let prev = null, marked = false;
        all.forEach(c => {
          const newDay = !prev || day(prev.created) !== day(c.created), isNew = !marked && seen && c.created > seen && !c.mine; if (newDay) list.append(h('p', { class: 'chat-dia' }, day(c.created)));
          if (isNew) { marked = true; list.append(h('p', { class: 'chat-dia chat-marca' }, 'Nuevos')); }
          list.append(bubble(c, newDay || isNew || prev.mine !== c.mine || prev.byName !== c.byName || c.created - prev.created > 3e5, by)); prev = c;
        });
        if (firstTime && salto) { const id = salto; salto = null; bottom(); requestAnimationFrame(() => { if (!jump(id)) toast('Ese mensaje ya no está aquí'); }); return; } if (firstTime && marked) list.querySelector('.chat-marca').scrollIntoView({ block: 'center' }); else if (firstTime || toEnd || was) { bottom(); fresh.hidden = true; } else { list.scrollTop = top2; if (grew) fresh.hidden = false; }
      };
      let pegado = true; list.addEventListener('scroll', () => { pegado = near(); if (pegado) fresh.hidden = true; });
      const box = h('section', { class: 'chat', 'aria-label': 'Conversación de esta placa' }, h('header', { class: 'chat-top' }, UI.iconBtn('left', 'Volver a la placa', () => show('placa')), h('div', null, h('h2', null, pt ? pt.name : 'Conversación'), h('small', null, pt ? h('button', { type: 'button', class: 'linkb', onclick: () => pick(-1) }, 'Ver toda la conversación') : (b.name || b.part) + (scope() === 'publica' ? ' · pública' : ' · solo tu taller'))), followB), list, fresh, form);
      body.append(box); root.classList.add('charla'); drawQuote(); grow();
      /* En el celular ocupa toda la pantalla y se ajusta al teclado, para que la caja de texto nunca quede tapada */
      const vv = window.visualViewport, fit = () => {
        if (!box.isConnected) { off(); return; } const kb = vv && small() && innerHeight - vv.height > 120, was = pegado || near();
        box.classList.toggle('teclado', !!kb); box.style.top = kb ? vv.offsetTop + 'px' : ''; box.style.height = kb ? vv.height + 'px' : ''; if (was) bottom();
      };
      const poll = setInterval(() => { if (!box.isConnected) { off(); return; } if (!document.hidden && !sending && data2) Api.get(url + '/comments').then(r => { if (!sending) paint(r); }, () => {}); }, 5000);
      const off = () => { clearInterval(poll); if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); } };
      if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
      const start = () => Api.get(url + '/comments').then(async res => { paint(res || {}); if (b.unread) { try { await Api.load(); refresh(); UI.refreshChrome(); drawHead(); } catch (e) { /* se actualizará después */ } } }, e => { if (list.isConnected) clear(list).append(h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, e.message, ' ', h('button', { type: 'button', class: 'linkb', onclick: start }, 'Reintentar')))); });
      start();
    }

    /* ----- Casos ----- */
    function casos() {
      const cs = usedBy().sort((a, c) => c.created - a.created), ST = { borrador: 'Borrador', revision: 'En revisión', publicado: 'Publicado' };
      body.append(cs.length ? h('ul', { class: 'docs' }, cs.map(c => { const edit = c.mine && c.status === 'borrador'; return h('li', null, icon('cases', 22),
        h('span', { class: 'doc-name' }, h('b', null, c.title || 'Caso sin título'), h('small', null, [ST[c.status] || 'Borrador', (c.steps || []).length + ' mediciones', c.status === 'publicado' && !UI.gratis() && fmt.credits(c.price), c.sample && 'Ejemplo'].filter(Boolean).join(' · '))),
        h('a', { class: 'btn btn-s', href: (edit ? '#/crear/' : '#/caso/') + enc(c.id) }, edit ? 'Editar' : 'Abrir')); }))
        : h('p', { class: 'none' }, 'Todavía no hay casos sobre esta placa. Documenta una reparación: las mediciones quedan señaladas sobre ella.'),
        b.confidential ? h('p', { class: 'hint' }, 'Los casos de una placa confidencial se quedan en tu taller: no se pueden enviar a revisión.') : !b.public ? h('p', { class: 'hint' }, 'Para vender un caso, primero la placa debe ser una ficha pública.') : null,
        (b.mine || b.public) && !sheet ? h('div', { class: 'row' }, btn('Documentar un caso', { kind: 'primary', icon: 'pencil', on: () => UI.newCase(b.id) })) : sheet ? h('p', { class: 'hint' }, 'Los casos se documentan sobre una placa con dibujo o foto. Si tienes una foto nítida de esta placa, crea la tuya en la biblioteca.') : null);
    }

    /* ----- Archivos: adjuntos y versiones ----- */
    function archivos() {
      const docs = b.docs || [], T = F.DOC_TYPES;
      const read = async (accept, onlyImg) => {
        const file = await pickFile(accept); if (!file) return null;
        const type = await F.typed(file);
        if (!T[type] || (onlyImg && !/^image\//.test(type))) throw new Error(onlyImg ? 'La foto debe ser PNG, JPG o WebP.' : 'Solo se pueden adjuntar archivos PDF, PNG, JPG o WebP.');
        if (file.size > F.MAX_DOC) throw new Error('El archivo pesa ' + fmt.size(file.size) + '. El máximo es ' + fmt.size(F.MAX_DOC) + '.');
        return { name: F.str(file.name, 120) || 'Adjunto', dataUrl: await F.toDataURL(file, type) };
      };
      const attach = async () => { try { const doc = await read('application/pdf,image/png,image/jpeg,image/webp'); if (!doc) return; const done = UI.busy('Subiendo ' + doc.name + '…'); const ok = await run(() => Api.act('POST', url + '/docs', doc), 'Adjunto guardado'); done(); if (ok) show('archivos'); } catch (e) { dialog({ title: 'No se pudo adjuntar', body: String(e.message) }); } };
      const photo = async () => { await photoForAll(); show('archivos'); };
      const safe = d => /^\/api\/docs\/[\w-]{1,40}$/.test(d.url || '') ? d.url : null;
      body.append(h('h2', { class: 'sec' }, 'Adjuntos'), h('p', { class: 'hint' }, b.mine ? 'Diagramas, hojas de datos o fotos de apoyo. PDF, PNG, JPG o WebP de hasta ' + fmt.size(F.MAX_DOC) + '. Lo que adjuntas aquí solo lo ve tu taller; las fotos aprobadas por un revisor son públicas.' : 'Fotos que la comunidad aportó a esta ficha.'),
        docs.length ? h('ul', { class: 'docs' }, docs.map(d => h('li', null, icon('file', 22),
          h('span', { class: 'doc-name' }, h('b', null, d.name), h('small', null, (T[d.type] || 'Archivo') + (d.public ? ' · pública' : ' · solo tu taller'))),
          safe(d) && /^image\//.test(d.type || '') ? btn('Ver', { small: true, on: () => dialog({ title: d.name, wide: true, body: h('img', { class: 'doc-img', src: safe(d), alt: 'Adjunto: ' + d.name }) }) }) : null,
          safe(d) ? h('a', { class: 'btn btn-s', href: safe(d), download: d.name }, 'Descargar') : null,
          b.mine && !d.public ? UI.iconBtn('trash', 'Borrar ' + d.name, async () => { if (await confirm('Borrar el adjunto', '«' + d.name + '» se borra del servidor.', 'Borrar', true) && await run(() => Api.act('DELETE', '/api/docs/' + enc(d.id)))) show('archivos'); }) : null)))
          : h('p', { class: 'none' }, 'Esta placa no tiene adjuntos.'),
        h('div', { class: 'row' }, b.mine ? btn('Adjuntar PDF o imagen', { icon: 'plus', on: attach }) : null, scope() === 'publica' && btn('Aportar una foto a la ficha', { icon: 'upload', on: photo })));
      if (sheet) return;
      const vs = (b.versions || []).slice().sort((a, c) => c.n - a.n);
      const upload = async () => {
        const file = await pickFile('.kicad_pcb,.brd,image/png,image/jpeg,image/webp'); if (!file) return;
        let r; try { r = await F.readBoardFile(file); } catch (e) { dialog({ title: 'No se pudo leer la nueva versión', body: String(e.message) }); return; }
        const note = area({ maxlength: 300, placeholder: 'Ej. Foto con mejor luz, corregí la red de 5 V' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
        const ok = await dialog({ title: 'Nueva versión', body: h('div', { class: 'form' }, h('p', null, 'Archivo: ', h('b', null, r.name)), field('¿Qué cambió?', note),
          usedBy().length || (b.points || []).length ? h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, 'Esta placa tiene puntos o casos. Si los componentes o el encuadre cambiaron de lugar, revisa que sigan bien ubicados.')) : null, err),
          actions: [{ label: 'Cancelar' }, { label: 'Guardar versión', kind: 'primary', before: async () => {
            if (note.value.trim().length < 3) { err.textContent = 'Escribe qué cambió, aunque sea breve.'; err.hidden = false; return false; }
            try { await Api.act('POST', url + '/versions', { note: note.value.trim(), file: r.text ? { name: r.name, text: r.text } : { name: r.name, dataUrl: r.dataUrl } }); return true; } catch (e) { err.textContent = e.message; err.hidden = false; return false; } } }] });
        if (!ok) return;
        refresh(); drawHead(); toast('Versión guardada'); await stage.load(b); setMarks(); show('archivos');
      };
      body.append(h('h2', { class: 'sec' }, 'Versiones del archivo de la placa'),
        h('ol', { class: 'vers' }, vs.length ? vs.map((v, k) => h('li', null, h('span', { class: 'ver-n' }, 'v' + v.n), h('div', null, h('b', null, v.note || 'Sin nota'), k === 0 && badge('Actual', 'ok'), h('small', null, [fmt.date(v.date), v.file].filter(Boolean).join(' · '))))) : h('li', null, 'Sin archivo todavía')),
        editable() ? h('div', { class: 'row' }, btn('Subir nueva versión', { icon: 'upload', on: upload })) : h('p', { class: 'hint' }, b.public ? 'El archivo de una ficha pública no se reemplaza directo: propón la mejora en «Aportes» para que se revise.' : b.inReview ? 'En revisión: no se puede cambiar el archivo.' : ''));
    }

    /* ----- Aportes: quién construyó la ficha y por qué gana ----- */
    function aportes() {
      if (b.confidential) { body.append(h('p', { class: 'none' }, 'Una placa confidencial no recibe ni envía aportes públicos: todo su contenido es de tu taller y no participa en ganancias.')); return; }
      const cs = contribs().sort((a, c) => c.created - a.created), w = Ficha.weights(cs), sum = Object.values(w).reduce((a, x) => a + x, 0), W = Ficha.WEIGHT, nameOf = k => { const c = cs.find(x => x.by === k); return c ? UI.who(c) : 'Sin nombre'; };
      body.append(h('h2', { class: 'sec' }, 'Quién construyó esta ficha'),
        sum ? h('ul', { class: 'shares' }, Object.keys(w).sort((a, c) => w[c] - w[a]).map(k => {
          const mine = cs.filter(c => c.by === k && c.status === 'publicado'), parts = Object.keys(Ficha.KINDS).map(kind => { const n = mine.filter(c => c.kind === kind).length; return n ? n + ' × ' + Ficha.KINDS[kind].toLowerCase() : null; }).filter(Boolean);
          return h('li', null, h('div', { class: 'share-top' }, h('b', null, nameOf(k)), h('span', null, Math.round(w[k] / sum * 100) + '% de la parte de la ficha')), h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(w[k] / sum * 100) + '%' })), h('small', null, parts.join(' · ') + ' · peso ' + w[k]));
        })) : h('p', { class: 'none' }, b.sample ? 'Esta ficha de ejemplo viene de un proyecto de hardware abierto. Nadie ha aportado todavía: mientras tanto, la parte de la ficha se suma a quien resuelve cada caso.' : 'Todavía no hay aportes publicados en esta ficha.'),
        h('p', { class: 'hint' }, 'Cuando se vende un caso de esta placa, de la parte que toca a los autores 70% va a quien resolvió el caso y 30% se reparte entre quienes construyeron la ficha, según su peso: placa base ' + W.placa + ', foto ' + W.foto + ', mejora ' + W.mejora + ', punto ' + W.punto + ' y lectura ' + W.lectura + ' (solo cuentan las primeras 5 personas por punto, para que no gane quien repite lecturas).'),
        scope() === 'publica' ? h('div', { class: 'row' }, btn('Proponer una mejora', { icon: 'pencil', on: async () => { if (await UI.improveDialog({ board: b })) show('aportes'); } })) : h('p', { class: 'hint' }, 'Los aportes de otras personas empiezan cuando la ficha sea pública.'));
      if (cs.length) body.append(h('h2', { class: 'sec' }, 'Historial de aportes'), h('ul', { class: 'contribs' }, cs.slice().reverse().slice(0, 60).map(c => h('li', { class: 'contrib' },
        h('div', { class: 'contrib-top' }, h('span', { class: 'contrib-kind' }, Ficha.KINDS[c.kind] || 'Aporte'), UI.statusBadge(c.status), h('span', { class: 'contrib-meta' }, UI.who(c) + ' · ' + fmt.date(c.created))),
        h('p', { class: 'contrib-what' }, UI.contribSummary(c)), c.status === 'devuelto' && c.reviewNote ? h('p', { class: 'hint' }, 'El revisor pide: ' + c.reviewNote) : null))));
    }

    /* ----- Datos, origen, confidencialidad y publicación ----- */
    function datos() {
      if (!editable()) {
        const row = (k, v, campo) => v || (campo && b.public) ? [h('dt', null, k), h('dd', null, v || h('span', { class: 'hint' }, 'Sin dato'), campo && b.public && !b.confidential ? UI.botonCorregir({ de: 'ficha', id: b.id, campo, etiqueta: k, antes: v || '', medio: campo === 'part' }, repinta) : null)] : null, corr = h('div'), repinta = () => { refresh(); drawHead(); if (tab === 'datos') show('datos'); };
        body.append(h('dl', { class: 'facts' }, row('Número de parte', b.part, 'part'), row('Nombre', b.name, 'name'), row('Área', areaOf(b)), row('Fabricante', b.maker, 'maker'), row('Equipo', b.vehicle, 'vehicle'), row('Revisión', b.rev), row('Etiquetas', (b.tags || []).join(', ')), row('Origen', Model.ORIGIN[b.origin]), row('Licencia', b.license), row('Constancia', b.evidence)), corr,
          /^https?:\/\//.test(b.source || '') ? h('p', null, h('a', { class: 'ext', href: b.source, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la fuente', icon('external', 16))) : null,
          b.public ? h('p', { class: 'hint' }, 'Los datos de una ficha pública son de todos: propón el cambio y otras personas lo confirman. Para algo que no esté aquí, propón una mejora.') : b.inReview ? h('p', { class: 'hint' }, 'La ficha está en revisión. Si el revisor la devuelve, podrás editarla de nuevo.') : h('p', { class: 'hint' }, 'Esta placa es de otro taller.'),
          b.public ? h('div', { class: 'row' }, btn('Proponer una mejora', { icon: 'pencil', on: () => UI.improveDialog({ board: b }) })) : null);
        if (b.public && !b.confidential) UI.correcciones(corr, 'ficha', b.id, repinta);
        return;
      }
      const f = { name: input({ value: b.name, maxlength: 100 }), part: input({ value: b.part, maxlength: 80, placeholder: 'El de la etiqueta o la serigrafía' }), maker: input({ value: b.maker, maxlength: 80 }), vehicle: input({ value: b.vehicle, maxlength: 120, placeholder: 'Ej. variador, PLC, ECU, tarjeta de desarrollo' }), rev: input({ value: b.rev, maxlength: 40 }), tags: input({ value: (b.tags || []).join(', '), maxlength: 200, placeholder: 'Separadas por comas' }), area: select(AREAS, areaOf(b)) };
      const dupNote = h('div'), dup = () => { const x = Ficha.findDuplicate(Api.all('boards'), f.part.value, b.id); clear(dupNote); if (x) dupNote.append(h('p', { class: 'note warn' }, icon('info', 18), h('span', null, 'Ya existe una ficha pública con este número. Esta copia puede seguir privada, pero no publicarse. ', h('a', { href: '#/ficha/' + enc(x.id) }, 'Aportar a esa ficha')))); };
      f.part.addEventListener('input', dup); dup();
      body.append(h('form', { class: 'form', onsubmit: async e => {
        e.preventDefault();
        if (Ficha.key(f.part.value).length < 3) { f.part.focus(); toast('Escribe el número de parte.', 'bad'); return; }
        const tags = [...new Set(f.tags.value.split(',').map(t => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
        if (await save({ name: f.name.value.trim(), part: f.part.value.trim(), maker: f.maker.value.trim(), vehicle: f.vehicle.value.trim(), rev: f.rev.value.trim(), area: f.area.value, tags }, 'Datos guardados')) show('datos');
      } }, h('h2', { class: 'sec' }, 'Datos'), field('Número de parte', f.part, 'Es lo que identifica la ficha: todos buscan y aportan por este número.'), dupNote, field('Nombre', f.name), h('div', { class: 'two' }, field('Área', f.area), field('Revisión', f.rev)), field('Fabricante', f.maker), field('Equipo o vehículo', f.vehicle), field('Etiquetas', f.tags),
        h('div', { class: 'row' }, btn('Guardar datos', { kind: 'primary', type: 'submit' }))));

      const conf = h('input', { type: 'checkbox', checked: !!b.confidential, onchange: async () => {
        if (!conf.checked && !await confirm('Quitar la marca de confidencial', 'La placa dejará de estar protegida contra publicación: se podrá enviar a revisión y aportar desde ella. Hazlo solo si tienes permiso de compartir esta información. Solo el dueño del taller puede quitar la marca.', 'Sí, quitar la marca', true)) { conf.checked = true; return; }
        if (await save({ confidential: conf.checked }, conf.checked ? 'Marcada como confidencial' : 'Ya no es confidencial')) show('datos'); else conf.checked = !!b.confidential;
      } });
      body.append(h('h2', { class: 'sec' }, 'Confidencialidad'), h('label', { class: 'check' }, conf, h('span', null, h('b', null, 'Placa confidencial. '), 'Para equipos de clientes que no se pueden compartir. Nada de ella se publica ni entra a revisión, búsquedas públicas o ganancias.')),
        h('p', { class: 'hint' }, 'Versión de prueba: los archivos se guardan sin cifrar en el servidor y los ve todo tu taller. No la uses todavía con placas confidenciales reales.'));
      const del = h('div', { class: 'row' }, btn('Eliminar placa', { kind: 'danger-quiet', icon: 'trash', on: remove }));
      if (b.confidential) { body.append(del); return; }

      const d = { origin: b.origin, license: b.license || '', source: b.source || '', evidence: b.evidence || '', declared: !!b.declared };
      const HELP = { propia: 'Tú tomaste las fotos o hiciste las mediciones sobre un equipo que reparaste.', abierta: 'El diseño se publicó con una licencia que permite compartirlo.', permiso: 'El titular te autorizó por escrito a usarlo.', desconocido: 'Lo descargaste o te lo pasaron y no sabes quién tiene los derechos.' };
      const extra = h('div', { class: 'form' }), status = h('div');
      const drawStatus = () => { const r = Model.rights(d); clear(status).append(h('p', { class: 'note ' + (r.ok ? 'ok' : 'warn') }, icon(r.ok ? 'check' : 'lock', 18), h('span', null, h('b', null, r.ok ? 'Se podrá publicar. ' : 'Solo uso privado. '), r.why + '.'))); };
      const drawExtra = () => {
        clear(extra);
        if (d.origin === 'propia') extra.append(h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d.declared, onchange: e => { d.declared = e.target.checked; drawStatus(); } }), h('span', null, 'Declaro que las fotos y mediciones son mías y que no copié material de un fabricante ni de otro autor.')));
        if (d.origin === 'abierta') extra.append(field('Licencia', input({ value: d.license, maxlength: 80, placeholder: 'Ej. CERN-OHL-S-2.0, CC BY-SA 4.0', oninput: e => { d.license = e.target.value.trim(); drawStatus(); } })),
          field('Enlace a la fuente', input({ type: 'url', value: d.source, maxlength: 300, placeholder: 'https://…', oninput: e => { d.source = e.target.value.trim(); drawStatus(); } }), 'Debe empezar con http:// o https://'));
        if (d.origin === 'permiso' || d.origin === 'abierta') extra.append(field(d.origin === 'permiso' ? 'Permiso: quién, cuándo y para qué' : 'Dónde consta la licencia (opcional)', area({ value: d.evidence, maxlength: 1000, oninput: e => { d.evidence = e.target.value; drawStatus(); } })));
        if (d.origin === 'desconocido') extra.append(h('p', { class: 'hint' }, 'Puedes usarla para trabajar en tu taller. No se podrá publicar ni vender nada basado en ella: así no se reparte material con derechos de terceros.'));
      };
      body.append(h('form', { class: 'form', onsubmit: async e => { e.preventDefault(); if (await save(d, 'Origen guardado')) show('datos'); } }, h('h2', { class: 'sec' }, 'Origen y derechos'),
        h('fieldset', { class: 'radios' }, h('legend', null, '¿De dónde salió este material?'), ORIGINS.map(o => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'origin', value: o, checked: d.origin === o, onchange: () => { d.origin = o; drawExtra(); drawStatus(); } }), h('span', null, h('b', null, Model.ORIGIN[o]), h('small', null, HELP[o]))))),
        extra, status, h('div', { class: 'row' }, btn('Guardar origen', { kind: 'primary', type: 'submit' }))));
      drawExtra(); drawStatus();

      const list = Ficha.checks({ kind: 'placa', payload: {} }, Object.assign({}, b, { photo: b.hasFile }), Api.all('boards')), back = contribs().filter(x => x.kind === 'placa' && x.mine && x.status === 'devuelto').sort((a, x) => x.created - a.created)[0];
      body.append(h('h2', { class: 'sec' }, 'Publicar como ficha'), h('p', { class: 'hint' }, 'Una ficha pública es la página única de este número de parte. Antes pasa este control automático y la revisión de otra persona. Basta con información suficiente.'), UI.checkList(list),
        back && back.reviewNote ? h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'El revisor pidió: '), back.reviewNote)) : null,
        h('div', { class: 'row' }, btn('Enviar ficha a revisión', { kind: 'primary', disabled: !Ficha.ready(list), on: async () => { if (await run(() => Api.act('POST', url + '/publish'), 'Ficha enviada a revisión')) show('datos'); } })), del);
    }

    async function remove() {
      const cs = usedBy();
      if (!await confirm('Eliminar «' + (b.part || b.name || 'placa') + '»', 'Se borran la placa, sus puntos, lecturas, adjuntos e historial' + (cs.length ? ', y también ' + (cs.length === 1 ? '1 borrador de caso' : cs.length + ' borradores de caso') : '') + '. No se puede deshacer.', 'Eliminar', true)) return;
      if (await UI.act(() => Api.act('DELETE', url), 'Placa eliminada')) UI.go('#/biblioteca');
    }

    planos = UI.planos({ root, q, stageHost, panel, main: stage, board: () => b, base: b.kind === 'kicad' ? 'cad' : 'foto', data, netInfo, infoOf, partes: () => partes, loadPartes, cadMark, afterSave, refresh, medir, marcar, irFoto: (i, k) => stage.showPhoto(i, k), alSalir: () => { if (tab !== 'placa') show('placa'); }, drawMain: () => { if (tab === 'placa') drawMain(); }, subirFoto: b.unit ? fotoTarjeta : photoForAll });
    loadHilos();
    drawHead(); show(p.tab && (p.tab !== 'validar' || b.public) ? p.tab : 'placa');
    const listo = loadPartes(); if (b.unit) unitOn = ((Api.state && Api.state.units) || []).find(u => u.id === b.unit) || null; else if (p.unit) unitOn = ((Api.state && Api.state.units) || []).find(u => u.id === p.unit && u.boardId === b.id) || null; { const d = UI.destino.de(b); const ab = UI.misProyectos(b).filter(x => x.avance !== 'listo'); UI.unidadOn = unitOn ? unitOn.id : d && d.unit ? d.unit.id : !b.unit && ab.length === 1 ? ab[0].id : null; }
    openStage().then(async () => { await listo; if (p.tema) { try { pedido = (await Api.get('/api/temas/' + enc(p.tema))).tema; } catch (e) { pedido = null; } } if (p.vista && !p.point) await planos.ir(p.vista, p.ver ? { ref: p.ver } : null); if (!p.revisar) planos.cargar(); if (p.foco) { const at = stage.lugar(p.foco) || stage.porNombre(p.foco); if (at) await stage.showPhoto(...at); else { const x = data() && UI.partOf(data(), p.foco); if (x) stage.select(x, null, true); else toast('Esa pieza ya no está señalada en la foto'); } return; } if (p.revisar) { if (unitOn) show('revisar'); else toast('Ese proyecto ya no está ligado a esta placa', 'bad'); return; } if (p.marcar && canMark()) { marcar(); return; } if (p.cerca && canMark()) { marcar({ zonaYa: true }); return; } if (p.ubicar && canMark()) { const k = stage.photos.findIndex(x => !x.chip && x.doc !== p.ubicar); if (k < 0) toast('Primero sube una foto de la tarjeta completa', 'bad'); else { await stage.showPhoto(k); marcar({ zonaYa: true, deDoc: p.ubicar }); } return; } if (p.medir) { if (unitOn) { const k = (stage.photos || []).findIndex(x => x.doc === 'u:' + unitOn.id); if (k > 0) await stage.showPhoto(k); } if (p.pieza && stage.photos) { const w = UI.pnKey(p.pieza), i = stage.photos.findIndex(x => x.marks.some(m => UI.pnKey(m.t) === w)); if (i >= 0) { if (stage.pi !== i) await stage.showPhoto(i); medir(stage.view.boxes.find(m => UI.pnKey(m.t) === w)); return; } } medir(); return; } if (netOn && tab === 'placa') { mapNets(); drawMain(netOn); }  if (tab === 'placa' && !p.point && !gallery) drawMain(); if (p.point) { const k = (b.points || []).findIndex(x => x.id === p.point); if (k >= 0) pick(k); else toast('Ese punto ya no existe en la ficha.', 'bad'); } });
    return { title: (p.revisar ? 'Revisar ' : 'Ficha ') + (b.part || b.name), nav: p.revisar ? 'diario' : 'biblioteca', cleanup: () => { if (rev) rev.stop(); planos.destroy(); stage.destroy(); } };
  };
})();
