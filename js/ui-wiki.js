/* Wiki de reparación, en prueba y solo para administración. Una página por placa y falla; cada caso, con el mismo orden siempre.
   #/wiki · #/wiki/p/PLACA/FALLA · #/wiki/c/CASO · #/wiki/proyecto/PROYECTO */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, empty, toast, confirm, input, select, fmt } = UI, enc = encodeURIComponent;
  /* Los ejemplos traen cada texto en los dos idiomas; lo que escribió una persona se deja como está */
  const tx = v => Array.isArray(v) ? v[Idioma.en ? 1 : 0] : v || '', dicho = (v, tag) => h(tag || 'p', { translate: 'no' }, tx(v)), cuantos = (n, a, b) => fmt.num(n) + ' ' + (n === 1 ? a : b);
  const placa = id => Api.one('boards', id), nombre = id => { const b = placa(id); return b ? b.name || b.part : 'Placa'; }, aPagina = p => '#/wiki/p/' + enc(p.board) + '/' + enc(p.fk), aCaso = c => '#/wiki/c/' + enc(c.id);
  const lee = r => Diario.show(r), que = d => Diario.DEFECTOS[d] || 'Dañada', valor = (r, mode) => r ? lee(Object.assign({ mode }, r)) : '—', marca = c => c.ejemplo ? badge('Ejemplo', 'warn') : null;
  const tipo = k => Idioma.t((Diario.INFO[k] || {}).n || Diario.MODES[k]);
  const ancho = n => { const i = h('i'); i.style.width = Math.round(n) + '%'; return i; }; /* por código: la página no admite estilos dentro del HTML */
  const atras = (href, t) => h('a', { class: 'back', href }, icon('left', 18), t), sec = (t, ...x) => h('section', { class: 'wk-s' }, h('h2', null, t), ...x), falta = t => h('p', { class: 'wk-falta' }, t);

  /* La foto de la placa con las piezas en rojo. ds: [{ clave, pieza }] */
  async function foto(sitio, board, ds, reparada) {
    const b = placa(board); if (!b || !ds.length) return; const l = ds.map((d, i) => ({ n: i + 1, clave: d.clave, nombre: d.pieza, ok: !!reparada })), ya = new Set();
    for (const ph of UI.photosOf(b).filter(p => !p.unit && (!p.chip || p.zona))) {
      const aqui = l.filter(d => !ya.has(d.clave)).map(d => ({ d, m: ph.marks.find(m => !m.red && !m.tierra && !m.toda && Diario.claveDe(m) === d.clave) })).filter(x => x.m); if (!aqui.length) continue;
      try { const c = await UI.fotoDanos(ph, aqui); if (!sitio.isConnected) return; aqui.forEach(x => ya.add(x.d.clave)); const cr = ph.credit; sitio.append(h('figure', null, c, cr && cr.author ? h('figcaption', { translate: 'no' }, [cr.author, cr.license].filter(Boolean).join(' · ')) : null)); } catch (e) { /* sin foto, el texto alcanza */ }
    }
  }
  const tabla = (cab, filas) => h('table', { class: 'wk-t' }, h('thead', null, h('tr', null, cab.map(t => h('th', { scope: 'col' }, t)))), h('tbody', null, filas)), celda = (t, ...x) => h('td', { 'data-t': Idioma.t(t) }, ...x);

  /* ---------- Un caso: el reporte técnico estándar ---------- */
  function reporte(c, o = {}) {
    const ds = c.causa || [], pic = h('div', { class: 'wk-foto' }), med = c.mediciones || [], hayB = med.some(m => m.bueno);
    foto(pic, c.board, ds, false).catch(() => {});
    return h('div', { class: 'wk-caso' },
      sec('Falla', tx(c.sintoma) ? dicho(c.sintoma) : falta('No se anotó con qué llegó.')),
      sec('Equipo', h('p', null, h('a', { href: '#/ficha/' + enc(c.board), translate: 'no' }, nombre(c.board)), (placa(c.board) || {}).part && placa(c.board).part !== nombre(c.board) ? [' · ', h('span', { translate: 'no' }, placa(c.board).part)] : null), tx(c.cond) ? dicho(c.cond) : null),
      sec('Mediciones', med.length ? tabla(['Punto', 'Placa buena', 'Con la falla', 'Reparada'], med.map(m => h('tr', null, h('th', { scope: 'row', translate: 'no' }, m.punto, h('small', null, tipo(m.mode), m.cond ? ' · ' + m.cond : '')), celda('Placa buena', valor(m.bueno, m.mode)), h('td', { class: Wiki.fuera(m) ? 'mal' : null, 'data-t': Idioma.t('Con la falla') }, valor(m.antes, m.mode)), celda('Reparada', valor(m.despues, m.mode))))) : falta('Sin mediciones.'), med.length && !hayB ? h('p', { class: 'hint' }, 'La ficha de esta placa todavía no tiene valores buenos para comparar.') : null),
      sec('Hallazgos', (c.pasos || []).length ? h('ol', { class: 'wk-pasos' }, c.pasos.map(p => h('li', null, tx(p.texto) ? dicho(p.texto) : null, p.foto ? h('img', { src: o.foto ? o.foto(p) : '/api/admin/wiki/' + enc(c.id) + '/foto/' + enc(p.nota), alt: tx(p.texto) || 'Foto del hallazgo', loading: 'lazy', onerror: e => e.target.remove() }) : null))) : falta('Sin notas elegidas.')),
      sec('Causa', ds.length ? h('ul', { class: 'wk-causa' }, ds.map((d, i) => h('li', null, h('span', { class: 'rep-n' }, i + 1), h('b', { translate: 'no' }, d.pieza), h('span', null, que(d.defecto))))) : null, tx(c.causaTxt) ? dicho(c.causaTxt) : ds.length ? null : falta('Todavía no se sabe qué era.'), pic),
      sec('Reparación', tx(c.reparacion) ? dicho(c.reparacion) : falta('No se ha anotado qué se cambió.')),
      sec('Prueba final', c.prueba && c.prueba.ok ? h('p', { class: 'wk-ok' }, icon('check', 20), h('b', null, 'Quedó funcionando')) : falta('Sin probar. No cuenta como caso comprobado.'), c.prueba && tx(c.prueba.texto) ? dicho(c.prueba.texto) : null));
  }

  /* ---------- Una página: todo lo que se sabe de esa falla en esa placa ---------- */
  function pagina(root, p) {
    const pic = h('div', { class: 'wk-foto' });
    root.append(atras('#/wiki', 'Wiki'), h('header', { class: 'wk-cab' }, h('a', { href: '#/ficha/' + enc(p.board), translate: 'no' }, nombre(p.board)), h('h1', null, p.falla), h('p', null, cuantos(p.casos.length, 'caso', 'casos'), ' · ', cuantos(p.ok, 'comprobado', 'comprobados'), ' · ', cuantos(p.tecnicos, 'técnico', 'técnicos'), ' ', p.ejemplo ? marca({ ejemplo: true }) : null)),
      p.ejemplo ? h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, 'Estos casos son inventados para ver cómo se lee la página. No los uses para reparar.')) : null,
      h('div', { class: 'wk-dos' }, h('div', null,
        sec('Qué suele ser', p.causas.length ? h('ol', { class: 'wk-causas' }, p.causas.map((c, i) => h('li', null, h('span', { class: 'rep-n' }, i + 1), h('div', null, h('b', { translate: 'no' }, c.pieza), h('small', null, c.defectos.map(d => Idioma.t(que(d))).join(', '))), h('span', { class: 'wk-n', translate: 'no' }, h('b', null, c.n), (Idioma.en ? ' of ' : ' de ') + c.de), h('span', { class: 'wk-barra', 'aria-hidden': 'true' }, ancho(100 * c.n / c.de)), h('ul', null, c.casos.map(x => tx(x.reparacion) ? h('li', null, h('a', { href: aCaso(x), translate: 'no' }, tx(x.reparacion))) : null))))) : falta('Todavía no hay un caso comprobado.')),
        sec('Qué medir primero', p.puntos.length ? [h('p', { class: 'hint' }, 'Primero los puntos que más veces delataron la falla.'), tabla(['Punto', 'Placa buena', 'Con la falla', 'Apunta a'], p.puntos.map(m => h('tr', null, h('th', { scope: 'row', translate: 'no' }, m.punto, h('small', null, tipo(m.mode), m.cond ? ' · ' + m.cond : '')), celda('Placa buena', valor(m.bueno, m.mode)), h('td', { class: 'mal', 'data-t': Idioma.t('Con la falla') }, [...new Set(m.mal.map(x => valor(x.r, m.mode)))].join(' · ')), h('td', { 'data-t': Idioma.t('Apunta a'), translate: 'no' }, [...new Set(m.mal.map(x => x.causa.pieza))].join(', ')))))] : falta('Todavía no hay mediciones que la delaten.'))),
      h('div', null, pic)),
      sec('Casos', h('div', { class: 'filas' }, p.casos.map(c => h('a', { class: 'fila', href: aCaso(c) }, h('b', { translate: 'no' }, tx(c.causaTxt) || tx(c.sintoma) || p.falla), h('small', null, h('span', { translate: 'no' }, tx(c.por)), ' · ', fmt.date(c.created), ' · ', Wiki.comprobado(c) ? 'Comprobado' : 'Sin comprobar'))))));
    foto(pic, p.board, p.causas, false).catch(() => {}); return { title: nombre(p.board) + ': ' + Idioma.t(p.falla), nav: 'wiki' };
  }

  /* ---------- Portada ---------- */
  function portada(root, L) {
    const q = input({ type: 'search', placeholder: 'Placa, falla, pieza o punto', 'aria-label': 'Buscar en la wiki', autocomplete: 'off' }), out = h('div', { 'aria-live': 'polite' });
    const texto = p => UI.norm([nombre(p.board), (placa(p.board) || {}).part, p.falla, Idioma.t(p.falla), ...p.casos.flatMap(c => [tx(c.sintoma), tx(c.causaTxt), tx(c.reparacion), ...(c.causa || []).map(x => x.pieza), ...(c.mediciones || []).map(m => m.punto)])].join(' '));
    const T = L.map(p => [p, texto(p)]), pinta = () => {
      const w = UI.norm(q.value).split(/\s+/).filter(Boolean), l = T.filter(x => w.every(k => x[1].includes(k))).map(x => x[0]), G = new Map(); l.forEach(p => { if (!G.has(p.board)) G.set(p.board, []); G.get(p.board).push(p); });
      clear(out).append(...(l.length ? [...G].map(([b, ps]) => h('section', { class: 'wk-s' }, h('h2', { translate: 'no' }, nombre(b)), h('div', { class: 'filas' }, ps.map(p => h('a', { class: 'fila wk-fila', href: aPagina(p) }, h('b', null, p.falla), h('small', null, p.causas.length ? [h('span', { translate: 'no' }, p.causas[0].pieza + (Idioma.en ? ' in ' : ' en ') + p.causas[0].n + (Idioma.en ? ' of ' : ' de ') + p.causas[0].de), ' · '] : null, cuantos(p.casos.length, 'caso', 'casos'), ' ', p.ejemplo ? marca({ ejemplo: true }) : null)))))) : [h('p', { class: 'none' }, 'Nada coincide. Prueba con otra palabra.')]));
    };
    const mios = ((Api.state && Api.state.units) || []).filter(u => u.mine && u.boardId && (u.count || u.cierre)).sort((a, b) => b.updated - a.updated).slice(0, 6);
    q.addEventListener('input', pinta); root.append(h('header', { class: 'wk-cab' }, h('h1', null, 'Wiki de reparación'), h('p', null, 'Cada falla de cada placa, con lo que midieron y cómo la repararon.')), h('p', { class: 'note' }, icon('lock', 18), h('span', null, 'En prueba: solo la ve administración.')), q, out,
      mios.length ? h('section', { class: 'wk-s' }, h('h2', null, 'Agregar desde un proyecto tuyo'), h('div', { class: 'filas' }, mios.map(u => h('a', { class: 'fila', href: '#/wiki/proyecto/' + enc(u.id) }, h('b', { translate: 'no' }, UI.unitTitle(u)), h('small', null, h('span', { translate: 'no' }, nombre(u.boardId)), ' · ', cuantos(u.count || 0, 'medición', 'mediciones')), icon('right', 18))))) : null); pinta(); return { title: 'Wiki', nav: 'wiki' };
  }

  /* ---------- De un proyecto a la wiki: se ve completo antes de guardarlo ---------- */
  function borrador(root, d) {
    const u = d.unit, elegidas = new Set(d.elegidas || d.notas.filter(n => !n.ojo).map(n => n.id)), area = UI.areaOf(placa(d.board)), fallas = [...new Set([d.falla, ...Sintomas.deArea(area), ...Sintomas.todas].filter(Boolean))], falla = select([['', 'Elige la falla']].concat(fallas.map(f => [f, f])), d.falla, { 'aria-label': 'Falla' }), hoja = h('div'), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    const pinta = () => clear(hoja).append(reporte(Object.assign({ id: '', board: d.board }, d.caso, { pasos: d.notas.filter(n => elegidas.has(n.id)).map(n => ({ nota: n.id, texto: n.texto, foto: n.foto })) }), { foto: p => '/api/notas/' + enc(p.nota) + '/file' }));
    const guarda = async () => { err.hidden = true; if (!falla.value) { err.textContent = Idioma.t('Elige la falla.'); err.hidden = false; falla.focus(); return; } try { const c = await Api.post('/api/admin/wiki', { unit: u, falla: falla.value, notas: [...elegidas] }); toast('Guardado en la wiki'); UI.go(aCaso(c)); } catch (e) { err.textContent = Idioma.t(e.message); err.hidden = false; } };
    root.append(atras('#/diario/' + enc(u), 'Proyecto'), h('header', { class: 'wk-cab' }, h('span', { translate: 'no' }, nombre(d.board)), h('h1', null, 'Reporte técnico')), h('p', { class: 'note' }, icon('lock', 18), h('span', null, 'No salen el nombre del proyecto, el cliente, el teléfono ni la serie.')),
      d.ojo.length ? h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, 'Un texto del proyecto menciona al cliente, su teléfono o la serie. Corrígelo en el proyecto antes de guardar.')) : null, h('div', { class: 'wk-op' }, UI.field('Falla', falla),
        d.notas.length ? h('fieldset', { class: 'wk-notas' }, h('legend', null, 'Notas y fotos que salen'), d.notas.map(n => { const i = h('input', { type: 'checkbox', checked: elegidas.has(n.id), disabled: n.ojo }); i.addEventListener('change', () => { if (i.checked) elegidas.add(n.id); else elegidas.delete(n.id); pinta(); }); return h('label', { class: 'check' }, i, n.foto ? h('img', { src: '/api/notas/' + enc(n.id) + '/file', alt: '', loading: 'lazy' }) : null, h('span', null, n.texto ? h('span', { translate: 'no' }, n.texto) : 'Foto', n.ojo ? h('small', null, 'Menciona al cliente o la serie') : null)); })) : null,
        err, h('div', { class: 'row' }, btn(d.ya ? 'Actualizar en la wiki' : 'Guardar en la wiki', { kind: 'primary', icon: 'check', on: guarda }))), hoja); pinta(); return { title: 'Reporte técnico', nav: 'wiki' };
  }

  UI.views.wiki = function (root, p) {
    root.className = 'page wk'; const nada = () => clear(root).append(empty('alert', 'Esta página no existe', 'Revisa el enlace o vuelve al inicio.', h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Ir al inicio')));
    if (UI.role !== 'admin') { nada(); return { title: 'No encontrada' }; } const espera = h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Cargando…'); let viva = true; root.append(espera);
    const pon = r => { if (r && r.title) document.title = r.title + ' · Plexo Electronics'; };
    (async () => {
      if (p.que === 'proyecto') { const d = await Api.get('/api/admin/wiki/de/' + enc(p.a)); if (viva) { espera.remove(); pon(borrador(root, d)); } return; }
      const { casos } = await Api.get('/api/admin/wiki'); if (!viva) return; espera.remove(); const L = Wiki.paginas(casos);
      if (p.que === 'p') { const x = L.find(y => y.board === p.a && y.fk === p.b); if (x) pon(pagina(root, x)); else nada(); return; }
      if (p.que === 'c') {
        const c = casos.find(x => x.id === p.a), x = c && L.find(y => y.casos.includes(c)); if (!x) { nada(); return; }
        root.append(atras(aPagina(x), x.falla), h('header', { class: 'wk-cab' }, h('span', { translate: 'no' }, nombre(c.board)), h('h1', null, c.falla), h('p', null, h('span', { translate: 'no' }, tx(c.por)), ' · ', fmt.date(c.created), ' ', marca(c))), reporte(c),
          c.ejemplo ? null : h('div', { class: 'row wk-fin' }, c.unit && ((Api.state || {}).units || []).some(y => y.id === c.unit && y.mine) ? btn('Cambiar desde el proyecto', { icon: 'pencil', on: () => UI.go('#/wiki/proyecto/' + enc(c.unit)) }) : null, btn('Quitar de la wiki', { icon: 'trash', on: async () => { if (!await confirm('Quitar este caso', 'Se quita de la wiki. Tu proyecto se queda como está.', 'Quitar', true)) return; try { await Api.del('/api/admin/wiki/' + enc(c.id)); toast('Caso quitado'); UI.go('#/wiki'); } catch (e) { toast(e.message, 'bad'); } } })));
        pon({ title: 'Caso' }); return;
      }
      if (p.que) nada(); else portada(root, L);
    })().catch(e => { if (viva) { espera.remove(); root.append(h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, e.message))); } });
    return { title: 'Wiki', nav: 'wiki', cleanup: () => { viva = false; } };
  };
})();
