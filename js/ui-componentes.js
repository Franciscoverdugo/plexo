/* Componentes: buscar por la marca del chip y tocar cada terminal para saber qué hace. */
(function () {
  'use strict';
  const { h, clear, icon, empty } = UI, NS = 'http://www.w3.org/2000/svg';
  const TYPE = { in: 'Entrada', out: 'Salida', out3: 'Salida de tres estados', io: 'Entrada y salida', pwr: 'Alimentación', pout: 'Salida de voltaje', gnd: 'Tierra', pas: 'Pasiva', oc: 'Colector abierto', oe: 'Emisor abierto', nc: 'Sin conexión', nd: 'Sin especificar' };
  const GROUP = { in: 'in', out: 'out', out3: 'out', oc: 'out', oe: 'out', pout: 'out', io: 'io', pwr: 'pwr', gnd: 'gnd', pas: 'pas', nc: 'nc', nd: 'nc' };
  const GROUPS = { pwr: 'Alimentación', gnd: 'Tierra', in: 'Entradas', out: 'Salidas', io: 'Entrada y salida', pas: 'Pasivas', nc: 'Sin uso o sin dato' };
  const CAT = [[/^Regulator_Switching/, 'Regulador conmutado'], [/^Regulator|^Reference/, 'Regulador o referencia'], [/^Transistor_FET|^Transistor_Power/, 'Transistor MOSFET'], [/^Transistor/, 'Transistor'], [/^Diode|^LED/, 'Diodo'], [/^MCU|^CPU|^RF_Module/, 'Microcontrolador o módulo'], [/^Amplifier/, 'Amplificador'], [/^Memory/, 'Memoria'], [/^Interface/, 'Interfaz'], [/^Driver/, 'Controlador'], [/^Sensor/, 'Sensor'], [/^74|^4xxx|^Logic/, 'Lógica'], [/^Power|^Battery/, 'Manejo de energía'], [/^Converter/, 'Convertidor'], [/^Isolator|^Relay/, 'Aislamiento'], [/^Comparator/, 'Comparador']];
  const cat = l => (CAT.find(c => c[0].test(l)) || [0, 'Componente'])[1], pack = f => f ? Encapsulado.codigo(f) : '';
  UI.compCat = cat;
  let last = '';

  const svg = (tag, a, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); kids.flat().forEach(k => k != null && e.appendChild(k.nodeType ? k : document.createTextNode(k))); return e; };
  /* ~{RST} se escribe con raya arriba: la señal actúa en nivel bajo */
  const bits = n => String(n || '').split(/(~\{[^}]*\})/).filter(Boolean).map(t => t.startsWith('~{') ? [t.slice(2, -1), true] : [t, false]);
  const plain = n => bits(n).map(b => b[0]).join('');
  const label = n => bits(n).map(([t, bar]) => bar ? h('span', { class: 'bar', title: 'Activa en nivel bajo' }, t) : t);
  const slabel = n => bits(n).map(([t, bar]) => svg('tspan', bar ? { 'text-decoration': 'overline' } : {}, t));

  const photos = (list, title) => list && list.length ? h('section', { class: 'cmp-seen' }, h('h2', null, title), h('ul', null, list.map(x => h('li', null, h('a', { href: '#/ficha/' + encodeURIComponent(x.boardId) }, h('img', { src: x.url, alt: 'Foto de ' + x.chip + ' en ' + x.board, loading: 'lazy' }), h('b', null, x.chip), h('small', null, x.board)))))) : null;
  /* Lo que ya está señalado en alguna placa, del más visto al menos visto */
  function enPlacas() {
    const m = new Map(), put = (b, t, what) => { if (!b || !t || t.includes('_') || !/\d/.test(t) || t.length < 4 && !/^[A-Z]\d+$/.test(t) || /^(tierra|capacitor|resistencia|diodo|bobina|inductor|conector|transistor|componente|punto|fusible|cristal)\b/i.test(t)) return; const k = Ficha.key(t), x = m.get(k) || { t, what: '', b: new Map() }; x.what = x.what || what || ''; x.b.set(b.id, b); m.set(k, x); };
    Api.all('boards').forEach(b => (b.map || []).forEach(f => f.marks.forEach(k => { if (!k.tierra) put(b, k.t, k.what); })));
    Api.all('contribs').forEach(c => { const p = c.payload || {}; if (c.kind === 'componente' && !p.tierra) put(Api.one('boards', c.boardId), p.t, p.what); });
    return [...m.values()].sort((a, b) => b.b.size - a.b.size || a.t.localeCompare(b.t, 'es', { numeric: true }));
  }
  const TIPOS = ['Regulador', 'MOSFET', 'Cargador', 'Memoria', 'Amplificador', 'Microcontrolador'];
  /* Una pieza que conocemos por su hoja, aunque no tenga dibujo en el catálogo */
  async function verPieza(x) {
    const cont = h('div', { class: 'form' }, h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Buscando sus datos…')); UI.dialog({ title: x.name || x.what, wide: true, body: cont, actions: [{ label: 'Cerrar' }] });
    let p = null, v = null; try { p = (await Api.get('/api/identidad?n=' + encodeURIComponent(x.name))).pn; if (p && p.sheet) v = (await Api.get('/api/valores?hoja=' + encodeURIComponent(p.sheet.url))).valores; } catch (e) { /* se enseña lo que haya */ }
    clear(cont).append(h('p', null, [x.maker || (p && p.maker), (p && p.what) || x.what || x.desc].filter(Boolean).join(' · ') || 'Sin descripción todavía'), x.pines ? h('p', { class: 'hint' }, x.pines + ' terminales') : null, p && p.sheet && /^https:/.test(p.sheet.url) ? h('p', null, h('a', { class: 'btn', href: p.sheet.url, target: '_blank', rel: 'noopener noreferrer' }, icon('file', 18), 'Hoja de datos')) : h('p', { class: 'hint' }, 'Todavía no tenemos su hoja. Ya quedó anotada para buscarla.'), v && v.items && v.items.length ? UI.valoresHoja(v) : null, editar(x, () => cont.closest('dialog').close()) || '');
  }
  const filaPieza = (x, elige) => { const sub = [x.maker, x.what || x.desc, x.pines ? x.pines + ' terminales' : ''].filter(Boolean).join(' · '), c = x.cat && x.cat[0]; return h('li', null, h('a', { href: c ? '#/componentes/' + c.id : '#/componentes', onclick: e => { if (elige) elige(x); if (!c) { e.preventDefault(); if (x.name) verPieza(x); } } }, h('span', { class: 'cmp-name' }, h('b', { translate: 'no' }, x.name || x.what), h('small', null, sub), x.marca ? h('small', null, 'Trae impreso ', h('b', { translate: 'no' }, x.marca)) : null), h('span', { class: 'cmp-meta' }, x.hoja ? 'Con hoja de datos' : ''))); };
  /* Un dibujo sencillo de cada forma, para escogerla por lo que se ve */
  const DIB = { dos: ['M10 8h20v12H10zM10 8v12M30 8v12M5 10h5v8H5zM30 10h5v8h-5z'], sot: ['M9 9h22v10H9zM18 4h4v5h-4zM12 19h4v5h-4zM24 19h4v5h-4z'], pot: ['M9 3h22v6H9zM8 9h24v10H8zM12 19h4v6h-4zM24 19h4v6h-4z'], so: ['M7 8h26v12H7zM10 4v4M16 4v4M24 4v4M30 4v4M10 20v4M16 20v4M24 20v4M30 20v4'], qfn: ['M9 3h22v22H9zM15 9h10v10H15zM13 3v3M20 3v3M27 3v3M13 22v3M20 22v3M27 22v3M9 8h3M9 14h3M9 20h3M28 8h3M28 14h3M28 20h3'], qfp: ['M12 6h16v16H12zM15 2v4M20 2v4M25 2v4M15 22v4M20 22v4M25 22v4M8 9h4M8 14h4M8 19h4M28 9h4M28 14h4M28 19h4'], bga: ['M9 3h22v22H9zM15 9h.1M20 9h.1M25 9h.1M15 14h.1M20 14h.1M25 14h.1M15 19h.1M20 19h.1M25 19h.1'], largas: ['M9 3h22v11H9zM14 14v11M20 14v11M26 14v11'] };
  const dibujo = k => svg('svg', { viewBox: '0 0 40 28', width: 40, height: 28, 'aria-hidden': 'true', class: 'pq-dib' + (k === 'bga' ? ' bolas' : '') }, svg('path', { d: DIB[k][0] }));
  const POR = { tuya: 'La agregaste tú', aprendida: 'Confirmada en otras placas', empieza: 'Empieza igual', parte: 'Contiene lo que escribiste', parecida: 'Se parece: compara letra por letra', sobra: 'Coincide el inicio de la marca' }, val = d => { const l = [d.min, d.typ, d.max].map((x, i) => x == null || x === '' ? null : [i, x]).filter(Boolean), en = window.Idioma && Idioma.en; return l.map(([i, x]) => (l.length === 1 && i === 1 ? '' : (en ? ['min ', 'typ ', 'max '] : ['mín. ', 'típ. ', 'máx. '])[i]) + x).join(' · ') + ' ' + (d.u || ''); };
  UI.valorCorto = d => val(d);
  /* Toda pieza con número se puede corregir, venga del catálogo, de su hoja o de la comunidad */
  const editar = (x, antes) => /\d/.test(x.name || '') && UI.pnKey(x.name).length > 3 ? UI.btn('Editar', { small: true, icon: 'pencil', on: () => { if (UI.pideCuenta('agregar')) return; if (antes) antes(); UI.go('#/componentes/editar/' + encodeURIComponent(x.name) + (x.cat ? '/' + encodeURIComponent(x.cat) : '')); } }) : null;
  /* Una respuesta del buscador: qué es, por qué coincide, sus valores y su hoja, sin abrir nada */
  const filaBusca = x => h('li', { class: 'pza' + (x.seguro ? ' es' : '') }, h('div', { class: 'pza-q' }, h('b', { translate: 'no' }, x.name), h('span', null, [x.maker, x.desc].filter(Boolean).join(' · ')), x.tipo ? h('span', { class: 'pza-t' }, h('b', null, x.tipo), h('i', null, x.bloque)) : null, h('small', null, [x.pack || (x.pines ? x.pines + ' terminales' : ''), x.marca ? 'Trae impreso ' + x.marca : '', POR[x.por] || ''].filter(Boolean).join(' · ')), x.datos.length ? h('dl', null, x.datos.map(d => h('div', null, h('dt', { title: d.n || '' }, d.s || d.n), h('dd', null, val(d))))) : null, /^https:/.test(x.hoja) ? h('a', { class: 'pza-url', href: x.hoja, target: '_blank', rel: 'noopener noreferrer', translate: 'no' }, x.hoja.replace(/^https:\/\/(www\.)?/, '')) : null),
    h('div', { class: 'pza-a' }, /^https:/.test(x.hoja) ? h('a', { class: 'btn small', href: x.hoja, target: '_blank', rel: 'noopener noreferrer' }, icon('file', 16), 'Hoja de datos') : h('small', null, 'Sin hoja todavía'), x.cat ? h('a', { class: 'btn small', href: '#/componentes/' + x.cat }, 'Ver terminales') : UI.btn('Ver datos', { small: true, on: () => verPieza(x) }), editar(x)));
  /* El buscador falló: se registra siempre, y si la persona sabe cuál es, la agrega ahí mismo */
  UI.piezaFalla = async function ({ q, pack, patas, propuso, listo }) {
    if (UI.pideCuenta('agregar')) return; const { input, select, field } = UI, marca = input({ value: q || '', maxlength: 60, autocapitalize: 'characters', spellcheck: 'false' }), pieza = input({ maxlength: 40, placeholder: 'SI2301', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' }), maker = input({ maxlength: 40, autocomplete: 'off' }), tipo = select([['', 'No sé']].concat(Bloque.tipos.map(t => [t, t])), ''), enc = select([['', 'No sé']].concat(Paquete.lista.map(p => [p.k, p.n])), pack || ''), n = input({ type: 'number', min: 2, max: 3000, inputmode: 'numeric', value: patas || '' }), hoja = input({ type: 'url', maxlength: 500, placeholder: 'https://', autocomplete: 'off' }), err = h('p', { class: 'form-err', role: 'alert' });
    const manda = async sabe => { err.textContent = ''; try { await Api.post('/api/piezas/fallo', { q: marca.value, pack: enc.value, patas: n.value, propuso, ...(sabe ? { pieza: pieza.value, maker: maker.value, tipo: tipo.value, hoja: hoja.value } : {}) }); } catch (e) { err.textContent = e.message; return false; } UI.toast(sabe ? 'Guardada. Ya la encuentras por esa marca' : 'Anotado. La vamos a buscar'); if (listo) listo(); return true; };
    UI.dialog({ title: '¿Cuál es la pieza?', body: h('div', { class: 'form' }, field('Lo que trae impreso', marca), field('Número de parte', pieza), h('div', { class: 'two' }, field('Qué es', tipo), field('Fabricante (opcional)', maker)), h('div', { class: 'two' }, field('Encapsulado', enc), field('Patas', n)), field('Enlace a su hoja de datos (opcional)', hoja), err),
      actions: [{ label: 'No sé cuál es, solo avisar', before: () => manda(false) }, { label: 'Guardar pieza', kind: 'primary', before: () => { if (!pieza.value.trim()) { err.textContent = 'Escribe el número de parte'; return false; } return manda(true); } }] });
  };
  UI.views.componentes = function (root, params) {
    if (params && params.q) last = params.q;
    root.className = 'page page-narrow cmp';
    const q = h('input', { class: 'search-in', type: 'search', value: last, placeholder: '51125, LTA2, AO4?07…', 'aria-label': 'Marca o nombre del componente', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const out = h('div', { 'aria-live': 'polite' }); let timer = 0, turn = 0, forma = '', patas = '';
    const run = async () => {
      const text = last = q.value.trim(), my = ++turn;
      let r, com = [], mar = null, std = Plantillas.buscar(text); try { [r, com, mar] = await Promise.all([Api.get('/api/components?q=' + encodeURIComponent(text)), Api.get('/api/parts?q=' + encodeURIComponent(text)).then(x => x.items || [], () => []), text.length < 2 ? null : Api.get('/api/piezas/busca?q=' + encodeURIComponent(text) + (forma ? '&pack=' + forma : '') + (patas ? '&patas=' + patas : '')).catch(() => null)]); } catch (e) { if (my === turn) { clear(out); out.append(h('p', { class: 'none' }, e.message)); } return; }
      if (my !== turn) return; clear(out); if (text.length > 1 && mar && !mar.items.length && !mar.valor) setTimeout(() => { if (my === turn) Api.get('/api/piezas/busca?anota=1&q=' + encodeURIComponent(text)).catch(() => {}); }, 2500); const agrega = () => text.length > 1 && /\d/.test(text) ? h('div', { class: 'cmp-agrega' }, h('span', null, '¿No es ninguna?'), UI.btn('Decir cuál es', { icon: 'plus', on: () => UI.piezaFalla({ q: text, pack: forma, patas, propuso: ((mar || {}).items || []).slice(0, 5).map(x => x.name), listo: run }) })) : h('div', { class: 'cmp-agrega' }, h('span', null, text.length < 2 ? '¿Falta alguno?' : '¿No es ninguno?'), h('a', { class: 'btn', href: '#/componentes/nuevo' + (/\d/.test(text) && Ficha.key(text).length > 3 ? '/pn/' + encodeURIComponent(text) : '') }, icon('plus', 18), 'Agregar componente'));
      if (text.length < 2) {
        const l = enPlacas(), ul = h('ul', { class: 'cmp-list' }); let n = 0;
        const mas = UI.btn('Ver más', { on: () => pinta() }), pinta = () => { l.slice(n, n += 20).forEach(x => { const b = [...x.b.values()]; ul.append(h('li', null, h('a', { href: '#/ficha/' + encodeURIComponent(b[0].id) + '/pieza/' + encodeURIComponent(x.t) }, h('span', { class: 'cmp-name' }, h('b', null, x.t), x.what ? h('small', null, x.what) : null), h('span', { class: 'cmp-meta' }, b.length > 1 ? b.length + ' placas' : b[0].name)))); }); mas.hidden = n >= l.length; }; pinta();
        return out.append(h('div', { class: 'cmp-tipos', role: 'group', 'aria-label': 'Buscar por tipo' }, TIPOS.map(t => UI.btn(t, { small: true, on: () => { q.value = t; run(); } }))), h('p', { class: 'hint' }, UI.fmt.num(r.total) + ' componentes con sus terminales.'), agrega(), h('h2', { class: 'sec' }, 'Conectores estándar'), h('ul', { class: 'cmp-list' }, Plantillas.todas.map(UI.filaEstandar)), com.length ? h('h2', { class: 'sec' }, 'Hechos por la comunidad') : null, com.length ? h('ul', { class: 'cmp-list' }, com.map(UI.filaPropio)) : null, l.length ? h('h2', { class: 'sec' }, 'Señalados en placas') : null, l.length ? ul : null, l.length ? h('div', { class: 'row' }, mas) : null);
      }
      /* La serigrafía casi nunca es el número completo: primero lo que puede ser esa marca */
      const K = Reconocer.clave(text); if (K) out.append(h('div', { class: 'cmp-clave' }, h('b', { translate: 'no' }, K.dice), h('span', null, 'En un capacitor de tantalio o polímero es ', h('b', { translate: 'no' }, K.name), '. La franja marca el positivo.')));
      const B = mar && mar.items.length ? mar : null; if (B) { const l = B.items, ul = h('ul', { class: 'pzas' }, l.slice(0, 4).map(filaBusca)), mas = l.length > 4 ? UI.btn('Ver otras ' + (l.length - 4), { on: () => { ul.append(...l.slice(4).map(filaBusca)); mas.remove(); } }) : null; out.append(h('h2', { class: 'sec' }, l[0].seguro ? 'Es esta pieza' : l.length === 1 ? 'Puede ser esta pieza' : 'Puede ser una de estas'), ul, mas ? h('div', { class: 'row' }, mas) : null, !l[0].seguro && l.length > 1 && !(forma && patas) ? h('p', { class: 'hint' }, 'Elige su encapsulado y cuántas patas tiene para descartar.') : ''); }
      else if (forma || patas) return out.append(empty('search', mar && mar.fuera ? 'Ninguna cabe en ese encapsulado' : 'No la encontramos', mar && mar.fuera ? 'Hay coincidencias con otra forma u otro número de patas.' : 'Revisa la marca. Pon ? en la letra que no se alcanza a leer.'), mar && mar.fuera ? UI.btn('Quitar el encapsulado', { on: () => { forma = patas = ''; pintaForma(); run(); } }) : agrega());
      if (B) { const hay = new Set(B.items.map(x => Ficha.key(x.name))); r.items = r.items.filter(x => !hay.has(Ficha.key(x.name))); com = com.filter(x => !hay.has(Ficha.key(x.name))); if (forma || patas || !r.items.length || /\d/.test(text)) return out.append(...[...std.map(UI.filaEstandar), ...com.map(UI.filaPropio)].map(x => h('ul', { class: 'cmp-list' }, x)), agrega(), photos(r.seen, 'Visto en') || ''); }
      if (std.length || com.length) out.append(h('ul', { class: 'cmp-list' }, std.map(UI.filaEstandar), com.map(UI.filaPropio))); if (!r.items.length && (std.length || com.length)) return out.append(agrega());
      if (!r.items.length && r.seen.length) return out.append(h('p', { class: 'hint' }, 'Todavía no tenemos sus terminales, pero sí aparece en estas placas.'), agrega(), photos(r.seen, 'Visto en'));
      if (!r.items.length) return out.append(empty('search', 'No está en el catálogo', 'Revisa la marca o escribe solo la primera parte. En chips muy pequeños, la marca impresa puede ser un código distinto del nombre.'), agrega());
      if (r.items[0].how === 'parecido') out.append(h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, 'No hay coincidencia exacta. Estos nombres empiezan igual, pero pueden tener otra función.')));
      out.append(h('ul', { class: 'cmp-list' }, r.items.map(c => h('li', null, h('a', { href: '#/componentes/' + c.id }, h('span', { class: 'cmp-name' }, h('b', null, c.name), h('small', null, [c.maker, cat(c.lib)].filter(Boolean).join(' · ')), c.marca ? h('small', null, 'Trae impreso ', h('b', { translate: 'no' }, c.marca)) : null), h('span', { class: 'cmp-meta' }, c.terminales + ' terminales', h('small', null, pack(c.form))))))), agrega(), photos(r.seen, 'Visto en'));
    };
    /* El encapsulado ayuda a descartar: las marcas cortas se repiten entre piezas */
    const caja = h('div', { class: 'pq' }); const pintaForma = () => { const n = h('input', { class: 'in', type: 'number', min: 2, max: 400, inputmode: 'numeric', value: patas, placeholder: 'Patas', 'aria-label': 'Cuántas patas tiene', oninput: e => { patas = e.target.value; clearTimeout(timer); timer = setTimeout(run, 200); } });
      const el = Paquete.lista.find(f => f.k === forma), chico = matchMedia('(max-width: 620px)').matches; clear(caja).append(h('details', { class: 'pq-d', open: !chico }, h('summary', null, el ? h('b', null, dibujo(el.k), h('span', null, el.n)) : h('b', null, h('span', null, '¿Qué encapsulado tiene?'))), h('div', { class: 'pq-l', role: 'group', 'aria-label': 'Encapsulado' }, Paquete.lista.map(f => h('button', { type: 'button', 'aria-pressed': String(forma === f.k), title: f.ej, onclick: () => { forma = forma === f.k ? '' : f.k; if (forma === 'dos') patas = ''; pintaForma(); run(); } }, dibujo(f.k), h('span', null, f.n), h('small', { translate: 'no' }, f.ej))))), forma === 'dos' ? '' : h('label', { class: 'pq-n' }, h('span', null, '¿Cuántas patas?'), n)); };
    pintaForma();
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 140); });
    /* Buscar con una foto: se lee lo impreso y se cruza con la base. La foto se guarda solo si se deja marcado. */
    const guarda = h('input', { type: 'checkbox', checked: true }), fo = h('div', { 'aria-live': 'polite' }); let nf = 0;
    const conFoto = async f => {
      if (UI.pideCuenta('foto')) return; const yo = ++nf; clear(fo).append(h('p', { class: 'hint', role: 'status' }, h('span', { class: 'spin' }), ' Leyendo la pieza…'));
      try {
        const d = (await UI.files.readBoardFile(f)).dataUrl; if (!d) throw new Error('Esa no es una foto JPG, PNG o WebP.'); const im = new Image(); im.src = d; await im.decode(); let z = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), j = ''; for (let k = 0; k < 4; k++) { c.width = Math.max(16, im.naturalWidth * z); c.height = Math.max(16, im.naturalHeight * z); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); j = c.toDataURL('image/jpeg', .88); if (j.length < 850000) break; z *= .75; }
        const r = await Api.post('/api/piezas/foto', { foto: j, guarda: guarda.checked }); if (yo !== nf) return; const dijo = x => { if (r.guardada && x.name) Api.post('/api/piezas/foto/' + encodeURIComponent(r.id), { pieza: x.name }).catch(() => {}); }, pic = h('img', { src: j, alt: 'Tu pieza' });
        if (!r.activo) { clear(fo).append(h('div', { class: 'cmp-foto' }, pic, h('div', null, h('b', null, 'Ahora no podemos leer la foto'), h('p', { class: 'hint' }, 'Escribe arriba lo que dice la pieza y la buscamos igual.')))); return; }
        const L = (r.lineas || []).filter(x => !x.lote), V = r.valor; clear(fo).append(h('div', { class: 'cmp-foto' }, pic, h('div', null, h('b', null, V ? 'Es un valor, no un número de parte' : r.items.length ? r.items[0].seguro ? 'Parece esta pieza' : 'Puede ser una de estas' : L.length || r.dice ? 'Todavía no la conocemos' : 'No se alcanza a leer'), V ? h('p', { translate: 'no' }, V.dice + ' → ' + V.l.map(x => x.name).join(', ')) : null,
          r.items.length ? h('ul', { class: 'cmp-list' }, r.items.map(x => filaPieza(x, dijo))) : null, !V && L.length ? h('p', { class: 'hint' }, 'Se lee esto. Toca un renglón para buscarlo:') : null, !V && L.length ? h('div', { class: 'enc-op' }, L.map(x => h('button', { type: 'button', translate: 'no', onclick: () => { q.value = x.t; run(); } }, x.t))) : null, !L.length && !r.items.length && !V && !r.dice ? h('p', { class: 'hint' }, 'Acércate más, con luz de lado y sin reflejo. También puedes escribir lo que dice.') : null, r.guardada ? h('small', null, 'Foto guardada para mejorar el reconocimiento. Gracias.') : null)));
      } catch (e) { if (yo === nf) clear(fo).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); }
    };
    const pide = () => { if (UI.pideCuenta('foto')) return; const i = h('input', { type: 'file', accept: 'image/*', hidden: true }); i.addEventListener('change', () => { const f = i.files[0]; i.remove(); if (f) conFoto(f); }); i.addEventListener('cancel', () => i.remove()); document.body.append(i); i.click(); }, pega = e => { const f = [...((e.clipboardData || {}).files || [])].find(x => /^image\//.test(x.type)); if (f && !document.querySelector('dialog[open]')) { e.preventDefault(); conFoto(f); } }; document.addEventListener('paste', pega);
    root.append(h('h1', null, '¿Qué componente es?'), h('p', { class: 'lead' }, 'Escribe lo que trae impreso, completo o una parte. Pon ? donde no se lea.'), h('div', { class: 'cmp-busca' }, h('form', { class: 'search search-big', role: 'search', onsubmit: e => { e.preventDefault(); run(); } }, icon('search'), q), UI.btn('Buscar con foto', { icon: 'camara', kind: 'primary', on: pide })), Api.me ? h('label', { class: 'check cmp-guarda' }, guarda, h('span', null, 'Guardar la foto para mejorar el reconocimiento')) : null, caja, fo, out);
    run(); return { title: 'Componentes', nav: 'componentes', cleanup: () => { clearTimeout(timer); document.removeEventListener('paste', pega); } };
  };

  /* Dibujo del encapsulado visto desde arriba */
  function chip(c, byNum) {
    /* Se dibuja en una cuadrícula de 1000: Chrome no pinta bien letras menores de una unidad */
    const all = c.shape.pads.flatMap(p => [p[1] - Math.max(p[3], p[4]) / 2, p[1] + Math.max(p[3], p[4]) / 2]), tall = c.shape.pads.flatMap(p => [p[2] - Math.max(p[3], p[4]) / 2, p[2] + Math.max(p[3], p[4]) / 2]), K = 1000 / Math.max(Math.max(...all) - Math.min(...all), Math.max(...tall) - Math.min(...tall));
    const P = c.shape.pads.map(p => [p[0], p[1] * K, p[2] * K, p[3] * K, p[4] * K, p[5], p[6]]), L = c.shape.lines.map(l => l.map(v => v * K)), xs = [], ys = []; L.forEach(l => { xs.push(l[0], l[2]); ys.push(l[1], l[3]); });
    if (!L.length) P.forEach(p => { xs.push(p[1]); ys.push(p[2]); });
    const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
    const box = P.map(p => { const t = Math.abs(p[5] % 180) === 90; return { p, x: p[1], y: p[2], w: t ? p[4] : p[3], hh: t ? p[3] : p[4] }; });
    const x0 = Math.min(bx, ...box.map(b => b.x - b.w / 2)), x1 = Math.max(bx + bw, ...box.map(b => b.x + b.w / 2)), y0 = Math.min(by, ...box.map(b => b.y - b.hh / 2)), y1 = Math.max(by + bh, ...box.map(b => b.y + b.hh / 2));
    const side = b => { const d = [b.x - b.w / 2 - x0, x1 - b.x - b.w / 2, b.y - b.hh / 2 - y0, y1 - b.y - b.hh / 2], m = Math.min(...d), near = Math.max(x1 - x0, y1 - y0) * 0.07; if (m > near) return ''; const c = 'lrtb'[d.indexOf(m)]; return (c === 'l' || c === 'r') === (b.w >= b.hh) || Math.abs(b.w - b.hh) < 1e-6 ? c : b.w >= b.hh ? (b.x < (x0 + x1) / 2 ? 'l' : 'r') : (b.y < (y0 + y1) / 2 ? 't' : 'b'); };
    const sides = box.map(side), edge = box.filter((b, i) => sides[i]); let gap = Infinity;
    for (let i = 0; i < edge.length; i++) for (let j = i + 1; j < edge.length; j++) { const d = Math.hypot(edge[i].x - edge[j].x, edge[i].y - edge[j].y); if (d > 0.05 && d < gap) gap = d; }
    const size = Math.max(x1 - x0, y1 - y0), fs = Math.min(gap * 0.72, size * 0.075), show = edge.length > 1 && fs > size * 0.012, long = Math.max(2, ...box.map((b, i) => sides[i] ? Math.min(16, plain((byNum.get(b.p[0]) || {}).name).length) : 0)), m = show ? fs * (long * 0.62 + 1.2) : size * 0.06;
    const has = k => show && sides.includes(k), ml = has('l') ? m : size * 0.05, mr = has('r') ? m : size * 0.05, mt = has('t') ? m : size * 0.05, mb = has('b') ? m : size * 0.05;
    const s = svg('svg', { viewBox: [x0 - ml, y0 - mt, x1 - x0 + ml + mr, y1 - y0 + mt + mb].join(' '), class: 'cx', role: 'group', 'aria-label': 'Encapsulado visto desde arriba' });
    s.append(svg('rect', { x: bx, y: by, width: bw, height: bh, rx: Math.min(bw, bh) * 0.04, class: 'cx-body' }), svg('g', { class: 'cx-lines', 'stroke-width': size * 0.005 }, L.map(l => svg('line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3] }))));
    box.forEach((b, i) => {
      const [num, x, y, w, hh, rot, round] = b.p, pin = byNum.get(num), g = svg('g', { class: 'cx-pin g-' + (pin ? GROUP[pin.type] : 'nc'), 'data-n': num }), r = round ? Math.min(w, hh) / 2 : Math.min(w, hh) * 0.18, k = sides[i], n = Math.min(b.w, b.hh);
      g.append(svg('rect', { x: x - w / 2, y: y - hh / 2, width: w, height: hh, rx: r, transform: rot ? `rotate(${-rot} ${x} ${y})` : null, class: 'cx-pad', 'stroke-width': size * 0.006 }));
      const ns = Math.min(n * 0.72, Math.max(b.w, b.hh) / (num.length * 0.68)); if (ns > size * 0.011) g.append(svg('text', { x, y, 'font-size': ns, class: 'cx-num', transform: b.hh > b.w * 1.3 && num.length > 1 ? `rotate(-90 ${x} ${y})` : null }, num));
      if (show && k && pin && pin.name) { const o = fs * 0.5, t = plain(pin.name), cut = t.length > 16, at = k === 'l' ? [b.x - b.w / 2 - o, y, 'end', 0] : k === 'r' ? [b.x + b.w / 2 + o, y, 'start', 0] : k === 't' ? [x, b.y - b.hh / 2 - o, 'start', -90] : [x, b.y + b.hh / 2 + o, 'end', -90]; g.append(svg('text', { x: at[0], y: at[1], 'font-size': fs, class: 'cx-tag', 'text-anchor': at[2], transform: at[3] ? `rotate(${at[3]} ${at[0]} ${at[1]})` : null }, cut ? t.slice(0, 15) + '…' : slabel(pin.name))); }
      s.append(g);
    });
    const one = box.find(b => b.p[0] === '1' || b.p[0] === 'A1'); if (one && bw > 0) { const cx = Math.max(bx + size * 0.05, Math.min(bx + bw - size * 0.05, one.x)), cy = Math.max(by + size * 0.05, Math.min(by + bh - size * 0.05, one.y)); const r = size * 0.018; if (!box.some(b => Math.abs(cx - b.x) < b.w / 2 + r && Math.abs(cy - b.y) < b.hh / 2 + r)) s.append(svg('circle', { cx, cy, r: size * 0.018, class: 'cx-dot' })); }
    return s;
  }
  /* Símbolo de esquemático: una caja por cada sección del componente */
  function symbol(c) {
    const units = [...new Set(c.pins.map(p => p.unit))].sort((a, b) => a - b), blocks = []; let ox = 0, top = Infinity, low = -Infinity; const s = svg('svg', { class: 'cx', role: 'group', 'aria-label': 'Símbolo de esquemático' });
    units.forEach(u => {
      const pins = c.pins.filter(p => p.unit === u).map(p => ({ p, x: p.x * 20, y: -p.y * 20, a: ((p.angle % 360) + 360) % 360 })), D = 50.8, inner = pins.map(q => [q.x + (q.a === 0 ? D : q.a === 180 ? -D : 0), q.y + (q.a === 90 ? -D : q.a === 270 ? D : 0)]);
      let x0 = Math.min(...inner.map(i => i[0])), x1 = Math.max(...inner.map(i => i[0])), y0 = Math.min(...inner.map(i => i[1])) - 32, y1 = Math.max(...inner.map(i => i[1])) + 32; if (x1 - x0 < 100) { const m = (x0 + x1) / 2; x0 = Math.min(x0, m - 50); x1 = Math.max(x1, m + 50); }
      const w0 = Math.min(x0, ...pins.map(q => q.x)) - 20, w1 = Math.max(x1, ...pins.map(q => q.x)) + 20, g = svg('g', { transform: `translate(${ox - w0} 0)` }); g.append(svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 8, class: 'cx-body' }));
      pins.forEach(({ p, x, y, a }) => {
        const ix = a === 0 ? x0 : a === 180 ? x1 : x, iy = a === 90 ? y1 : a === 270 ? y0 : y, v = a === 90 || a === 270, e = svg('g', { class: 'cx-pin g-' + GROUP[p.type], 'data-n': p.num });
        e.append(svg('line', { x1: x, y1: y, x2: ix, y2: iy, class: 'cx-lead-line', 'stroke-width': 6 }), svg('circle', { cx: x, cy: y, r: 11, class: 'cx-pad', 'stroke-width': 3 }), svg('rect', { x: Math.min(x, ix) - (v ? 24 : 8), y: Math.min(y, iy) - (v ? 8 : 24), width: Math.abs(ix - x) + (v ? 48 : 16), height: Math.abs(iy - y) + (v ? 16 : 48), class: 'cx-hit' }));
        const tx = a === 0 ? ix + 12 : a === 180 ? ix - 12 : ix, ty = a === 90 ? iy - 12 : a === 270 ? iy + 12 : iy; if (p.name) e.append(svg('text', { x: tx, y: ty, 'font-size': 27, class: 'cx-tag', 'text-anchor': a === 0 || a === 90 ? 'start' : 'end', transform: v ? `rotate(-90 ${tx} ${ty})` : null }, slabel(p.name)));
        const nx = (x + ix) / 2, ny = (y + iy) / 2; e.append(svg('text', { x: v ? nx - 15 : nx, y: v ? ny : ny - 15, 'font-size': 20, class: 'cx-small', 'text-anchor': 'middle', transform: v ? `rotate(-90 ${nx - 15} ${ny})` : null }, p.num)); g.append(e);
      });
      s.append(g); ox += w1 - w0 + 60; top = Math.min(top, y0 - 20, ...pins.map(q => q.y - 20)); low = Math.max(low, y1 + 20, ...pins.map(q => q.y + 20));
    });
    s.setAttribute('viewBox', [0, top, ox - 60, low - top].join(' ')); return s;
  }

  UI.views.componente = function (root, { id }) {
    root.className = 'page cmp'; let alive = true;
    root.append(h('div', { class: 'boot', role: 'status' }, h('span', { class: 'spin' }), ' Abriendo…'));
    Api.get('/api/components/' + encodeURIComponent(id)).then(c => { if (alive) draw(root, c); }).catch(e => { if (!alive) return; clear(root); root.append(empty('alert', 'No se pudo abrir', e.message, h('a', { class: 'btn btn-primary', href: '#/componentes' }, 'Buscar otro'))); });
    return { title: 'Componente', nav: 'componentes', cleanup: () => { alive = false; } };
  };
  const AVISO = { quitada: 'Su hoja de datos ya no está en la dirección que teníamos. Sus pines vienen del catálogo.', otra: 'El enlace del catálogo abría la hoja de otra pieza y lo quitamos. Sus pines no están comprobados.', orden: 'La hoja actual del fabricante muestra otro orden de pines. Compáralos antes de medir.' };
  /* El mismo esquema y visor de hoja que en las placas */
  function ficha(c) {
    const g = Encapsulado.deCatalogo(c), v = new Set(), info = new Map(c.pins.map(p => [String(p.num), { pin: String(p.num), name: plain(p.name) }]));
    UI.pieza({ t: c.name, what: [cat(c.lib), c.maker].filter(Boolean).join(' · '), pack: pack(c.form), geo: g ? { pins: g.pins.filter(p => !v.has(p[0]) && v.add(p[0])), rot: 0 } : null, info, canal: c.canal, datos: c.datos, sheet: /^https:/.test(c.sheet) ? { url: c.sheet, de: c.maker } : null });
  }
  function draw(root, c) {
    clear(root); document.title = c.name + ' · Plexo Electronics';
    const byNum = new Map(c.pins.map(p => [p.num, p])), host = h('div', { class: 'cmp-draw' }), info = h('div', { class: 'cmp-pin', 'aria-live': 'polite' }), list = h('ul', { class: 'cmp-pins' }); let on = null, group = '', mode = c.shape ? 'chip' : 'simbolo';
    const mark = () => root.querySelectorAll('[data-n]').forEach(e => { const p = byNum.get(e.dataset.n), g = p ? GROUP[p.type] : 'nc'; e.classList.toggle('on', e.dataset.n === on); e.classList.toggle('dim', !!group && g !== group); if (e.tagName === 'BUTTON') e.setAttribute('aria-pressed', e.dataset.n === on ? 'true' : 'false'); });
    const choose = (n, scroll) => {
      on = on === n ? null : n; const p = byNum.get(on); clear(info);
      if (p) info.append(h('span', { class: 'cmp-num g-' + GROUP[p.type] }, p.num), h('div', null, h('b', null, p.name ? label(p.name) : 'Sin nombre'), h('small', null, TYPE[p.type] + (/~\{/.test(p.name) ? ' · activa en nivel bajo' : '')))); else info.append(h('small', null, on ? 'La fuente no describe la terminal ' + on + '.' : 'Toca una terminal'));
      mark(); if (scroll && p) { const b = list.querySelector('[data-n="' + CSS.escape(on) + '"]'); if (b) list.scrollTop = b.offsetTop - list.clientHeight / 2; }
    };
    const paint = () => { clear(host); host.append(mode === 'chip' ? chip(c, byNum) : symbol(c)); tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode ? 'true' : 'false')); note.textContent = mode === 'chip' ? (c.guess ? 'Forma compatible, vista desde arriba' : 'Visto desde arriba') : 'Símbolo de esquemático'; mark(); };
    host.addEventListener('click', e => { const g = e.target.closest('[data-n]'); if (g) choose(g.dataset.n, true); });
    const tabs = h('div', { class: 'cmp-tabs', role: 'group', 'aria-label': 'Vista' }, c.shape ? [['chip', 'Chip'], ['simbolo', 'Símbolo']].map(([m, t]) => h('button', { type: 'button', 'data-m': m, onclick: () => { mode = m; paint(); } }, t)) : null), note = h('small', null);
    const counts = {}; c.pins.forEach(p => { const g = GROUP[p.type]; counts[g] = (counts[g] || 0) + 1; });
    const legend = h('div', { class: 'cmp-legend', role: 'group', 'aria-label': 'Resaltar por función' }, Object.keys(GROUPS).filter(g => counts[g]).map(g => h('button', { type: 'button', class: 'g-' + g, 'aria-pressed': 'false', onclick: e => { group = group === g ? '' : g; legend.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); if (group) e.currentTarget.setAttribute('aria-pressed', 'true'); mark(); } }, h('i'), GROUPS[g], h('span', null, counts[g]))));
    list.append(c.pins.map(p => h('li', null, h('button', { type: 'button', 'data-n': p.num, 'aria-pressed': 'false', class: 'g-' + GROUP[p.type], onclick: () => choose(p.num) }, h('span', { class: 'cmp-num' }, p.num), h('b', null, p.name ? label(p.name) : '—'), h('small', null, TYPE[p.type])))));
    root.append(h('a', { class: 'cmp-back', href: '#/componentes' }, icon('left', 18), 'Componentes'),
      h('header', { class: 'page-head' }, h('div', null, h('h1', null, c.name), h('p', { class: 'lead' }, [c.maker, cat(c.lib), c.terminales + ' terminales', pack(c.form)].filter(Boolean).join(' · '))), UI.btn(/^https:/.test(c.sheet) ? 'Esquema y hoja' : 'Ver su esquema', { kind: 'primary', icon: 'chip', on: () => ficha(c) })),
      h('p', { class: 'hint' }, c.pagHoja ? [icon('check', 16), ' Pines iguales a los de la hoja del fabricante, página ' + c.pagHoja + '.'] : [icon(AVISO[c.aviso] ? 'alert' : 'info', 16), ' ' + (AVISO[c.aviso] || 'Sus pines vienen del catálogo. Todavía no los comparamos con la hoja del fabricante.')]),
      h('div', { class: 'cmp-grid' }, h('section', { class: 'cmp-stage' }, h('div', { class: 'cmp-bar' }, tabs, note), host, info), h('section', { 'aria-label': 'Terminales' }, legend, list)),
      c.desc ? h('p', { class: 'cmp-desc', lang: 'en' }, c.desc) : null,
      c.valores && c.valores.items.length ? h('h2', { class: 'sec' }, 'Sus valores') : null, UI.valoresHoja(c.valores),
      h('div', { class: 'cmp-agrega' }, h('span', null, c.comunidad ? 'La comunidad ya trabaja en este componente.' : '¿Le falta algo o está mal?'), h('a', { class: 'btn', href: c.comunidad ? '#/componentes/c/' + encodeURIComponent(c.comunidad) : '#/componentes/nuevo/de/' + c.id }, icon(c.comunidad ? 'right' : 'pencil', 18), c.comunidad ? 'Ver y validar' : 'Corregir o completar')),
      photos(c.seen, 'Visto en placas reales'),
      c.same.length ? h('p', { class: 'cmp-same' }, 'Mismas terminales: ', c.same.map((s, i) => [i ? ', ' : '', h('a', { href: '#/componentes/' + s.id }, s.name)])) : null,
      h('p', { class: 'hint' }, 'Terminales y forma: ' + c.credit + ', ', h('a', { href: c.source, target: '_blank', rel: 'noopener noreferrer' }, c.license), '. Confirma en la hoja de datos antes de alimentar o reemplazar.'));
    choose(null); paint();
  }
})();
