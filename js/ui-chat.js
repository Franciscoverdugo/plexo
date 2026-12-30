/* Lo que comparten todos los chats: responder, reaccionar, copiar, compartir, editar e insertar iconos. */
(function () {
  'use strict';
  const { h, clear, icon, iconBtn, toast, dialog } = UI, enc = encodeURIComponent;
  const REAC = [['👍', 'De acuerdo'], ['✅', 'Me funcionó'], ['🙏', 'Gracias'], ['🔥', 'Muy bueno'], ['😮', 'Sorpresa'], ['🤔', 'Tengo duda']];
  const ICONOS = ['👍', '👎', '👌', '🙌', '🙏', '💪', '👏', '👀', '😀', '😂', '😅', '😎', '🤔', '😮', '😢', '😡', '✅', '❌', '⚠️', '❓', '❗', '💡', '🔥', '⚡', '🔋', '🔌', '🔧', '🪛', '🔬', '📷', '📌', '🎉'];
  /* El portapapeles moderno pide https; en la red local se copia a la antigua */
  UI.copiar = async function (t, ok) {
    let si = false; try { await navigator.clipboard.writeText(t); si = true; } catch (e) { const d = document.querySelector('dialog[open]') || document.body, a = h('textarea', { readOnly: true, value: t, style: 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0', 'aria-hidden': 'true' }), f = document.activeElement; d.append(a); a.focus({ preventScroll: true }); a.select(); a.setSelectionRange(0, t.length); try { si = document.execCommand('copy'); } catch (x) { /* se avisa abajo */ } a.remove(); if (f && f.focus) f.focus({ preventScroll: true }); }
    toast(si ? ok || 'Copiado' : 'No se pudo copiar. Selecciona el texto y cópialo a mano.', si ? undefined : 'bad'); return si;
  };
  const local = () => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
  const corta = r => { let m = /^#\/comunidad\/hilo\/([\w-]+)(?:\/([\w-]+))?$/.exec(r); if (m) return 'h/' + m[1].slice(0, 10) + (m[2] ? '/' + m[2] : ''); m = /^#\/ficha\/([\w-]{6,40})$/.exec(r); return m ? 'f/' + m[1] : r; };
  /* Imagen para mandar: qué se pide, la pieza señalada y de qué placa es. Se entiende sin abrir nada. */
  UI.tarjeta = async function (o) {
    const W = 1080, H = 1080, M = 56, c = h('canvas', { width: W, height: H }), g = c.getContext('2d'), F = '"Barlow Semi Condensed", system-ui, sans-serif'; try { await Promise.all([document.fonts.load('700 60px "Barlow Semi Condensed"'), document.fonts.load('600 34px "Barlow Semi Condensed"')]); } catch (e) { /* se usa la letra del sistema */ }
    const lineas = (t, w, max) => { const l = []; let a = ''; for (const p of String(t).split(/\s+/)) { if (a && g.measureText(a + ' ' + p).width > w) { l.push(a); a = p; } else a = a ? a + ' ' + p : p; } l.push(a); if (l.length > max) { l.length = max; l[max - 1] = l[max - 1].replace(/.{2}$/, '…'); } return l; };
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; let y = M + 34;
    if (o.tipo) { g.font = '700 34px ' + F; const w = g.measureText(o.tipo).width; g.fillStyle = o.alerta ? '#d6281f' : '#ffd22e'; g.fillRect(M, y - 38, w + 32, 54); g.fillStyle = o.alerta ? '#fff' : '#111'; g.fillText(o.tipo, M + 16, y); y += 84; } else y += 26;
    g.fillStyle = '#111'; g.font = '700 60px ' + F; lineas(o.titulo, W - 2 * M, 3).forEach(l => { g.fillText(l, M, y); y += 66; }); y -= 26;
    const pie = 132, alto = H - pie - y, im = o.img; g.fillStyle = '#f1f1ef'; g.fillRect(0, y, W, alto);
    if (im) {
      const m = o.marca, s = m ? Math.min(im.naturalWidth, Math.max(m.w * 4.5, m.h * 4.5 * W / alto, im.naturalWidth * .22)) : 0, k = m ? W / s : Math.min(W / im.naturalWidth, alto / im.naturalHeight), cx = m ? m.at[0] : im.naturalWidth / 2, cy = m ? m.at[1] : im.naturalHeight / 2, X = v => W / 2 + (v - cx) * k, Y = v => y + alto / 2 + (v - cy) * k;
      g.save(); g.beginPath(); g.rect(0, y, W, alto); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(im, X(0), Y(0), im.naturalWidth * k, im.naturalHeight * k);
      if (m) { const w = m.w * k, a = m.h * k, x0 = X(m.at[0]) - w / 2, y0 = Y(m.at[1]) - a / 2; g.save(); g.translate(X(m.at[0]), Y(m.at[1])); g.rotate((m.ang || 0) * Math.PI / 180); g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeRect(-w / 2, -a / 2, w, a); g.lineWidth = 8; g.strokeStyle = '#ffd22e'; g.strokeRect(-w / 2, -a / 2, w, a); g.restore(); g.font = '700 36px ' + F; const t = m.t, tw = g.measureText(t).width + 28, tx = Math.max(8, Math.min(W - tw - 8, x0 - 4)), ty = Math.max(y + 8, y0 - 60); g.fillStyle = '#ffd22e'; g.fillRect(tx, ty, tw, 52); g.fillStyle = '#111'; g.fillText(m.t, tx + 14, ty + 39); }
      if (o.credito) { g.font = '500 22px ' + F; const t = 'Foto: ' + o.credito, w = g.measureText(t).width; g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(W - w - 24, y + alto - 36, w + 24, 36); g.fillStyle = '#333'; g.fillText(t, W - w - 12, y + alto - 11); } g.restore();
    }
    g.fillStyle = '#111'; g.fillRect(0, H - pie, W, pie); g.fillStyle = '#fff'; g.font = '700 42px ' + F; g.fillText(lineas(o.placa, W - 340, 1)[0], M, H - pie + (o.pn ? 60 : 80)); if (o.pn) { g.font = '500 30px ' + F; g.fillStyle = '#c9c9c4'; g.fillText('PN ' + o.pn, M, H - pie + 100); }
    g.font = '700 38px ' + F; g.fillStyle = '#fff'; const w = g.measureText('Plexo Electronics').width; g.fillText('Plexo Electronics', W - M - w, H - pie + 80); return c.toDataURL('image/jpeg', .9);
  };
  /* {ruta, texto, publica, placa, invita, tarjeta}. De una placa privada solo sale el enlace, nunca lo que se escribió. */
  UI.compartir = function (o) {
    const L = Idioma.t, url = location.origin + '/' + corta(o.ruta), que = o.publica && o.texto ? String(o.texto).replace(/\s+/g, ' ').trim().slice(0, 280) : '', t = que ? [que, o.placa ? L('Placa: ') + o.placa : '', '', L(o.invita || 'Míralo aquí:'), url].filter((x, i) => x || i === 2).join('\n') : url;
    const link = (href, ic, n, cls) => h('a', { class: 'btn' + (cls || ''), href, target: '_blank', rel: 'noopener noreferrer' }, icon(ic, 18), n), pic = h('div', { class: 'comp-img', hidden: true }), guarda = h('a', { class: 'btn', hidden: true, download: 'placalab.jpg' }, icon('download', 18), 'Guardar imagen'); let archivo = null;
    const mas = navigator.share ? h('button', { type: 'button', class: 'btn', onclick: () => navigator.share(archivo && navigator.canShare && navigator.canShare({ files: [archivo] }) ? { files: [archivo], text: t } : { text: t }).catch(() => {}) }, icon('compartir', 18), 'Más') : null;
    dialog({ title: o.titulo || 'Compartir', body: h('div', { class: 'form' }, pic, que ? h('p', { class: 'comp-t', translate: 'no' }, t) : h('input', { class: 'in', readOnly: true, value: url, 'aria-label': 'Enlace', onfocus: e => e.target.select() }),
      h('div', { class: 'comp-b' }, link('https://wa.me/?text=' + enc(t), 'chat', 'WhatsApp', ' btn-primary'), guarda, h('button', { type: 'button', class: 'btn', onclick: () => UI.copiar(t, que ? 'Mensaje copiado' : 'Enlace copiado') }, icon('copiar', 18), que ? 'Copiar mensaje' : 'Copiar enlace'), link('mailto:?subject=' + enc('Plexo Electronics: ' + L(o.asunto || 'conversación')) + '&body=' + enc(t), 'correo', 'Correo'), mas),
      h('p', { class: 'hint' }, o.publica ? 'Quien lo abra necesita entrar con su cuenta.' : 'Esta placa es privada: el enlace solo le abre a tu taller.', local() ? ' Por ahora el enlace solo funciona ' + (/^(localhost|127)/.test(location.hostname) ? 'en esta computadora.' : 'en tu red local. A quien esté fuera mándale la imagen.') : '')), actions: [{ label: 'Listo' }] });
    if (o.publica && o.tarjeta) Promise.resolve(o.tarjeta()).then(x => x && UI.tarjeta(x)).then(src => { if (!src) return; pic.append(h('img', { src, alt: 'Imagen para compartir: ' + que })); pic.hidden = guarda.hidden = false; guarda.href = src; const b = atob(src.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); archivo = new File([a], 'placalab.jpg', { type: 'image/jpeg' }); }).catch(() => { /* sin imagen: el mensaje basta */ });
  };
  /* Menú junto al botón; en el celular sube desde abajo */
  let cerrar = null;
  function abre(boton, dentro, etiqueta) {
    if (cerrar) { const era = cerrar.de === boton; cerrar(); if (era) return; }
    const m = h('div', { class: 'chat-menu', role: 'dialog', 'aria-label': etiqueta }, dentro), cel = innerWidth < 821, telon = cel ? h('div', { class: 'chat-telon' }) : null;
    if (telon) document.body.append(telon); document.body.append(m); m.classList.toggle('abajo', cel);
    if (!cel) { const r = boton.getBoundingClientRect(), w = m.offsetWidth, a = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; m.style.top = (r.top - a - 6 > 8 ? r.top - a - 6 : Math.min(innerHeight - a - 8, r.bottom + 6)) + 'px'; }
    const fuera = e => { if (!m.contains(e.target) && !boton.contains(e.target)) { if (telon) e.preventDefault(); cerrar(); } }, tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); boton.focus(); return; } if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const l = [...m.querySelectorAll('button')], i = l.indexOf(document.activeElement); e.preventDefault(); l[(i + (/Down|Right/.test(e.key) ? 1 : l.length - 1)) % l.length].focus(); }, va = () => cerrar && cerrar();
    cerrar = () => { m.remove(); if (telon) telon.remove(); document.removeEventListener('pointerdown', fuera, true); document.removeEventListener('keydown', tecla, true); removeEventListener('hashchange', va); removeEventListener('resize', va); cerrar = null; }; cerrar.de = boton;
    document.addEventListener('pointerdown', fuera, true); document.addEventListener('keydown', tecla, true); addEventListener('hashchange', va); addEventListener('resize', va); const p = m.querySelector('button'); if (p) p.focus({ preventScroll: true });
  }
  const tira = (id, r, react) => h('div', { class: 'reac-tira' }, REAC.map(([e, n]) => h('button', { type: 'button', title: n, 'aria-label': n, 'aria-pressed': String((r || []).some(x => x.yo && x.e === e)), onclick: () => { cerrar(); react(id, e); } }, e)));
  /* Botones de un mensaje. o: {id, c, reac, responder, reaccionar, texto, compartir, editar, borrar, resolver} */
  UI.chatAcciones = function (o) {
    const quien = o.c.mine ? 'tu mensaje' : o.c.byName || 'este mensaje', op = (ic, t, fn, cls) => fn ? h('button', { type: 'button', class: cls || null, onclick: () => { cerrar(); fn(); } }, icon(ic, 20), t) : null;
    return h('div', { class: 'acciones' }, iconBtn('reply', 'Responder a ' + quien, o.responder), iconBtn('cara', 'Reaccionar a ' + quien, e => abre(e.currentTarget, tira(o.id, o.reac, o.reaccionar), 'Reaccionar'), 'solo-pc'),
      iconBtn('dots', 'Más opciones de ' + quien, e => abre(e.currentTarget, [innerWidth < 821 ? tira(o.id, o.reac, o.reaccionar) : null, h('div', { class: 'chat-ops' }, innerWidth < 821 ? op('reply', 'Responder', o.responder) : null, op('copiar', 'Copiar texto', o.texto ? () => UI.copiar(o.texto) : null), op('compartir', 'Compartir', o.compartir), op('check', 'Esto lo resolvió', o.resolver), op('pencil', 'Editar', o.editar), op('alert', 'Reportar', Api.me && !o.c.mine && o.c.text && !o.c.lectura && o.publica ? () => UI.reportar(o.c) : null), op('trash', 'Borrar', o.borrar, 'peligro'))], 'Opciones del mensaje')));
  };
  UI.chatReacciones = (id, r, react) => r && r.length ? h('div', { class: 'reacs' }, r.map(x => h('button', { type: 'button', 'aria-pressed': String(x.yo), title: x.quien.join(', '), 'aria-label': x.e + ' ' + x.n + ': ' + x.quien.join(', '), onclick: () => react(id, x.e) }, h('span', null, x.e), x.n > 1 ? h('b', null, x.n) : null))) : null;
  /* Iconos para escribir: caen donde está el cursor */
  UI.chatIconos = txt => { let a = null; txt.addEventListener('blur', () => { a = [txt.selectionStart, txt.selectionEnd]; }); return iconBtn('cara', 'Agregar un icono', e => abre(e.currentTarget, h('div', { class: 'iconos' }, ICONOS.map(x => h('button', { type: 'button', 'aria-label': x, onclick: () => { cerrar(); const [i, f] = a || [txt.value.length, txt.value.length]; txt.setRangeText(x, i, f, 'end'); a = null; txt.dispatchEvent(new Event('input')); txt.focus(); } }, x))), 'Iconos')); };
  UI.chatSalta = (lista, id) => { const e = [...lista.querySelectorAll('[data-id]')].find(x => x.dataset.id === id || (x.dataset.ids || '').split(' ').includes(id)); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.classList.add('vista'); setTimeout(() => e.classList.remove('vista'), 1800); return true; };
  /* De una tarjeta con varias mediciones responde la primera; las demás también la encuentran */
  UI.chatId = c => { const l = c.meds || c.reads; return l ? l[0].id : c.id; }; UI.chatIds = c => (c.meds || c.reads || []).map(x => x.id).join(' ') || null;
  UI.chatTexto = c => { const l = c.meds || c.reads || (c.lectura ? [c.lectura] : null), m = c.marca || c.mark; if (l) return l.map(x => { const i = UI.readingInfo(x); return i.name + ': ' + i.text; }).join(', '); if (m) return m.kind === 'version' ? 'PN ' + m.payload.pn : 'Señaló ' + UI.markName(m.payload); return c.text || ''; };
  UI.chatMapa = l => { const m = new Map(); l.forEach(c => { m.set(c.id, c); (c.meds || c.reads || []).forEach(x => m.set(x.id, c)); }); return m; };
})();
