/* Fallas comunes de una placa: qué le pasa, qué pieza revisar primero y cuánto debe dar. La lista la arman y confirman los técnicos. */
(function () {
  'use strict';
  const { h, clear, icon, btn, iconBtn, toast, dialog, input } = UI, enc = encodeURIComponent;
  const nombre = (t, tag) => h(tag || 'span', Sintomas.todas.includes(t) ? null : { translate: 'no' }, t), sirve = m => m && !m.red && !m.tierra;
  UI.conFallas = b => !!(b && b.public && !b.confidential && !b.unit);
  /* Todas las piezas que se pueden señalar en esta ficha, una vez cada una */
  UI.piezasDeFicha = function (b) {
    const M = new Map(), pon = (clave, t, sub) => { if (!M.has(clave)) M.set(clave, { clave, t, sub: sub || '' }); }; if (b.kind !== 'kicad') UI.photosOf(b).filter(f => !f.unit).forEach(f => f.marks.filter(sirve).forEach(m => { if (m.status !== 'privado') pon(Diario.claveDe(m), m.t, m.what); }));
    const d = b.kind === 'kicad' && UI.boardData(b); if (d) d.parts.filter(x => x.pads.length && !/\*/.test(x.ref)).forEach(x => pon(Diario.claveDe({ t: x.ref }), x.ref, x.val || '')); return [...M.values()];
  };
  /* Escribir con tus palabras y elegir el nombre común. al(nombre) cuando se toca uno */
  function buscador(area, al, o = {}) {
    const libre = input({ maxlength: 60, value: o.value || '', placeholder: 'Ej. no prende, bota el fusible', 'aria-label': 'Qué le pasa' }), lista = h('div', { class: 'filas av-sug' }), pinta = () => {
      const t = libre.value.trim(), ex = Sintomas.exacta(t), l = ex ? [ex] : Sintomas.busca(t, area); clear(lista).append(...l.map(n => h('button', { type: 'button', class: 'fila', onclick: () => al(n) }, h('b', null, n), icon('right', 18))), ex || Sintomas.revisa(t) || o.sinAviso ? '' : h('p', { class: 'hint' }, l.length ? '¿Es una de estas? Tócala. Si es otra, déjala escrita: un revisor la ve antes de publicarla.' : 'No está en la lista. Un revisor la ve antes de publicarla.'));
    }; libre.addEventListener('input', pinta); pinta(); return { libre, el: h('div', { class: 'av-otra' }, libre, lista), pinta };
  }
  /* De la falla a la pieza en dos toques. o: falla y clave ya sabidas, deAqui = fallas que ya tiene la placa, defecto */
  UI.agregaFalla = async function (b, o = {}) {
    if (UI.pideCuenta('falla')) return null; const l = UI.piezasDeFicha(b); if (!l.length) { toast('Primero señala en la foto la pieza que fallaba'); return null; }
    const area = UI.areaOf(b); let falla = o.falla || '', pz = l.find(x => x.clave === o.clave) || null, otra = false, defecto = o.defecto || '', r = null; const err = h('p', { class: 'form-err', role: 'alert', hidden: true }), ops = h('div', { class: 'demo-ops', role: 'group', 'aria-label': 'Qué le pasa' }), q = input({ placeholder: 'Nombre de la pieza', 'aria-label': 'Buscar la pieza', autocomplete: 'off', spellcheck: 'false' }), donde = h('div', { class: 'filas av-piezas' }), que = h('div', { class: 'demo-ops', role: 'group', 'aria-label': 'Qué tenía la pieza' });
    const bs = buscador(area, n => { falla = n; otra = false; err.hidden = true; pinta(); }), base = [...new Set([...(o.deAqui || []), ...Sintomas.deArea(area)])].slice(0, 9);
    const pinta = () => { clear(ops).append(...(falla && !base.includes(falla) ? [falla, ...base] : base).map(t => h('button', { type: 'button', 'aria-pressed': String(!otra && falla === t), onclick: () => { falla = t; otra = false; err.hidden = true; pinta(); } }, nombre(t))), h('button', { type: 'button', 'aria-pressed': String(otra), onclick: () => { otra = true; pinta(); bs.libre.focus(); } }, 'Otra')); bs.el.hidden = !otra; };
    const busca = () => { const w = UI.norm(q.value).split(/\s+/).filter(Boolean), s = pz ? [pz] : l.filter(x => { const t = UI.norm(x.t + ' ' + x.sub + (Idioma.en ? ' ' + Idioma.t(x.sub) : '')); return w.every(k => t.includes(k)); }).sort((x, y) => !!y.sub - !!x.sub).slice(0, 6); q.hidden = !!pz || l.length < 7; clear(donde).append(...s.map(x => h('button', { type: 'button', class: 'fila' + (pz ? ' on' : ''), 'aria-pressed': String(x === pz), onclick: () => { pz = pz ? null : x; err.hidden = true; busca(); } }, h('b', null, x.t), h('small', null, x.sub, pz ? [' ', h('u', null, 'Cambiar')] : null))), s.length ? '' : h('p', { class: 'hint' }, 'No aparece. Señálala primero en la foto con «Seleccionar».')); };
    const tenia = () => clear(que).append(...Object.entries(Diario.DEFECTOS).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(defecto === k), onclick: () => { defecto = defecto === k ? '' : k; tenia(); } }, t)));
    q.addEventListener('input', busca); pinta(); busca(); tenia(); const pide = t => { err.textContent = Idioma.t(t); err.hidden = false; return false; };
    await dialog({ title: 'Agregar una falla', body: h('div', { class: 'form' }, h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Qué le pasaba?'), ops, bs.el), h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Qué pieza era?'), q, donde), h('div', { class: 'field' }, h('span', { class: 'lab' }, '¿Qué tenía la pieza? (opcional)'), que), h('p', { class: 'hint' }, 'La ven todos, con tu nombre. Otros técnicos la confirman.'), err), actions: [{ label: 'Cancelar' }, { label: 'Agregar', kind: 'primary', before: async () => {
      const t = bs.libre.value.trim(), f = otra ? Sintomas.exacta(t) || t : falla, mal = !f ? 'Elige qué le pasaba.' : otra && !Sintomas.exacta(f) ? Sintomas.revisa(f) : ''; if (mal) return pide(mal); if (!pz) return pide('Elige la pieza.');
      try { r = await Api.act('POST', '/api/boards/' + enc(b.id) + '/averias', { falla: f, clave: pz.clave, defecto }); return true; } catch (e) { return pide(e.message); }
    } }] });
    if (r) toast(r.espera ? 'Enviada. Un revisor la ve antes de publicarla' : r.repetida ? 'Ya estaba: contamos tu confirmación' : 'Agregada. Gracias por compartirla'); return r;
  };
  /* Revisor: publicarla con el nombre común o con mejor redacción, o quitarla */
  UI.revisaFalla = async function (b, p) {
    let r = null; const err = h('p', { class: 'form-err', role: 'alert', hidden: true }), bs = buscador(UI.areaOf(b), n => { bs.libre.value = n; err.hidden = true; bs.pinta(); }, { value: p.falla, sinAviso: true }), manda = async (m, url, x) => { try { r = await Api.act(m, url, x); return true; } catch (e) { err.textContent = Idioma.t(e.message); err.hidden = false; return false; } };
    await dialog({ title: 'Revisar una falla nueva', body: h('div', { class: 'form' }, h('p', null, h('b', { translate: 'no' }, p.pieza), ' en ', h('span', { translate: 'no' }, b.name || b.part), '. La escribió ', h('span', { translate: 'no' }, p.byName), '.'), h('div', { class: 'field' }, h('span', { class: 'lab' }, 'Cómo se va a llamar'), bs.el), h('p', { class: 'hint' }, 'Si ya hay un nombre común, tócalo. Si no, corrige la redacción.'), err), actions: [{ label: 'Quitarla', before: () => manda('DELETE', '/api/averias/' + enc(p.id)) }, { label: 'Publicar', kind: 'primary', before: () => manda('POST', '/api/averias/' + enc(p.id) + '/revisar', { falla: bs.libre.value.trim() }) }] }); if (r) toast('Listo'); return r;
  };
  /* De la falla a medir en un toque: sigue el proyecto abierto o crea uno */
  UI.mideFalla = async function (b, falla) {
    if (UI.pideCuenta('medir')) return; const l = UI.misProyectos(b).filter(u => u.avance !== 'listo' && u.state !== 'reparada'), va = u => UI.go(UI.rutaMedir(u, b)); let el = null;
    const nuevo = async () => { let u = null; if (await UI.act(async () => { u = await Api.act('POST', '/api/units', { boardId: b.id, state: 'falla', symptom: falla, avance: 'curso' }); }, 'Proyecto creado. Solo tú lo ves')) va(u); }; if (!l.length) return nuevo();
    const cierra = x => { el = x; caja.closest('dialog').close(); }, caja = h('div', { class: 'filas' }, l.slice(0, 5).map(u => h('button', { type: 'button', class: 'fila', onclick: () => cierra(u) }, h('b', null, UI.unitTitle(u)), h('small', null, h('span', null, u.symptom || 'Sin falla anotada'), ' · ', h('span', null, u.count === 1 ? '1 medición' : (u.count || 0) + ' mediciones')))), h('button', { type: 'button', class: 'fila', onclick: () => cierra('nuevo') }, h('b', null, 'Es otra placa'), h('small', null, 'Proyecto nuevo')));
    await dialog({ title: '¿Cuál vas a medir?', body: caja, actions: [{ label: 'Cancelar' }] }); if (!el) return; if (el === 'nuevo') return nuevo();
    /* La falla que acaba de elegir manda: si el proyecto no la tiene, se anota */
    if (el.mine && Sintomas.dentro(el.symptom || '') !== falla && Sintomas.norma(el.symptom) !== Sintomas.norma(falla)) { if (!await UI.act(() => Api.act('PUT', '/api/units/' + enc(el.id), { symptom: (falla + (el.symptom ? '. Antes: ' + el.symptom : '')).slice(0, 1500) }))) return; } va(el);
  };
  /* Al cerrar una reparación: lo dañado de tu proyecto puede servirle a otro */
  UI.sumaFalla = async function (u) {
    const b = u.boardId ? Api.one('boards', u.boardId) : null; if (!UI.conFallas(b) || !u.mine) return; const l = UI.piezasDeFicha(b), mala = Object.entries(u.piezas || {}).filter(([, p]) => p.estado === 'mala').map(([k]) => k).find(k => l.some(x => x.clave === k)); if (!mala) return; const conocida = Sintomas.exacta(u.symptom || '');
    const p = l.find(x => x.clave === mala), si = await dialog({ title: '¿Le avisas a los demás?', body: h('p', null, 'Suma ', h('b', null, p.t), ' a las fallas de ' + (b.name || b.part) + '. Tu proyecto sigue privado.'), actions: [{ label: 'Ahora no' }, { label: 'Sumarla', kind: 'primary', value: true }] }); if (si) await UI.agregaFalla(b, { clave: mala, falla: conocida, defecto: u.piezas[mala].defecto || '' });
  };
  /* ctx: board(), ver(clave) la enseña en la foto, abre(clave) abre su ficha, valores(clave) → [[nombre, valor]], info(clave) → { t, what, pic } o null */
  UI.fallas = function (ctx) {
    let l = null, sabe = null, cual = '', malo = '', sitio = null, busy = false; const url = '/api/boards/' + enc(ctx.board().id) + '/averias';
    const visibles = () => (l || []).map(g => Object.assign({}, g, { pistas: g.pistas.filter(p => ctx.info(p.clave)) })).filter(g => g.pistas.length);
    const trae = async () => { try { l = (await Api.get(url)).fallas; malo = ''; } catch (e) { malo = e.message; } dibuja(); try { sabe = await Api.get('/api/boards/' + enc(ctx.board().id) + '/saber'); dibuja(); } catch (e) { /* el resumen es un extra */ } };
    const revisa = async (p, g) => { const r = await UI.revisaFalla(ctx.board(), Object.assign({ falla: g.falla }, p)); if (r) { l = r.fallas; ctx.cambio(); dibuja(); } };
    const agrega = async o => { const r = await UI.agregaFalla(ctx.board(), Object.assign({ deAqui: visibles().filter(g => !g.nueva).map(g => g.falla) }, o)); if (r) { l = r.fallas; cual = r.falla; const g = visibles().find(x => UI.norm(x.falla) === UI.norm(cual)); if (g) cual = g.falla; ctx.cambio(); dibuja(); } };
    const vota = async (p, ok) => { if (UI.pideCuenta('falla') || busy) return; busy = true; try { l = (await Api.act('POST', '/api/averias/' + enc(p.id) + '/voto', { ok: p.yo === ok ? null : ok })).fallas; } catch (e) { toast(e.message, 'bad'); } busy = false; dibuja(); };
    const quita = async p => { if (!await UI.confirm('Quitar esta pieza', 'Deja de salir en las fallas de la placa.', 'Quitar', true)) return; try { l = (await Api.act('DELETE', '/api/averias/' + enc(p.id))).fallas; ctx.cambio(); } catch (e) { toast(e.message, 'bad'); } dibuja(); };
    function fila(p, i, g) {
      const x = ctx.info(p.clave), v = ctx.valores(p.clave).slice(0, i ? 2 : 3);
      return h('li', { class: 'av' }, h('button', { type: 'button', class: 'av-t', onclick: () => ctx.abre(p.clave) }, h('i', { 'aria-hidden': 'true' }, i + 1), h('span', null, h('b', null, x.what || x.t), h('small', null, x.what ? x.t : '')), icon('right', 20)), p.defecto ? h('p', { class: 'av-nota' }, 'Qué tenía: ', h('b', null, Diario.DEFECTOS[p.defecto])) : null,
        v.length ? h('ul', { class: 'av-v' }, v.map(([n, t, mal]) => h('li', null, h('span', { translate: 'no' }, n), h('b', null, t), mal ? h('small', null, 'Con falla midieron ', h('b', null, mal)) : null))) : null,
        h('div', { class: 'av-pie' }, h('small', null, p.si ? [h('b', null, p.si === 1 ? '1 taller lo confirmó' : p.si + ' talleres lo confirmaron'), p.sistema ? null : ' · '] : null, p.revisa ? 'En revisión, todavía no la ven los demás' : p.sistema ? (p.si ? null : 'Punto de partida, falta confirmar') : [p.mine ? 'La agregaste tú' : ['La agregó ', h('span', { translate: 'no' }, p.byName)], p.si ? null : ' · falta confirmar']), p.revisa && UI.reviewer ? btn('Revisar', { on: () => revisa(p, g) }) : null, p.mine || p.revisa ? null : h('span', { class: 'av-voto' }, h('button', { type: 'button', 'aria-pressed': String(p.yo === true), onclick: () => vota(p, true) }, 'Aquí era'), h('button', { type: 'button', 'aria-pressed': String(p.yo === false), onclick: () => vota(p, false) }, 'No era')), p.borra ? iconBtn('trash', 'Quitar esta pieza', () => quita(p)) : null));
    }
    function dibuja() {
      if (!sitio || !sitio.isConnected) return; clear(sitio); if (malo) { sitio.append(h('p', { class: 'note warn' }, malo)); return; } if (!l) { sitio.append(h('p', { class: 'hint' }, 'Cargando…')); return; } const G = visibles();
      if (!G.length) { sitio.append(h('div', { class: 'av-nada' }, h('h2', null, '¿Qué le falla a esta placa?'), h('p', null, 'Todavía nadie lo cuenta. Si ya reparaste una, di qué pieza era y al siguiente le ahorras horas.'), btn('Agregar la primera falla', { kind: 'primary', icon: 'plus', on: () => agrega() }))); return; }
      const g = G.find(x => x.falla === cual) || null;
      const cuanto = [[sabe && sabe.piezas, 'pieza', 'piezas'], [sabe && sabe.valores, 'valor de referencia', 'valores de referencia'], [sabe && sabe.gente, 'técnico', 'técnicos']].filter(x => x[0]), veces = x => x.pistas.reduce((a, p) => Math.max(a, p.si || 0), 0), dibujaG = x => { cual = x === g ? '' : x.falla; dibuja(); if (cual) ctx.ver(x.pistas[0].clave); };
      sitio.append(h('h2', { class: 'av-h' }, '¿Qué le falla?'), cuanto.length ? h('dl', { class: 'av-sabe', 'aria-label': 'Lo que ya se sabe de esta placa' }, cuanto.map(([n, a, b]) => h('div', null, h('dt', null, n === 1 ? a : b), h('dd', null, n)))) : '',
        h('div', { class: 'av-lis' }, G.map(x => { const p = ctx.info(x.pistas[0].clave), n = veces(x), si = x === g, vals = x.pistas.some(q => ctx.valores(q.clave).length); return h('section', { class: 'av-g' }, h('button', { type: 'button', 'aria-expanded': String(si), onclick: () => dibujaG(x) }, h('span', null, h('b', null, nombre(x.falla)), h('small', null, 'Revisa primero ', h('span', { translate: 'no' }, p.t), ' · ', h('span', null, x.nueva ? 'En revisión' : n ? n === 1 ? '1 taller lo confirmó' : n + ' talleres lo confirmaron' : 'Falta confirmar'))), icon('right', 20)),
          si ? h('div', null, h('ol', { class: 'av-l' }, x.pistas.map((q, i) => fila(q, i, x))), !x.nueva ? h('div', { class: 'av-mide' }, btn('Medir la mía', { kind: 'primary', icon: 'pencil', on: () => ctx.mide(x.falla) }), h('small', null, vals ? 'Los valores son lo que debe dar una placa sana.' : 'En un proyecto privado.')) : null, h('button', { type: 'button', class: 'completar', onclick: () => agrega({ falla: x.falla }) }, h('span', null, '¿En la tuya era otra pieza?'), h('span', { class: 'accion' }, 'Agregarla', icon('right', 18)))) : null); })),
        h('button', { type: 'button', class: 'completar', onclick: () => agrega({}) }, h('span', null, '¿La tuya tenía otra falla?'), h('span', { class: 'accion' }, 'Agregarla', icon('right', 18))));
    }
    return { pinta(host) { sitio = h('div', { class: 'averias' }); host.append(sitio); if (!l && !malo) trae(); dibuja(); }, agrega, trae };
  };
})();
