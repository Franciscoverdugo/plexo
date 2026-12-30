/* Arranque: sesión, barra de navegación, rutas por hash y pantalla de inicio. */
(function () {
  'use strict';
  const { h, clear, icon, fmt, empty, badge } = UI;
  const main = document.getElementById('main'), top = document.getElementById('top'), tabbar = document.getElementById('tabbar');
  const NAV = [['inicio', 'Buscar', 'search'], ['diario', 'Proyectos', 'carpeta'], ['componentes', 'Componentes', 'board'], ['comunidad', 'Comunidad', 'chat']];
  /* La wiki está en prueba: solo administración la tiene en la barra */
  const nav = () => UI.role === 'admin' ? NAV.concat([['wiki', 'Wiki', 'file']]) : NAV;
  const GROUP = { wiki: 'wiki', inicio: 'inicio', biblioteca: 'inicio', diario: 'diario', componentes: 'componentes', comunidad: 'comunidad', casos: 'comunidad', crear: 'comunidad', aportes: 'comunidad', taller: 'taller', ganancias: 'taller', negocio: 'taller' };
  const CON_CUENTA = ['diario', 'comparar', 'taller', 'admin', 'wiki', 'uso', 'trafico', 'moderacion', 'calidad', 'masiva', 'crear', 'editor', 'aportes', 'ganancias', 'negocio', 'componenteNuevo'];
  let current = null, navOn = '', shown = false, enAuth = false;
  [main, top, tabbar].forEach(el => { el.append = UI.safeAppend; });

  /* Tema claro u oscuro: sigue al sistema hasta que la persona elige */
  const theme = {
    get: () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
    toggle() { const t = this.get() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('placalab-tema', t); } catch (e) { /* sin almacenamiento */ } UI.refreshChrome(); }
  };

  /* En Android el navegador encoge la página al abrir el teclado. Mientras se escribe se quitan la barra de abajo y su margen. */
  const altos = {}, escribe = e => !!e && e.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"])');
  /* Tablet en vertical: la foto va arriba y los datos abajo. Se mira también cómo está girado el aparato, porque el teclado encoge el alto y no debe cambiar el acomodo */
  const vertical = () => { const w = innerWidth, giro = (window.screen && screen.orientation && screen.orientation.type) || ''; document.documentElement.classList.toggle('tab-v', w > 820 && w <= 1100 && (innerHeight > w || (UI.dedo() && /^portrait/.test(giro)))); };
  vertical(); addEventListener('resize', vertical);
  const teclado = () => { const w = innerWidth; altos[w] = Math.max(altos[w] || 0, innerHeight); document.documentElement.classList.toggle('teclado', w < 821 && altos[w] - innerHeight > 120 && escribe(document.activeElement)); };
  addEventListener('resize', teclado); document.addEventListener('focusin', teclado); document.addEventListener('focusout', () => setTimeout(teclado, 60)); teclado();
  UI.toggleTheme = () => theme.toggle();
  UI.refreshChrome = function () {
    const me = Api.me;
    document.body.classList.toggle('anon', enAuth);
    clear(top); clear(tabbar);
    const brand = h('a', { class: 'brand', href: '#/inicio', 'aria-label': 'Plexo Electronics, inicio' }, h('span', { class: 'mark' }), 'Plexo Electronics');
    const tbtn = UI.iconBtn(theme.get() === 'dark' ? 'sun' : 'moon', theme.get() === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro', () => theme.toggle()); tbtn.classList.add('tema');
    const idi = h('button', { type: 'button', class: 'ibtn idi', translate: 'no', lang: Idioma.en ? 'es' : 'en', title: Idioma.en ? 'Ver en español' : 'View in English', 'aria-label': Idioma.en ? 'Ver en español' : 'View in English', onclick: () => Idioma.cambia() }, Idioma.en ? 'ES' : 'EN');
    if (enAuth) { top.append(brand, h('span', { class: 'grow' }), idi, tbtn); return; }
    const unread = Api.all('boards').reduce((a, b) => a + (b.unread || 0), 0), pend = UI.pendingCount(), hilosN = (Api.state && Api.state.hilosNuevos) || 0;
    const count = k => k === 'comunidad' && unread + hilosN ? h('span', { class: 'count count-warn', title: 'Mensajes nuevos en tus hilos y en las placas que sigues' }, unread + hilosN) : null;
    const link = ([k, label, ic], withIcon) => h('a', { href: '#/' + k, 'aria-current': navOn === k ? 'page' : null }, withIcon && icon(ic, 22), h('span', null, label), count(k));
    top.append(brand, h('nav', { class: 'nav', 'aria-label': 'Secciones' }, nav().map(n => link(n, false))), h('span', { class: 'grow' }),
      !me ? h('a', { class: 'me entra', href: '#/entrar' }, 'Entrar') : h('a', { class: 'me', href: '#/taller', 'aria-label': 'Mi cuenta, ' + me.name, 'aria-current': navOn === 'taller' ? 'page' : null, title: 'Mi taller: ' + me.orgName }, h('span', { class: 'avatar' }, String(me.name || '?').trim().charAt(0).toUpperCase()), h('span', { class: 'me-name' }, h('b', { class: 'me-todo' }, me.name), h('b', { class: 'me-corto', 'aria-hidden': 'true' }, String(me.name || '').trim().split(/\s+/)[0]), h('small', null, me.orgName)), pend ? h('span', { class: 'count count-warn', title: pend + ' por revisar' }, pend) : null), idi, tbtn);
    tabbar.append(nav().map(n => link(n, true)));
  };

  function parse() {
    const p = (location.hash || '').replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    switch (p[0]) {
      case 'biblioteca': return ['biblioteca', { marca: p[1] || '' }];
      case '': case 'inicio': case 'entrar': case 'registro': return ['inicio', {}];
      case 'diario': return ['diario', { id: p[1] || null, tab: p[2] || null }];
      case 'comparar': return ['comparar', {}];
      case 'wiki': return ['wiki', { que: p[1] || '', a: p[2] || '', b: p[3] || '' }];
      case 'calidad': return ['calidad', { id: p[1] || null }];
      case 'masiva': case 'crear': case 'aportes': case 'ganancias': case 'negocio': case 'taller': case 'admin': case 'uso': case 'aprende': case 'trafico': case 'moderacion': case 'comentarios':
        if (p[0] === 'crear' && p[1]) return ['editor', { id: p[1] }];
        return [p[0], {}];
      case 'ficha': case 'placa': return p[1] ? ['placa', { id: p[1], point: p[2] === 'punto' ? p[3] : null, vista: ['foto', 'cad', 'esquema'].includes(p[2]) ? p[2] : null, ver: ['cad', 'esquema'].includes(p[2]) ? p[3] || null : null, foco: p[2] === 'pieza' ? p[3] || null : null, tab: ['validar', 'conversacion', 'datos'].includes(p[2]) ? p[2] : null, msg: p[2] === 'conversacion' ? p[3] || null : null, net: p[2] === 'red' ? p[3] : null, tema: p[2] === 'medir-hilo' ? p[3] : null, pieza: p[2] === 'medir-hilo' ? p[4] : null, marcar: p[2] === 'marcar', fallas: p[2] === 'fallas', cerca: p[2] === 'cerca', ubicar: p[2] === 'ubicar' ? p[3] : null, medir: p[2] === 'medir' || p[2] === 'medir-hilo', revisar: p[2] === 'revisar' && !!p[3], unit: p[2] === 'medir' || p[2] === 'revisar' ? p[3] : null }] : ['biblioteca', {}];
      case 'comunidad': return ['comunidad', { m: p[1] === 'm' ? p[2] : null, p: p[1] === 'p' ? p[2] : null, tab: p[1] === 'p' && p[3] === 'chat' ? 'chat' : null, hilo: p[1] === 'hilo' ? p[2] : null, ver: (p[1] === 'hilo' ? p[3] : p[3] === 'chat' ? p[4] : null) || null, u: p[1] === 'u' ? p[2] : null, lista: p[1] === 'equipos' }];
      case 'casos': return ['casos', { tab: 'casos' }];
      case 'componentes': if (p[1] === 'buscar') return ['componentes', { q: p[2] || '' }]; if (p[1] === 'nuevo') return ['componenteNuevo', { de: p[2] === 'de' ? p[3] || '' : '', q: p[2] === 'pn' ? p[3] || '' : '' }]; if (p[1] === 'editar') return ['componenteNuevo', { key: p[2] || '', de: p[3] || '' }]; if (p[1] === 'c') return ['componentePropio', { key: p[2] || '' }]; if (p[1] === 'std') return ['componenteEstandar', { k: p[2] || '' }]; return p[1] ? ['componente', { id: p[1] }] : ['componentes', {}];
      case 'conocidas': return ['conocidas', { clase: p[1] || '' }];
      case 'conocida': return p[1] ? ['conocida', { id: p[1] }] : ['conocidas', {}];
      case 'buscados': return ['casos', { tab: 'buscados' }];
      case 'caso': return p[1] ? ['caso', { id: p[1] }] : ['casos', { tab: 'casos' }];
      default: return ['404', {}];
    }
  }
  const authRoute = () => { const k = /^#\/clave(?:\/([\w-]+))?/.exec(location.hash || ''); if (k) return ['clave', k[1] || '']; const m = /^#\/registro(?:\/([^/]+))?/.exec(location.hash || ''); return m ? ['registro', m[1] ? decodeURIComponent(m[1]) : ''] : ['entrar', '']; };

  const recuerda = () => { if (/^#\/(?!entrar|registro|clave)\S+/.test(location.hash || '')) { try { sessionStorage.setItem('placalab-ir', location.hash); } catch (e) { /* sin almacenamiento */ } } };
  function acceso() { navOn = ''; enAuth = true; UI.refreshChrome(); const [mode, code] = authRoute(); document.title = ({ registro: 'Crear cuenta', clave: 'Cambiar contraseña' }[mode] || 'Entrar') + ' · Plexo Electronics'; UI.authScreen(main, mode, code, signedIn); }
  UI.sinCuenta = async () => { try { sessionStorage.removeItem('placalab-ir'); } catch (e) { /* sin almacenamiento */ } if (!Api.state) { try { await Api.load(); } catch (e) { UI.toast(e.message, 'bad'); return; } } UI.go('#/inicio', true); };
  /* Sin cuenta: ofrece entrar y vuelve aquí después. Devuelve true si faltaba la cuenta. */
  let preguntando = false;
  /* Qué gana la persona según lo que quiso hacer */
  const MOTIVO = {
    medir: ['Guarda lo que mides', 'Tus mediciones quedan en esta placa y las comparas con las de otros técnicos.'],
    preguntar: ['Pregunta a otros técnicos', 'Tu pregunta queda en esta placa y te avisamos aquí cuando respondan.'],
    marcar: ['Ponle nombre a esa pieza', 'La señalas en la foto y le sirve a quien tenga la misma placa.'],
    proyecto: ['Guarda tu reparación', 'Fotos, notas y mediciones de tu equipo en un proyecto que solo tú ves.'],
    foto: ['Sube tu foto', 'Mide sobre tu propia placa. La foto se queda contigo si no la compartes.'],
    agregar: ['Agrega tu placa', 'Súbela con sus fotos. Tú decides si es privada o para todos.'],
    archivo: ['Sube el CAD o el esquemático', 'Lo ves junto a la foto y mides sobre él. Tú decides si es solo tuyo o para todos.'],
    pn: ['Agrega tu número de placa', 'Le sirve a quien tenga la misma versión.'],
    validar: ['Confirma esta medición', 'Si a ti te da igual, tu voto la vuelve confiable para todos.'],
    falla: ['Comparte dónde estaba la falla', 'Al siguiente técnico le ahorra horas.'],
    otro: ['Entra para participar', 'Guarda tus mediciones, pregunta y ayuda a otros técnicos.']
  };
  UI.pideCuenta = que => {
    if (Api.me) return false; if (preguntando) return true; preguntando = true; const [t, x] = MOTIVO[que] || MOTIVO.otro;
    UI.dialog({ title: t, body: x + ' La cuenta es gratis y al entrar vuelves aquí.', actions: [{ label: 'Seguir viendo' }, { label: 'Crear cuenta o entrar', kind: 'primary', value: true }] }).then(si => { preguntando = false; if (si) { UI.mide('invita', 'toco'); recuerda(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); UI.go('#/entrar'); } }); return true;
  };
  /* Invitación a quien ya vio contenido: una línea que se cierra y no vuelve en 14 días. Nunca tapa ni estorba. */
  let vistoInv = false;
  UI.invita = (t, x) => {
    if (Api.me) return null; try { if (Date.now() - Number(localStorage.getItem('placalab-invita') || 0) < 14 * 864e5) return null; } catch (e) { /* sin memoria */ }
    if (!vistoInv) { vistoInv = true; UI.mide('invita', 'vio'); }
    const el = h('aside', { class: 'invita', 'aria-label': 'Crear cuenta' }, h('p', null, h('b', null, t), ' ', x), UI.btn('Crear cuenta gratis', { kind: 'primary', on: () => { UI.mide('invita', 'toco'); recuerda(); UI.go('#/entrar'); } }),
      UI.iconBtn('x', 'No mostrar esta invitación', () => { try { localStorage.setItem('placalab-invita', String(Date.now())); } catch (e) { /* sin memoria */ } el.remove(); })); return el;
  };
  UI.placasVistas = () => { try { return JSON.parse(localStorage.getItem('placalab-recientes') || '[]').length; } catch (e) { return 0; } };
  Api.onCuenta = () => UI.pideCuenta();
  /* Los campos con data-cuenta no se llenan sin cuenta: lo escrito se perdería al entrar */
  ['pointerdown', 'click', 'beforeinput'].forEach(t => document.addEventListener(t, e => {
    const c = !Api.me && Api.state && e.target.closest && e.target.closest('[data-cuenta]'); if (!c) return; e.preventDefault(); e.stopPropagation(); if (t !== 'pointerdown') UI.pideCuenta(c.dataset.cuenta);
  }, true));
  UI.entraPara = t => h('div', { class: 'chat-sin' }, UI.btn(t, { kind: 'primary', on: () => { recuerda(); UI.go('#/entrar'); } }));
  Object.entries({ nuevoHilo: 'preguntar', addDialog: 'agregar', measure: 'proyecto', corregir: '', newCase: '', pickBoard: '', proyectoRapido: 'proyecto' }).forEach(([k, que]) => { const f = UI[k]; if (f) UI[k] = function () { return UI.pideCuenta(que) ? Promise.resolve(null) : f.apply(this, arguments); }; });

  function render(first) {
    if (current && current.cleanup) { try { current.cleanup(); } catch (e) { console.error(e); } }
    current = null; clear(main); main.className = '';
    if (!Api.state || /^#\/clave(\/|$)/.test(location.hash || '') || (!Api.me && /^#\/(entrar|registro)/.test(location.hash || ''))) { acceso(); return; }
    const [name, params] = parse(); if (!Api.me && CON_CUENTA.includes(name)) { recuerda(); acceso(); return; }
    { const inv = Api.me && /^#\/registro\/([\w-]{6,60})$/.exec(location.hash || ''); if (inv) { history.replaceState(null, '', '#/taller'); render(first); UI.unirse(inv[1]); return; } }
    enAuth = false; const view = UI.views[name];
    try {
      if (!view) { main.className = 'page'; main.append(empty('alert', 'Esta página no existe', 'Revisa el enlace o vuelve al inicio.', h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Ir al inicio'))); current = { title: 'No encontrada' }; }
      else current = view(main, params) || {};
    } catch (e) {
      console.error(e); UI.falla(e); clear(main); main.className = 'page';
      main.append(empty('alert', 'Algo falló al abrir esta pantalla', 'Vuelve a intentarlo. Si se repite, cuéntanos qué estabas haciendo.', h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Ir al inicio'), h('a', { class: 'btn', href: '#/comentarios' }, 'Contar qué pasó'))));
      current = { title: 'Error' };
    }
    const vacio = !main.querySelector('h1') && main.querySelector('.empty h2'); if (vacio) vacio.replaceWith(h('h1', null, vacio.textContent));
    UI.midePantalla(name); if (name === 'placa') UI.mide('ver', params.id);
    navOn = GROUP[current.nav] || ''; remember(name, params); document.title = (current.title ? current.title + ' · ' : '') + 'Plexo Electronics';
    UI.refreshChrome();
    if (Api.me && Api.me.temporary && name === 'inicio') main.append(h('p', { class: 'hint temp' }, h('span', null, 'Cuenta temporal. ', 'Cambia la contraseña antes de compartir el acceso. ', h('a', { href: '#/taller' }, 'Ir a Mi taller'))));
    if (name !== 'placa') UI.sancion(main);
    window.scrollTo(0, 0);
    if (!first) main.focus({ preventScroll: true });
  }
  /* Lo último que abriste, para «Seguir donde te quedaste» */
  function remember(name, p) { if (name !== 'placa' || !p.id) return; try { const k = 'f:' + p.id, l = JSON.parse(localStorage.getItem('placalab-recientes') || '[]').filter(x => x !== k); l.unshift(k); localStorage.setItem('placalab-recientes', JSON.stringify(l.slice(0, 8))); } catch (e) { /* sin almacenamiento */ } }
  UI.rerender = () => render();
  UI.go = function (hash, force) { if (location.hash === hash || force) { if (location.hash !== hash) history.replaceState(null, '', hash); render(); } else location.hash = hash; };

  async function signedIn() {
    await Api.load();
    let next = ''; try { next = sessionStorage.getItem('placalab-ir') || ''; sessionStorage.removeItem('placalab-ir'); } catch (e) { next = ''; }
    if (/^#\/(entrar|registro|clave)/.test(location.hash || '') || !location.hash) history.replaceState(null, '', /^#\/[\w/%.-]*$/.test(next) ? next : '#/inicio');
    render();
  }
  Api.onAuth = () => {
    recuerda();
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    if (shown) render();
  };

  /* ---------- Inicio: buscar por número de parte, la placa al frente, biblioteca y casos a la par ---------- */
  UI.views.inicio = function (root) {
    root.className = 'page home';
    const boards = Api.all('boards'), units = (Api.state && Api.state.units) || [];
    const hay = b => UI.norm([b.name, b.part, b.alias, b.maker, b.vehicle, (b.tags || []).join(' '), Idioma.en ? [b.name, b.vehicle, b.area].map(x => Idioma.t(x || '')).join(' ') : ''].join(' '));
    const find = text => { const k = Ficha.key(text), words = UI.norm(text).split(/\s+/).filter(Boolean); if (!words.length) return []; return boards.filter(b => (k.length >= 3 && Ficha.key(b.part + ' ' + (b.alias || '')).includes(k)) || words.every(w => hay(b).includes(w))).sort((a, b) => (Ficha.key(b.part) === k ? 1 : 0) - (Ficha.key(a.part) === k ? 1 : 0) || (b.score || 0) - (a.score || 0)); };
    const q = h('input', { class: 'search-in', type: 'search', placeholder: 'Modelo o número de placa', 'aria-label': 'Buscar una ficha por modelo o número de placa', autocomplete: 'off', spellcheck: 'false' });
    const toLib = () => { UI.libFilter.q = q.value.trim(); UI.libFilter.scope = ''; UI.libFilter.area = ''; UI.go('#/biblioteca'); };
    const form = h('form', { class: 'search search-big', role: 'search', onsubmit: e => { e.preventDefault(); const r = find(q.value); if (!q.value.trim()) { q.focus(); return; } const c = mas.querySelector('a'); UI.mide('buscar', r.length ? 'con' : c ? 'conocida' : 'sin'); if (r[0]) UI.go('#/ficha/' + encodeURIComponent(r[0].id)); else if (c) { if (mas.querySelectorAll('a').length === 1) c.click(); else c.focus(); } else toLib(); } }, icon('search'), q, UI.btn('Buscar', { kind: 'primary', type: 'submit' }));
    let recent = []; try { recent = JSON.parse(localStorage.getItem('placalab-recientes') || '[]'); } catch (e) { recent = []; }
    const seen = (Array.isArray(recent) ? recent : []).map(String).map(k => k[0] === 'f' ? Api.one('boards', k.slice(2)) : null).filter(b => b && !b.unit);
    const row = (href, name, right, sub, pic) => h('a', { href, class: pic ? 'con-foto' : null }, pic || null, h('b', null, name), h('span', null, right || ''), sub ? h('small', null, sub) : null);
    const boardRow = b => row('#/ficha/' + encodeURIComponent(b.id), b.name || b.part, b.kind === 'datos' ? UI.fmt.num(b.score || 0) + ' valores' : b.kind === 'kicad' ? 'interactiva' : 'fotos', b.part !== b.name && !String(b.name || '').includes(b.part) ? b.part : null, UI.boardPic(b));
    const vis = b => (b.map ? 2 : 0) + (b.kind === 'kicad' || UI.cover(b) ? 1 : 0);
    const list = h('div', { class: 'idx-list', 'aria-live': 'polite' }), mas = h('div', { class: 'idx-mas' }), masDe = UI.conocidas(mas, () => find(q.value).map(b => b.id));
    let abiertas = new Set(); try { abiertas = new Set(JSON.parse(sessionStorage.getItem('placalab-indice') || '[]')); } catch (e) { /* sin memoria */ }
    const drawList = () => {
      clear(list); const text = q.value.trim(); masDe(text); root.classList.toggle('buscando', !!text);
      if (text) { const r = find(text); if (!r.length) list.append(h('p', null, 'No hay ficha para «' + text + '». Puedes ', h('button', { type: 'button', class: 'linkb', onclick: () => UI.addDialog() }, 'agregarla'), ' o ', h('a', { class: 'linkb', style: 'display:inline;padding:0;border:0', href: '#/buscados' }, 'pedirla'), '.')); else list.append(h('h2', null, 'Con ficha', h('span', null, r.length)), r.slice(0, 60).map(boardRow)); list.append(mas); return; }
      const mios = units.filter(u => u.mine), val = UI.toValidate().length, hace = (t, s, fn) => { const a = row('#/inicio', t, UI.icon('right', 18), s); a.addEventListener('click', e => { e.preventDefault(); fn(); }); return a; };
      if (!mios.length) list.append(h('h2', null, 'Qué puedes hacer aquí'), hace('Reparar una placa', 'Busca la tuya arriba, o abre un proyecto privado para tus notas y mediciones', () => UI.measure()), hace('Pedir ayuda', 'Cuenta la falla y quien tenga la misma placa mide y te responde', () => UI.nuevoHilo(null)), row(val ? '#/aportes' : '#/comunidad', 'Ayudar a otros', val ? h('em', null, val + ' por confirmar') : UI.icon('right', 18), 'Mide lo que piden o confirma lo que otros midieron'));
      if (seen.length) list.append(h('h2', null, 'Lo último que viste'), seen.slice(0, 3).map(boardRow));
      if (seen.length > 1) list.append(UI.invita('¿Vas a reparar alguna?', 'Guarda tus fotos y mediciones en un proyecto que solo tú ves.') || '');
      /* Todas las placas, sin salir de aquí: categoría, marca y modelo. Lo que se deja abierto sigue abierto al volver. */
      const orden = (x, y) => String(x.name || x.part).localeCompare(String(y.name || y.part), 'es', { numeric: true }), todas = boards.filter(b => !b.unit);
      const abre = (clave, cls, t, n, dentro, ya) => { const d = h('details', { class: cls }, h('summary', null, h('b', null, t), h('span', null, n), UI.icon('down', 20))), llena = () => { if (d.childNodes.length < 2) d.append(...dentro()); }; if (ya || abiertas.has(clave)) { d.open = true; llena(); } d.addEventListener('toggle', () => { if (d.open) { llena(); abiertas.add(clave); } else abiertas.delete(clave); try { sessionStorage.setItem('placalab-indice', JSON.stringify([...abiertas])); } catch (e) { /* sin memoria */ } }); return d; };
      list.append(h('h2', null, 'Todas las placas', h('span', null, todas.length)));
      UI.AREAS.forEach(a => { const g = todas.filter(b => UI.areaOf(b) === a); if (!g.length) return; const m = new Map(); g.forEach(b => { const k = b.maker || 'Otras marcas'; if (!m.has(k)) m.set(k, []); m.get(k).push(b); }); const l = [...m].sort((x, y) => x[0].localeCompare(y[0], 'es'));
        list.append(abre(a, 'idx-cat', a, g.length, () => l.map(([k, x]) => abre(a + '/' + k, 'idx-marca', k, x.length, () => x.sort(orden).map(boardRow), l.length === 1)))); });
      list.append(h('div', null, h('h2', null, '¿No está la tuya?'), row('#/conocidas', 'Placas conocidas', '', 'Miles de modelos por identificar, todavía sin ficha')));
    };
    q.addEventListener('input', drawList); drawList();
    root.append(h('section', { class: 'idx', 'aria-label': 'Índice de placas' }, h('div', { class: 'idx-top' }, h('h1', null, '¿Qué placa tienes enfrente?'), Api.me ? null : h('p', { class: 'lema' }, 'Fotos, componentes y mediciones de ' + boards.length + ' placas. Verlas es gratis y sin cuenta.'), form), list,
      h('div', { class: 'idx-foot' }, UI.btn('Agregar', { icon: 'plus', kind: 'primary', on: () => UI.addDialog() }), h('a', { class: 'btn', href: '#/biblioteca' }, 'Ver por marca')), UI.pieLegal()));
    const hero = seen.find(b => b.map || UI.cover(b) || (b.kind === 'kicad' && b.hasFile)) || boards.find(b => b.map && b.area === 'Computadoras') || boards.find(b => b.map) || boards.filter(b => b.hasFile && b.kind === 'kicad').sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (b.sample ? 1 : 0) - (a.sample ? 1 : 0) || (b.score || 0) - (a.score || 0))[0];
    /* Quien llega por primera vez ve para qué sirve, tocándolo */
    let stage = null; const demo = Api.me && seen.length ? null : UI.demo();
    if (demo) { root.classList.add('con-demo'); root.prepend(demo.el); } else if (hero) {
      const host = h('div', { class: 'hero-stage' });
      root.append(h('section', { class: 'hero', 'aria-label': 'Placa ' + (hero.name || hero.part) }, host, h('a', { class: 'btn btn-primary plano-link', href: '#/ficha/' + encodeURIComponent(hero.id) }, 'Abrir ficha')));
      const fotos = hero.kind === 'kicad' ? [] : UI.photosOf(hero); /* En la portada solo van las piezas ya identificadas: ni daños de un proyecto, ni las que siguen sin nombre */
      fotos.forEach(f => { f.marks = f.marks.filter(m => !m.red && !m.tierra && !m.toda && !m.solo && !/^(Capacitor|Resistencia|Bobina|Diodo|Transistor|Chip|Conector|Pieza|Punto|Otro) \d+$/.test(m.t || '')); f.marks.forEach(m => { m.mala = false; m.defecto = ''; }); }); stage = new UI.Stage(host); if (fotos.length) stage.loadPhotos(hero, fotos); else stage.load(hero);
    }
    return { title: 'Inicio', nav: 'inicio', cleanup: () => { if (demo) demo.cierra(); if (stage) stage.destroy(); } };
  };

  /* Evita que soltar un archivo fuera de una zona prevista lo abra en la pestaña */
  ['dragover', 'drop'].forEach(t => window.addEventListener(t, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); }));
  /* Al cambiar de pantalla se cierra lo que estaba abierto en la anterior */
  window.addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach(d => { if (d.de !== undefined && d.de !== location.hash) d.close(); }); render(); });
  let last = Date.now();
  window.addEventListener('focus', async () => { if (!Api.me || Date.now() - last < 60000 || document.querySelector('dialog[open]')) return; last = Date.now(); try { await Api.load(); UI.refreshChrome(); } catch (e) { /* se reintenta en la próxima acción */ } });

  (async function boot() {
    try { await Api.load(); }
    catch (e) {
      if (e.status !== 401) { clear(main); main.className = 'page'; main.append(empty('alert', 'No se pudo conectar', e.message, UI.btn('Reintentar', { kind: 'primary', on: () => location.reload() }))); UI.refreshChrome(); shown = true; return; }
    }
    shown = true; render(true); Cola.envia();
  })();
})();
