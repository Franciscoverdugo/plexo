/* Alta de proyectos, listas de mediciones pegadas y comparación de una placa mala contra una buena. */
(function () {
  'use strict';
  const { h, clear, icon, btn, norm, field, input, area, select, empty, toast, dialog, confirm } = UI;
  const enc = encodeURIComponent, units = () => (Api.state && Array.isArray(Api.state.units) ? Api.state.units : []);
  const title = u => u.label || u.name || u.part || 'Equipo sin nombre';
  const cmp = { bad: '', good: '' };
  /* Un 403 con límite de plan se explica con calma y no borra lo escrito */
  const limitMsg = e => e && e.data && e.data.limit ? e.message + ' Lo que escribiste sigue aquí.' : (e && e.message) || 'No se pudo guardar.';
  UI.unitTitle = title;

  /* ---------- Agregar: dos caminos ---------- */
  UI.addDialog = async function () {
    let way = '';
    const choose = w => e => { way = w; e.currentTarget.closest('dialog').close(); };
    await dialog({ title: 'Agregar', body: h('div', { class: 'choices' },
      h('button', { type: 'button', class: 'choice', onclick: choose('medir') }, icon('pencil', 26), h('span', null, h('b', null, 'Nuevo proyecto'), h('small', null, 'Privado. Notas, fotos, mediciones y archivos de la placa que tienes en el banco.'))),
      h('button', { type: 'button', class: 'choice', onclick: choose('placa') }, icon('upload', 26), h('span', null, h('b', null, 'Subir una placa'), h('small', null, 'CAD (KiCad o Eagle), esquemático en imagen o foto, para tener su ficha. Empieza privada.')))),
      actions: [{ label: 'Cancelar' }] });
    if (way === 'medir') UI.measure(null); else if (way === 'placa') UI.pickBoard();
  };

  /* ¿Se puede medir sobre su foto o su CAD? */
  const visual = b => !!b && (b.kind === 'kicad' || !!UI.cover(b) || (b.kind === 'foto' && b.hasFile));
  /* Qué falla trae: las de siempre con un toque, o con sus palabras */
  UI.campoFalla = function (v0) {
    const t0 = String(v0 || '').trim(); let falla = Sintomas.exacta(t0) || '', otra = !!t0 && !falla, zona = '', nose = false, todas = false; const t = area({ rows: 2, maxlength: 600, value: otra ? t0 : '', placeholder: 'Ej. no prende desde que se mojó', 'aria-label': 'Qué falla trae' }), ops = h('div', { class: 'demo-ops', role: 'group', 'aria-label': 'Qué falla trae' });
    const dib = () => { const L = Sintomas.deArea(zona), l = todas ? L.slice() : L.slice(0, 8); if (falla && !l.includes(falla)) l.push(falla); clear(ops).append(...l.map(x => h('button', { type: 'button', 'aria-pressed': String(falla === x), onclick: () => { falla = falla === x ? '' : x; nose = false; dib(); } }, x)), todas || L.length <= 8 ? '' : h('button', { type: 'button', class: 'mas', onclick: () => { todas = true; dib(); } }, 'Más fallas'), h('button', { type: 'button', 'aria-pressed': String(otra), onclick: () => { otra = !otra; nose = false; dib(); if (otra) t.focus(); } }, 'Con mis palabras'), h('button', { type: 'button', 'aria-pressed': String(nose), onclick: () => { nose = !nose; if (nose) { falla = ''; otra = false; } dib(); } }, 'Todavía no sé')); t.hidden = !otra; }; dib();
    return { el: h('div', { class: 'falla-c' }, ops, t), area: z => { zona = z; dib(); }, lista: () => nose || !!falla || (otra && t.value.trim().length > 2), valor: () => [falla, otra ? t.value.trim() : ''].filter(Boolean).join('. ') };
  };
  /* Qué se guarda de un proyecto privado para reconocer piezas: se dice aquí mismo y se puede apagar */
  UI.campoAporta = v => { const c = h('input', { type: 'checkbox', checked: !!v }); return { el: h('label', { class: 'check' }, c, h('span', null, 'Ayudar a Plexo a reconocer estas piezas', h('small', null, 'Solo guarda qué dice impreso cada pieza y cuál es. Nunca tus fotos, mediciones, notas ni cliente.'))), valor: () => c.checked }; };
  /* Nuevo equipo: solo la placa y si está buena o con falla. Lo demás, plegado. */
  UI.measure = async function (board, texto, carpeta, cliente) {
    const boards = Api.all('boards');
    let chosen = board || null, state = 'falla', made = null, placa = null;
    /* La foto de la placa: se elige aquí y se endereza al crear. Sobre ella se identifica, se mide y sale el reporte. */
    const pic = h('div', { class: 'alta-foto' }), drawPic = () => { const b = chosen && visual(chosen) ? chosen : null; clear(pic).append(placa ? h('img', { src: placa.dataUrl, alt: 'Foto de la placa' }) : b ? UI.boardPic(b) : icon('camara', 30), h('div', null, h('b', null, placa ? 'Tu foto' : b ? 'Foto de la ficha' : 'Foto de tu placa'), h('small', null, placa ? 'Al crear la enderezas' : b ? 'Ya trae sus piezas señaladas' : 'De frente y completa. Aquí vas a señalar y medir')), btn(placa ? 'Cambiar' : b ? 'Usar la mía' : 'Subir foto', { on: () => { const i = h('input', { type: 'file', accept: 'image/*', hidden: true }); i.addEventListener('change', async () => { const f = i.files[0]; i.remove(); if (!f) return; try { const r = await UI.files.readBoardFile(f); if (!r.dataUrl) throw new Error('Esa no es una foto JPG, PNG o WebP.'); placa = { name: f.name, dataUrl: r.dataUrl }; drawPic(); } catch (e) { toast(e.message, 'bad'); } }); i.addEventListener('cancel', () => i.remove()); document.body.append(i); i.click(); } })); };
    const q = input({ placeholder: 'Modelo o número de placa', maxlength: 80, autocomplete: 'off', spellcheck: 'false', value: board ? board.name || board.part : texto || '' }), sug = h('ul', { class: 'minis' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Estado del equipo' });
    const drawSeg = () => { clear(seg); [['falla', 'Con falla'], ['buena', 'Buena'], ['duda', 'No sé todavía']].forEach(([k, t]) => seg.append(h('button', { type: 'button', 'aria-pressed': String(state === k), onclick: () => { state = k; drawSeg(); } }, t))); };
    const drawSug = () => {
      clear(sug);
      if (chosen) { sug.append(h('li', { class: 'note ok' }, icon('check', 18), h('span', null, 'Ligado a la ficha ', h('b', null, chosen.name || chosen.part), '. Te sugerirá sus puntos de medición. ', h('button', { type: 'button', class: 'linkb', onclick: () => { chosen = null; q.value = ''; drawSug(); q.focus(); } }, 'Cambiar')))); return; }
      const k = Ficha.key(q.value), w = norm(q.value).split(/\s+/).filter(Boolean); if (!w.length) return;
      boards.filter(b => (k.length >= 3 && Ficha.key(b.part + ' ' + (b.alias || '')).includes(k)) || w.every(x => norm([b.name, b.part, b.alias, b.maker].join(' ')).includes(x))).slice(0, 4).forEach(b => sug.append(h('li', null, h('button', { type: 'button', class: 'mini', onclick: () => { chosen = b; q.value = b.name || b.part; drawSug(); } }, h('span', { class: 'lib-name' }, h('b', null, b.name || b.part), h('small', null, [b.part, b.maker].filter(Boolean).join(' · ')))))));
    };
    const fal = UI.campoFalla(''), drawF = () => { fal.area(chosen ? UI.areaOf(chosen) : ''); drawPic(); }, aporta = UI.campoAporta(true);
    q.addEventListener('input', () => { if (chosen) { chosen = null; drawF(); } drawSug(); }); sug.addEventListener('click', () => drawF());
    const label = input({ maxlength: 80, placeholder: 'Ej. La de Don Luis' }), shared = h('input', { type: 'checkbox' });
    const serie = input({ maxlength: 60, placeholder: 'Opcional', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' }), llego = area({ rows: 2, maxlength: 500, placeholder: 'Ej. golpeada, sin tornillos, ya la habían abierto' }), fotos = [], fl = h('span', { class: 'hint', 'aria-live': 'polite' }), iguales = h('div'), verIguales = () => { const e = UI.iguales({ id: '', part: chosen ? chosen.part : q.value, boardId: chosen ? chosen.id : null, serie: serie.value }); clear(iguales); if (e) iguales.append(e); };
    const pideFotos = () => { const i = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true }); i.addEventListener('change', () => { fotos.push(...i.files); i.remove(); fl.textContent = fotos.length === 1 ? '1 foto lista' : fotos.length + ' fotos listas'; }); i.addEventListener('cancel', () => i.remove()); document.body.append(i); i.click(); }; serie.addEventListener('input', verIguales); sug.addEventListener('click', verIguales); q.addEventListener('input', verIguales); verIguales();
    const carp = UI.eligeCarpeta(carpeta), cli = UI.campoCliente((cliente || {}).cliente, (cliente || {}).tel), ent = input({ type: 'date' }), sint = fal.valor; drawF(); drawSeg(); drawSug();
    await dialog({ title: 'Nuevo proyecto', body: h('div', { class: 'form' },
      field('¿Qué placa es?', q, board ? null : 'Si ya tiene ficha, elígela de la lista. Si no, escribe su número y sigue.'), sug, pic, iguales,
      h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Qué falla trae?'), fal.el),
      h('details', { class: 'hist', open: !!cliente }, h('summary', null, 'Cliente, serie y más (opcional)'), h('div', { class: 'form' }, cli.el, h('div', { class: 'dos-campos' }, field('Nombre para reconocerlo', label), field('Número de serie', serie)), h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Cómo está?'), seg), h('div', { class: 'dos-campos' }, field('Fecha de entrega', ent), field('Carpeta', carp)), field('Cómo llegó', llego), h('div', { class: 'row' }, btn('Fotos de cómo llegó', { icon: 'camara', on: pideFotos }), fl), UI.hayEquipo() ? h('label', { class: 'check' }, shared, h('span', null, 'Que lo vea todo mi taller')) : null)),
      aporta.el, h('p', { class: 'hint' }, icon('lock', 16), ' Solo tú lo ves. Tú decides después qué publicar.'), err),
      actions: [{ label: 'Cancelar' }, { label: 'Crear proyecto', kind: 'primary', before: async () => {
        const text = q.value.trim();
        if (!chosen && Ficha.key(text).length < 2) { err.textContent = 'Escribe el modelo o número de la placa.'; err.hidden = false; q.focus(); return false; }
        if (!fal.lista()) { err.textContent = 'Elige la falla que trae, o «Todavía no sé».'; err.hidden = false; fal.el.scrollIntoView({ block: 'center' }); return false; }
        const body = Object.assign(chosen ? { boardId: chosen.id } : { part: text, name: text, area: 'Otra' }, { state, label: label.value.trim(), symptom: sint(), serie: serie.value.trim(), llego: llego.value.trim(), shared: shared.checked, aporta: aporta.valor(), carpeta: carp.value || undefined, avance: 'nuevo', entrega: ent.value || undefined }, cli.valor());
        try { made = await Api.act('POST', '/api/units', body); return true; } catch (e) { err.textContent = limitMsg(e); err.hidden = false; return false; }
      } }] });
    if (made && fotos.length) { const fin = UI.busy('Subiendo las fotos…'); let mal = 0; for (const f of fotos) { try { const r = await UI.files.readBoardFile(f); if (!r.dataUrl) throw new Error('no es foto'); await Api.post('/api/notas', { unit: made.id, text: 'Cómo llegó', file: { name: f.name, dataUrl: r.dataUrl } }); } catch (e) { mal++; } } fin(); if (mal) toast(mal === 1 ? 'Una foto no se pudo subir. Agrégala en la bitácora.' : mal + ' fotos no se pudieron subir. Agrégalas en la bitácora.', 'bad'); }
    if (made && placa) {
      const d = await UI.straighten(placa.dataUrl); if (d) { const fin = UI.busy('Subiendo la foto…'); try { const t = (await Api.act('POST', '/api/units/' + enc(made.id) + '/tarjeta')).id; await Api.post('/api/boards/' + enc(t) + '/docs', { name: placa.name, dataUrl: d }); await Api.load(); } catch (e) { toast('La foto no se pudo subir. Agrégala desde el proyecto.', 'bad'); } fin(); }
      return UI.go('#/diario/' + enc(made.id) + '/revision');
    }
    /* Con ficha y falla conocidas se pasa directo a medir */
    if (made && chosen && chosen.fallas && sint()) return UI.go(UI.rutaMedir(made, chosen));
    if (made) UI.go(board && board.kind !== 'datos' && visual(board) ? '#/ficha/' + enc(chosen.id) + '/medir/' + enc(made.id) : '#/diario/' + made.id);
  };

  /* Pegar una lista de mediciones en un proyecto */
  UI.pegarLista = async function (u, modo, etapa, listo) {
      const t = area({ rows: 8, maxlength: 20000, placeholder: 'PP3V3 diodo 0.452\nPPBUS_G3H 12.6 V\nU15 pin 3 ohm 4.7k sin alimentación', 'aria-label': 'Lista de mediciones, una por renglón', spellcheck: 'false' });
      const m = select(Object.keys(Diario.MODES).filter(k => k !== 'onda').map(k => [k, 'Si no dice el tipo: ' + Diario.MODES[k].toLowerCase()]), modo), prev = h('div', { 'aria-live': 'polite' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
      const sync = () => { const r = Diario.parse(t.value, m.value); clear(prev); if (!t.value.trim()) return;
        prev.append(h('p', { class: 'insp-label' }, r.items.length + (r.items.length === 1 ? ' medición entendida' : ' mediciones entendidas')), r.items.length ? h('ul', { class: 'reads reads-s' }, r.items.slice(0, 40).map(i => h('li', null, h('span', { class: 'lib-name' }, h('b', null, i.name), h('small', null, [Diario.MODES[i.mode], i.condition].filter(Boolean).join(' · '))), h('strong', null, Diario.show(i))))) : null,
          r.errors.length ? h('div', { class: 'note warn' }, icon('alert', 18), h('div', null, h('b', null, r.errors.length === 1 ? '1 renglón no se entendió' : r.errors.length + ' renglones no se entendieron'), ' (no se guardarán):', h('ul', null, r.errors.slice(0, 12).map(e => h('li', null, 'Renglón ' + e.line + ': ' + e.text))))) : null); };
      t.addEventListener('input', sync); m.addEventListener('change', sync);
      let res = null;
      const ok = await dialog({ title: 'Pegar una lista de mediciones', wide: true, body: h('div', { class: 'form' }, h('p', { class: 'hint' }, 'Una medición por renglón: punto, tipo (opcional) y valor. Sirve lo que copies de una hoja de cálculo o de tus notas.'), t, m, prev, err),
        actions: [{ label: 'Cancelar' }, { label: 'Guardar las entendidas', kind: 'primary', before: async () => { if (!Diario.parse(t.value, m.value).items.length) { err.textContent = 'No hay ningún renglón que se entienda todavía.'; err.hidden = false; return false; } try { res = await Api.post('/api/units/' + enc(u.id) + '/readings', { text: t.value, mode: m.value, stage: etapa }); return true; } catch (e) { err.textContent = limitMsg(e); err.hidden = false; return false; } } }] });
      if (!ok) return;
      await listo();
      toast((res && Number.isFinite(res.added) ? res.added : 'Las') + ' mediciones guardadas' + (res && res.errors && res.errors.length ? '; ' + res.errors.length + ' renglones no se entendieron' : ''));
    };

  /* ---------- Comparar ---------- */
  UI.compareWith = (bad, good) => { cmp.bad = bad || ''; cmp.good = good || ''; UI.go('#/comparar'); };
  UI.views.comparar = function (root) {
    root.className = 'page page-narrow';
    const all = units().slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
    let view = null;
    root.append(h('a', { class: 'back', href: '#/diario' }, icon('left', 18), 'Proyectos'), h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Comparar'), h('p', { class: 'lead' }, 'Pon la placa con falla junto a una buena y mira dónde difieren. Son pistas posibles, no un diagnóstico.'))));
    if (!all.length) { root.append(empty('chart', 'Primero mide un equipo', 'Para comparar necesitas al menos un equipo con mediciones en tus proyectos.', btn('Nuevo proyecto', { kind: 'primary', on: () => UI.measure(null) }))); return { title: 'Comparar', nav: 'diario' }; }
    if (!all.some(u => u.id === cmp.bad)) cmp.bad = (all.find(u => u.state === 'falla') || all[0]).id;
    const out = h('div', { 'aria-live': 'polite' });
    const sb = select(all.map(u => [u.id, title(u) + ' · ' + (Diario.STATES[u.state] || '')]), cmp.bad), sg = select([], '');
    const fillGood = () => {
      const bad = all.find(u => u.id === sb.value), opts = [];
      all.filter(u => u.id !== bad.id).sort((a, b) => (Ficha.key(b.part) === Ficha.key(bad.part) ? 1 : 0) - (Ficha.key(a.part) === Ficha.key(bad.part) ? 1 : 0) || (b.state === 'buena' ? 1 : 0) - (a.state === 'buena' ? 1 : 0)).forEach(u => opts.push(['u:' + u.id, 'Otro equipo: ' + title(u) + ' · ' + (Diario.STATES[u.state] || '')]));
      opts.push(['same', 'La misma placa: antes y después de reparar']);
      if (bad.boardId && Api.one('boards', bad.boardId)) opts.push(['board', 'Referencia de la ficha ' + (bad.part || '')]);
      clear(sg); opts.forEach(([v, t]) => sg.append(h('option', { value: v }, t)));
      sg.value = opts.some(o => o[0] === cmp.good) ? cmp.good : (opts.find(o => o[0].startsWith('u:') && (all.find(u => 'u:' + u.id === o[0]) || {}).state === 'buena') || opts.find(o => o[0] === 'board') || opts[0])[0];
    };
    const val = (r, mode) => r ? Diario.show(Object.assign({ mode }, r)) || '—' : '—';
    async function go() {
      cmp.bad = sb.value; cmp.good = sg.value;
      const bad = all.find(u => u.id === sb.value), body = { bad: { unit: bad.id } };
      if (sg.value === 'same') { body.bad.stage = 'antes'; body.good = { unit: bad.id, stage: 'despues' }; } else if (sg.value === 'board') body.good = { board: bad.boardId }; else body.good = { unit: sg.value.slice(2) };
      clear(out).append(h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Comparando…')); if (view) { view.destroy(); view = null; }
      let r; try { r = await Api.post('/api/units/compare', body); } catch (e) { clear(out).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); return; }
      const rows = Array.isArray(r.rows) ? r.rows : [], c = r.count || {}, key = ['distinta', 'dudosa', 'condicion', 'manual'], main = rows.filter(x => key.includes(x.level)), same = rows.filter(x => x.level === 'igual'), rest = rows.filter(x => x.level === 'sinReferencia' || x.level === 'sinMedir');
      const LV = { distinta: ['Distinta', 'bad', 'alert'], dudosa: ['Dudosa', 'warn', 'info'], condicion: ['Otra condición', 'warn', 'info'], manual: ['A ojo', 'ink', 'info'], igual: ['Igual', 'ok', 'check'], sinReferencia: ['Sin referencia', '', 'info'], sinMedir: ['Falta medir', '', 'info'] };
      const marked = main.filter(x => Array.isArray(x.at));
      const row = (x, n) => { const L = LV[x.level] || [x.level, '', 'info']; return h('li', { class: 'dif dif-' + x.level },
        h('div', { class: 'dif-top' }, h('b', null, (n ? n + '. ' : '') + String(x.name || 'Punto')), h('span', { class: 'badge badge-' + L[1] }, icon(L[2], 14), ' ', L[0])),
        h('small', null, [Diario.MODES[x.mode] || x.mode, x.condition].filter(Boolean).join(' · ')),
        h('div', { class: 'dif-vals' }, h('div', null, h('span', null, sg.value === 'same' ? 'Antes' : 'Con falla'), h('strong', null, val(x.bad, x.mode))), h('div', null, h('span', null, sg.value === 'same' ? 'Después' : sg.value === 'board' ? 'Referencia' : 'Buena'), h('strong', null, val(x.good, x.mode))),
          Number.isFinite(x.diff) ? h('div', null, h('span', null, 'Diferencia'), h('strong', null, (x.diff > 0 ? '+' : x.diff < 0 ? '−' : '') + Diario.show({ mode: x.mode, value: Math.abs(x.diff) }) + (Number.isFinite(x.pct) ? ' (' + (x.pct > 0 ? '+' : x.pct < 0 ? '−' : '') + Math.abs(x.pct) + '%)' : ''))) : null),
        x.why ? h('p', { class: 'dif-why' }, String(x.why)) : null); };
      const photoBox = h('div');
      clear(out).append(
        r.samePart === false ? h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, h('b', null, 'Son números de parte diferentes. '), 'Los valores de una placa pueden no aplicar a la otra: toma las diferencias con cuidado.')) : null,
        h('div', { class: 'dif-sum' }, h('strong', null, (c.distinta || 0) + (c.distinta === 1 ? ' distinta' : ' distintas')), h('span', null, [(c.dudosa || 0) + (c.dudosa === 1 ? ' dudosa' : ' dudosas'), (c.igual || 0) + (c.igual === 1 ? ' igual' : ' iguales'), (r.compared || 0) + ' comparadas'].join(' · ')), h('small', null, ((r.bad && r.bad.label) || 'Con falla') + ' contra ' + ((r.good && r.good.label) || 'la referencia'))),
        !rows.length ? h('p', { class: 'none' }, 'No hay puntos en común que comparar. Mide en las dos placas los mismos puntos, con el mismo nombre y el mismo tipo de medición.') : null,
        rows.length && !main.length ? h('p', { class: 'note ok' }, icon('check', 18), 'Ningún punto medido se sale del margen. Si la falla sigue, mide más puntos: la diferencia puede estar donde aún no has medido.') : null,
        photoBox,
        main.length ? h('ol', { class: 'difs' }, main.map(x => row(x, marked.includes(x) ? marked.indexOf(x) + 1 : 0))) : null,
        same.length ? h('details', { class: 'hist' }, h('summary', null, same.length + (same.length === 1 ? ' punto igual' : ' puntos iguales')), h('ol', { class: 'difs' }, same.map(x => row(x, 0)))) : null,
        rest.length ? h('details', { class: 'hist' }, h('summary', null, rest.length + ' sin pareja: falta medir o no hay referencia'), h('ol', { class: 'difs' }, rest.map(x => row(x, 0)))) : null,
        rows.length ? h('p', { class: 'hint' }, 'El margen depende del tipo de medición. «Distinta» señala dónde mirar primero; la causa la confirmas tú en el banco.') : null);
      if (marked.length && bad.hasPhoto) {
        try { const ph = await Api.get('/api/units/' + enc(bad.id) + '/photo'); if (/^data:image\/(png|jpeg|webp);base64,/.test(ph.photo || '') && photoBox.isConnected) { const host = h('div', { class: 'unit-photo stage' }, h('div', { class: 'stage-canvas' })); photoBox.append(host, h('p', { class: 'hint' }, 'Los números en la foto son los puntos distintos o dudosos de la lista.')); view = new BoardView(host.firstChild, {}); await view.setPhoto(ph.photo); view.size(); view.fit(); view.marks = marked.map(x => x.at); view.draw(); } } catch (e) { /* sin foto */ }
      }
    }
    sb.addEventListener('change', () => { cmp.good = ''; fillGood(); go(); }); sg.addEventListener('change', go);
    fillGood();
    root.append(h('div', { class: 'form' }, field('Placa con falla', sb), field('Contra', sg)), out);
    go();
    return { title: 'Comparar', nav: 'diario', cleanup: () => { if (view) view.destroy(); } };
  };
})();
