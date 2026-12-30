/* Comunidad: calidad, aportes con revisión previa y cola del revisor. Las reglas las aplica el servidor. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, area, select, empty, toast, dialog } = UI;
  const id = encodeURIComponent;
  Object.defineProperty(UI, 'role', { get() { const m = Api.me; return m ? m.role : 'usuario'; } });
  Object.defineProperty(UI, 'reviewer', { get() { return UI.role === 'revisor' || UI.role === 'admin'; } });
  UI.who = c => c.mine ? 'Tú' : String(c.byName || 'Sin nombre');

  UI.quality = c => c.quality || Community.quality(c, [], Api.all('reports'), Date.now());
  UI.qualityLine = function (c, full) {
    const q = UI.quality(c);
    return h('p', { class: 'q' + (full ? ' q-full' : '') + (q.total && q.level !== 'Sin suficientes opiniones' ? ' q-ok' : '') },
      q.total ? h('b', null, q.level) : h('b', null, 'Sin opiniones todavía'),
      q.total ? ' · ' + q.worked + ' de ' + q.total + (q.total === 1 ? ' persona dice' : ' personas dicen') + ' que funcionó' : full ? '. Nadie ha dicho aún si le funcionó.' : '',
      !full && q.warn ? badge(q.paused ? 'En pausa' : 'Con reporte', 'warn') : null);
  };
  UI.unit = m => ({ V: ' V', ohm: ' Ω', diodo: ' V', onda: '' })[m] || '';
  /* Valor con su unidad, en la escala que se lee mejor */
  UI.medido = (mode, v) => ['V', 'diodo'].includes(mode) ? UI.val(v) + ' V' : Diario.show({ mode, value: v });
  UI.modeName = m => m === 'diodo' ? 'Prueba de diodo' : Diario.MODES[m] || 'Medición';
  const TM = Diario.TIPOS, RM = new RegExp('^m:([\\w-]+)\\.([\\w.]+)\\|(' + TM + ')$'), RC = new RegExp('^([rk]):(.+)\\|(' + TM + ')$'), RN = new RegExp('^n:(.+)\\|(' + TM + ')\\|');
  UI.val = v => String(+Number(v).toFixed(3));
  UI.boardContribs = bid => Api.all('contribs').filter(c => c.boardId === bid);
  const STATUS = { revision: ['En revisión', 'warn'], publicado: ['Publicado', 'ok'], devuelto: ['Devuelto', 'bad'], borrador: ['Borrador', 'ink'] };
  /* ----- Validación entre usuarios: misma pieza en la ficha y en Comunidad ----- */
  const medida = c => { const p = c.payload || {}, k = RM.exec(p.pointId || ''); if (k) { const x = Api.one('contribs', k[1]), q = x && x.payload.pins.find(y => y[0] === k[2]); return { mode: k[3], name: (q && q[3] || 'Terminal ' + k[2]) + (x ? ' en ' + x.payload.t : ''), text: Diario.show({ mode: k[3], value: p.value, text: p.text }) + (k[3] === 'diodo' && Number.isFinite(p.value) ? ' en diodo' : '') }; } const cad = RC.exec(p.pointId || ''); if (cad) return { mode: cad[3], name: cad[1] === 'r' ? cad[2] : cad[2].replace('.', ' pin '), sub: p.en && cad[1] === 'r' ? 'en ' + p.en : '', text: Diario.show({ mode: cad[3], value: p.value, text: p.text }) + (cad[3] === 'diodo' && Number.isFinite(p.value) ? ' en diodo' : '') }; const rn = RN.exec(p.pointId || ''), m = rn ? rn[2] : /^c:.+\|V$/.test(p.pointId || '') ? 'V' : '', b = Api.one('boards', c.boardId), pt = b && (b.points || []).find(x => x.id === p.pointId), mode = m || (pt && pt.mode) || 'V'; return { mode, name: pt ? pt.name : (rn || /^c:(.+)\|V$/.exec(p.pointId || '') || [])[1] || 'Punto', text: Diario.show({ mode, value: p.value, text: p.text }) + (mode === 'diodo' && Number.isFinite(p.value) ? ' en diodo' : '') }; };
  UI.readingInfo = c => { const i = medida(c); if (i.mode === 'Fs') i.text += ', desoldado'; return i; };
  const aciertos = by => Api.all('contribs').filter(c => c.kind === 'lectura' && c.status === 'publicado' && c.by === by).length;
  async function reject(c) {
    if (UI.pideCuenta('validar')) return false;
    const mk = c.kind !== 'lectura', R = mk ? Taller.MARK_REASONS : Taller.REASONS; let reason = Object.keys(R)[0]; const note = input({ maxlength: 200, placeholder: 'Ej. la medí sin batería y me dio 0.31' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), m = mk ? null : medida(c); if (mk) note.placeholder = 'Ej. dice AP2204, no AMS1117';
    return dialog({ title: mk ? 'No es correcto' : 'No coincide', body: h('div', { class: 'form' }, h('p', null, h('b', null, mk ? UI.markName(c.payload) : m.name), mk ? ', marcado por ' + UI.who(c) : ': ' + m.text + ', de ' + UI.who(c)), h('fieldset', { class: 'radios' }, h('legend', null, '¿Qué está mal?'), Object.entries(R).map(([k, t]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'motivo', checked: k === reason, onchange: () => { reason = k; } }), h('span', null, t)))), field('Explícalo (opcional)', note, mk ? 'Quien lo marcó podrá corregirlo con esto.' : 'Quien midió podrá corregirla con esto.'), err),
      actions: [{ label: 'Cancelar' }, { label: mk ? 'Rechazar marca' : 'Rechazar lectura', kind: 'primary', before: async () => { try { await Api.act('POST', '/api/contribs/' + id(c.id) + '/verdict', { ok: false, reason, note: note.value.trim() }); return true; } catch (e) { err.textContent = e.message; err.hidden = false; return false; } } }] });
  }
  /* Estado en una frase: qué falta, no un número suelto */
  const estado = c => { const v = c.voz || {}; if (c.status === 'publicado') return ['bien', v.revisor ? 'Confirmada por un revisor' : 'Confirmada' + (v.si ? ' por ' + v.si + (v.si === 1 ? ' persona más' : ' personas más') : '') + (v.fuente ? (v.si ? ' y' : ' por') + ' la fuente' : '')]; if (c.status === 'devuelto') return ['fuera', 'Rechazada' + (v.no ? ' por ' + v.no + (v.no === 1 ? ' persona' : ' personas') : '')]; if (v.no) return ['duda', 'En duda: ' + (v.si + (v.fuente ? 1 : 0)) + ' a favor, ' + v.no + ' en contra']; return ['', v.faltan > 1 ? 'Por validar: faltan ' + v.faltan + ' confirmaciones' : 'Por validar: falta 1 confirmación' + (v.afuera ? '' : ' de otro taller')]; };
  UI.readingCard = function (c, after, opt = {}) {
    if (c.kind !== 'lectura') return UI.markCard(c, after, opt);
    const m = medida(c), v = c.voz || {}, [level, text] = estado(c), n = aciertos(c.by), open = c.status !== 'devuelto' && !v.revisor;
    const go = async (body, msg) => { if (await UI.act(() => Api.act('POST', '/api/contribs/' + id(c.id) + '/verdict', body), msg)) after(); };
    return h('div', { class: 'lectura', 'data-nivel': level }, h('div', { class: 'lectura-t' }, h('div', null, opt.name ? opt.name(m) : null, h('small', null, UI.who(c) + (n && !c.mine ? ' · ' + n + (n === 1 ? ' confirmada' : ' confirmadas') : '') + ' · placa ' + (c.payload.state === 'falla' ? 'con falla' : 'buena') + ' · ' + fmt.date(c.created))), h('b', { class: 'lectura-v' }, m.text)),
      h('p', { class: 'dicho' }, text), (v.motivos || []).map(x => h('p', { class: 'motivo' }, h('b', null, x.by + ': '), (Taller.REASONS[x.reason] || 'No coincide') + (x.note ? '. ' + x.note : ''))),
      c.mine ? c.status !== 'publicado' ? h('div', { class: 'row row-tight' }, btn('Retirar mi lectura', { small: true, on: async () => { if (await UI.act(() => Api.act('DELETE', '/api/contribs/' + id(c.id)), 'Lectura retirada')) after(); } })) : null
        : open ? h('div', { class: 'voto', role: 'group', 'aria-label': 'Validar ' + m.name }, h('button', { type: 'button', class: 'btn si', 'aria-pressed': String(v.mio === true), onclick: () => go({ ok: v.mio === true ? null : true }, v.mio === true ? 'Confirmación retirada' : 'Confirmada, gracias') }, icon('check', 18), 'Me da igual'), h('button', { type: 'button', class: 'btn no', 'aria-pressed': String(v.mio === false), onclick: async () => { if (v.mio === false) go({ ok: null }, 'Rechazo retirado'); else if (await reject(c)) { toast('Rechazo enviado con tu motivo'); after(); } } }, icon('x', 18), 'No coincide')) : null);
  };
  UI.markName = p => p.red ? 'Aquí se mide ' + p.red : p.tierra ? 'Punto de tierra' : p.pn ? 'PN ' + p.pn : p.t;
  UI.markCard = function (c, after, opt = {}) {
    const p = c.payload, v = c.voz || {}, [level, text0] = estado(c), text = text0.replace('Confirmada', 'Confirmado').replace('Rechazada', 'Rechazado'), open = c.status !== 'devuelto' && !v.revisor && !!c.voz, vote = async (body, msg) => { if (await UI.act(() => Api.act('POST', '/api/contribs/' + id(c.id) + '/verdict', body), msg)) after(); };
    return h('div', { class: 'lectura', 'data-nivel': c.voz ? level : '' }, h('div', { class: 'lectura-t' }, h('div', null, opt.name ? h('b', null, UI.markName(p)) : null, h('small', null, opt.chat ? [p.nota, p.what, p.maker, p.pack].filter(Boolean).join(' · ') : 'Marcado por ' + (c.mine ? 'ti' : UI.who(c)) + ' · ' + [p.what, p.pack, fmt.date(c.created)].filter(Boolean).join(' · '))), opt.see ? btn('Ver', { small: true, on: opt.see }) : null),
      c.voz ? h('p', { class: 'dicho' }, text) : null, (v.motivos || []).map(x => h('p', { class: 'motivo' }, h('b', null, x.by + ': '), (Taller.MARK_REASONS[x.reason] || 'No es correcto') + (x.note ? '. ' + x.note : ''))),
      !c.mine && open && p.nombro && p.nombro === ((Api.state || {}).me || {}).id ? h('p', { class: 'hint' }, 'Tú le pusiste su número. Falta que otra persona lo confirme.') : !c.mine && open ? h('div', { class: 'voto', role: 'group', 'aria-label': 'Validar ' + p.t }, h('button', { type: 'button', class: 'btn si', 'aria-pressed': String(v.mio === true), onclick: () => vote({ ok: v.mio === true ? null : true }, v.mio === true ? 'Confirmación retirada' : 'Confirmado, gracias') }, icon('check', 18), p.red ? 'Sí es ahí' : p.tierra ? 'Sí es tierra' : 'Sí es ese'), h('button', { type: 'button', class: 'btn no', 'aria-pressed': String(v.mio === false), onclick: async () => { if (v.mio === false) vote({ ok: null }, 'Rechazo retirado'); else if (await reject(c)) { toast('Rechazo enviado con tu motivo'); after(); } } }, icon('x', 18), 'No es')) : null);
  };
  /* Lecturas de otros que esperan tu voz: primero las de placas que tienes en tu diario */
  UI.toValidate = () => { const mineB = new Set(((Api.state && Api.state.units) || []).filter(x => x.mine).map(x => x.boardId)); return Api.all('contribs').filter(c => ['lectura', 'componente', 'version'].includes(c.kind) && c.status === 'revision' && !c.mine && c.voz && c.voz.mio === null).sort((a, b) => (mineB.has(b.boardId) ? 1 : 0) - (mineB.has(a.boardId) ? 1 : 0) || a.created - b.created); };

  UI.statusBadge = s => badge((STATUS[s] || [s])[0], (STATUS[s] || [])[1]);
  UI.checkList = list => h('ul', { class: 'ticks checks' }, list.map(x => h('li', { class: x.ok ? 'yes' : 'no' }, icon(x.ok ? 'check' : 'x', 18), h('span', null, x.label, h('span', { class: 'sr' }, x.ok ? ' (listo)' : ' (falta)')))));
  UI.sendContrib = (board, kind, payload, note) => Api.act('POST', '/api/contribs', { boardId: board.id, kind, payload: payload || {}, note: note || '' });

  /* Mejora ligera (pasa por revisión) o reporte grave de seguridad o derechos */
  UI.improveDialog = async function ({ c, board, step, visible, point }) {
    if (!board) { toast('La ficha de esta placa no está disponible.', 'bad'); return false; }
    if (board.confidential) return false;
    const serious = c && !c.mine && c.status === 'publicado';
    const type = select([['mejora', 'Proponer una mejora: dato incorrecto o falta información'], ['seguridad', 'Riesgo de seguridad'], ['derechos', 'Contenido publicado sin permiso']].slice(0, serious ? 3 : 1), 'mejora');
    const opts = [['', c ? 'Todo el caso' : point ? 'El punto «' + point.name + '»' : 'Toda la ficha']];
    if (c) (c.steps || []).slice(0, visible).forEach((s, k) => opts.push([String(k), 'Paso ' + (k + 1) + ': ' + (s.title || 'sin nombre')]));
    const where = select(opts, step == null ? '' : String(step)), text = area({ rows: 5, maxlength: 1000, placeholder: 'Qué cambiarías o qué falta, y qué encontraste tú al medir' });
    const info = h('p', { class: 'hint' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    const sync = () => { info.textContent = type.value === 'mejora' ? 'Se revisa antes de publicarse. No detiene nada: es una propuesta para mejorar la ficha de todos. Si tienes otra lectura, agrégala directo en el punto.' : 'Los reportes de seguridad y de derechos los decide un revisor. Mientras tanto el caso muestra un aviso y lo que gana el autor queda retenido.'; };
    type.addEventListener('change', sync); sync();
    const ok = await dialog({ title: c ? 'Proponer mejora o reportar' : 'Proponer una mejora a la ficha', body: h('div', { class: 'form' }, serious && field('¿Qué es?', type), c && field('¿Dónde?', where), field('Explícalo', text), info, err),
      actions: [{ label: 'Cancelar' }, { label: 'Enviar a revisión', kind: 'primary', before: async () => {
        const st = where.value === '' ? null : Number(where.value), t = text.value.trim();
        let m = '';
        try {
          if (type.value === 'mejora') {
            if (t.length < 15) m = 'Explica la mejora con al menos 15 letras.';
            else await UI.sendContrib(board, 'mejora', point ? { pointId: point.id } : {}, (c ? 'Caso «' + c.title + '»' + (st == null ? '' : ', paso ' + (st + 1)) + ': ' : '') + t);
          } else { m = Community.reportIssues({ type: type.value, text: t }).join('. '); if (!m) await Api.act('POST', '/api/reports', { caseId: c.id, step: st, type: type.value, text: t }); }
        } catch (e) { m = e.message; }
        err.textContent = m; err.hidden = !m; return m ? false : true;
      } }] });
    if (ok) { toast('Enviado. Lo ves en «Aportes».'); UI.refreshChrome(); }
    return !!ok;
  };

  function summary(c) {
    const b = Api.one('boards', c.boardId), p = c.payload || {}, pt = b && (b.points || []).find(x => x.id === p.pointId);
    if (c.kind === 'componente' || c.kind === 'version') return [h('b', null, UI.markName(p)), p.what ? ' · ' + p.what : '', p.pins && p.pins.length ? ' · ' + p.pins.length + ' terminales' : ''];
    if (c.kind === 'lectura') return [h('b', null, medida(c).name), ': ', medida(c).text, ' · placa ', p.state === 'falla' ? 'con falla' : 'buena', pt && pt.condition ? ' · ' + pt.condition : ''];
    if (c.kind === 'punto') return [h('b', null, String(p.name || '')), ' · ', UI.modeName(p.mode), ' · ', String(p.condition || ''), p.ref ? ' · en ' + p.ref + (p.pin ? ' pin ' + p.pin : '') : ' · marcado en la placa'];
    if (c.kind === 'placa') return ['Publicar la ficha del número de parte ', h('b', null, b ? b.part : ''), b && b.maker ? ' · ' + b.maker : ''];
    if (c.kind === 'foto') return [/^[\w-]{1,40}$/.test(p.docId || '') ? h('img', { class: 'contrib-img', src: '/api/docs/' + p.docId, alt: 'Foto aportada: ' + String(p.name || '') }) : 'Foto'];
    if (c.kind === 'plano') return [p.tipo === 'pcb' ? 'CAD ' : 'Esquemático ', h('b', null, String(p.name || '')), ' · ', h('a', { href: '#/ficha/' + id(c.boardId) + '/' + (p.tipo === 'pcb' ? 'cad' : 'esquema') }, 'Abrirlo'), /^https?:/.test(p.source || '') ? [' · ', h('a', { href: p.source, target: '_blank', rel: 'noopener noreferrer' }, 'Fuente')] : '', p.evidence ? ' · Permiso: ' + p.evidence : ''];
    if (c.kind === 'caso') { const cs = Api.one('cases', p.caseId); return ['Corrección del caso ', cs ? h('a', { href: '#/caso/' + id(cs.id) }, '«' + cs.title + '»') : 'publicado', p.changes ? ' · cambia: ' + Object.keys(p.changes).map(k => UI.FIELD_NAMES[k] || 'otros datos').join(', ') : '']; }
    return [pt ? h('b', null, 'Punto «' + pt.name + '»: ') : null, String(c.note || '')];
  }
  UI.contribSummary = summary;
  UI.FIELD_NAMES = { title: 'título', symptom: 'síntoma', vehicle: 'equipo', area: 'área', system: 'sistema', difficulty: 'dificultad', minutes: 'tiempo', safety: 'aviso de seguridad', steps: 'mediciones', cause: 'causa', solution: 'reparación', verify: 'comprobación' };
  UI.pendingCount = () => UI.reviewer ? Api.all('contribs').filter(c => c.status === 'revision' && !c.mine && !['lectura', 'componente'].includes(c.kind)).length + Api.all('cases').filter(c => c.status === 'revision' && !c.mine).length + (Api.state.fallasNuevas || []).length : 0;

  async function askNote(title, label, action) {
    const t = area({ maxlength: 600, placeholder: label }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    return dialog({ title, body: h('div', { class: 'form' }, field('Nota para quien lo envió', t), err), actions: [{ label: 'Cancelar' }, { label: 'Devolver', kind: 'primary', before: async () => {
      let m = t.value.trim().length < 10 ? 'Explica qué falta (al menos 10 letras).' : '';
      if (!m) try { await action(t.value.trim()); } catch (e) { m = e.message; }
      err.textContent = m; err.hidden = !m; return m ? false : true; } }] });
  }

  UI.views.aportes = function (root) {
    root.className = 'page';
    const rev = UI.reviewer;
    let tab = UI.toValidate().length ? 'validar' : Api.state.correcciones ? 'corregir' : rev ? 'cola' : 'mios';
    const draw = () => {
      clear(root);
      const mineC = Api.all('contribs').filter(c => c.mine).sort((a, b) => b.created - a.created), queue = Api.all('contribs').filter(c => c.status === 'revision' && !c.mine && !['lectura', 'componente'].includes(c.kind)).sort((a, b) => a.created - b.created);
      const casesQ = Api.all('cases').filter(c => c.status === 'revision' && !c.mine), reps = Api.all('reports').filter(r => (r.type === 'seguridad' || r.type === 'derechos'));
      const repsQ = reps.filter(r => Community.pending(r) && !r.mine && !r.forMe), repsMine = reps.filter(r => r.mine || r.forMe);
      root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Comunidad'),
        h('p', { class: 'lead' }, 'Con dos confirmaciones, un dato queda en la placa. Confirma solo lo que hayas visto o medido.'))), UI.communityTabs('aportes'));
      const val = UI.toValidate(), fallasQ = (rev && Api.state.fallasNuevas) || [];
      root.append(h('div', { class: 'seg subtabs', role: 'group', 'aria-label': 'Aportes' },
        h('button', { type: 'button', 'aria-pressed': String(tab === 'validar'), onclick: () => { tab = 'validar'; draw(); } }, 'Datos ', h('span', { class: 'count' }, val.length)),
        (Api.state.correcciones || tab === 'corregir') && h('button', { type: 'button', 'aria-pressed': String(tab === 'corregir'), onclick: () => { tab = 'corregir'; draw(); } }, 'Correcciones ', h('span', { class: 'count' }, Api.state.correcciones || 0)),
        rev && (queue.length + casesQ.length + repsQ.length + fallasQ.length > 0 || tab === 'cola') && h('button', { type: 'button', 'aria-pressed': String(tab === 'cola'), onclick: () => { tab = 'cola'; draw(); } }, 'Por revisar ', h('span', { class: 'count' }, queue.length + casesQ.length + repsQ.length + fallasQ.length)),
        h('button', { type: 'button', 'aria-pressed': String(tab === 'mios'), onclick: () => { tab = 'mios'; draw(); } }, 'Mis aportes ', h('span', { class: 'count' }, mineC.length))));
      const run = async (fn, msg) => { if (await UI.act(fn, msg)) draw(); };
      const card = (c, actions) => { const b = Api.one('boards', c.boardId), checks = b && actions ? Ficha.checks(c, b, Api.all('boards')) : null;
        return h('li', { class: 'contrib' },
          h('div', { class: 'contrib-top' }, h('span', { class: 'contrib-kind' }, Ficha.KINDS[c.kind] || 'Aporte'), UI.statusBadge(c.status), h('span', { class: 'contrib-meta' }, UI.who(c) + ' · ' + fmt.date(c.created))),
          h('p', { class: 'contrib-what' }, summary(c)),
          c.kind !== 'mejora' && c.note ? h('p', { class: 'hint' }, 'Nota: ' + c.note) : null,
          b ? h('p', { class: 'contrib-meta' }, 'Ficha ', h('a', { href: '#/ficha/' + id(b.id) }, b.part || b.name)) : null,
          c.status === 'devuelto' && c.reviewNote ? h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'El revisor pide: '), c.reviewNote)) : null,
          actions ? h('div', null, checks && c.kind !== 'caso' && c.kind !== 'foto' ? [h('p', { class: 'insp-label' }, 'Control de calidad automático'), UI.checkList(checks)] : null,
            h('div', { class: 'row' }, btn('Aprobar y publicar', { kind: 'primary', icon: 'check', on: () => run(() => Api.act('POST', '/api/contribs/' + id(c.id) + '/review', { to: 'publicado', note: '' }), 'Aprobado y publicado') }),
              btn('Devolver con nota', { on: async () => { if (await askNote('Devolver con nota', 'Qué falta para poder publicarlo', n => Api.act('POST', '/api/contribs/' + id(c.id) + '/review', { to: 'devuelto', note: n }))) { toast('Devuelto con nota'); UI.refreshChrome(); draw(); } } }))) : null);
      };
      if (tab === 'validar') {
        if (!val.length) root.append(empty('check', 'No hay lecturas por validar', 'Cuando alguien comparta una medición la verás aquí. Si tienes esa placa, mídela y confirma o rechaza.', h('a', { class: 'btn btn-primary', href: '#/biblioteca' }, 'Buscar mi placa')));
        else {
          /* Juntas por placa y con su foto: así se sabe qué se confirma */
          const g = new Map(), pieza = c => { if (c.kind === 'componente') return c; const k = RM.exec((c.payload || {}).pointId || ''); return k ? Api.one('contribs', k[1]) : null; }; val.slice(0, 60).forEach(c => { if (!g.has(c.boardId)) g.set(c.boardId, []); g.get(c.boardId).push(c); });
          g.forEach((l, bid) => { const b = Api.one('boards', bid); root.append(h('section', { class: 'conf-placa' }, h('h2', { class: 'sec' }, h('a', { href: '#/ficha/' + id(bid) + '/validar' }, b ? b.name || b.part : 'Placa'), h('span', { class: 'count' }, l.length)), h('div', { class: 'lecturas' }, l.map(c => {
            const z = pieza(c), pic = z && UI.recorte(b, z.payload), ir = z ? '#/ficha/' + id(bid) + '/pieza/' + id(z.id) : '#/ficha/' + id(bid) + '/validar'; return h('div', { class: 'conf' + (pic ? '' : ' sin') }, pic ? h('a', { class: 'conf-f', href: ir, 'aria-label': 'Ver en la placa' }, pic) : null, UI.readingCard(c, draw, { name: m => h('b', null, m.name) }));
          })))); });
        }
        return;
      }
      if (tab === 'corregir') {
        const host = h('div'); root.append(host); Api.get('/api/correcciones').then(r => {
          if (!host.isConnected) return; const mias = r.items.filter(c => c.mine).concat(r.mias), l = r.items.filter(c => !c.mine).sort((a, b) => (a.mio !== null) - (b.mio !== null) || !!b.no - !!a.no || a.created - b.created);
          if (!l.length) host.append(empty('check', 'No hay correcciones por confirmar', 'Si ves un nombre o un número equivocado, abre la placa y usa «Corregir» junto al dato.')); else host.append(h('p', { class: 'hint' }, 'Confirma solo lo que puedas comprobar.'), h('div', { class: 'lecturas' }, l.map(c => UI.correccionCard(c, draw, true))));
          if (mias.length) host.append(h('h2', { class: 'sec' }, 'Las tuyas'), h('div', { class: 'lecturas' }, mias.map(c => UI.correccionCard(c, draw, true))));
        }, e => host.append(h('p', { class: 'hint' }, e.message))); return;
      }
      if (tab === 'cola') {
        if (fallasQ.length) root.append(h('h2', { class: 'sec' }, 'Fallas nuevas'), h('ul', { class: 'contribs' }, fallasQ.map(p => { const b = Api.one('boards', p.board) || { id: p.board, name: 'Placa' }; return h('li', { class: 'contrib' }, h('div', { class: 'contrib-top' }, h('span', { class: 'contrib-kind' }, 'Falla nueva'), h('span', { class: 'contrib-meta' }, h('span', { translate: 'no' }, p.byName), ' · ' + fmt.date(p.created))), h('p', { class: 'contrib-what' }, h('b', { translate: 'no' }, p.falla), ' · ', h('span', { translate: 'no' }, p.pieza), ' · ', h('a', { href: '#/ficha/' + id(b.id) + '/fallas' }, b.name || b.part)), h('div', { class: 'row' }, btn('Revisar', { kind: 'primary', on: async () => { if (await UI.revisaFalla(b, p)) { await Api.load(); UI.refreshChrome(); draw(); } } }))); })));
        if (!queue.length && !casesQ.length && !repsQ.length) { if (fallasQ.length) return; root.append(empty('check', 'No hay nada por revisar', 'Cuando otra persona envíe una lectura, un punto, una ficha o un caso aparecerá aquí. Nadie revisa su propio trabajo.')); return; }
        if (casesQ.length) root.append(h('h2', { class: 'sec' }, 'Casos nuevos'), h('ul', { class: 'contribs' }, casesQ.map(c => { const b = Api.one('boards', c.boardId), issues = Model.caseIssues(c, b);
          return h('li', { class: 'contrib' }, h('div', { class: 'contrib-top' }, h('span', { class: 'contrib-kind' }, 'Caso resuelto'), UI.statusBadge('revision'), h('span', { class: 'contrib-meta' }, (c.author || '') + ' · ' + fmt.date(c.created))),
            h('p', { class: 'contrib-what' }, h('b', null, c.title), ' · ' + (c.steps || []).length + ' mediciones' + (UI.gratis() ? '' : ' · ' + fmt.credits(c.price)), ' ', h('a', { href: '#/caso/' + id(c.id) }, 'Leer el caso completo')),
            UI.checkList(issues.length ? issues.map(x => ({ ok: false, label: x })) : [{ ok: true, label: 'Caso completo: título, síntoma, 3 o más mediciones, reparación y precio' }]),
            h('div', { class: 'row' }, btn('Aprobar y publicar', { kind: 'primary', icon: 'check', on: () => run(() => Api.act('POST', '/api/cases/' + id(c.id) + '/review', { to: 'publicado', note: '' }), 'Caso publicado') }),
              btn('Devolver con nota', { on: async () => { if (await askNote('Devolver el caso', 'Qué falta para poder publicarlo', n => Api.act('POST', '/api/cases/' + id(c.id) + '/review', { to: 'devuelto', note: n }))) { toast('Devuelto con nota'); UI.refreshChrome(); draw(); } } }))); })));
        if (queue.length) root.append(h('h2', { class: 'sec' }, 'Aportes a fichas'), h('ul', { class: 'contribs' }, queue.map(c => card(c, true))));
        if (repsQ.length) root.append(h('h2', { class: 'sec' }, 'Reportes de seguridad y derechos'), h('ul', { class: 'contribs' }, repsQ.map(r => repCard(r, true, run))));
        return;
      }
      if (!mineC.length && !repsMine.length) { root.append(empty('pencil', 'Aún no has aportado', 'Abre una ficha y agrega una lectura a un punto: toma unos segundos y mejora la página de todos.', h('a', { class: 'btn btn-primary', href: '#/biblioteca' }, 'Ir a la biblioteca'))); return; }
      if (mineC.length) root.append(h('ul', { class: 'contribs' }, mineC.map(c => ['lectura', 'componente'].includes(c.kind) && c.voz ? h('li', { class: 'contrib' }, UI.readingCard(c, draw, { name: m => h('b', null, h('a', { href: '#/ficha/' + id(c.boardId) + '/validar' }, m.name), h('small', null, ' ' + ((Api.one('boards', c.boardId) || {}).name || ''))) })) : card(c, false))));
      if (repsMine.length) root.append(h('h2', { class: 'sec' }, 'Reportes de seguridad y derechos'), h('ul', { class: 'contribs' }, repsMine.map(r => repCard(r, false, run))));
    };
    function repCard(r, act, run) {
      const cs = Api.one('cases', r.caseId), T = Community.TYPES[r.type] || { label: 'Reporte' }, move = to => run(() => Api.act('POST', '/api/reports/' + id(r.id) + '/move', { to, role: 'revisor', note: '' }), to === 'confirmado' ? 'Reporte confirmado' : 'Reporte descartado');
      return h('li', { class: 'contrib' },
        h('div', { class: 'contrib-top' }, h('span', { class: 'contrib-kind' }, T.label), badge(Community.STATUS[r.status] || r.status, Community.pending(r) ? 'warn' : 'ok'), h('span', { class: 'contrib-meta' }, (r.mine ? 'Lo enviaste tú · ' : r.forMe ? 'Sobre tu caso · ' : '') + fmt.date(r.created))),
        h('p', { class: 'contrib-what' }, cs ? 'Caso «' + cs.title + '»' + (Number.isInteger(r.step) ? ', paso ' + (r.step + 1) : '') + ': ' : '', String(r.text || '')),
        Community.pending(r) ? h('p', { class: 'hint' }, 'Mientras está abierto, el caso muestra un aviso y lo que gana su autor queda retenido. Si pasan ' + Community.REPLY_DAYS + ' días sin resolverse, la venta se pausa.') : r.rewarded && r.mine ? h('p', { class: 'hint' }, 'Recibiste ' + fmt.credits(Community.REWARD) + ' por este reporte confirmado.') : null,
        act ? h('div', { class: 'row' }, Community.canMove(r, 'confirmado', 'revisor') && btn('Dar la razón al reporte', { kind: 'primary', on: () => move('confirmado') }), Community.canMove(r, 'descartado', 'revisor') && btn('Descartar', { on: () => move('descartado') })) : null);
    }
    draw();
    return { title: 'Aportes', nav: 'aportes' };
  };
})();
