/* Corregir un dato: la misma ventana y la misma tarjeta en la ficha, en el catálogo y en Comunidad. Las reglas las aplica el servidor. */
(function () {
  'use strict';
  const { h, clear, icon, btn, fmt, field, input, area, toast, dialog } = UI, enc = encodeURIComponent, url = c => '/api/correcciones/' + enc(c.id);
  const PRUEBA = [['etiqueta', 'Lo leí en la placa o su etiqueta'], ['bios', 'Me lo dice la BIOS o el sistema'], ['enlace', 'Tengo un enlace'], ['otro', 'Otro']], COMO = { etiqueta: 'Leído en la placa', bios: 'Dato de la BIOS o el sistema', enlace: 'Enlace', otro: 'Explicación' };
  const fallo = () => h('p', { class: 'form-err', role: 'alert', hidden: true }), di = (el, m) => { el.textContent = m; el.hidden = !m; return !m; };

  /* d: {de, id, campo, etiqueta, antes, medio}. antes vacío en un número = agregar uno. Regresa true si se envió. */
  UI.corregir = async function (d) {
    const agrega = d.campo === 'pn' && !d.antes, valor = input({ value: d.antes || '', maxlength: 120, spellcheck: 'false' }), prueba = area({ rows: 2, maxlength: 400 }), err = fallo(), fot = h('div', { class: 'corr-foto' }); let tipo = 'etiqueta', foto = null;
    const quitar = d.campo === 'pn' && d.antes ? h('input', { type: 'checkbox', onchange: () => { valor.disabled = quitar.checked; } }) : null, lab = h('div');
    const pintaFoto = () => clear(fot).append(...(foto ? [h('img', { class: 'contrib-img', src: foto, alt: 'Tu foto' }), btn('Quitar foto', { small: true, on: () => { foto = null; pintaFoto(); } })] : [btn('Agregar foto', { small: true, icon: 'upload', on: async () => { try { const f = await UI.elegirFoto(); if (f) { foto = f; pintaFoto(); } } catch (e) { di(err, e.message); } } }), h('span', { class: 'hint' }, 'Que se lea el dato. Tapa el número de serie.')]));
    const pinta = () => { prueba.placeholder = tipo === 'enlace' ? 'https://…' : tipo === 'etiqueta' ? 'Dónde está impreso, por ejemplo: junto al conector de batería' : 'Cómo lo comprobaste'; clear(lab).append(field(tipo === 'enlace' ? 'Enlace' : 'Explícalo', prueba, tipo === 'enlace' ? null : 'Basta con la foto o con la explicación.')); fot.hidden = tipo === 'enlace'; }; pintaFoto(); pinta();
    const ok = await dialog({ title: agrega ? 'Agregar un número de tarjeta' : 'Corregir ' + d.etiqueta.toLowerCase(), body: h('div', { class: 'form' }, d.antes ? h('p', null, 'Hoy dice ', h('b', null, d.antes)) : null, field(agrega ? 'Número de la tarjeta' : 'Debe decir', valor), quitar ? h('label', { class: 'check' }, quitar, h('span', null, 'Este número no es de este equipo')) : null,
      h('fieldset', { class: 'radios' }, h('legend', null, '¿Cómo lo sabes?'), PRUEBA.map(([k, t]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'prueba', checked: k === tipo, onchange: () => { tipo = k; pinta(); } }), h('span', null, t)))), lab, fot,
      h('p', { class: 'hint' }, d.medio ? 'Cambia cuando dos personas más lo confirmen, una de otro taller.' : 'Cambia cuando otra persona lo confirme, o en 7 días si nadie se opone.'), err),
      actions: [{ label: 'Cancelar' }, { label: 'Proponer', kind: 'primary', before: async () => { try { await Api.act('POST', '/api/correcciones', { de: d.de, id: d.id, campo: d.campo, antes: d.antes || '', valor: quitar && quitar.checked ? '' : valor.value.trim(), tipo, prueba: prueba.value.trim(), foto: tipo === 'enlace' ? undefined : foto || undefined }); return true; } catch (e) { return di(err, e.message); } } }] });
    if (ok) toast('Propuesta enviada. El dato actual sigue visible mientras se confirma.'); return !!ok;
  };
  UI.botonCorregir = (d, after) => h('button', { type: 'button', class: 'linkb corregir', 'aria-label': (d.antes ? 'Corregir ' : 'Agregar ') + d.etiqueta.toLowerCase() + (d.antes ? ' ' + d.antes : ''), onclick: async () => { if (await UI.corregir(d)) after(); } }, d.antes ? 'Corregir' : 'Agregar');

  async function motivo(title, label, accion, envia) {
    const t = area({ rows: 3, maxlength: 200 }), err = fallo(); return dialog({ title, body: h('div', { class: 'form' }, field(label, t), err), actions: [{ label: 'Cancelar' }, { label: accion, kind: 'primary', before: async () => { if (t.value.trim().length < 5) return di(err, 'Explícalo con al menos 5 letras.'); try { await envia(t.value.trim()); return true; } catch (e) { return di(err, e.message); } } }] });
  }
  const estado = c => {
    if (c.status === 'aplicada') return ['bien', c.como === 'tiempo' ? 'Aplicada: nadie se opuso en 7 días' : c.como === 'revisor' ? 'Aplicada por un revisor' : 'Aplicada: la confirmó la comunidad'];
    if (c.status === 'rechazada') return ['fuera', c.nota || 'Rechazada por la comunidad']; if (c.status === 'superada') return ['', c.nota || 'Ya no aplica']; if (c.status === 'revertida') return ['fuera', 'Se regresó: ' + c.nota];
    if (c.no) return ['duda', 'En disputa: ' + c.si + ' a favor, ' + c.no + ' en contra']; const f = c.faltan === 1 ? 'Falta 1 confirmación' : 'Faltan ' + c.faltan + ' confirmaciones'; return ['', f + (!c.afuera ? (c.faltan === 1 ? ' de otro taller' : ', una de otro taller') : '') + (c.vence ? ', o se aplica el ' + fmt.date(c.vence) + ' si nadie se opone' : '')];
  };
  UI.correccionCard = function (c, after, conPlaca) {
    const [nivel, texto] = estado(c), abierta = c.status === 'abierta', manda = async (m, p, b, msg) => { if (await UI.act(() => Api.act(m, url(c) + p, b), msg)) after(); }, rev = UI.reviewer && !c.mine;
    return h('div', { class: 'lectura corr', 'data-nivel': nivel }, h('div', null, conPlaca ? h('a', { href: c.liga }, h('b', null, c.titulo)) : null, h('small', null, c.etiqueta + ' · ' + (c.mine ? 'propuesta tuya' : 'de ' + c.byName) + ' · ' + fmt.date(c.created))),
      h('p', { class: 'cambio' }, c.antes ? h('del', null, c.antes) : h('span', null, c.campo === 'pn' ? 'Agregar' : 'Sin dato'), h('span', { 'aria-hidden': 'true' }, '→'), h('span', { class: 'sr' }, 'cambia a'), c.despues ? h('b', null, c.despues) : h('b', null, 'Quitar: no es de este equipo')),
      h('p', { class: 'motivo' }, h('b', null, COMO[c.tipo] + (c.prueba ? ': ' : '')), c.tipo === 'enlace' && /^https?:\/\//.test(c.prueba) ? h('a', { href: c.prueba, target: '_blank', rel: 'noopener noreferrer nofollow' }, c.prueba) : c.prueba),
      c.foto ? h('button', { type: 'button', class: 'corr-ver', 'aria-label': 'Ampliar la foto de prueba', onclick: () => dialog({ title: 'Foto de prueba', wide: true, body: h('img', { class: 'doc-img', src: c.foto, alt: 'Foto de prueba' }) }) }, h('img', { src: c.foto, alt: 'Foto de prueba', loading: 'lazy' })) : null,
      h('p', { class: 'dicho' }, texto), c.motivos.map(x => h('p', { class: 'motivo' }, h('b', null, x.by + ': '), x.note)),
      abierta && !c.mine ? h('div', { class: 'voto', role: 'group', 'aria-label': 'Validar ' + c.etiqueta.toLowerCase() }, h('button', { type: 'button', class: 'btn si', 'aria-pressed': String(c.mio === true), onclick: () => manda('POST', '/voto', { ok: c.mio === true ? null : true }, c.mio === true ? 'Confirmación retirada' : 'Confirmado, gracias') }, icon('check', 18), 'Es correcto'),
        h('button', { type: 'button', class: 'btn no', 'aria-pressed': String(c.mio === false), onclick: async () => { if (c.mio === false) manda('POST', '/voto', { ok: null }, 'Rechazo retirado'); else if (await motivo('No es correcto', '¿Por qué?', 'Enviar', note => Api.act('POST', url(c) + '/voto', { ok: false, note }))) { toast('Enviado con tu motivo'); after(); } } }, icon('x', 18), 'No es correcto')) : null,
      abierta && c.mine ? h('div', { class: 'row row-tight' }, btn('Retirar', { small: true, on: () => manda('DELETE', '', undefined, 'Corrección retirada') })) : null,
      abierta && rev ? h('div', { class: 'corr-rev' }, h('span', { class: 'hint' }, 'Como revisor:'), h('button', { type: 'button', class: 'linkb', onclick: () => manda('POST', '/decidir', { ok: true }, 'Aplicada') }, 'Aplicar ya'), h('button', { type: 'button', class: 'linkb', onclick: async () => { if (await motivo('Rechazar la corrección', 'Motivo para quien la envió', 'Rechazar', note => Api.act('POST', url(c) + '/decidir', { ok: false, note }))) after(); } }, 'Rechazar')) : null,
      c.regresa ? h('div', { class: 'corr-rev' }, h('button', { type: 'button', class: 'linkb', onclick: async () => { if (await motivo('Regresar al dato anterior', '¿Por qué se regresa?', 'Regresar', note => Api.act('POST', url(c) + '/regresar', { note }))) { toast('Se regresó al dato anterior'); after(); } } }, 'Regresar a ' + (c.antes ? '«' + c.antes + '»' : 'como estaba'))) : null);
  };
  /* Correcciones de una placa: lo abierto a la vista y el historial plegado */
  UI.correcciones = async function (host, de, id, after) {
    let l; try { l = (await Api.get('/api/correcciones/' + de + '/' + enc(id))).items; } catch (e) { clear(host).append(h('p', { class: 'hint' }, e.message)); return; } if (!host.isConnected) return; clear(host); if (!l.length) return;
    const a = l.filter(c => c.status === 'abierta'), v = l.filter(c => c.status !== 'abierta'), lista = x => h('div', { class: 'lecturas' }, x.map(c => UI.correccionCard(c, after)));
    if (a.length) host.append(h('h2', { class: 'sec' }, 'Correcciones propuestas'), lista(a)); if (v.length) host.append(h('details', { class: 'corr-hist' }, h('summary', null, 'Historial de cambios (' + v.length + ')'), lista(v)));
  };
})();
