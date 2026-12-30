/* Base de la interfaz: creación segura de nodos, iconos, formato, diálogos, avisos y saldo. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'open', 'required', 'multiple', 'readOnly', 'htmlFor', 'tabIndex']);

  /* Todo texto entra como nodo de texto: nunca se interpreta como HTML. */
  function add(el, kids) {
    kids.flat(Infinity).forEach(k => { if (k == null || k === false || k === true) return; el.appendChild(k.nodeType ? k : document.createTextNode(String(k))); });
    return el;
  }
  /* append que ignora null y false y aplana listas: así un trozo condicional nunca pinta «null» */
  function safeAppend(...kids) { add(this, kids); }
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    el.append = safeAppend;
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (PROPS.has(k)) el[k] = v;
      else if (k === 'href') { if (/^(#|https?:\/\/|\/api\/(docs|notas)\/)/.test(v)) el.setAttribute('href', v); }
      else el.setAttribute(k, v === true ? '' : v);
    }
    return add(el, kids);
  }
  const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };

  const ICONS = {
    carpeta: 'M3 6h6l2 3h10v10H3z',
    search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
    recuadro: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4', espejo: 'M12 3v18M8 7l-5 5 5 5zM16 7l5 5-5 5z', mano: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', chip: 'M7 4h10v16H7zM3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4', tierra: 'M12 4v8M5 12h14M8 16h8M10.5 20h3', girar: 'M19 12a7 7 0 1 1-2-5M17 3v4h-4',
    lugar: 'M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5',
    ojo: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5',
    persona: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7',
    dots: 'M12 5v.01M12 12v.01M12 19v.01', camara: 'M4 8h4l1.500-3h5L16 8h4v11H4zM12 10a3.500 3.500 0 1 0 0 7a3.500 3.500 0 0 0 0-7',
    send: 'M12 20V5M5 12l7-7 7 7', reply: 'M10 6l-6 6 6 6M4 12h9a7 7 0 0 1 7 7', chat: 'M4 5h16v11H11l-5 4v-4H4z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    cara: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM9 10v.01M15 10v.01M8.500 14c1.700 2.300 5.300 2.300 7 0', compartir: 'M12 15V4M8 7.500L12 3.500l4 4M6 11H5v9h14v-9h-1', copiar: 'M9 8h10v12H9zM6 16H5V4h10v1', correo: 'M4 6h16v12H4zM4 7l8 6 8-6',
    check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
    file: 'M7 3h7l4 4v14H7zM14 3v4h4',
    alert: 'M12 4l9 16H3zM12 10v5M12 17.5v.5',
    clock: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8v4.5l3 2',
    cases: 'M9 6h11M9 12h11M9 18h11M4.5 6h.5M4.5 12h.5M4.5 18h.5',
    board: 'M4 5h16v14H4zM8 9h4v4H8zM15 9v6M8 16h4',
    pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
    coins: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 7.5v9M14.6 10c-.5-1.3-4.8-1.5-4.8.6c0 2 5 .8 5 3c0 1.9-4.4 1.7-5.2.2',
    chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
    sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    target: 'M12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 0 0 0-3z',
    vote: 'M12 19V6M6 12l6-6 6 6',
    external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    info: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 11v5M12 7.6v.4'
  };
  function icon(name, size) {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 20); s.setAttribute('height', size || 20);
    s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico');
    p.setAttribute('d', ICONS[name] || ''); s.append(p); return s;
  }

  const nf = (o) => new Intl.NumberFormat(Idioma.loc, o);
  const fmt = {
    credits: n => (Math.round(n * 100) / 100) + (Number(n) === 1 ? ' crédito' : ' créditos'),
    usd: n => 'USD ' + nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n),
    usd0: n => (n < 0 ? '−' : '') + 'USD ' + nf({ maximumFractionDigits: 0 }).format(Math.abs(Math.round(n))),
    num: n => nf({ maximumFractionDigits: 0 }).format(Math.round(n)),
    date: ms => new Intl.DateTimeFormat(Idioma.loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms)),
    size: b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'
  };
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* Controles */
  function btn(label, opt = {}) {
    const b = h('button', { type: opt.type || 'button', class: 'btn' + (opt.kind ? ' btn-' + opt.kind : '') + (opt.small ? ' btn-s' : '') + (opt.cls ? ' ' + opt.cls : ''), onclick: opt.on, disabled: opt.disabled, title: opt.title, 'aria-label': opt.aria },
      opt.icon && icon(opt.icon, 18), label && h('span', null, label));
    return b;
  }
  const iconBtn = (name, label, on, cls) => h('button', { type: 'button', class: 'ibtn' + (cls ? ' ' + cls : ''), 'aria-label': label, title: label, onclick: on }, icon(name));
  const badge = (text, kind) => h('span', { class: 'badge' + (kind ? ' badge-' + kind : '') }, text);
  let fid = 0;
  function field(label, control, hint) {
    const id = control.id || (control.id = 'f' + (++fid));
    return h('div', { class: 'field' }, h('label', { htmlFor: id }, label), control, hint && h('p', { class: 'hint' }, hint));
  }
  const input = (attrs) => h('input', Object.assign({ class: 'in', type: 'text', autocomplete: 'off' }, attrs));
  const area = (attrs) => h('textarea', Object.assign({ class: 'in', rows: 3 }, attrs));
  function select(options, value, attrs) {
    return h('select', Object.assign({ class: 'in' }, attrs), options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, t); }));
  }
  function empty(iconName, title, text, ...actions) {
    return h('div', { class: 'empty' }, icon(iconName, 28), h('h2', null, title), text && h('p', null, text), actions.length ? h('div', { class: 'row' }, actions) : null);
  }

  /* Avisos */
  function toast(msg, kind) {
    const host = document.getElementById('toasts'); if (!host) return;
    const t = h('div', { class: 'toast' + (kind ? ' toast-' + kind : '') }, kind === 'bad' ? icon('alert', 18) : icon('check', 18), h('span', null, msg));
    host.replaceChildren(t); setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 3600);
  }

  /* Diálogo modal nativo: atrapa el foco y cierra con Esc. Devuelve el valor del botón elegido. */
  function dialog({ title, body, actions, wide }) {
    return new Promise(done => {
      let result = null;
      const d = h('dialog', { class: 'dlg' + (wide ? ' dlg-wide' : ''), 'aria-labelledby': 'dlg-t' });
      const close = v => { result = v; d.close(); };
      const foot = h('div', { class: 'dlg-foot' }, (actions || [{ label: 'Cerrar' }]).map(a => btn(a.label, {
        kind: a.kind, icon: a.icon, on: async () => { if (a.before) { const r = await a.before(); if (r === false) return; close(r === undefined ? a.value : r); } else close(a.value); }
      })));
      d.append(h('div', { class: 'dlg-head' }, h('h2', { id: 'dlg-t' }, title), iconBtn('x', 'Cerrar', () => close(null))), h('div', { class: 'dlg-body' }, typeof body === 'string' ? h('p', null, body) : body), foot);
      d.de = location.hash; d.addEventListener('close', () => { d.remove(); done(result); });
      d.addEventListener('click', e => { if (e.target === d) close(null); });
      document.body.append(d); d.showModal();
    });
  }
  const confirm = (title, text, ok, danger, no) => dialog({ title, body: text, actions: [{ label: no || 'Cancelar' }, { label: ok || 'Aceptar', kind: danger ? 'danger' : 'primary', value: true }] });

  /* Archivos */
  function pickFile(accept) {
    if (UI.pideCuenta && UI.pideCuenta('foto')) return Promise.resolve(null);
    return new Promise(ok => {
      const i = h('input', { type: 'file', accept, hidden: true });
      i.addEventListener('change', () => { ok(i.files[0] || null); i.remove(); });
      i.addEventListener('cancel', () => { ok(null); i.remove(); });
      document.body.append(i); i.click();
    });
  }
  const readAs = (file, how) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(new Error('No se pudo leer el archivo')); r[how](file); });
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* Créditos de prueba y acceso a casos: lo decide el servidor */
  const act = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg); UI.refreshChrome(); return true; } catch (e) { toast(e.message || 'No se pudo completar la acción.', 'bad'); return false; } };
  const gratis = () => !Api.state || Api.state.gratis !== false;
  const Wallet = {
    get credits() { const m = Api.me; return m && Number.isFinite(m.credits) ? m.credits : 0; },
    has: c => !c.locked,
    bought: c => !!Api.state && Api.state.unlocked.includes(c.id),
    unlock: c => Api.act('POST', '/api/cases/' + encodeURIComponent(c.id) + '/unlock'),
    refund: c => Api.act('POST', '/api/cases/' + encodeURIComponent(c.id) + '/refund')
  };

  const SYSTEMS = ['Alimentación', 'Sensores', 'Entradas y salidas', 'Potencia', 'Comunicación', 'Control y lógica', 'Encendido', 'Inyección', 'Inmovilizador', 'Otro'];
  const AREAS = ['Teléfonos y tabletas', 'Computadoras', 'Consolas', 'Automotriz', 'Industrial', 'Embebidos y MCU', 'Otra'];
  const areaOf = x => x && AREAS.includes(x.area) ? x.area : 'Otra';
  const TOOLS = ['Multímetro, volts CD', 'Multímetro, ohms, sin alimentación', 'Multímetro, prueba de diodo', 'Multímetro, continuidad', 'Osciloscopio', 'Fuente de banco', 'Inspección visual'];

  window.UI = { gratis, safeAppend, h, add, clear, icon, fmt, norm, btn, iconBtn, badge, field, input, area, select, empty, toast, dialog, confirm, pickFile, readAs, download, Wallet, act, SYSTEMS, TOOLS, AREAS, areaOf, views: {}, refreshChrome() {} };
})();
