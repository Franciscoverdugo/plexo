/* Moderación: reportar un mensaje, ver qué cuentas conviene revisar y decidir qué hacer. Siempre decide una persona. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, select, empty, toast, dialog, confirm } = UI, enc = encodeURIComponent, un = (n, a, b) => fmt.num(n) + ' ' + (n === 1 ? a : b);
  const MOTIVOS = [['spam', 'Publicidad o mensajes repetidos'], ['falso', 'Datos falsos a propósito'], ['ofensa', 'Insultos o acoso'], ['ilegal', 'Comparte archivos con derechos de otros'], ['otro', 'Otro motivo']];
  let grupo = 0;
  /* Opciones a la vista, una sola elegida */
  function opciones(titulo, l, valor, cambia) { const n = 'op' + (++grupo); return h('fieldset', { class: 'opciones' }, h('legend', null, titulo), l.map(([v, t, s]) => h('label', null, h('input', { type: 'radio', name: n, value: v, checked: v === valor, onchange: () => cambia(v) }), h('span', null, h('b', null, t), s ? h('small', null, s) : null)))); }

  UI.reportar = c => {
    let motivo = ''; const nota = input({ maxlength: 300 }), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), mal = t => { err.textContent = t; err.hidden = false; return false; };
    return dialog({ title: 'Reportar este mensaje', body: h('div', { class: 'form' }, opciones('¿Qué pasa?', MOTIVOS, '', v => { motivo = v; }), field('Detalle (opcional)', nota, 'Lo revisa quien administra la página. La otra persona no sabe quién reportó. Si es una medición equivocada, mejor vota que no coincide.'), err),
      actions: [{ label: 'Cancelar' }, { label: 'Reportar', kind: 'primary', before: async () => { if (!motivo) return mal('Elige un motivo.'); try { await Api.post('/api/denuncias', { id: c.id, motivo, nota: nota.value.trim() }); toast('Gracias. Lo vamos a revisar.'); return true; } catch (e) { return mal(e.message); } } }] });
  };

  /* u: { id, name }. Devuelve true si cambió algo */
  UI.sancionar = u => {
    let tipo = 'aviso'; const motivo = select([['', 'Elige un motivo']].concat(MOTIVOS), ''), nota = input({ maxlength: 300 }), dias = select([['1', '1 día'], ['7', '7 días'], ['30', '30 días']], '7'), retirar = h('input', { type: 'checkbox', checked: true }), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), mal = t => { err.textContent = t; err.hidden = false; return false; };
    const fd = field('Cuánto tiempo', dias), fr = h('label', { class: 'check' }, retirar, h('span', null, h('b', null, 'Quitar también lo que publicó. '), 'Sus mensajes, votos y aportes sin confirmar. Si quitas el bloqueo, regresan.')), ve = () => { fd.hidden = tipo !== 'pausa'; fr.hidden = tipo !== 'bloqueo'; }; ve();
    return dialog({ title: u.name, body: h('div', { class: 'form' }, opciones('Qué hacer', [['aviso', 'Advertir', 'Ve el motivo al entrar. No pierde nada.'], ['pausa', 'Pausar', 'Puede leer y seguir con sus proyectos, pero no publicar ni votar.'], ['bloqueo', 'Bloquear', 'Ya no puede entrar ni registrarse otra vez con ese correo o esa cuenta de Google.']], tipo, v => { tipo = v; ve(); }), fd, fr, field('Motivo', motivo), field('Detalle para esa persona (opcional)', nota), err),
      actions: [{ label: 'Cancelar' }, { label: 'Aplicar', kind: 'primary', before: async () => { if (!motivo.value) return mal('Elige un motivo.'); try { await Api.post('/api/admin/users/' + enc(u.id) + '/sancion', { tipo, motivo: motivo.value, nota: nota.value.trim(), dias: Number(dias.value), retirar: retirar.checked }); toast({ aviso: 'Advertencia enviada', pausa: 'Cuenta en pausa', bloqueo: 'Cuenta bloqueada' }[tipo]); return true; } catch (e) { return mal(e.message); } } }] });
  };
  UI.levantar = async u => { if (!await confirm('Devolver el acceso a ' + u.name, 'Podrá entrar y publicar de nuevo. Si se quitó lo que publicó, regresa.', 'Devolver el acceso')) return false; try { await Api.post('/api/admin/users/' + enc(u.id) + '/levantar'); toast('Listo: ya tiene acceso'); return true; } catch (e) { toast(e.message, 'bad'); return false; } };

  /* Lo que ve quien recibió un aviso o una pausa */
  UI.sancion = main => {
    const s = Api.me && Api.state.sancion; if (!s) return; const caja = h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, h('b', null, s.tipo === 'pausa' ? 'Tu cuenta está en pausa hasta el ' + fmt.date(s.hasta) + '. ' : 'Tienes una advertencia. '), 'Motivo: ' + s.motivo.toLowerCase() + '. ', s.nota ? s.nota + ' ' : '', s.tipo === 'pausa' ? 'Puedes leer y seguir con tus proyectos. ' : h('button', { type: 'button', class: 'linkb', onclick: async () => { try { await Api.post('/api/sanciones/' + enc(s.id) + '/visto'); Api.state.sancion = null; caja.remove(); } catch (e) { toast(e.message, 'bad'); } } }, 'Entendido')));
    main.prepend(caja);
  };

  UI.views.moderacion = function (root) {
    root.className = 'page'; if (UI.role !== 'admin') { root.append(empty('lock', 'Solo para administradores', 'Tu cuenta no tiene permiso para ver esta sección.', h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Volver al inicio'))); return { title: 'Moderación', nav: 'taller' }; }
    const out = h('div', { 'aria-live': 'polite' }, h('p', { class: 'hint' }, h('span', { class: 'spin' }), ' Cargando…')); root.append(UI.adminTabs('moderacion'), h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Moderación'))), out);
    const QUE = { aviso: 'Advertencia', pausa: 'Pausa', bloqueo: 'Bloqueo' };
    async function load() {
      let d; try { d = await Api.get('/api/admin/moderacion'); } catch (e) { clear(out).append(h('p', { class: 'note warn' }, icon('alert', 18), e.message)); return; }
      const bien = async c => { try { await Api.post('/api/admin/users/' + enc(c.id) + '/revisado'); toast('Marcada como revisada'); load(); } catch (e) { toast(e.message, 'bad'); } };
      clear(out).append(h('h2', { class: 'sec' }, 'Por revisar'), d.casos.length ? h('ul', { class: 'mod' }, d.casos.map(c => h('li', null, h('header', null, h('b', null, c.name), h('small', null, [c.email, c.created && 'cuenta del ' + fmt.date(c.created)].filter(Boolean).join(' · '))), h('ul', { class: 'motivos' }, c.senales.map(s => h('li', null, s))),
        c.denuncias.map(x => h('blockquote', null, x.texto, h('small', null, x.motivo + (x.nota ? ': ' + x.nota : '') + '. Reportó ' + x.por + '. ', x.borrado ? 'Ya se borró.' : h('a', { href: x.ruta }, 'Ver en contexto')))),
        h('div', { class: 'us-acc' }, btn('Decidir', { kind: 'primary', small: true, on: async () => { if (await UI.sancionar(c)) load(); } }), btn('Todo bien', { small: true, on: () => bien(c) }))))) : h('p', { class: 'none' }, 'Nada por revisar.'),
        h('p', { class: 'hint' }, 'Aquí aparecen los mensajes reportados y las cuentas que repiten mensajes, llenan la comunidad de enlaces, acumulan aportes rechazados o se confirman datos entre dos. Son pistas: nadie se bloquea solo.'),
        d.historial.length ? [h('h2', { class: 'sec' }, 'Decisiones'), h('ul', { class: 'mod' }, d.historial.map(x => h('li', null, h('header', null, h('b', null, x.name, ' ', x.activa ? badge(QUE[x.tipo] + (x.hasta ? ' hasta el ' + fmt.date(x.hasta) : ''), x.tipo === 'bloqueo' ? 'bad' : 'warn') : null), h('small', null, (x.activa ? '' : QUE[x.tipo] + ' terminada. ') + x.motivo + (x.nota ? ': ' + x.nota : '') + '. ' + x.por + ', ' + fmt.date(x.created))), x.activa && x.tipo !== 'aviso' ? h('div', { class: 'us-acc' }, btn('Devolver el acceso', { small: true, on: async () => { if (await UI.levantar({ id: x.user, name: x.name })) load(); } })) : null)))] : null);
    }
    load(); return { title: 'Moderación', nav: 'taller' };
  };
})();
