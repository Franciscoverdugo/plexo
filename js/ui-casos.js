/* Vistas: catálogo de casos, solicitudes «Se busca» y lectura de un caso sobre la placa. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, norm, field, input, area, select, empty, toast, dialog, confirm, Wallet, AREAS, areaOf } = UI;
  const filter = UI.caseFilter = { q: '', system: '', area: '' };


  function caseCard(c) {
    const b = Api.one('boards', c.boardId), open = Wallet.has(c), n = (c.steps || []).length;
    const first = c.steps && c.steps[0] && !c.steps[0].locked && c.steps[0].ref ? c.steps[0] : null;
    return h('li', null, h('a', { class: 'card', href: '#/caso/' + encodeURIComponent(c.id) },
      h('div', { class: 'card-pic' }, UI.boardPic(b, first), c.sample && badge('Ejemplo', 'ink')),
      h('div', { class: 'card-body' },
        h('p', { class: 'card-kicker' }, areaOf(c), ' · ', c.system || 'Sin sistema', ' · ', c.difficulty || 'Media'),
        h('h3', null, c.title),
        h('p', { class: 'card-text' }, c.symptom),
        h('p', { class: 'card-meta' }, [b ? b.part || b.name : 'Placa no disponible', c.vehicle, n + (n === 1 ? ' medición' : ' mediciones'), c.minutes ? c.minutes + ' min' : null].filter(Boolean).join(' · ')),
        UI.qualityLine(c),
        h('div', { class: 'card-foot' },
          h('span', { class: 'card-by' }, 'Por ', c.author || 'Autor sin nombre'),
          c.ours ? h('span', { class: 'price open' }, icon('check', 16), c.mine ? 'Tu caso' : 'De tu taller')
            : UI.gratis() ? null : open ? h('span', { class: 'price open' }, icon('unlock', 16), c.price > 0 ? 'Desbloqueado' : 'Gratis')
              : h('span', { class: 'price' }, icon('lock', 16), fmt.credits(c.price))))));
  }

  async function askRequest(prefill) {
    if (UI.pideCuenta('preguntar')) return;
    const part = input({ value: prefill || '', maxlength: 60, placeholder: 'El de la etiqueta o la serigrafía de la placa' });
    const vehicle = input({ maxlength: 80, placeholder: 'Ej. variador, PLC, ECU, fuente, tarjeta de desarrollo' });
    const ar = select(AREAS, AREAS.includes(filter.area) ? filter.area : 'Otra');
    const need = area({ maxlength: 400, rows: 4, placeholder: 'Qué hace, qué ya mediste y qué descartaste' });
    const reward = input({ type: 'number', min: 5, max: 500, step: 5, value: 20, inputmode: 'numeric' });
    const err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    const ok = await dialog({
      title: 'Publicar una solicitud',
      body: h('div', { class: 'form' }, field('Número de parte de la placa', part), h('div', { class: 'two' }, field('Área', ar), field('Equipo o vehículo', vehicle)), field('Falla que necesitas resolver', need),
        UI.gratis() ? null : field('Recompensa en créditos', reward, 'Se ofrece al autor del primer caso comprobado. Son créditos de prueba: no se cobra ni se paga dinero.'), err),
      actions: [{ label: 'Cancelar' }, { label: 'Publicar solicitud', kind: 'primary', before: async () => {
        const r = UI.gratis() ? 0 : Number(reward.value);
        let m = part.value.trim().length < 3 ? 'Escribe el número de parte.' : need.value.trim().length < 15 ? 'Describe la falla con un poco más de detalle.' : !UI.gratis() && !(r >= 5 && r <= 500) ? 'La recompensa va de 5 a 500 créditos.' : '';
        if (!m) try { await Api.act('POST', '/api/requests', { part: part.value.trim(), vehicle: vehicle.value.trim(), need: need.value.trim(), area: ar.value, reward: Math.round(r) }); } catch (e) { m = e.message; }
        err.textContent = m; err.hidden = !m; return m ? false : true;
      } }]
    });
    if (!ok) return false;
    toast('Solicitud publicada'); return true;
  }

  /* Dos cosas: conversar y confirmar. Casos y «Se busca» se abren desde el final de Comunidad. */
  UI.communityTabs = on => ['casos', 'buscados'].includes(on) ? null : h('nav', { class: 'tabs', 'aria-label': 'Comunidad' }, [['hilos', '#/comunidad', 'Hilos'], ['aportes', '#/aportes', 'Por confirmar']].map(([k, href, t]) => { const n = k === 'aportes' ? UI.pendingCount() : 0; return h('a', { href, 'aria-current': on === k ? 'page' : null }, t, n ? h('span', { class: 'count count-warn' }, n) : null); }));
  UI.views.casos = function (root, p) {
    const tab = p.tab || 'casos';
    const cases = Api.all('cases').filter(c => c.status === 'publicado').sort((a, b) => b.created - a.created);
    const reqs = Api.all('requests');
    root.className = 'page';
    root.append(
      h('a', { class: 'back', href: '#/comunidad' }, icon('left', 18), 'Comunidad'),
      h('header', { class: 'page-head' }, h('div', null, h('h1', null, tab === 'buscados' ? 'Se busca' : 'Casos resueltos'), h('p', { class: 'lead' }, tab === 'buscados' ? 'Placas y fallas que alguien necesita y todavía no están.' : 'Reparaciones explicadas paso a paso sobre la foto de la placa.')), tab === 'buscados' ? null : h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/crear' }, icon('pencil', 18), h('span', null, 'Documentar un caso')))),
      UI.communityTabs(tab));
    const body = h('div'); root.append(body);

    if (tab === 'buscados') {
      const draw = () => {
        clear(body);
        body.append(h('div', { class: 'callout' }, h('div', null, h('h2', null, '¿No está el caso que necesitas?'), h('p', null, 'Describe la falla. Otros talleres pueden sumarse y quien la resuelva publica el caso.')),
          btn('Publicar solicitud', { kind: 'primary', icon: 'plus', on: async () => { if (await askRequest()) UI.go('#/buscados', true); } })));
        const list = Api.all('requests').sort((a, b) => (b.votes - a.votes) || (b.reward - a.reward) || (b.created - a.created));
        if (!list.length) { body.append(empty('search', 'Todavía no hay solicitudes', 'La primera puede ser la tuya.')); return; }
        body.append(h('ul', { class: 'reqs' }, list.map(r => {
          const on = !!r.voted;
          return h('li', { class: 'req' + (UI.gratis() ? ' req-libre' : '') },
            UI.gratis() ? null : r.reward > 0 ? h('div', { class: 'req-reward' }, h('b', null, r.reward), h('span', null, 'créditos de recompensa')) : h('div', { class: 'req-reward plain' }, h('span', null, r.suggested ? 'Sugerida por Plexo Electronics' : 'Sin recompensa')),
            h('div', { class: 'req-body' },
              h('h3', null, r.part, ' ', r.sample && badge('Ejemplo', 'ink'), r.suggested && badge('Sugerida por Plexo Electronics')), h('p', { class: 'card-meta' }, [r.area, r.vehicle].filter(Boolean).join(' · ')), h('p', null, r.need),
              h('div', { class: 'row' },
                h('button', { type: 'button', class: 'btn btn-s', 'aria-pressed': String(on), disabled: on, onclick: async () => { if (await UI.act(() => Api.act('POST', '/api/requests/' + encodeURIComponent(r.id) + '/vote'))) draw(); } }, icon(on ? 'check' : 'vote', 18), h('span', null, on ? 'Lo necesitas' : 'Yo también lo necesito'), h('span', { class: 'count' }, r.votes || 0)),
                h('a', { class: 'btn btn-s', href: '#/crear' }, 'Tengo este caso'))));
        })));
      };
      draw();
      return { title: 'Se busca', nav: 'casos' };
    }

    const systems = [...new Set(cases.map(c => c.system).filter(Boolean))];
    if (filter.system && !systems.includes(filter.system)) filter.system = '';
    const q = h('input', { class: 'search-in', type: 'search', value: filter.q, placeholder: 'Número de parte, equipo o síntoma', 'aria-label': 'Buscar casos por número de parte, equipo o síntoma', autocomplete: 'off' });
    const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filtrar por sistema' });
    const fa = select([['', 'Todas las áreas']].concat(AREAS.map(a => [a, a])), filter.area, { 'aria-label': 'Filtrar por área', onchange: e => { filter.area = e.target.value; draw(); } });
    const grid = h('div', { 'aria-live': 'polite' });
    const draw = () => {
      clear(chips); chips.append(fa);
      [''].concat(systems).forEach(s => chips.append(h('button', { type: 'button', class: 'fchip', 'aria-pressed': String(filter.system === s), onclick: () => { filter.system = s; draw(); } }, s || 'Todos')));
      const words = norm(filter.q).split(/\s+/).filter(Boolean);
      const list = cases.filter(c => {
        if (filter.system && c.system !== filter.system) return false;
        if (filter.area && areaOf(c) !== filter.area) return false;
        const b = Api.one('boards', c.boardId) || {};
        const hay = norm([c.title, c.symptom, c.vehicle, c.system, areaOf(c), b.part, b.name, b.maker, b.vehicle, (b.tags || []).join(' ')].join(' '));
        return words.every(w => hay.includes(w));
      });
      clear(grid);
      if (!cases.length) grid.append(empty('cases', 'Aún no hay casos publicados', 'Cuando publiques uno desde «Crear caso» aparecerá aquí.', h('a', { class: 'btn btn-primary', href: '#/crear' }, 'Crear un caso')));
      else if (!list.length && filter.area && !filter.q && !filter.system) grid.append(empty('cases', 'Aún no hay casos del área ' + filter.area, 'Nadie ha publicado uno todavía. Si ya resolviste una falla en una placa de esta área, documéntala; si la estás buscando, pídela.',
        h('a', { class: 'btn btn-primary', href: '#/crear' }, 'Documentar un caso'), btn('Pedirlo en Se busca', { on: async () => { if (await askRequest('')) UI.go('#/buscados'); } }), btn('Ver todas las áreas', { kind: 'quiet', on: () => { filter.area = ''; fa.value = ''; draw(); } })));
      else if (!list.length) grid.append(empty('search', 'Ningún caso coincide', 'Revisa el número de parte o pide el caso: un taller que ya lo resolvió puede publicarlo.',
        btn('Quitar filtros', { on: () => { filter.q = ''; filter.system = ''; filter.area = ''; fa.value = ''; q.value = ''; draw(); } }),
        btn('Pedirlo en Se busca', { kind: 'primary', on: async () => { if (await askRequest(filter.q)) UI.go('#/buscados'); } })));
      else grid.append(h('p', { class: 'result-n' }, list.length === 1 ? '1 caso' : list.length + ' casos'), h('ul', { class: 'cards' }, list.map(caseCard)));
    };
    q.addEventListener('input', () => { filter.q = q.value; draw(); });
    body.append(h('div', { class: 'searchbar' }, h('div', { class: 'search' }, icon('search'), q), chips), grid);
    draw();
    return { title: 'Casos', nav: 'casos' };
  };

  /* ---------- Un caso ---------- */
  UI.views.caso = function (root, p) {
    let c = Api.one('cases', p.id);
    if (!c) {
      root.className = 'page';
      root.append(empty('alert', 'Este caso no existe', 'Puede que se haya borrado o que el enlace esté incompleto.', h('a', { class: 'btn btn-primary', href: '#/casos' }, 'Ver todos los casos')));
      return { title: 'Caso no encontrado', nav: 'casos' };
    }
    const b = Api.one('boards', c.boardId);
    let steps = c.steps || [];
    const n = steps.length, reload = () => { c = Api.one('cases', p.id) || c; steps = c.steps || []; };
    let i = 0, ready = false;
    const open = () => Wallet.has(c), visible = () => { const k = steps.findIndex(s => !s || s.locked); return k < 0 ? n : k; };
    const target = k => { const s = steps[k], part = UI.partOf(UI.boardData(b), s.ref); return { part, pad: UI.padOf(part, s.pin) }; };

    root.className = 'bench';
    const stageHost = h('div', { class: 'bench-stage' }), panel = h('aside', { class: 'bench-panel', 'aria-label': 'Mediciones del caso' });
    root.append(stageHost, panel);
    const stage = new UI.Stage(stageHost, {
      onPick: hit => {
        const v = stage.view, s = v.toScreen(hit.at);
        for (let k = 0; k < v.marks.length; k++) { const m = v.marks[k]; if (!m) continue; const t = v.toScreen(m); if (Math.hypot(t[0] - s[0], t[1] - s[1]) < 20) { go(k); return true; } }
        return false;
      },
      onClear: () => { if (i < visible()) { const t = target(i); stage.view.pickPart(t.part, t.pad ? t.pad.net : 0); } else stage.view.pickPart(null, 0); }
    });
    const setMarks = () => { const v = visible(); stage.view.marks = steps.map((s, k) => k < v && Array.isArray(s.at) && !(s.ref && UI.partOf(UI.boardData(b), s.ref)) ? s.at : null); stage.view.draw(); };

    const qbox = h('div', { class: 'qbox' });
    const rail = h('ol', { class: 'rail', 'aria-label': 'Pasos' }), card = h('section', { class: 'step', 'aria-live': 'polite' });
    const prev = btn('Anterior', { icon: 'left', on: () => go(i - 1) }), next = btn('Siguiente', { kind: 'primary', on: () => go(i + 1) });
    next.append(icon('right', 18));
    const n2 = n === 1 ? '1 medición' : n + ' mediciones';
    panel.append(
      h('header', { class: 'case-head' },
        h('a', { class: 'back', href: '#/casos' }, icon('left', 18), 'Casos'),
        h('p', { class: 'card-kicker' }, areaOf(c), ' · ', c.system || 'Sin sistema', ' · ', c.difficulty || 'Media', c.minutes ? ' · ' + c.minutes + ' min' : '', c.sample && badge('Ejemplo', 'ink')),
        h('h1', null, c.title),
        h('p', { class: 'case-meta' }, b ? h('a', { href: '#/ficha/' + encodeURIComponent(b.id) }, 'Ficha ' + (b.part || b.name)) : null, [b ? ' ' : null, c.vehicle, n2, 'por ' + (c.author || 'autor sin nombre')].filter(Boolean).join(' · ')),
        c.status !== 'publicado' && h('p', { class: 'note warn' }, icon('info', 18), c.status === 'revision' ? 'En revisión. Todavía no está publicado.' : 'Vista previa. Este caso todavía no está publicado.'),
        h('div', { class: 'symptom' }, h('h2', null, 'Síntoma'), h('p', null, c.symptom)),
        c.sample && h('p', { class: 'note' }, icon('info', 18), 'Caso de ejemplo. El circuito es real; la falla y las lecturas son ilustrativas.'),
        qbox,
        (c.safety || '').trim() && h('div', { class: 'note danger', role: 'note' }, icon('alert', 20), h('div', null, h('b', null, 'Antes de medir. '), c.safety))),
      rail, card, h('div', { class: 'step-nav' }, prev, next));

    const kv = (label, value, cls) => h('div', { class: 'val' + (cls ? ' ' + cls : '') }, h('span', null, label), h('strong', null, value || 'Sin dato'));

    function drawRail() {
      clear(rail);
      const v = visible();
      for (let k = 0; k <= n; k++) {
        const locked = k >= v && !open(), last = k === n;
        rail.append(h('li', null, h('button', { type: 'button', class: 'rail-b' + (last ? ' rail-end' : '') + (locked ? ' locked' : ''), 'aria-current': k === i || (locked && i >= v && k === v) ? 'step' : null,
          'aria-label': (last ? 'Diagnóstico y reparación' : 'Paso ' + (k + 1)) + (locked ? ', bloqueado' : ''), onclick: () => go(k) },
          locked ? icon('lock', 16) : last ? 'Diagnóstico' : String(k + 1))));
      }
    }
    function lockCard() {
      const rest = n - visible(), q = UI.quality(c), enough = Wallet.credits >= c.price;
      if (q.paused) return [
        h('div', { class: 'lock-top' }, icon('lock', 22), h('h2', null, 'Venta en pausa')),
        h('p', null, 'Este caso tiene un reporte de seguridad o de derechos sin resolver desde hace más de ' + Community.REPLY_DAYS + ' días. No se puede comprar hasta que un revisor lo resuelva.'),
        h('p', { class: 'hint' }, 'Quien ya lo había desbloqueado conserva su acceso.')];
      return [
        h('div', { class: 'lock-top' }, icon('lock', 22), h('h2', null, visible() ? 'Hasta aquí llega la parte gratuita' : 'Este caso es de pago')),
        h('p', null, 'Al desbloquear obtienes:'),
        h('ul', { class: 'ticks' },
          rest > 0 && h('li', null, icon('check', 18), rest === 1 ? '1 medición más, señalada en la placa' : rest + ' mediciones más, señaladas en la placa'),
          h('li', null, icon('check', 18), 'La causa confirmada de la falla'),
          h('li', null, icon('check', 18), 'La reparación y sus precauciones'),
          h('li', null, icon('check', 18), 'Cómo comprobar que quedó bien')),
        h('button', { type: 'button', class: 'btn btn-accent btn-big', onclick: buy }, icon('unlock', 20), h('span', null, 'Desbloquear por ' + fmt.credits(c.price))),
        h('p', { class: 'hint' }, 'Tienes ' + fmt.credits(Wallet.credits) + ' de prueba' + (enough ? '. ' : ', te faltan ' + fmt.credits(c.price - Wallet.credits) + '. ') + 'Si no te sirve, puedes pedir el reembolso dentro de 7 días.'),
        h('p', { class: 'hint' }, 'Lo que pagas se reparte entre quien resolvió el caso y quienes construyeron la ficha. Son créditos de prueba: no hay dinero real.')
      ];
    }
    function stepCard(k) {
      const s = steps[k], t = target(k);
      const where = t.part ? t.part.ref + (t.pad ? ' · pin ' + t.pad.n : '') : s.ref ? s.ref + (s.pin ? ' · pin ' + s.pin : '') : 'Punto ' + (k + 1) + ' marcado en la placa';
      return [
        h('p', { class: 'step-n' }, 'Paso ' + (k + 1) + ' de ' + n),
        h('h2', { tabindex: '-1' }, s.title || 'Medición sin nombre'),
        h('button', { type: 'button', class: 'where', onclick: () => go(k), title: 'Centrar en la placa' }, icon('target', 18),
          h('span', null, h('b', null, where), t.pad && t.pad.net ? h('span', null, ' · red ' + UI.netName(UI.boardData(b), t.pad.net)) : null, t.part && t.part.val ? h('small', null, t.part.val) : null)),
        h('div', { class: 'vals' }, kv('Debe medir', s.expected, 'val-exp'), kv('En este caso midió', s.found, 'val-found')),
        s.tool && h('p', { class: 'tool' }, h('span', null, 'Con '), s.tool),
        s.text && h('p', { class: 'step-text' }, s.text),
        c.status === 'publicado' && h('button', { type: 'button', class: 'linkb report-b', onclick: () => improve(k) }, icon('pencil', 16), 'Proponer una mejora a este paso')
      ];
    }
    function endCard() {
      const sec = (t, v) => v ? h('div', { class: 'diag' }, h('h3', null, t), h('p', null, v)) : null;
      const bought = Wallet.bought(c);
      return [
        h('p', { class: 'step-n' }, 'Diagnóstico'), h('h2', { tabindex: '-1' }, 'Causa y reparación'),
        sec('Causa', c.cause), sec('Reparación', c.solution), sec('Comprobación', c.verify),
        !c.cause && !c.solution && !c.verify && h('p', { class: 'hint' }, 'El autor todavía no escribió el diagnóstico.'),
        c.status === 'publicado' && feedbackBox(),
        !UI.gratis() && !c.ours && bought && h('div', { class: 'refund' }, h('p', null, '¿No resolvió tu falla? Puedes pedir el reembolso de tus créditos dentro de 7 días (hasta 3 al mes); el caso vuelve a quedar bloqueado.'), btn('Pedir reembolso', { small: true, on: refund }))
      ];
    }
    function go(k, quiet) {
      if (!ready) return;
      const v = visible(), max = open() ? n : Math.min(v, n);
      i = Math.max(0, Math.min(k, max));
      const locked = !open() && i >= v;
      clear(card); card.className = 'step' + (locked ? ' step-lock' : '');
      if (locked) { UI.add(card, lockCard()); stage.overview(); }
      else if (i === n) { UI.add(card, endCard()); stage.overview(); }
      else { UI.add(card, stepCard(i)); stage.showStep(steps[i], i); }
      setMarks(); drawRail(); drawQ();
      prev.disabled = i === 0; next.disabled = i >= max;
      next.firstElementChild.textContent = !locked && i === n - 1 && open() ? 'Diagnóstico' : 'Siguiente';
      if (!quiet) { const on = rail.querySelector('[aria-current]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    }
    async function buy() {
      if (UI.quality(c).paused) return;
      if (Wallet.credits < c.price) { dialog({ title: 'Te faltan créditos', body: 'Este caso cuesta ' + fmt.credits(c.price) + ' y tienes ' + fmt.credits(Wallet.credits) + '. Son créditos de prueba: pide más a tu administrador.' }); return; }
      if (!await confirm('Desbloquear este caso', 'Se descuentan ' + fmt.credits(c.price) + ' de tu saldo de prueba. Te quedarán ' + fmt.credits(Wallet.credits - c.price) + '.', 'Desbloquear')) { go(i); return; }
      const at = visible();
      if (await UI.act(() => Wallet.unlock(c), 'Caso desbloqueado')) { reload(); go(at); const t = card.querySelector('h2'); if (t) t.focus({ preventScroll: true }); }
    }
    function drawQ() {
      const q = UI.quality(c), hist = (c.history || []).slice().reverse();
      clear(qbox);
      if (c.status !== 'publicado') return;
      UI.add(qbox, [
        UI.qualityLine(c, true),
        q.warn && h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, h('b', null, q.warn + '. '), q.paused && !UI.gratis() ? 'La venta está en pausa.' : 'Úsalo con cuidado hasta que un revisor lo resuelva.')),
        h('div', { class: 'qrow' },
          h('span', null, 'Versión ' + (c.version || 1) + (c.updated ? ' · corregido el ' + fmt.date(c.updated) : '')),
          h('button', { type: 'button', class: 'linkb', onclick: () => improve(null) }, 'Proponer mejora o reportar')),
        /* Del historial solo se muestra la nota y qué partes cambiaron: nunca el texto anterior */
        hist.length ? h('details', { class: 'hist' }, h('summary', null, 'Historial de correcciones (' + hist.length + ')'),
          h('ol', null, hist.map(x => h('li', null, h('b', null, 'v' + x.n + ' · ' + fmt.date(x.date)), x.note ? h('span', null, String(x.note)) : null)))) : null
      ]);
    }
    function improve(k) { UI.improveDialog({ c, board: b, step: k, visible: visible() }).then(ok => { if (ok) { reload(); drawQ(); } }); }
    function feedbackBox() {
      if (UI.gratis() ? c.ours : !Wallet.bought(c)) return null;
      const mine = Api.all('feedback').find(f => f.caseId === c.id), box = h('div', { class: 'fb' });
      const set = async worked => { if (await UI.act(() => Api.act('POST', '/api/cases/' + encodeURIComponent(c.id) + '/feedback', { worked }), 'Gracias. Tu respuesta cuenta para la calidad del caso.')) { reload(); go(i); } };
      box.append(h('h3', null, '¿Te funcionó?'), h('p', { class: 'hint' }, mine ? 'Respondiste que ' + (mine.worked ? 'sí' : 'no') + '. Puedes cambiarlo.' : 'Una respuesta por persona.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn', 'aria-pressed': String(!!mine && mine.worked), onclick: () => set(true) }, icon('check', 18), h('span', null, 'Sí, resolvió la falla')),
          h('button', { type: 'button', class: 'btn', 'aria-pressed': String(!!mine && !mine.worked), onclick: () => set(false) }, icon('x', 18), h('span', null, 'No me funcionó'))),
        mine && !mine.worked ? h('p', { class: 'hint' }, 'Si encontraste un dato equivocado, ', h('button', { type: 'button', class: 'linkb', onclick: () => improve(null) }, 'propón la mejora'), ': se revisa y se corrige la ficha o el caso.') : null);
      return box;
    }
    async function refund() {
      if (!await confirm('Pedir reembolso', 'Recuperas ' + fmt.credits(c.price) + ' y el caso vuelve a quedar bloqueado.', 'Reembolsar')) return;
      if (await UI.act(() => Wallet.refund(c), 'Reembolso hecho: ' + fmt.credits(c.price) + ' de vuelta en tu saldo')) { reload(); go(0); }
    }

    drawRail();
    if (!b) { stage.say('La placa de este caso ya no está en tu biblioteca. Puedes leer las mediciones, pero no verlas señaladas.', true); stage.zoomBox.hidden = true; ready = true; go(0, true); }
    else stage.load(b).then(() => { ready = true; go(0, true); });
    const onKey = e => {
      if (e.target.closest && e.target.closest('input,textarea,select,dialog,canvas')) return;
      if (e.key === 'ArrowRight' && !next.disabled) go(i + 1); else if (e.key === 'ArrowLeft' && !prev.disabled) go(i - 1);
    };
    document.addEventListener('keydown', onKey);
    return { title: c.title, nav: 'casos', cleanup: () => { document.removeEventListener('keydown', onKey); stage.destroy(); } };
  };
})();
