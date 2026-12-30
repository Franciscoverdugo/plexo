/* El proyecto sin salir de la foto: mientras se mide se ve todo lo medido, se anota y se vuelve a su panel. Lo usan Medir y la revisión punto por punto. */
(function () {
  'use strict';
  const { h, clear, icon, toast } = UI, enc = encodeURIComponent;
  /* o: stage, board() → placa a la vista, pinta() cuando cambia la pestaña, cambia(u) cuando cambia lo guardado, vio(r) al mostrar una medición en la foto */
  UI.mesa = function (o) {
    const el = h('div', { class: 'tabs mesa-tabs', role: 'group', 'aria-label': 'Partes del proyecto' }), hoja = h('div', { class: 'mesa-hoja' }), nota = h('div'), lista = h('div', { 'aria-live': 'polite' }), { stage } = o; let u = null, id = '', tab = 'medir', viva = true;
    const url = () => '/api/units/' + enc(id), ficha = () => u.boardId ? Api.one('boards', u.boardId) : null, notas = () => u.notas.filter(n => n.kind !== 'estado');
    const mezcla = n => { if (!Array.isArray(n.readings)) n.readings = []; if (!Array.isArray(n.notas)) n.notas = []; n.readings = n.readings.filter(r => !r.pend).concat(Cola.lecturas(id)); n.notas = n.notas.filter(x => !x.pend).concat(Cola.notas(id)); return n; };
    async function recarga(avisa) { const de = id; if (!de) return; const n = await Api.get(url()); if (!viva || de !== id) return; if (avisa) { await Api.load(); UI.refreshChrome(); if (!viva || de !== id) return; } pon(n); if (avisa && o.cambia) o.cambia(u); }
    const cambia = () => recarga(true).catch(e => toast(e.message, 'bad')), alCambiar = () => { if (id && u) recarga().catch(() => { mezcla(u); dib(); }); }; window.addEventListener('cola', alCambiar);
    /* Enseña en la foto dónde se midió, sin irse a otra página */
    async function ver(p) {
      const r = p.lineas.length ? p.lineas[0].ult : null, F = stage.photos || [], v = stage.view; let i = -1, at = null;
      if (p.id) i = F.findIndex(f => { const m = f.marks.find(x => x.comp === p.id); if (m) at = m.at; return !!m; });
      if (!at && r && stage.data && r.ref) { const x = UI.partOf(stage.data, r.ref); if (x) at = x.at; }
      if (!at && r && Array.isArray(r.at)) { i = F.findIndex(f => (f.doc || '') === (r.doc || '')); if (i >= 0) at = r.at; }
      if (!at) { toast('Esa medición no tiene su punto en esta foto'); return; }
      if (i >= 0 && stage.pi !== i && !await stage.showPhoto(i)) return; if (!viva) return; if (r && o.vio) o.vio(r); v.focus(at, 5); if (innerWidth < 821) window.scrollTo(0, 0);
    }
    function dib() {
      if (!viva || !u) return; const n = { mediciones: UI.cuentaMedidas(u.readings), notas: notas().length };
      clear(el).append(...[['medir', 'Medir'], ['mediciones', 'Mediciones'], ['notas', 'Notas']].map(([k, t]) => h('button', { type: 'button', 'aria-current': tab === k ? 'true' : null, onclick: () => { if (tab === k) return; tab = k; dib(); o.pinta(); } }, t, n[k] ? h('span', { class: 'count' }, ' ' + n[k]) : null)), h('a', { href: '#/diario/' + enc(id) }, 'Proyecto', icon('right', 16)));
      nota.hidden = tab !== 'notas'; clear(lista); if (tab === 'medir') return;
      if (tab === 'mediciones') { const f = ficha(), t = u.tarjeta ? Api.one('boards', u.tarjeta) : null; lista.append(UI.medidas({ l: u.readings, u, boards: [f, t], ver, compartible: UI.compartible(u, f), compartir: async l => { if (await UI.compartirDe(u, l.map(r => r.id), f)) cambia(); }, cambia })); return; }
      const l = notas().sort((a, b) => b.created - a.created); lista.append(l.length ? UI.porDia(l.map(x => [x.created, UI.notaCard(x, { unit: u, listo: cambia })])) : h('p', { class: 'none' }, 'Todavía no hay notas.'));
    }
    /* El formulario se arma una vez por proyecto: volver a dibujar no borra una nota a medias */
    function pon(n) { if (!n) return; if (n.id !== id || !nota.firstChild) { id = n.id; clear(nota).append(UI.escribeNota({ unit: id, clave: 'placalab-nota-' + id, listo: cambia })); } u = mezcla(n); dib(); }
    hoja.append(nota, lista);
    return { el, hoja, pon, get id() { return id; }, get tab() { return tab; }, medir() { if (tab !== 'medir') { tab = 'medir'; dib(); } }, stop() { viva = false; window.removeEventListener('cola', alCambiar); } };
  };
})();
