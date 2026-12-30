/* Placas conocidas: equipos que existen y todavía no tienen ficha. Se buscan en el servidor; no se mezclan ni se cuentan con las fichas. */
(function () {
  'use strict';
  const { h, clear, icon, btn, fmt, empty, toast } = UI, enc = encodeURIComponent;
  const PL = { Laptop: 'Laptops', PC: 'PC y tarjetas madre', Celular: 'Celulares y tabletas', Router: 'Routers y redes', Servidor: 'Servidores' }, AREA = { Laptop: 'Computadoras', PC: 'Computadoras', Servidor: 'Computadoras', Celular: 'Teléfonos y tabletas' };
  const titulo = c => UI.norm(c.name).startsWith(UI.norm(c.maker)) ? c.name : c.maker + ' ' + c.name, liga = c => c.ficha ? '#/ficha/' + enc(c.ficha) : '#/conocida/' + enc(c.id);
  const que = c => c.por === 'placa' ? 'Tarjeta ' + c.texto : c.por === 'interno' ? 'Nombre interno ' + c.texto : c.por === 'tipo' ? 'Tipo ' + c.texto : c.por === 'alias' && c.clase !== 'Laptop' && c.clase !== 'PC' ? c.texto : c.clase;
  const fila = (c, corta) => h('a', { href: liga(c) }, h('b', null, titulo(c)), h('span', null, c.ficha ? 'con ficha' : ''), corta === true ? null : h('small', null, que(c)));
  /* Qué es cada número: no todos vienen impresos en la placa */
  const NOTA = { HP: 'Es el ID de tarjeta que muestra la BIOS. No es el número impreso en la placa.', Dell: 'Es el DP/N de la etiqueta de la placa.', MSI: 'Es el modelo MS- de la placa.' };

  /* Resultados del catálogo para lo que se va escribiendo. Solo se pinta la última respuesta. */
  UI.conocidas = function (host, antes) {
    let turno = 0, espera = 0;
    return function (texto) {
      clearTimeout(espera); const mio = ++turno, t = texto.trim(); if (t.length < 2) { clear(host); return; }
      espera = setTimeout(async () => {
        let r; try { r = (await Api.get('/api/catalogo?q=' + enc(t))).items; } catch (e) { if (mio === turno) clear(host); return; } if (mio !== turno) return;
        const hay = new Set(antes ? antes() : []), l = r.filter(c => !c.ficha || !hay.has(c.ficha)); clear(host);
        if (l.length) host.append(h('h2', null, 'Conocidas, sin ficha todavía', h('span', null, l.length >= 24 ? 'primeras 24' : l.length)), ...l.map(x => fila(x)));
      }, 180);
    };
  };

  UI.views.conocida = function (root, p) {
    root.className = 'page page-narrow'; let vivo = true;
    const carga = () => Api.get('/api/catalogo/' + enc(p.id)).then(c => {
      if (!vivo) return; const corr = h('div'), arregla = (campo, etiqueta, antes) => UI.botonCorregir({ de: 'catalogo', id: c.id, campo, etiqueta, antes, medio: campo === 'pn' }, carga), t = titulo(c), pn = c.pn || [], tipos = c.tipos || [], mas = c.mas || {}, lista = l => l.map(x => x[0]).join(', ');
      const pre = { part: c.maker === 'HP' ? '' : pn.length === 1 ? pn[0][0] : pn.length ? '' : t, name: t, area: AREA[c.clase] || 'Otra', opciones: c.maker === 'HP' ? [] : pn.map(x => x[0]) };
      const datos = [['Modelo', [c.name, arregla('name', 'Modelo', c.name)]], ['Marca', [c.maker, arregla('maker', 'Marca', c.maker)]], ['Equipo', c.clase], pn.length ? null : ['Tarjeta', 'Su número no está en la fuente. Búscalo impreso en la placa.'], c.interno ? ['Nombre interno de la tarjeta', c.interno.join(', ')] : null, tipos.length ? ['Tipo de equipo', tipos.join(', ')] : null, c.cpu ? [c.clase === 'Celular' ? 'Procesador (cambia según versión)' : c.cpu.length > 1 ? 'Procesadores vistos' : 'Procesador', lista(c.cpu) + (mas.cpu ? ' y otros ' + mas.cpu : '')] : null, c.ram ? ['Memoria', c.ram.join(', ')] : null, c.rom ? ['Tamaño de BIOS', c.rom.join(' o ') + ', según declara el equipo. Confirma el chip antes de pedir uno.'] : null, ...(c.datos || []),
        (l => l.length ? ['También se busca como', l.join(', ')] : null)((c.alias || []).filter(a => !pn.some(x => x[0].slice(1) === a)))].filter(Boolean);
      const pedidos = h('span', { role: 'status', class: 'hint' }), cuenta = n => { pedidos.textContent = n ? (n === 1 ? '1 persona la necesita' : fmt.num(n) + ' personas la necesitan') : ''; }; cuenta(c.pedidos);
      const pedir = btn('Pedir su ficha', { icon: 'vote', on: async () => { try { const r = await Api.act('POST', '/api/catalogo/' + enc(c.id) + '/pedir'); cuenta(r.pedidos); pedir.disabled = true; toast('Listo, la pediste. Está en «Se busca».'); } catch (e) { toast(e.message, 'bad'); } } });
      clear(root).append(h('a', { class: 'back', href: '#/conocidas/' + enc(c.clase) }, icon('left', 18), PL[c.clase]),
        h('header', { class: 'page-head' }, h('div', null, h('h1', null, t), h('p', { class: 'lead' }, c.ficha ? 'Esta placa ya tiene ficha.' : 'Sabemos que existe, pero nadie ha subido su placa ni sus mediciones.'))),
        c.ficha ? h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/ficha/' + enc(c.ficha) }, 'Abrir ficha')) : h('div', { class: 'row' }, btn('Subir foto de la placa', { kind: 'primary', icon: 'upload', on: () => UI.pickBoard(pre) }), btn('Medir una', { icon: 'pencil', on: () => UI.measure(null, t) }), pedir, pedidos),
        pn.length ? [h('h2', { class: 'sec' }, c.maker === 'HP' ? 'ID de tarjeta' : pn.length === 1 ? 'Número de tarjeta' : 'Números de tarjeta'), h('p', { class: 'hint' }, NOTA[c.maker] || 'Es el nombre que la tarjeta le da al sistema. Confírmalo con lo impreso en la tuya.', pn.length > 1 ? ' Este modelo salió con varias: ubica la tuya antes de usar una medición.' : ''),
          h('ul', { class: 'pns' }, pn.map(([n, v]) => h('li', null, h('span', null, h('b', null, n), arregla('pn', 'Número de tarjeta', n)), h('small', null, !v ? 'corregido' : v === 1 ? '1 equipo' : fmt.num(v) + ' equipos')))), mas.pn ? h('p', { class: 'hint' }, 'Y otros ' + mas.pn + ' menos comunes.') : null] : null,
        h('p', { class: 'hint' }, '¿La tuya dice otro número?', arregla('pn', 'Número de tarjeta', '')), corr,
        h('h2', { class: 'sec' }, 'Lo que se sabe'), h('dl', { class: 'facts' }, datos.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
        c.versiones ? c.versiones.map((v, i) => [h('h3', null, (v.find(x => x[0] === 'Versión') || [0, 'Variante ' + (i + 1)])[1]), h('dl', { class: 'facts' }, v.filter(x => x[0] !== 'Versión').map(([k, x]) => [h('dt', null, k), h('dd', null, x)]))]) : null, mas.versiones ? h('p', { class: 'hint' }, 'Hay ' + mas.versiones + ' versiones más en la fuente.') : null,
        h('p', { class: 'hint fuente' }, 'Datos de ', c.src.map((s, i) => [i ? ' y ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.de), ' (' + s.lic + ')']), c.vistas ? ', según ' + fmt.num(c.vistas) + ' equipos reportados. ' : '. ', c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, 'Ver la fuente') : null, ' Son una referencia: confírmalos con tu placa.'));
      document.title = t + ' · Plexo Electronics'; UI.correcciones(corr, 'catalogo', c.id, carga);
    }).catch(e => { if (vivo) clear(root).append(empty('search', 'No se encontró esa placa', e.message, h('a', { class: 'btn btn-primary', href: '#/conocidas' }, 'Ver las conocidas'))); }); carga();
    return { title: 'Placa conocida', nav: 'biblioteca', cleanup: () => { vivo = false; } };
  };

  UI.views.conocidas = function (root, p) {
    root.className = 'page page-narrow'; let vivo = true, d = null, clase = p.clase || 'Laptop';
    const q = h('input', { class: 'search-in', type: 'search', placeholder: 'Modelo o número de tarjeta', 'aria-label': 'Buscar en las placas conocidas', autocomplete: 'off', spellcheck: 'false' }), tabs = h('div', { class: 'filters', role: 'group', 'aria-label': 'Tipo de equipo' }), res = h('div', { class: 'idx-list con-lista', 'aria-live': 'polite' }), pie = h('p', { class: 'hint fuente' }), lead = h('p', { class: 'lead' });
    const busca = UI.conocidas(res);
    const pinta = () => {
      if (!d) return; tabs.hidden = !!q.value.trim(); if (q.value.trim()) return; const c = d.clases.find(x => x.clase === clase) || d.clases[0]; clear(tabs); if (!c) return;
      tabs.append(...d.clases.map(x => h('button', { type: 'button', class: 'fchip', 'aria-pressed': String(x === c), onclick: () => { clase = x.clase; pinta(); } }, PL[x.clase], ' ', h('span', null, fmt.num(x.total)))));
      clear(res).append(h('h2', null, c.clase === 'Router' ? 'Algunos' : c.clase === 'Celular' ? 'Los más conocidos' : 'Los más comunes', h('span', null, c.items.length + ' de ' + fmt.num(c.total))), ...c.items.map(x => fila(x, true)));
    };
    q.addEventListener('input', () => { if (q.value.trim()) { tabs.hidden = true; busca(q.value); } else { busca(''); pinta(); } });
    root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Placas conocidas'), lead)), h('div', { class: 'searchbar' }, h('div', { class: 'search' }, icon('search'), q), tabs), res, pie);
    Api.get('/api/catalogo').then(r => { if (!vivo) return; d = r; lead.textContent = fmt.num(r.total) + ' equipos y ' + fmt.num(r.numeros) + ' números o ID de tarjeta para identificar lo que tienes enfrente. Todavía sin ficha: tú puedes empezarla.';
      pie.append('Fuentes: ', ...r.fuentes.flatMap((s, i) => [i ? ', ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.de), ' (' + s.lic + ')']), '. Se agruparon variantes y se quitaron nombres genéricos.'); pinta(); }).catch(e => { if (vivo) res.append(h('p', null, e.message)); });
    return { title: 'Placas conocidas', nav: 'biblioteca', cleanup: () => { vivo = false; } };
  };
})();
