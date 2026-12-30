/* Cuenta: entrar, registro, contraseña olvidada y Mi taller (equipo, invitaciones, contraseña). */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, select, empty, toast, dialog, confirm } = UI;
  const ROLE = { usuario: 'Usuario', revisor: 'Revisor', admin: 'Administrador' };
  const pass = (auto, extra) => input(Object.assign({ type: 'password', autocomplete: auto, maxlength: 200, required: true }, extra));
  const inviteLink = code => location.origin + '/#/registro/' + encodeURIComponent(code);
  const copy = text => UI.copiar(text);
  function inviteBox(r, forWhat) {
    return h('div', { class: 'invite' }, h('p', null, h('b', null, 'Invitación lista. '), forWhat + ' Sirve una sola vez y vence el ' + fmt.date(r.expires) + '.'),
      field('Enlace para compartir', input({ readOnly: true, value: inviteLink(r.code) })), field('Código', input({ readOnly: true, value: r.code })),
      h('div', { class: 'row' }, btn('Copiar enlace', { kind: 'primary', small: true, on: () => copy(inviteLink(r.code)) }), btn('Copiar código', { small: true, on: () => copy(r.code) })),
      h('p', { class: 'hint' }, 'Guárdalo ahora: por seguridad no se vuelve a mostrar.'));
  }

  /* ----- Google ----- */
  const AVISO = { nueva: 'Esa cuenta de Google todavía no está registrada. Escribe tu código de invitación y vuelve a tocar «Continuar con Google».', existe: 'Ya hay una cuenta con ese correo. Entra con tu contraseña y conecta Google desde Mi taller.', invitacion: 'La invitación no es válida o ya venció.', correo: 'Google no confirmó tu correo. Usa tu correo y contraseña.', vencio: 'Se venció el intento. Vuelve a tocar «Continuar con Google».', cancelo: '', fallo: 'No se pudo entrar con Google. Intenta de nuevo o usa tu correo.', bloqueada: 'Esta cuenta está bloqueada. Si crees que es un error, escribe a quien administra la página.', ocupada: 'Esa cuenta de Google ya está conectada a otra persona.', otra: 'Ya tienes conectada otra cuenta de Google.', conectada: 'Listo: ya puedes entrar con Google.' };
  /* Lo que pasó al volver de Google llega en la dirección; se lee una vez y se borra */
  function deGoogle() { const q = new URLSearchParams(location.search), r = q.get('google'); if (!r) return null; q.delete('google'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); return { r, t: Object.hasOwn(AVISO, r) ? AVISO[r] : '' }; }
  const LOGO = [['#4285F4', 'M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81Z'], ['#34A853', 'M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z'], ['#FBBC05', 'M5.29 14.28a7.2 7.2 0 0 1 0-4.56v-3.1h-4a12 12 0 0 0 0 10.76l4-3.1Z'], ['#EA4335', 'M12 4.77c1.76 0 3.34.61 4.59 1.8l3.43-3.43A11.96 11.96 0 0 0 1.29 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z']];
  function logo() { const N = 'http://www.w3.org/2000/svg', g = document.createElementNS(N, 'svg'); g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('width', '20'); g.setAttribute('height', '20'); g.setAttribute('aria-hidden', 'true'); LOGO.forEach(([c, d]) => { const p = document.createElementNS(N, 'path'); p.setAttribute('fill', c); p.setAttribute('d', d); g.append(p); }); return g; }
  /* Botón propio de Google, cuando el servidor lo usa: sustituye al nuestro en el mismo lugar */
  let gsi = null; const cargaGsi = () => gsi || (gsi = new Promise((ok, no) => { const s = h('script', { src: 'https://accounts.google.com/gsi/client?hl=es', async: true, onload: ok, onerror: () => { gsi = null; no(new Error('No se pudo abrir Google. Revisa tu conexión.')); } }); document.head.append(s); }));
  async function googleDirecto(b, texto, datos, falla) {
    const caja = h('div', { class: 'g-real' }); b.replaceWith(caja); let ancho = 0;
    const pinta = async () => { const r = await Api.post('/api/google/ir', {}); google.accounts.id.initialize({ client_id: r.id, nonce: r.nonce, ux_mode: 'popup', auto_select: false, callback: async z => { const x = datos(); if (!x) return; falla(''); try { const q = await Api.post('/api/google/pase', Object.assign({ credential: z.credential }, x)); history.replaceState(null, '', q.a); location.reload(); } catch (e) { falla(e.message); pinta().catch(() => {}); } } }); dib(); }, dib = () => { ancho = caja.clientWidth; clear(caja); google.accounts.id.renderButton(caja, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', text: texto, locale: 'es', width: Math.max(200, Math.min(400, caja.clientWidth || 320)) }); };
    try { await cargaGsi(); if (!caja.isConnected) return; await pinta(); const ro = new ResizeObserver(() => { if (!caja.isConnected) ro.disconnect(); else if (caja.clientWidth && Math.abs(caja.clientWidth - ancho) > 3) dib(); }); ro.observe(caja); } catch (e) { falla(e.message); }
  }
  function googleBtn(texto, datos, falla) {
    const b = h('button', { type: 'button', class: 'btn btn-google', onclick: async () => { const x = datos(); if (!x) return; falla(''); b.disabled = true; try { location.href = (await Api.post('/api/google/ir', x)).url; } catch (e) { falla(e.message); b.disabled = false; } } }, logo(), h('span', null, texto)); return b;
  }

  /* El formulario es un circuito: cada dato correcto enciende su punto y la corriente avanza hasta el botón */
  function circuito(form, puntos, boton) {
    const riel = h('div', { class: 'riel', 'aria-hidden': 'true' }, h('i', { class: 'riel-luz' })), luz = riel.firstChild, nudos = [...puntos, null].map(() => h('i', { class: 'nudo' })); riel.append(...nudos); form.classList.add('circuito'); form.prepend(riel);
    const Y = el => { const a = el.getBoundingClientRect(), b = form.getBoundingClientRect(); return a.top - b.top + a.height / 2; }; let listos = 0;
    const mide = () => { const y = [...puntos.map(p => Y(p.el)), Y(boton)]; riel.style.top = y[0] + 'px'; riel.style.height = y[y.length - 1] - y[0] + 'px'; nudos.forEach((n, i) => { n.style.top = y[i] - y[0] + 'px'; }); const m = Math.min(listos, puntos.length); luz.style.height = (listos ? y[m] - y[0] : 0) + 'px'; };
    const revisa = () => { const antes = listos; listos = 0; while (listos < puntos.length && puntos[listos].ok()) listos++; puntos.forEach((p, i) => nudos[i].classList.toggle('si', p.ok())); const todo = listos === puntos.length; nudos[puntos.length].classList.toggle('si', todo); form.classList.toggle('cerrado', todo); if (listos !== antes) mide(); };
    puntos.forEach((p, i) => { p.el.addEventListener('input', () => { form.classList.remove('corto'); nudos[i].classList.remove('late'); void nudos[i].offsetWidth; nudos[i].classList.add('late'); revisa(); }); p.el.addEventListener('change', revisa); p.el.addEventListener('focus', () => nudos[i].classList.add('aqui')); p.el.addEventListener('blur', () => nudos[i].classList.remove('aqui')); });
    const ro = new ResizeObserver(() => { if (!form.isConnected) { ro.disconnect(); return; } mide(); }); ro.observe(form); [200, 800].forEach(ms => setTimeout(() => form.isConnected && revisa(), ms)); // el navegador puede llenar los campos solo
    return { corto() { form.classList.remove('corto'); void form.offsetWidth; form.classList.add('corto'); }, bien() { form.classList.remove('corto'); form.classList.add('pasa'); return new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420)); } };
  }

  const AVISO_ALTA = (antes = '') => h('p', { class: 'hint auth-aviso' }, antes, 'Al crear tu cuenta aceptas los ', h('a', { href: '/terminos', target: '_blank' }, 'términos'), ' y el ', h('a', { href: '/privacidad', target: '_blank' }, 'aviso de privacidad'), '. Lo que publiques lleva tu nombre y queda abierto; tus proyectos son privados.');

  /* Pantalla sin sesión: entrar o registrarse con invitación. onDone se llama con la sesión ya abierta. */
  UI.authScreen = function (root, mode, code, onDone) {
    clear(root); root.className = 'auth auth-' + (mode || 'entrar'); const g = deGoogle(), reg = mode === 'registro';
    const err = h('p', { class: 'form-err', role: 'alert', hidden: true }), fail = m => { err.textContent = m; err.hidden = !m; };
    const art = h('div', { class: 'banco' }), see = i => h('div', { class: 'clave' }, i, h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Mostrar la contraseña', 'aria-pressed': 'false', onclick: e => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; e.currentTarget.setAttribute('aria-pressed', String(on)); i.focus(); } }, icon('ojo', 22))), wait = (b, on, t) => { b.disabled = on; b.classList.toggle('espera', on); b.querySelector('span').textContent = t; };
    const vuelve = () => h('p', { class: 'auth-pie' }, h('button', { type: 'button', class: 'linkb', onclick: () => UI.sinCuenta() }, 'Seguir sin cuenta'));
    const claveField = (i, hint) => { const f = field('Contraseña', i, hint), slot = i.nextSibling; f.insertBefore(see(i), slot); return f; };
    const email = input({ type: 'email', maxlength: 120, required: true, autocomplete: reg ? 'email' : 'username' }), pw = pass(reg ? 'new-password' : 'current-password', reg ? { minlength: 10 } : null), texto = reg ? 'Crear mi cuenta' : 'Entrar', go = btn(texto, { kind: 'primary', type: 'submit' });
    const correoOk = { el: email, ok: () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) }, claveOk = { el: pw, ok: () => pw.value.length >= (reg ? 10 : 1) }; let form, luz;
    const manda = (ruta, datos, espera) => async e => {
      e.preventDefault(); fail(''); if (reg && pw.value.length < 10) { fail('La contraseña debe tener al menos 10 caracteres.'); luz.corto(); pw.focus(); return; } wait(go, true, espera);
      try { await Api.post(ruta, datos()); await luz.bien(); await onDone(); } catch (e2) { form.classList.remove('pasa'); fail(e2.message); wait(go, false, texto); luz.corto(); if (!reg) pw.select(); }
    }, o = h('p', { class: 'auth-o' }, h('span', null, 'o')), primera = h('div'), olvido = h('div', { class: 'auth-pie' }, h('details', null, h('summary', null, 'Olvidé mi contraseña'), h('p', { class: 'hint' }, 'Pide a quien administra la página un enlace para cambiarla.'))); const inv0 = h('p', { class: 'auth-pie', hidden: true }, h('a', { href: '#/registro' }, 'Tengo una invitación')); let g1 = null, abierto = false, datosG = () => ({ modo: 'entrar' });
    if (mode === 'clave') {
      const nueva = pass('new-password', { minlength: 10 }), b = btn(code ? 'Guardar contraseña' : 'Enviarme el enlace', { kind: 'primary', type: 'submit' }), cuerpo = h('div', { class: 'form' });
      form = h('form', { class: 'form', onsubmit: async e => {
        e.preventDefault(); fail(''); if (code && nueva.value.length < 10) { fail('La contraseña debe tener al menos 10 caracteres.'); nueva.focus(); return; } b.disabled = true;
        try {
          if (code) { await Api.post('/api/clave', { token: code, password: nueva.value }); history.replaceState(null, '', '#/entrar'); toast('Contraseña guardada'); await onDone(); }
          else { await Api.post('/api/olvide', { email: email.value.trim() }); clear(cuerpo).append(h('p', null, 'Si hay una cuenta con ese correo, te enviamos un enlace. Sirve una hora. Revisa también el correo no deseado.')); }
        } catch (e2) { fail(e2.message); b.disabled = false; }
      } }, h('h1', null, code ? 'Escribe tu contraseña nueva' : '¿Olvidaste tu contraseña?'), cuerpo, err, h('p', { class: 'auth-pie' }, h('a', { href: '#/entrar' }, 'Volver a entrar')), code ? h('p', { class: 'auth-pie' }, h('a', { href: '#/clave' }, 'Pedir otro enlace')) : null);
      cuerpo.append(code ? claveField(nueva, 'Al menos 10 caracteres. Se cierran tus otras sesiones.') : field('Correo', email, 'Te enviamos un enlace para escribir una nueva.'), h('div', { class: 'row' }, b));
    } else if (reg) {
      const inv = input({ value: code || '', maxlength: 40, required: true, autocapitalize: 'characters', spellcheck: 'false' }), name = input({ maxlength: 60, required: true, autocomplete: 'name' });
      form = h('form', { class: 'form', onsubmit: manda('/api/register', () => ({ invite: inv.value.trim(), name: name.value.trim(), email: email.value.trim(), password: pw.value }), 'Creando tu cuenta…') }, h('h1', null, 'Crea tu cuenta'),
        field('Código de invitación', inv, 'Te lo da tu taller.'), field('Tu nombre', name), field('Correo', email), claveField(pw, 'Al menos 10 caracteres.'), err, h('div', { class: 'row' }, go), o,
        g1 = googleBtn('Registrarme con Google', datosG = () => { if (inv.value.trim().length < 4) { if (abierto) return { modo: 'entrar' }; fail('Escribe primero tu código de invitación.'); inv.focus(); return null; } return { modo: 'registro', invite: inv.value.trim() }; }, fail), AVISO_ALTA(), h('p', { class: 'auth-pie' }, h('a', { href: '#/entrar' }, 'Ya tengo cuenta')), vuelve());
      luz = circuito(form, [{ el: inv, ok: () => inv.value.trim().length > 7 }, { el: name, ok: () => name.value.trim().length > 1 }, correoOk, claveOk], go);
    } else {
      const abre = btn('Entrar con correo', { kind: 'primary', cls: 'con-correo', on: () => { form.classList.remove('breve'); root.classList.add('auth-correo'); scrollTo(0, 0); email.focus(); } });
      form = h('form', { class: 'form breve', onsubmit: manda('/api/login', () => ({ email: email.value.trim(), password: pw.value }), 'Entrando…') }, h('h1', null, 'Qué debe medir cada chip, y dónde.'),
        field('Correo', email), claveField(pw), err, h('div', { class: 'row' }, go), o, g1 = googleBtn('Continuar con Google', () => ({ modo: 'entrar' }), fail), abre, primera,
        h('div', { class: 'auth-pies' }, inv0, olvido, vuelve()));
      luz = circuito(form, [correoOk, claveOk], go);
    }
    if (mode !== 'clave') Api.get('/api/google').then(x => { abierto = !!x.abierto; if (!root.contains(form)) return; /* Con el registro abierto nadie necesita código: el formulario solo sale con el enlace de un taller */
      if (abierto && reg && !code) { history.replaceState(null, '', '#/entrar'); UI.authScreen(root, 'entrar', '', onDone); return; } inv0.hidden = abierto; if (!x.listo) { o.hidden = g1.hidden = true; } if (x.directo) googleDirecto(g1, reg ? 'signup_with' : 'continue_with', datosG, fail); if (x.abierto && !reg) primera.append(AVISO_ALTA('La primera vez, Google crea tu cuenta. ')); if (x.correo) clear(olvido).append(h('a', { href: '#/clave' }, 'Olvidé mi contraseña')); }).catch(() => {});
    if (g && g.t) fail(g.t);
    root.append(h('div', { class: 'auth-card' }, h('div', { class: 'auth-top' }, h('p', { class: 'brand' }, h('span', { class: 'mark' }), 'Plexo Electronics'), UI.iconBtn(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 'Cambiar entre tema claro y oscuro', () => UI.toggleTheme())), form), art); UI.benchScene(art);
    /* En el celular el teclado taparía la página nada más llegar */
    if (matchMedia('(pointer: coarse)').matches) return; const first = form.querySelector('input:not([readonly])'); if (first && !first.value) first.focus(); else { const second = form.querySelectorAll('input')[1]; if (second) second.focus(); }
  };

  UI.logout = async () => { try { await Api.post('/api/logout'); } catch (e) { /* la sesión local se cierra igual */ } Api.drop(); await UI.sinCuenta(); };
  UI.rolNombre = ROLE; UI.inviteBox = inviteBox;

  UI.views.taller = function (root) {
    root.className = 'page page-narrow';
    const me = Api.me, team = (Api.state && Api.state.team) || [], owner = me.orgRole === 'dueño';
    root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Mi taller'), h('p', { class: 'lead' }, me.orgName + '. Las placas privadas y confidenciales las ve todo el equipo del taller, y nadie más.'))));
    const pend = UI.pendingCount(), go = (href, t, sub, n) => h('li', null, h('a', { class: 'mini', href }, h('span', { class: 'lib-name' }, h('b', null, t), h('small', null, sub)), n ? h('span', { class: 'count count-warn' }, n) : icon('right', 18)));
    root.append(h('ul', { class: 'minis' }, go('#/aportes', UI.reviewer ? 'Aportes y revisión' : 'Mis aportes', UI.reviewer ? 'Lo que espera tu revisión y lo que enviaste' : 'Lo que enviaste y su estado', pend), go('#/biblioteca', 'Biblioteca completa', 'Fichas públicas y placas de tu taller'), UI.gratis() ? null : go('#/ganancias', 'Ganancias', fmt.credits(me.credits) + ' de prueba. No son dinero.')));
    if (me.temporary) root.append(h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, h('b', null, 'Cuenta temporal. '), 'Tiene una contraseña provisional. Cámbiala abajo antes de compartir el acceso con colegas.')));
    root.append(h('div', { class: 'row solo-cel' }, btn('Cambiar entre tema claro y oscuro', { icon: 'moon', on: () => UI.toggleTheme() })));
    root.append(h('h2', { class: 'sec' }, 'Tu cuenta'), h('dl', { class: 'facts' }, h('dt', null, 'Nombre'), h('dd', null, me.name), h('dt', null, 'Correo'), h('dd', null, me.email), h('dt', null, 'Permisos'), h('dd', null, (ROLE[me.role] || me.role) + (me.role === 'usuario' ? '' : ': puedes revisar aportes de otras personas')), h('dt', null, 'En el taller'), h('dd', null, owner ? 'Dueño' : 'Miembro'), UI.gratis() ? null : [h('dt', null, 'Créditos de prueba'), h('dd', null, fmt.credits(me.credits) + '. No son dinero: sirven para probar el desbloqueo de casos.')]));
    root.append(h('h2', { class: 'sec' }, 'Equipo'), h('ul', { class: 'docs' }, team.map(t => h('li', null, h('span', { class: 'avatar' }, String(t.name || '?').trim().charAt(0).toUpperCase()), h('span', { class: 'doc-name' }, h('b', null, t.name, t.id === me.id ? ' (tú)' : ''), h('small', null, t.orgRole === 'dueño' ? 'Dueño del taller' : 'Miembro')), owner && t.id !== me.id ? btn('Sacar', { small: true, on: async () => { if (await UI.confirm('Sacar a ' + t.name, 'Ya no verá nada de tu taller. Se lleva los proyectos y placas que abrió; los tuyos se quedan.', 'Sacar', true) && await UI.act(() => Api.act('POST', '/api/org/sacar', { id: t.id }), t.name + ' ya no está en tu taller')) UI.rerender(); } }) : null))), h('div', { class: 'row' }, team.length < 2 ? btn('Entrar al taller de un colega', { on: () => UI.unirse() }) : owner ? null : btn('Salir de este taller', { on: async () => { if (await UI.confirm('Salir de ' + me.orgName, 'Dejas de ver sus placas y proyectos. Te llevas los que abriste tú.', 'Salir', true) && await UI.act(() => Api.act('POST', '/api/org/salir'), 'Ya tienes tu propio taller')) UI.rerender(); } })));
    const invOut = h('div', { 'aria-live': 'polite' }), adm = UI.reviewer || me.role === 'admin' ? h('div', null, h('h2', { class: 'sec' }, 'Para quien administra'), h('ul', { class: 'minis' }, UI.reviewer ? go('#/calidad', 'Calidad', 'La muestra de 60 datos y cuánto espera lo pendiente') : null, me.role === 'admin' ? go('#/admin', 'Usuarios', 'Cuentas, permisos e invitaciones') : null, me.role === 'admin' ? go('#/moderacion', 'Moderación', 'Mensajes reportados, cuentas sospechosas y bloqueos') : null, me.role === 'admin' ? go('#/trafico', 'Tráfico', 'Cuánta gente entra, de dónde y qué ve') : null, me.role === 'admin' ? go('#/uso', 'Uso y fallas', 'Dónde avanza la gente y qué corregir') : null, go('#/masiva', 'Carga masiva', 'Subir muchas placas de una vez'), me.role === 'admin' ? go('#/negocio', 'Simulador de negocio', 'Supuestos, no pronósticos') : null)) : null;
    root.append(owner ? h('div', null, h('p', { class: 'hint' }, 'Invita a un colega a tu taller: verá las placas privadas y confidenciales del equipo.'), h('div', { class: 'row' }, btn('Crear invitación', { icon: 'plus', on: async () => { try { const r = await Api.post('/api/org/invites'); clear(invOut).append(inviteBox(r, 'Quien la use entra a ' + me.orgName + ' como miembro.')); } catch (e) { toast(e.message, 'bad'); } } })), invOut)
      : h('p', { class: 'hint' }, 'Solo el dueño del taller puede invitar a más personas.'));
    const cur = pass('current-password'), next = pass('new-password', { minlength: 10 }), again = pass('new-password', { minlength: 10 }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    root.append(h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const m = next.value.length < 10 ? 'La contraseña nueva debe tener al menos 10 caracteres.' : next.value !== again.value ? 'Las dos contraseñas nuevas no coinciden.' : '';
      err.textContent = m; err.hidden = !m; if (m) return;
      try { await Api.post('/api/password', { current: cur.value, next: next.value }); cur.value = next.value = again.value = ''; toast('Contraseña cambiada'); try { await Api.load(); UI.refreshChrome(); UI.go('#/taller', true); } catch (e2) { /* si cerró la sesión, se pedirá entrar */ } } catch (e2) { err.textContent = e2.message; err.hidden = false; }
    } }, h('h2', { class: 'sec' }, 'Cambiar contraseña'), field('Contraseña actual', cur), field('Contraseña nueva', next, 'Al menos 10 caracteres.'), field('Repite la contraseña nueva', again), err, h('div', { class: 'row' }, btn('Cambiar contraseña', { type: 'submit' }))));
    const ge = h('p', { class: 'form-err', role: 'alert', hidden: true }), gc = h('div', { class: 'form' }), gf = t => { ge.textContent = t; ge.hidden = !t; }, vino = deGoogle(); root.append(h('h2', { class: 'sec' }, 'Entrar con Google'), gc);
    Api.get('/api/google').then(x => { gc.append(x.conectada ? h('p', { class: 'hint' }, 'Tu cuenta de Google está conectada.') : x.listo ? h('div', { class: 'row' }, googleBtn('Conectar mi cuenta de Google', () => ({ modo: 'conectar' }), gf)) : h('p', { class: 'hint' }, 'Todavía no está configurado en este servidor.'), ge); const gb = gc.querySelector('.btn-google'); if (gb && x.directo) googleDirecto(gb, 'continue_with', () => ({ modo: 'conectar' }), gf); }).catch(() => {}); if (vino && vino.t) toast(vino.t, vino.r === 'conectada' ? '' : 'bad');
    root.append(h('p', { class: 'hint' }, 'Para mejorar la página contamos qué pantallas y pasos usas, y las fallas. No guardamos en esa cuenta lo que escribes, buscas o mides, y se borra a los 180 días.'));
    if (adm) root.append(adm);
    root.append(h('h2', { class: 'sec' }, 'Sesión'), h('div', { class: 'row' }, btn('Cerrar sesión', { on: UI.logout })), h('h2', { class: 'sec' }, 'Tus datos'), h('div', { class: 'row' }, owner ? btn('Descargar mis datos', { on: () => UI.exportar() }) : null, btn('Borrar mi cuenta', { kind: 'danger-quiet', on: UI.borrarCuenta })), UI.pieLegal());
    return { title: 'Mi taller', nav: 'taller' };
  };

})();
