/* Crear caso: lista de tus casos y editor sobre la placa. Todo caso pasa por revisión antes de publicarse. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, area, select, empty, toast, dialog, confirm, AREAS, areaOf, SYSTEMS, TOOLS } = UI;
  const ST = { borrador: ['Borrador', 'ink'], revision: ['En revisión', 'warn'], publicado: ['Publicado', 'ok'] };
  const MODE_TOOL = { V: 'Multímetro, volts CD', ohm: 'Multímetro, ohms, sin alimentación', diodo: 'Multímetro, prueba de diodo', onda: 'Osciloscopio' };

  const pendingFix = id => Api.all('contribs').some(k => k.kind === 'caso' && k.status === 'revision' && k.payload && k.payload.caseId === id);
  UI.newCase = async function (boardId) {
    const b = Api.one('boards', boardId) || Api.all('boards')[0];
    if (!b) { toast('Primero agrega una placa a la biblioteca.', 'bad'); UI.go('#/biblioteca'); return; }
    try {
      const c = await Api.act('POST', '/api/cases', { boardId: b.id, price: 5, title: '', symptom: '', vehicle: b.vehicle || '', area: areaOf(b), system: 'Alimentación', difficulty: 'Media', minutes: 30, free: 1, steps: [], safety: '', cause: '', solution: '', verify: '' });
      UI.go('#/crear/' + c.id);
    } catch (e) { toast(e.message, 'bad'); }
  };

  UI.views.crear = function (root) {
    root.className = 'page';
    const mine = Api.all('cases').filter(c => c.mine).sort((a, b) => b.created - a.created), boards = Api.all('boards').filter(b => b.mine || b.public);
    root.append(h('header', { class: 'page-head' },
      h('div', null, h('h1', null, 'Crear caso'), h('p', { class: 'lead' }, 'Documenta una reparación sobre la ficha de la placa: señalas cada medición, explicas la causa y la solución. Otra persona lo revisa antes de publicarse.')),
      boards.length && mine.length ? h('div', { class: 'row' }, btn('Nuevo caso', { kind: 'primary', icon: 'plus', on: () => UI.newCase(boards.find(b => b.public) ? boards.find(b => b.public).id : boards[0].id) })) : null));
    if (!boards.length) { root.append(empty('board', 'Primero necesitas una placa', 'Un caso se documenta sobre una placa de tu biblioteca.', h('a', { class: 'btn btn-primary', href: '#/biblioteca' }, 'Ir a la biblioteca'))); return { title: 'Crear caso', nav: 'crear' }; }
    if (!mine.length) root.append(empty('pencil', 'Aún no has documentado ningún caso', 'Empieza con una falla que ya resolviste: tres mediciones, la causa y la reparación bastan para enviarlo a revisión.', btn('Nuevo caso', { kind: 'primary', icon: 'plus', on: () => UI.newCase((boards.find(b => b.public) || boards[0]).id) })));
    else root.append(h('ul', { class: 'lib' }, mine.map(c => {
      const b = Api.one('boards', c.boardId), st = pendingFix(c.id) ? ['Corrección en revisión', 'warn'] : ST[c.status] || ST.borrador;
      return h('li', null, h('a', { class: 'lib-row lib-row-case', href: '#/crear/' + encodeURIComponent(c.id) },
        UI.boardPic(b),
        h('span', { class: 'lib-name' }, h('b', null, c.title || 'Caso sin título'), h('small', null, [b ? b.part || b.name : 'Sin placa', (c.steps || []).length + ' mediciones', UI.gratis() ? null : fmt.credits(c.price || 0)].filter(Boolean).join(' · '))),
        h('span', { class: 'lib-rights' }, badge(st[0], st[1]), c.reviewNote && c.status === 'borrador' ? h('small', null, 'Devuelto: ' + c.reviewNote) : null),
        h('span', { class: 'lib-ver' }, h('small', null, fmt.date(c.updated || c.created))), h('span', { class: 'lib-cases' }, UI.qualityLine(c))));
    })));
    return { title: 'Crear caso', nav: 'crear' };
  };

  UI.views.editor = function (root, p) {
    const c = Api.one('cases', p.id);
    if (!c || !c.mine) {
      root.className = 'page';
      root.append(empty('alert', 'Este caso no se puede editar', 'No existe o no es tuyo.', h('a', { class: 'btn btn-primary', href: '#/crear' }, 'Ver tus casos')));
      return { title: 'Caso no encontrado', nav: 'crear' };
    }
    const w = JSON.parse(JSON.stringify(c));
    w.steps = Array.isArray(w.steps) ? w.steps : [];
    const published = c.status === 'publicado', pending = c.status === 'revision' || pendingFix(c.id), draft = c.status === 'borrador';
    let board = Api.one('boards', w.boardId), tab = 'datos', open = -1, timer = 0, dirty = false;
    root.className = 'bench';
    const stageHost = h('div', { class: 'bench-stage' }), panel = h('aside', { class: 'bench-panel', 'aria-label': 'Editor del caso' });
    root.append(stageHost, panel);
    const stage = new UI.Stage(stageHost, {
      hint: 'Toca la placa donde mediste para agregar una medición',
      actions: s => pending ? null : [btn('Agregar medición aquí', { kind: 'accent', icon: 'plus', on: () => addStep(s) }), open >= 0 && w.steps[open] ? btn('Mover aquí la medición ' + (open + 1), { small: true, on: () => { Object.assign(w.steps[open], target(s)); if (!s.part) { delete w.steps[open].ref; delete w.steps[open].pin; } changed(); drawTab(); showOn(open); } }) : null],
      onPick: hit => { const v = stage.view, s = v.toScreen(hit.at); for (let k = 0; k < v.marks.length; k++) { const m = v.marks[k]; if (m) { const t = v.toScreen(m); if (Math.hypot(t[0] - s[0], t[1] - s[1]) < 20) { open = k; tab = 'mediciones'; drawTabs(); showOn(k); return true; } } } return false; }
    });
    const data = () => UI.boardData(board);
    const setMarks = () => { const d = data(); stage.view.marks = w.steps.map(s => Array.isArray(s.at) && !(s.ref && UI.partOf(d, s.ref)) ? s.at : null); stage.view.draw(); };
    const showOn = k => { if (w.steps[k]) stage.showStep(w.steps[k], k); setMarks(); };
    const loadBoard = () => stage.load(board).then(setMarks);
    function target(s) {
      const t = { side: stage.view.side };
      if (s.part) { t.ref = s.part.ref; if (s.pad) t.pin = s.pad.n; else delete t.pin; t.at = (s.pad ? s.pad.p : s.part.at).slice(0, 2); }
      else t.at = [Math.round(s.at[0] * 100) / 100, Math.round(s.at[1] * 100) / 100];
      return t;
    }
    function addStep(s, extra) {
      if (w.steps.length >= 30) { toast('Un caso admite hasta 30 mediciones.', 'bad'); return; }
      w.steps.push(Object.assign({ title: '', text: '', tool: TOOLS[0], expected: '', found: '' }, target(s), extra || {}));
      open = w.steps.length - 1; tab = 'mediciones'; stage.closeInsp(); changed(); drawTabs(); showOn(open);
      const t = body.querySelector('.sedit input'); if (t) t.focus({ preventScroll: true });
    }

    const banner = h('div'), tabBar = h('div', { class: 'seg seg-scroll', role: 'group', 'aria-label': 'Partes del caso' }), body = h('div', { class: 'tab-body' }), saved = h('span', { class: 'saved', role: 'status' });
    panel.append(h('header', { class: 'case-head' }, h('a', { class: 'back', href: '#/crear' }, icon('left', 18), 'Tus casos'), h('h1', null, published ? 'Corregir caso' : 'Documentar un caso'), board ? h('p', { class: 'case-meta' }, 'Sobre la ficha ', h('a', { href: '#/ficha/' + encodeURIComponent(board.id) }, board.part || board.name)) : null, banner), tabBar, body);

    const KEYS = ['title', 'symptom', 'vehicle', 'area', 'system', 'difficulty', 'minutes', 'safety', 'free', 'steps', 'cause', 'solution', 'verify'];
    const payload = () => { const o = { price: w.price }; KEYS.forEach(k => { o[k] = w[k]; }); return o; };
    async function persist() { clearTimeout(timer); if (!draft || !dirty) return; dirty = false; try { await Api.put('/api/cases/' + encodeURIComponent(c.id), payload()); saved.textContent = 'Borrador guardado'; } catch (e) { dirty = true; saved.textContent = 'No se pudo guardar: ' + e.message; } }
    function changed() { dirty = true; if (draft) { saved.textContent = 'Guardando…'; clearTimeout(timer); timer = setTimeout(persist, 500); } const n = tabBar.querySelector('[data-n]'); if (n) n.textContent = w.steps.length || ''; }
    const bind = (k, el, num) => { el.addEventListener('input', () => { w[k] = num ? (el.value === '' ? 0 : Number(el.value)) : el.value; changed(); }); el.addEventListener('change', () => { w[k] = num ? (el.value === '' ? 0 : Number(el.value)) : el.value; changed(); }); return el; };
    /* El servidor conoce los derechos reales de la placa: aquí solo se muestra su veredicto */
    const checks = () => { const bd = board && board.rights && board.rights.ok && !board.confidential ? Object.assign({}, board, { origin: 'propia', declared: true }) : board; const l = Ficha.checks({ kind: 'caso', payload: w }, bd, []); if (board && !board.confidential) l.push({ ok: !!board.public, label: 'La placa ya es una ficha pública' }); return l; };

    function drawBanner() {
      clear(banner);
      if (pending) banner.append(h('p', { class: 'note' }, icon('clock', 18), h('span', null, h('b', null, 'En revisión. '), 'No se puede editar mientras un revisor lo evalúa. ', 'Lo revisa otra persona; verás aquí el resultado.')));
      else if (published) banner.append(h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'Corrección de un caso publicado. '), 'Lo publicado no cambia hasta que un revisor apruebe la corrección. Quien ya lo desbloqueó la recibe sin pagar otra vez. Si sales de esta página sin enviarla, se pierde.')));
      else if (c.reviewNote) banner.append(h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'El revisor lo devolvió: '), c.reviewNote)));
    }
    function drawTabs() {
      clear(tabBar);
      const left = checks().filter(x => !x.ok).length;
      [['datos', 'Datos'], ['mediciones', 'Mediciones'], ['diagnostico', 'Diagnóstico'], ['enviar', pending ? 'Estado' : 'Enviar']].forEach(([k, t]) => tabBar.append(h('button', { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; drawTabs(); } }, t,
        k === 'mediciones' ? h('span', { class: 'count', 'data-n': '1' }, w.steps.length || '') : null, k === 'enviar' && left && !pending ? h('span', { class: 'count count-warn' }, left) : null)));
      drawTab();
    }
    function drawTab() {
      clear(body);
      const fs = h('fieldset', { class: 'form plain', disabled: pending });
      body.append(fs); ({ datos, mediciones, diagnostico, enviar })[tab](fs);
    }

    function datos(fs) {
      const boards = Api.all('boards').filter(b => b.mine || b.public || b.id === w.boardId), bs = select(boards.map(b => [b.id, (b.part || b.name) + (b.confidential ? ' (confidencial)' : b.public ? '' : ' (privada)')]), w.boardId, { disabled: true });
      bs.addEventListener('change', () => { w.boardId = bs.value; board = Api.one('boards', bs.value); toast('La placa de un caso se elige al crearlo. Para usar otra, crea el caso desde esa ficha.', 'bad'); bs.value = c.boardId; });
      const price = bind('price', input({ type: 'number', min: 1, max: 50, step: 1, value: w.price, inputmode: 'numeric', disabled: published }), true), earn = h('p', { class: 'hint' });
      const sync = () => { const meId = Api.me ? Api.me.id : 'yo', sp = Ficha.splitSale(w.price || 0, 0.6, meId, board ? UI.boardContribs(board.id).filter(k => k.status === 'publicado') : []); earn.textContent = w.price >= 1 && w.price <= 50 ? 'Con la ficha como está hoy, por cada venta recibirías ' + fmt.credits(sp.people[meId] || 0) + ' de ' + fmt.credits(w.price) + '. El resto de la parte de autores va a quienes construyeron la ficha. Créditos de prueba: 1 crédito equivaldría a 1 USD.' : 'Entre 1 y 50 créditos.'; };
      price.addEventListener('input', sync); sync();
      fs.append(
        field('Placa', bs, 'El caso pertenece a la ficha de este número de parte. Para otra placa, crea el caso desde su ficha.'),
        field('Título', bind('title', input({ value: w.title, maxlength: 160, placeholder: 'La falla como la describiría el cliente' }))),
        field('Síntoma', bind('symptom', area({ value: w.symptom, maxlength: 1200, placeholder: 'Qué hace el equipo, en qué condiciones y qué ya se descartó' }))),
        h('div', { class: 'two' }, field('Área', bind('area', select(AREAS, areaOf(w)))), field('Sistema', bind('system', select(SYSTEMS.includes(w.system) ? SYSTEMS : SYSTEMS.concat(w.system || 'Otro'), w.system)))),
        field('Equipo o vehículo', bind('vehicle', input({ value: w.vehicle, maxlength: 120 }))),
        h('div', { class: 'two' }, field('Dificultad', bind('difficulty', select(['Básica', 'Media', 'Alta'], w.difficulty))), field('Minutos aproximados', bind('minutes', input({ type: 'number', min: 1, max: 600, value: w.minutes, inputmode: 'numeric' }), true))),
        field('Aviso de seguridad (opcional)', bind('safety', area({ value: w.safety || '', maxlength: 600, rows: 2, placeholder: 'Ej. El bus de CD conserva carga: descarga los capacitores y mide antes de tocar' })), 'Llénalo si alguna medición toca la red eléctrica, un bus de CD o capacitores cargados. Se muestra destacado antes del primer paso.'),
        UI.gratis() ? null : h('div', { class: 'two' }, field('Precio en créditos', price), field('Pasos gratis', bind('free', input({ type: 'number', min: 0, max: 10, value: w.free, inputmode: 'numeric', disabled: published }), true))), UI.gratis() ? null : earn,
        h('p', { class: 'hint' }, 'Se publica con tu nombre: ' + ((Api.me && Api.me.name) || '') + '.'));
    }

    function mediciones(fs) {
      const d = data(), pts = (board && board.points) || [];
      fs.append(h('p', { class: 'hint' }, 'Toca la placa en el punto donde mediste', d ? ', o busca el componente,' : '', ' y elige «Agregar medición aquí».'));
      if (pts.length) {
        const ps = select([['', 'Usar un punto de la ficha…']].concat(pts.map(x => [x.id, x.name])), '', { 'aria-label': 'Agregar una medición desde un punto de la ficha' });
        ps.addEventListener('change', () => {
          const x = pts.find(q => q.id === ps.value); if (!x) return;
          const cons = Ficha.consensus(x, UI.boardContribs(board.id)), part = UI.partOf(d, x.ref), pad = UI.padOf(part, x.pin);
          const s = part ? { part, pad } : { at: x.at || [0, 0] };
          addStep(s, { title: x.name, tool: MODE_TOOL[x.mode] || TOOLS[0], expected: cons.people ? UI.val(cons.median) + UI.unit(x.mode) + (x.condition ? ' (' + x.condition + ')' : '') : '' });
        });
        fs.append(ps);
      }
      if (!w.steps.length) { fs.append(h('p', { class: 'none' }, 'Aún no hay mediciones. Se necesitan al menos 3 para enviar el caso.')); return; }
      const dl = h('datalist', { id: 'tools' }, TOOLS.map(t => h('option', { value: t })));
      fs.append(dl, h('ol', { class: 'sedit-list' }, w.steps.map((s, k) => {
        const on = k === open, part = UI.partOf(d, s.ref);
        const where = s.ref ? s.ref + (s.pin ? ' · pin ' + s.pin : '') + (part ? '' : ' (no está en esta placa)') : 'Punto marcado';
        const move = (to) => { const x = w.steps.splice(k, 1)[0]; w.steps.splice(to, 0, x); open = to; changed(); drawTab(); showOn(to); const f = body.querySelector('.sedit.on .sedit-head'); if (f) f.focus(); };
        const li = h('li', { class: 'sedit' + (on ? ' on' : '') },
          h('div', { class: 'sedit-bar' },
            h('button', { type: 'button', class: 'sedit-head', 'aria-expanded': String(on), onclick: () => { open = on ? -1 : k; drawTab(); if (!on) showOn(k); } }, h('span', { class: 'num' }, k + 1), h('span', null, h('b', null, s.title || 'Medición sin nombre'), h('small', null, where))),
            UI.iconBtn('up', 'Subir la medición ' + (k + 1), () => k > 0 && move(k - 1)), UI.iconBtn('down', 'Bajar la medición ' + (k + 1), () => k < w.steps.length - 1 && move(k + 1)),
            UI.iconBtn('trash', 'Borrar la medición ' + (k + 1), async () => { if (await confirm('Borrar la medición ' + (k + 1), s.title ? '«' + s.title + '» se quita del caso.' : 'Se quita del caso.', 'Borrar', true)) { w.steps.splice(k, 1); open = -1; changed(); drawTabs(); setMarks(); } })));
        if (on) {
          const sb = (key, el) => { el.addEventListener('input', () => { s[key] = el.value; changed(); if (key === 'title') li.querySelector('.sedit-head b').textContent = el.value || 'Medición sin nombre'; }); return el; };
          li.append(h('div', { class: 'form sedit-body' },
            field('Qué se mide', sb('title', input({ value: s.title, maxlength: 160, placeholder: 'Ej. Salida del regulador de 5 V' }))),
            field('Con qué', sb('tool', input({ value: s.tool, maxlength: 80, list: 'tools' }))),
            h('div', { class: 'two' }, field('Debe medir', sb('expected', input({ value: s.expected, maxlength: 200, placeholder: 'Ej. 4.8 a 5.2 V' }))), field('En este caso midió', sb('found', input({ value: s.found, maxlength: 200, placeholder: 'Ej. 0.3 V' })))),
            field('Cómo medir y qué significa', sb('text', area({ value: s.text, maxlength: 2000, rows: 4 }))),
            h('p', { class: 'hint' }, 'Para cambiar el lugar, toca otro punto de la placa y elige «Mover aquí la medición ' + (k + 1) + '».')));
        }
        return li;
      })));
    }

    function diagnostico(fs) {
      fs.append(field('Causa', bind('cause', area({ value: w.cause, maxlength: 2000, placeholder: 'Qué pieza o condición provocó la falla' }))),
        field('Reparación', bind('solution', area({ value: w.solution, maxlength: 3000, rows: 5, placeholder: 'Qué hiciste, con qué precauciones y qué no conviene hacer' })), UI.gratis() ? '' : 'Esta parte y los pasos que no son gratis solo los ve quien desbloquea el caso.'),
        field('Comprobación', bind('verify', area({ value: w.verify, maxlength: 2000, placeholder: 'Cómo confirmaste que quedó bien' }))));
    }

    function enviar(fs) {
      const list = checks(), ok = Ficha.ready(list), conf = board && board.confidential;
      fs.append(h('p', { class: 'insp-label' }, 'Control de calidad antes de enviar'), UI.checkList(list),
        h('p', { class: 'hint' }, conf ? 'La placa es confidencial: este caso se queda como borrador privado de tu taller.' : 'Basta con información suficiente y honesta. Después lo revisa una persona y, si falta algo, te lo devuelve con una nota.'));
      if (pending) return;
      const send = async () => {
        const url = '/api/cases/' + encodeURIComponent(c.id);
        if (published) {
          const t = area({ maxlength: 400, placeholder: 'Ej. Corregí el valor esperado del paso 2' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
          const go = await dialog({ title: 'Enviar corrección', body: h('div', { class: 'form' }, field('¿Qué corregiste?', t, 'Queda en el historial del caso.'), err), actions: [{ label: 'Cancelar' }, { label: 'Enviar a revisión', kind: 'primary', before: async () => {
            let m = t.value.trim().length < 10 ? 'Describe qué corregiste (al menos 10 letras).' : '';
            if (!m) try { const ch = payload(); delete ch.price; delete ch.free; await Api.act('POST', url + '/correct', { changes: ch, note: t.value.trim() }); } catch (e) { m = e.message; }
            err.textContent = m; err.hidden = !m; return m ? false : true; } }] });
          if (!go) return;
        } else {
          dirty = true; await persist();
          if (dirty) { toast('No se pudo guardar el borrador antes de enviarlo.', 'bad'); return; }
          if (!await UI.act(() => Api.act('POST', url + '/submit'))) return;
        }
        toast(published ? 'Corrección enviada a revisión' : 'Caso enviado a revisión'); UI.refreshChrome(); UI.go('#/crear/' + c.id, true);
      };
      const out = h('div', { class: 'row' });
      if (draft) out.append(btn('Guardar borrador', { on: async () => { dirty = true; await persist(); toast('Borrador guardado'); } }));
      if (!conf) out.append(btn(published ? 'Enviar corrección a revisión' : 'Enviar a revisión', { kind: 'primary', disabled: !ok, on: send }));
      out.append(h('a', { class: 'btn', href: '#/caso/' + encodeURIComponent(c.id) }, 'Vista previa'));
      body.append(out, saved);
      if (draft) body.append(h('div', { class: 'row' }, btn('Borrar este caso', { kind: 'danger-quiet', icon: 'trash', on: async () => { if (await confirm('Borrar el caso', 'El borrador se borra del servidor.', 'Borrar', true)) { clearTimeout(timer); dirty = false; if (await UI.act(() => Api.act('DELETE', '/api/cases/' + encodeURIComponent(c.id)), 'Caso borrado')) UI.go('#/crear'); } } })));
    }

    drawBanner(); drawTabs();
    if (board) loadBoard(); else stage.load(null);
    return { title: c.title || 'Nuevo caso', nav: 'crear', cleanup: () => { persist(); stage.destroy(); } };
  };
})();
