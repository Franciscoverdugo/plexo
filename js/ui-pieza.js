/* Modo pieza: el componente solo, dibujado limpio, con sus terminales y su hoja de datos. Para entenderlo sin depender de la foto. */
(function () {
  'use strict';
  const { h, clear, icon, btn } = UI;
  /* Una sola hilera larga se pone de pie: así los nombres se leen derechos */
  UI.dePie = geo => { if (geo.pins.length > 6) { const L = UI.packLayout(geo), k = L[0].k; if ('tb'.includes(k) && L.every(p => p.k === k)) { geo.rot = ((geo.rot || 0) + 1) % 4; geo.dePie = true; } } return geo; };
  /* o: t, what, pack, pic, tipo, geo, info(Map), canal, sheet { url, de }, valores(pin) → [[etiqueta, texto]], medir(pin), foto(pin), editar(), origen { t, href }, hoja: abrir en la hoja */
  UI.pieza = async function (o) {
    const on = new Set(), datos = () => Simbolo.datos(o.datos, trans.length); let sel = null, canal = Simbolo.limpia(o.canal), visor = null; const formas = o.pack ? await UI.formas().catch(() => []) : [], f = formas.find(x => x.l === o.pack), geo = o.geo && Object.assign({}, o.geo), web = o.sheet && /^https:\/\//.test(o.sheet.url || '') ? o.sheet : null;
    if (geo) UI.dePie(geo);
    const L = (geo ? UI.packLayout(geo).slice() : [...o.info.values()].filter(p => p.name).map(p => ({ n: String(p.pin), name: p.name }))).sort((a, b) => a.n.localeCompare(b.n, 'en', { numeric: true })), trans = Simbolo.de(L.map(p => ({ pin: p.n, name: p.name }))); if (canal.length !== trans.length) canal = Simbolo.deTexto(o.what, trans.length);
    const bloq = trans.length ? null : Simbolo.bloque(L.map(p => ({ pin: p.n, name: p.name }))), conSim = !!(trans.length || bloq);
    const de = n => trans.map((t, i) => { const r = ['G', 'S', 'D'].find(k => t[k].includes(n)); return r ? { t, r, c: canal[i] || '' } : null; }).find(Boolean) || null;
    const lienzo = h('div', { class: 'pieza-dib' }), sim = h('div', { class: 'pieza-sim' }), pie = h('div', { class: 'pieza-pin', 'aria-live': 'polite' }), d = h('dialog', { class: 'dlg pieza' + (conSim ? ' con-sim' : ''), 'aria-labelledby': 'pieza-t' }), sale = fn => { d.close(); if (fn) fn(); };
    const dibuja = () => {
      const y = [cuerpo.scrollTop, lienzo.scrollLeft]; if (geo) clear(lienzo).append(UI.packDraw({ name: o.t, geo, sel, value: () => null, onPin: n => pon(n) }));
      if (trans.length) { clear(sim).append(UI.simboloDibuja(trans, canal, sel, n => pon(n), { on, datos: datos(), cambia: dibuja })); if (!canal) sim.append(h('p', { class: 'hint' }, web ? 'Falta saber si es canal N o P. Abre su hoja de datos y lo buscamos ahí.' : 'Falta saber si es canal N o P. Lo dice su hoja de datos.')); } if (bloq) { const x = (sim.firstChild || {}).scrollLeft || 0; clear(sim).append(UI.bloqueDibuja(bloq, o.t, sel, n => pon(n))); sim.firstChild.scrollLeft = x; if (bloq.nc.length) sim.append(h('p', { class: 'hint' }, 'Sin conexión: ' + bloq.nc.join(', '))); } [cuerpo.scrollTop, lienzo.scrollLeft] = y;
    };
    function pon(n) { sel = n; dibuja(); pinta(); const p = L.find(x => x.n === n); if (visor) visor.marca(p ? UI.pinCorto(p.name) : ''); if (vista === 'pines' && !conSim) { const e = lienzo.querySelector('.paq-pin.on'); if (e) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
    function pinta() {
      clear(pie); if (vista === 'hoja' && L.length && L.length <= 120) { const t = h('div', { class: 'pieza-tira', role: 'group', 'aria-label': 'Buscar un pin en la hoja' }, L.map(p => h('button', { type: 'button', 'aria-pressed': String(p.n === sel), onclick: () => { const x = t.scrollLeft; pon(p.n); const q = pie.querySelector('.pieza-tira'); if (q) q.scrollLeft = x; } }, h('small', null, p.n), p.name ? UI.pinCorto(p.name) : ''))); pie.append(t); }
      const i = L.findIndex(p => p.n === sel), p = L[i]; pie.hidden = !L.length || vista === 'valores'; if (vista === 'valores') return; if (!p) { if (vista === 'pines') pie.append(h('p', { class: 'hint' }, 'Toca una terminal para ver qué es.')); return; }
      const x = o.info.get(p.n) || {}, q = de(p.n), dice = x.que || '', gen = dice ? '' : q ? Simbolo.QUE[q.r] : Pines.que(p.name, o.t + ' ' + (o.what || '')), v = o.valores ? o.valores(p.n) : [], pr = q && vista === 'pines' ? Simbolo.prueba(q.t, q.c) : null;
      if (vista === 'hoja') { pie.append(h('div', { class: 'pieza-linea' }, h('p', null, h('b', null, 'Pin ' + p.n + (p.name ? ' · ' + UI.pinCorto(p.name) : '')), h('small', null, dice || gen || '')), o.medir ? btn('Medir este pin', { small: true, icon: 'pencil', on: () => sale(() => o.medir(p.n)) }) : null)); return; }
      pie.append(h('div', { class: 'pieza-cual' }, UI.iconBtn('left', 'Terminal anterior', () => pon(L[(i - 1 + L.length) % L.length].n)), h('div', null, h('b', null, 'Pin ' + p.n + (p.name ? ' · ' + UI.pinCorto(p.name) : '')), h('small', null, dice || gen || (p.name ? 'Sin explicación todavía' : 'Todavía no tiene nombre'))), UI.iconBtn('right', 'Terminal siguiente', () => pon(L[(i + 1) % L.length].n))),
        pr && q.r !== 'G' ? h('p', { class: 'pieza-diodo' }, 'En modo diodo: punta roja en ', h('b', { translate: 'no' }, pr.roja), ' y negra en ', h('b', { translate: 'no' }, pr.negra), ' debe marcar su diodo interno. Al revés, OL. Ya montado en la placa puede cambiar.') : pr ? h('p', { class: 'pieza-diodo' }, 'Con la placa apagada, no debe estar en corto con ', h('b', { translate: 'no' }, q.t.n.S), ' ni con ', h('b', { translate: 'no' }, q.t.n.D), '.') : null,
        v.length ? h('p', { class: 'pieza-val' }, v.map(([k, t]) => h('span', null, k + ' ', h('b', null, t)))) : null,
        h('div', { class: 'chip-dos' }, o.medir ? btn('Medir este pin', { kind: 'primary', icon: 'pencil', on: () => sale(() => o.medir(p.n)) }) : null, o.foto ? btn('Ver en la foto', { icon: 'lugar', on: () => sale(() => o.foto(p.n)) }) : null));
    }
    const T = Pines.tipo(o.tipo), dato = (k, ...v) => h('div', null, h('dt', null, k), h('dd', null, v)); let vista = web && (o.hoja || !L.length) ? 'hoja' : 'pines';
    const cuerpo = h('div', { class: 'pieza-cuerpo' }, conSim ? sim : null, geo ? lienzo : conSim ? null : h('div', { class: 'pieza-sin' }, h('p', null, 'Todavía no sabemos qué encapsulado tiene.'), o.editar ? btn('Elegir su encapsulado', { kind: 'primary', icon: 'chip', on: () => sale(o.editar) }) : null),
      geo && geo.dePie ? h('p', { class: 'hint' }, 'Dibujado de pie para leer los nombres. El orden es el mismo que en la placa.') : null,
      h('dl', { class: 'pieza-datos' }, L.length ? dato('Terminales', String(L.length)) : null, o.pack ? dato('Encapsulado', f ? UI.formPic(f) : null, h('span', null, o.pack, f && f.s ? h('small', null, f.s) : null)) : null,
        !web && o.editar ? dato('Hoja de datos', h('button', { type: 'button', class: 'linkb', onclick: () => sale(o.editar) }, 'Agregar enlace')) : null,
        T ? [dato('Qué hace', T[0]), dato('Polaridad', T[1]), dato('Cómo probarla', T[2])] : null),
      o.origen ? h('p', { class: 'hint' }, o.origen.t + ' ', o.origen.href ? h('a', { href: o.origen.href, onclick: () => sale() }, 'Ver en el catálogo') : null) : null,
      T || L.some(p => p.name && !(o.info.get(p.n) || {}).que) ? h('p', { class: 'hint' }, 'Las explicaciones son generales. El dato exacto está en la hoja del fabricante.') : null);
    const hoja = h('div', { class: 'pieza-hoja' }), vals = h('div', { class: 'pieza-cuerpo pieza-vals' }), tabs = web ? h('div', { class: 'pieza-tabs', role: 'group', 'aria-label': 'Qué quieres ver' }) : null;
    /* La hoja se baja solo cuando se pide verla */
    function ver(k) {
      vista = k; cuerpo.hidden = k !== 'pines'; hoja.hidden = k !== 'hoja'; vals.hidden = k !== 'valores'; if (tabs) clear(tabs).append(...[['pines', conSim ? 'Esquema y pines' : 'Pines'], ...(vals.firstChild ? [['valores', 'Valores']] : []), ['hoja', 'Hoja de datos']].map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === k), onclick: () => ver(v) }, t))); pinta();
      if (k !== 'hoja' || visor) return; const enl = h('a', { class: 'visor-de', href: web.url, target: '_blank', rel: 'noopener noreferrer' }, web.de || new URL(web.url).hostname.replace(/^www\./, ''));
      if (!Api.me) { visor = { marca() {}, para() {} }; hoja.append(h('div', { class: 'visor-msj' }, h('p', null, 'Con tu cuenta la ves aquí, con cada pin marcado.'), h('div', { class: 'row' }, btn('Crear cuenta o entrar', { kind: 'primary', on: () => UI.pideCuenta('') }), h('a', { class: 'btn', href: web.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrirla en su sitio')))); return; }
      visor = UI.visorHoja({ url: web.url, nombres: L.map(p => UI.pinCorto(p.name)), n: L.length, enlace: enl, listo: x => { if (trans.length) { if (!canal) canal = Simbolo.canales(x.pz, trans); if (canal && !datos()) o.datos = HojaDatos.fet(x.pz, trans, canal); dibuja(); } } }); const p = L.find(x => x.n === sel); if (p) visor.marca(UI.pinCorto(p.name)); hoja.append(visor.el); visor.abre();
    }
    d.append(h('div', { class: 'pieza-head' }, o.pic ? h('img', { src: o.pic, alt: 'Así se ve en la placa' }) : null, h('div', null, h('h2', { id: 'pieza-t' }, o.t), h('small', null, String(o.what || '').split(' · ').map(x => Idioma.t(x)).join(' · '))), UI.iconBtn('x', 'Cerrar', () => sale())), ...(tabs ? [tabs] : []), cuerpo, vals, hoja, pie);
    d.addEventListener('close', () => { if (visor) visor.para(); d.remove(); }); d.addEventListener('click', e => { if (e.target === d) sale(); }); dibuja(); document.body.append(d); d.showModal(); ver(vista); cuerpo.scrollTop = 0; if (web) Api.get('/api/valores?hoja=' + encodeURIComponent(web.url)).then(r => { if (!d.open || !r.valores || !r.valores.items.length) return; vals.append(UI.valoresHoja(r.valores)); ver(vista); }).catch(() => {}); UI.mide('pieza');
  };
})();
