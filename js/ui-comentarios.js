/* Comentarios de quien usa la página, y borrar la propia cuenta. */
(function () {
  'use strict';
  const { h, clear, btn, field, input, dialog, toast } = UI;
  UI.pieLegal = () => h('p', { class: 'pie-legal' }, h('a', { href: '#/comentarios' }, 'Enviar un comentario'), h('a', { href: '/privacidad' }, 'Privacidad'), h('a', { href: '/terminos' }, 'Términos'));
  UI.views.comentarios = function (root) {
    root.className = 'page page-narrow'; const antes = UI.pantallaAntes ? UI.pantallaAntes() : '', t = h('textarea', { class: 'in', rows: 6, maxlength: 3000, required: true }), c = input({ maxlength: 160, autocomplete: 'email' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true }), go = btn('Enviar', { kind: 'primary', type: 'submit' });
    const form = h('form', { class: 'form', onsubmit: async e => { e.preventDefault(); err.hidden = true; go.disabled = true; try { await Api.post('/api/opiniones', { texto: t.value, contacto: c.value, pantalla: antes }); clear(root).append(h('h1', null, 'Gracias, ya lo recibimos'), h('p', { class: 'lead' }, 'Lo leemos para decidir qué corregir primero.'), h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/inicio' }, 'Volver al inicio'), btn('Escribir otro', { on: () => UI.rerender() }))); } catch (e2) { err.textContent = e2.message; err.hidden = false; go.disabled = false; } } },
      field('Qué pasó o qué te falta', t, 'Si algo falló, dinos qué estabas haciendo y qué esperabas.'), Api.me ? null : field('Cómo te contactamos (opcional)', c, 'Correo o teléfono, solo si quieres respuesta.'), err, h('div', { class: 'row' }, go));
    root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Ayúdanos a mejorar'), h('p', { class: 'lead' }, 'La página está en prueba. Cuéntanos qué falló, qué no se entiende o qué te gustaría.'))), form, h('p', { class: 'pie-legal' }, h('a', { href: '/privacidad' }, 'Privacidad'), h('a', { href: '/terminos' }, 'Términos'))); return { title: 'Comentarios', nav: '' };
  };
  UI.borrarCuenta = () => {
    const x = input({ maxlength: 10, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' }), err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    return dialog({ title: 'Borrar mi cuenta', body: h('div', { class: 'form' }, h('p', null, 'Se borran tu nombre, tu correo, tus proyectos, notas y placas privadas. No se puede deshacer.'), h('p', null, 'Lo que ya publicaste se queda, sin tu nombre.'), field('Escribe BORRAR para confirmar', x), err),
      actions: [{ label: 'Cancelar' }, { label: 'Borrar mi cuenta', kind: 'danger', before: async () => { try { await Api.post('/api/baja', { confirma: x.value }); Api.drop(); location.href = '/'; return true; } catch (e) { err.textContent = e.message; err.hidden = false; return false; } } }] });
  };
})();
