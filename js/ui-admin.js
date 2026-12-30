/* Administración: usuarios y tráfico. El servidor comprueba el permiso en cada acción. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, select, empty, toast, dialog, confirm } = UI, enc = encodeURIComponent, ROL = UI.rolNombre, un = (n, a, b) => fmt.num(n) + ' ' + (n === 1 ? a : b);
  const fecha = d => new Date(d + 'T12:00:00').toLocaleDateString(Idioma.loc, { day: 'numeric', month: 'short' });
  const TABS = [['admin', 'Usuarios'], ['moderacion', 'Moderación'], ['trafico', 'Tráfico'], ['uso', 'Uso y fallas'], ['calidad', 'Calidad'], ['aprende', 'Aprendizaje']];
  UI.adminTabs = on => h('nav', { class: 'tabs', 'aria-label': 'Administración' }, TABS.map(([k, t]) => h('a', { href: '#/' + k, 'aria-current': k === on ? 'page' : null }, t)));
  const cerrado = (root, title) => { if (UI.role === 'admin') return null; root.append(empty('lock', 'Solo para administradores', 'Tu cuenta no tiene permiso para ver esta sección.', h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Volver al inicio'))); return { title, nav: 'taller' }; };
  const espera = t => h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' ' + t);

  /* ---------- Usuarios ---------- */
  UI.views.admin = function (root) {
    root.className = 'page'; const no = cerrado(root, 'Usuarios'); if (no) return no;
    const out = h('div', { class: 'usuarios', 'aria-live': 'polite' }, espera('Cargando las cuentas…')), quien = h('div'), q = input({ type: 'search', placeholder: 'Nombre, correo o taller', 'aria-label': 'Buscar una cuenta', autocomplete: 'off' });
    const filtro = select([['', 'Todas'], ['admin', 'Administradores'], ['revisor', 'Revisores'], ['google', 'Entran con Google'], ['dormida', 'Sin entrar en 30 días'], ['off', 'Bloqueadas o en pausa']], '', { 'aria-label': 'Qué cuentas ver' }); let d = null, users = [];
    root.append(UI.adminTabs('admin'), h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Usuarios')), btn('Invitar', { icon: 'plus', kind: 'primary', on: invitar })), quien, h('div', { class: 'us-filtros' }, q, filtro), out);
    const viejo = () => { const t = new Date(Date.now() - 30 * 864e5); return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
    const pasa = u => ({ '': true, admin: u.role === 'admin', revisor: u.role === 'revisor', google: u.google, dormida: !u.disabled && (u.ultimo ? u.ultimo < viejo() : u.created < Date.now() - 30 * 864e5), off: u.disabled || !!u.sancion })[filtro.value];
    const ultimo = u => u.ultimo ? 'Última vez: ' + fecha(u.ultimo) : 'Todavía no entra';
    function draw() {
      const w = UI.norm(q.value).split(/\s+/).filter(Boolean), l = users.filter(u => pasa(u) && w.every(x => UI.norm([u.name, u.email, u.orgName].join(' ')).includes(x)));
      clear(out).append(h('p', { class: 'hint' }, l.length === users.length ? un(l.length, 'cuenta', 'cuentas') : fmt.num(l.length) + ' de ' + un(users.length, 'cuenta', 'cuentas')),
        h('ul', { class: 'minis' }, l.slice(0, 200).map(u => h('li', null, h('button', { type: 'button', class: 'mini us' + (u.disabled ? ' off' : ''), onclick: () => abre(u) }, h('span', { class: 'lib-name' }, h('b', null, u.name, u.id === Api.me.id ? ' (tú)' : ''), h('small', null, u.email), h('small', null, ultimo(u))), h('span', { class: 'us-e' }, u.role !== 'usuario' ? badge(ROL[u.role], 'ink') : null, u.temporary ? badge('Temporal', 'warn') : null, u.disabled ? badge('Bloqueada', 'bad') : u.sancion ? badge('En pausa', 'warn') : null), icon('right', 18))))),
        l.length > 200 ? h('p', { class: 'hint' }, 'Se muestran 200. Busca por nombre o correo para ver las demás.') : !l.length ? h('p', { class: 'none' }, 'Ninguna cuenta coincide.') : null);
    }
    function pintaQuien() {
      const pon = async modo => { try { d.registro = (await Api.put('/api/admin/registro', { modo })).registro; toast(modo === 'abierto' ? 'Cualquiera puede crear su cuenta con Google' : 'Ahora solo se entra con invitación'); } catch (e) { toast(e.message, 'bad'); } pintaQuien(); };
      clear(quien).append(d.pendientes ? h('a', { class: 'mod-aviso', href: '#/moderacion' }, icon('alert', 18), h('b', null, un(d.pendientes, 'cuenta por revisar', 'cuentas por revisar')), icon('right', 18)) : null, h('div', { class: 'us-reg' }, h('span', { class: 'lab' }, 'Quién puede crear una cuenta'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Quién puede crear una cuenta' }, [['abierto', 'Cualquiera con Google'], ['invitacion', 'Solo con invitación']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(d.registro === k), onclick: () => { if (d.registro !== k) pon(k); } }, t)))),
        contacto(), !d.google || !d.correo ? h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, [d.google ? '' : 'Entrar con Google todavía no está configurado en el servidor.', d.correo ? '' : 'El envío de correos tampoco: mientras tanto, genera aquí el enlace para quien olvidó su contraseña.'].filter(Boolean).join(' ').replace(/^El envío de correos tampoco/, 'El envío de correos todavía no está configurado'))) : null);
    }
    /* Lo que sale en el aviso de privacidad y los términos */
    function contacto() {
      const r = input({ value: d.contacto.responsable, maxlength: 160 }), c = input({ type: 'email', value: d.contacto.correo, maxlength: 120 }), falta = !d.contacto.correo;
      return h('details', { class: 'us-contacto' }, h('summary', null, falta ? 'Falta el contacto del aviso de privacidad' : 'Contacto del aviso de privacidad'), h('form', { class: 'form', onsubmit: async e => { e.preventDefault(); try { d.contacto = await Api.put('/api/admin/contacto', { responsable: r.value, correo: c.value }); toast('Contacto guardado'); pintaQuien(); } catch (e2) { toast(e2.message, 'bad'); } } }, field('Quién responde por la página', r, 'Tu nombre o el de tu empresa. Lo verá cualquiera.'), field('Correo público', c, 'Para pedidos de privacidad y reportes de contenido.'), h('div', { class: 'row' }, btn('Guardar', { type: 'submit', kind: 'primary' }))));
    }
    async function manda(fn, msg) { try { const r = await fn(); if (msg) toast(msg); await load(); return r; } catch (e) { toast(e.message, 'bad'); return null; } }
    function abre(u) {
      const self = u.id === Api.me.id, url = '/api/admin/users/' + enc(u.id), rol = select(Object.entries(ROL), u.role, { disabled: self }), nombre = input({ value: u.name, maxlength: 80 }), sale = h('div', { 'aria-live': 'polite' });
      const cierra = () => { const x = rol.closest('dialog'); if (x) x.close(); };
      const enlace = async () => { try { const r = await Api.post(url + '/clave'), link = location.origin + '/#/clave/' + r.token; clear(sale).append(h('div', { class: 'invite' }, h('p', null, 'Envíale este enlace a ' + u.name + '. Sirve una sola vez, durante 24 horas. Quien lo tenga puede entrar a esta cuenta: mándalo solo a esa persona.'), field('Enlace', input({ readOnly: true, value: link })), h('div', { class: 'row' }, btn('Copiar enlace', { kind: 'primary', small: true, on: () => UI.copiar(link) })))); } catch (e) { toast(e.message, 'bad'); } };
      dialog({ title: u.name, body: h('div', { class: 'form' },
        h('dl', { class: 'facts' }, [['Correo', u.email], ['Taller', u.orgName + (u.orgRole === 'dueño' ? ' (dueño)' : '')], ['Entra con', u.google ? 'Google' : 'Correo y contraseña'], ['Cuenta creada', fmt.date(u.created)], ['Actividad', ultimo(u) + '. ' + un(u.aportes, 'aporte', 'aportes') + ' y ' + un(u.mensajes, 'mensaje', 'mensajes') + '.'], ['Sesiones abiertas', fmt.num(u.sesiones)]].flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
        field('Nombre', nombre), field('Permisos', rol, self ? 'No puedes cambiar los tuyos.' : 'Un revisor aprueba aportes. Un administrador además maneja cuentas.'),
        h('div', { class: 'us-acc' }, u.disabled ? null : btn('Enlace para nueva contraseña', { small: true, on: enlace }), !self && u.sesiones ? btn('Cerrar sus sesiones', { small: true, on: async () => { if (await manda(() => Api.post(url + '/salir'), 'Sesiones cerradas')) cierra(); } }) : null,
          self ? null : u.disabled || u.sancion ? btn(u.disabled ? 'Quitar el bloqueo' : 'Quitar la pausa', { small: true, on: async () => { if (await UI.levantar(u)) { cierra(); load(); } } }) : null, self || u.disabled || u.role === 'admin' ? null : btn('Advertir, pausar o bloquear', { small: true, on: async () => { cierra(); if (await UI.sancionar(u)) load(); } })), sale),
        actions: [{ label: 'Cerrar' }, { label: 'Guardar', kind: 'primary', before: async () => { const x = {}; if (nombre.value.trim() !== u.name) x.name = nombre.value.trim(); if (rol.value !== u.role) x.role = rol.value; if (!Object.keys(x).length) return true; if (x.role === 'admin' && !await confirm('Hacer administrador a ' + u.name, 'Podrá ver los correos de todas las cuentas y cambiar sus permisos.', 'Hacer administrador')) return false; const r = await manda(() => Api.patch(url, x), 'Cambios guardados'); if (r && self) { await Api.load(); UI.refreshChrome(); } return r ? true : false; } }] });
    }
    function invitar() {
      const orgs = [...new Map(users.map(u => [u.orgId, u.orgName])).entries()], where = select([['', 'Un taller nuevo']].concat(orgs.map(([i, n]) => [i, n])), ''), name = input({ maxlength: 60 }), role = select(Object.entries(ROL), 'usuario'), nameF = field('Nombre del taller nuevo', name), sale = h('div', { 'aria-live': 'polite' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
      where.addEventListener('change', () => { nameF.hidden = !!where.value; });
      const form = h('form', { class: 'form', onsubmit: async e => {
        e.preventDefault(); err.hidden = true; if (!where.value && name.value.trim().length < 2) { err.textContent = 'Escribe el nombre del taller.'; err.hidden = false; name.focus(); return; }
        try { const r = await Api.post('/api/admin/invites', where.value ? { orgId: where.value, role: role.value } : { orgName: name.value.trim(), role: role.value }); form.hidden = true; clear(sale).append(UI.inviteBox(r, 'Entra con permisos de ' + ROL[role.value].toLowerCase() + '.')); } catch (e2) { err.textContent = e2.message; err.hidden = false; }
      } }, field('Taller', where), nameF, field('Permisos', role), err, h('div', { class: 'row' }, btn('Crear invitación', { kind: 'primary', type: 'submit' })));
      dialog({ title: 'Invitar', body: h('div', null, form, sale), actions: [{ label: 'Cerrar' }] });
    }
    async function load() { try { d = await Api.get('/api/admin/users'); users = d.users; pintaQuien(); draw(); } catch (e) { clear(out).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); } }
    q.addEventListener('input', draw); filtro.addEventListener('change', draw); load(); return { title: 'Usuarios', nav: 'taller' };
  };

  /* ---------- Tráfico ---------- */
  /* Una barra por día. Se lee con el dedo, el cursor o las flechas; los mismos números están en la tabla. */
  function grafica(serie) {
    const N = 'http://www.w3.org/2000/svg', W = 720, H = 200, B = 24, L = 40, max = Math.max(...serie.map(x => x.visitas)), paso = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(p => max / p <= 4) || 1e5, tope = Math.max(paso, Math.ceil(max / paso) * paso), an = (W - L) / serie.length, ancho = Math.min(24, Math.max(2, an - 2)), y = v => (H - B) - v / tope * (H - B - 12);
    const s = (n, a, t) => { const e = document.createElementNS(N, n); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (t !== undefined) e.textContent = t; return e; }, svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: '0', 'aria-label': 'Visitantes por día. Usa las flechas para leer cada día.' }), lee = h('p', { class: 'tr-lee', 'aria-live': 'polite' });
    for (let v = 0; v <= tope; v += paso) svg.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: v ? 'tr-g' : 'tr-0' }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt.num(v)));
    const bars = serie.map((x, i) => { const cx = L + an * i + (an - ancho) / 2, alto = H - B - y(x.visitas), r = Math.min(4, ancho / 2, alto), b = s('path', { d: alto ? `M${cx} ${H - B}V${y(x.visitas) + r}q0 ${-r} ${r} ${-r}h${ancho - 2 * r}q${r} 0 ${r} ${r}V${H - B}z` : '', class: 'tr-b' }); svg.append(b); return b; });
    const cada = Math.ceil(serie.length / 6); serie.forEach((x, i) => { if (i % cada === 0) svg.append(s('text', { x: L + an * (i + .5), y: H - 6, 'text-anchor': i ? 'middle' : 'start' }, fecha(x.dia))); });
    let en = serie.length - 1; const pon = i => { en = Math.max(0, Math.min(serie.length - 1, i)); bars.forEach((b, k) => b.classList.toggle('on', k === en)); const x = serie[en]; clear(lee).append(h('b', null, fecha(x.dia) + ': ' + un(x.visitas, 'visitante', 'visitantes') + '.'), ' ' + un(x.paginas, 'pantalla vista', 'pantallas vistas') + ', ' + un(x.altas, 'cuenta nueva', 'cuentas nuevas')); };
    const mueve = e => { const r = svg.getBoundingClientRect(); pon(Math.floor(((e.clientX - r.left) / r.width * W - L) / an)); }; svg.addEventListener('pointermove', mueve); svg.addEventListener('pointerdown', mueve); svg.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); pon(en + k); } }); pon(en);
    return h('div', { class: 'tr-graf' }, lee, svg);
  }
  const lista = (l, vacio) => { const max = Math.max(1, ...l.map(x => x.n)); return l.length ? h('ul', { class: 'tr-lista' }, l.map(x => h('li', null, h('span', null, x.href ? h('a', { href: x.href }, x.t) : x.t), h('b', null, fmt.num(x.n)), h('i', { style: 'width:' + Math.max(1, x.n / max * 100) + '%', 'aria-hidden': 'true' })))) : h('p', { class: 'hint' }, vacio); };
  UI.views.trafico = function (root) {
    root.className = 'page'; const no = cerrado(root, 'Tráfico'); if (no) return no;
    const rango = select([['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']], '30', { 'aria-label': 'Periodo', style: 'width:auto' }), out = h('div', { 'aria-live': 'polite' }, espera('Cargando…'));
    root.append(UI.adminTabs('trafico'), h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Tráfico')), rango), out);
    async function load() {
      let d; try { d = await Api.get('/api/admin/trafico/' + rango.value); } catch (e) { clear(out).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); return; }
      const t = d.total, a = d.antes, cambio = (n, m) => m ? (n === m ? 'Igual que' : fmt.num(Math.abs(Math.round((n - m) / m * 100))) + ' % ' + (n > m ? 'más' : 'menos') + ' que') + ' los ' + d.dias + ' días anteriores' : 'Sin datos anteriores';
      const cifra = (n, que, sub) => h('div', null, h('b', null, n), h('span', null, que), h('small', null, sub)), pct = n => t.visitas ? Math.round(n / t.visitas * 100) + ' %' : '–';
      clear(out).append(h('div', { class: 'tr-cifras' }, cifra(fmt.num(t.visitas), t.visitas === 1 ? 'visita' : 'visitas', cambio(t.visitas, a.visitas)), cifra(fmt.num(t.paginas), 'pantallas vistas', cambio(t.paginas, a.paginas)), cifra(pct(t.una), 'vio una sola pantalla', 'Si sube, la gente no encuentra qué hacer'), cifra(fmt.num(t.altas), t.altas === 1 ? 'cuenta nueva' : 'cuentas nuevas', pct(t.cuentas) + ' de las visitas con cuenta')),
        t.visitas || t.altas ? [h('h2', { class: 'sec' }, 'Visitantes por día'), grafica(d.serie), h('details', { class: 'tr-tabla' }, h('summary', null, 'Ver los números'), h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Día', 'Visitantes', 'Con cuenta', 'Pantallas', 'Cuentas nuevas'].map(x => h('th', null, x)))), h('tbody', null, d.serie.slice().reverse().map(x => h('tr', null, [fecha(x.dia), x.visitas, x.cuentas, x.paginas, x.altas].map(v => h('td', null, typeof v === 'number' ? fmt.num(v) : v)))))))),
          h('div', { class: 'tr-dos' }, h('section', null, h('h2', { class: 'sec' }, 'De dónde llegan'), lista(d.origen.map(x => ({ t: x.k, n: x.n })), 'Sin visitas.')), h('section', null, h('h2', { class: 'sec' }, 'Con qué entran'), lista(d.equipo.map(x => ({ t: x.k, n: x.n })), 'Sin visitas.')),
            h('section', null, h('h2', { class: 'sec' }, 'Placas más vistas'), lista(d.placas.map(x => ({ t: x.nombre, n: x.n, href: '#/ficha/' + enc(x.k) })), 'Nadie ha abierto una placa.')), h('section', null, h('h2', { class: 'sec' }, 'Pantallas más vistas'), lista(d.pantallas.map(x => ({ t: UI.pantallaNombre[x.k] || x.k, n: x.n })), 'Sin visitas.')))] : h('p', { class: 'none' }, 'Todavía no hay visitas en este periodo.'),
        d.invita && d.invita.vio ? h('p', { class: 'hint' }, 'La invitación a crear cuenta se mostró ' + fmt.num(d.invita.vio) + (d.invita.vio === 1 ? ' vez' : ' veces') + ' y la tocaron ' + fmt.num(d.invita.toco || 0) + '.') : null,
        d.invita && d.invita.demo ? h('p', { class: 'hint' }, 'Probaron la placa del inicio: ' + fmt.num(d.invita.demo) + '.') : null,
        h('p', { class: 'hint' }, 'Para saber qué video o publicación trae gente, agrega ?de=nombre al enlace que compartas, por ejemplo ', h('code', null, location.origin + '/?de=youtube'), '.'),
        h('p', { class: 'hint' }, 'Una persona cuenta una vez por día. Si vuelve otro día se suma otra visita, porque no la seguimos: no usamos cookies de rastreo ni guardamos su dirección. Tus visitas como administrador no cuentan. Se borra a los ' + d.guarda + ' días.'));
    }
    rango.addEventListener('change', load); load(); return { title: 'Tráfico', nav: 'taller' };
  };
})();
