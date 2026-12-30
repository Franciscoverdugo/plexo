/* Carga masiva: muchos archivos de placa a la vez, con vista previa editable, avance real, pausa y reintento. Todo entra privado. */
(function () {
  'use strict';
  const { h, clear, icon, btn, badge, fmt, field, input, select, toast, AREAS } = UI;
  const COLS = ['archivo', 'numero_parte', 'nombre', 'fabricante', 'equipo', 'area', 'revision', 'etiquetas'], OK_EXT = /\.(kicad_pcb|brd|jpe?g|png|webp)$/i, MAX = 200;

  /* CSV con comillas, comas dentro de comillas, saltos de línea entre comillas y BOM */
  function parseCsv(text) {
    const rows = []; let row = [], cur = '', q = false;
    const s = String(text || '').replace(/^\ufeff/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === ';' && !s.slice(0, s.indexOf('\n') < 0 ? s.length : s.indexOf('\n')).includes(',')) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim())) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some(x => x.trim())) rows.push(row);
    if (!rows.length) throw new Error('El CSV está vacío.');
    const head = rows[0].map(x => UI.norm(x.trim()).replace(/\s+/g, '_'));
    if (!head.includes('archivo')) throw new Error('Al CSV le falta la columna «archivo». Descarga la plantilla para ver el formato.');
    return rows.slice(1).map(r => { const o = {}; head.forEach((k, i) => { if (COLS.includes(k)) o[k] = String(r[i] || '').trim().slice(0, 200); }); return o; }).filter(o => o.archivo);
  }
  UI.parseCsv = parseCsv;
  const template = () => UI.download('plantilla-placas.csv', '\ufeff' + COLS.join(',') + '\r\nplaca-principal.kicad_pcb,ABC-1234,"Control, versión 2",Fabricante,Variador de 5 HP,Industrial,B,"potencia, variador"\r\nfoto-tarjeta.jpg,XYZ-77,Tarjeta de entradas,Fabricante,PLC,Industrial,,\r\n', 'text/csv;charset=utf-8');

  UI.views.masiva = function (root) {
    root.className = 'page';
    const me = Api.me || {}, limit = me.limits && me.limits.placas;
    let items = [], running = false, paused = false, done = false, origin = 'desconocido', declared = false, confidential = false;
    const out = h('div');
    root.append(h('a', { class: 'back', href: '#/taller' }, icon('left', 18), 'Mi taller'),
      h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Carga masiva'), h('p', { class: 'lead' }, 'Sube muchas placas de una vez. Todas entran como privadas de tu taller; publicar cada ficha es un paso aparte, con revisión.'))), out);

    const base = n => n.replace(/\.[^.]+$/, '');
    function addFiles(list) {
      const have = new Set(items.map(i => i.file.name + '|' + i.file.size));
      let skipped = 0;
      [...list].forEach(f => {
        if (/\.csv$/i.test(f.name)) { readCsv(f); return; }
        if (f.name.startsWith('.') || have.has(f.name + '|' + f.size)) return;
        if (!OK_EXT.test(f.name)) { skipped++; return; }
        if (items.length >= MAX) return;
        items.push({ file: f, part: base(f.name), name: base(f.name), maker: '', vehicle: '', area: 'Otra', rev: '', tags: [], on: true, status: '', msg: '', id: '' });
      });
      if (skipped) toast(skipped + (skipped === 1 ? ' archivo se omitió' : ' archivos se omitieron') + ' por no ser .kicad_pcb, .brd, JPG, PNG o WebP.', 'bad');
      draw();
    }
    async function readCsv(f) {
      try {
        const rows = parseCsv(await f.text()), by = new Map(rows.map(r => [UI.norm(r.archivo), r])); let n = 0;
        items.forEach(i => { const r = by.get(UI.norm(i.file.name)) || by.get(UI.norm(base(i.file.name))); if (!r) return; n++; if (r.numero_parte) i.part = r.numero_parte.slice(0, 80); if (r.nombre) i.name = r.nombre.slice(0, 100); i.maker = (r.fabricante || '').slice(0, 80); i.vehicle = (r.equipo || '').slice(0, 120); i.rev = (r.revision || '').slice(0, 40); if (AREAS.includes(r.area)) i.area = r.area; i.tags = (r.etiquetas || '').split(',').map(t => t.trim().slice(0, 30)).filter(Boolean).slice(0, 12); });
        toast('CSV leído: ' + n + ' de ' + rows.length + ' renglones coinciden con un archivo elegido.' + (n < rows.length ? ' Elige primero los archivos y después el CSV.' : '')); draw();
      } catch (e) { UI.dialog({ title: 'No se pudo leer el CSV', body: e.message }); }
    }
    function issues(i) {
      const l = [], k = Ficha.key(i.part);
      if (k.length < 3) l.push(['bad', 'Falta el número de parte']);
      if (/\.(kicad_pcb|brd)$/i.test(i.file.name) ? i.file.size > 24 * 1048576 : i.file.size > 40 * 1048576) l.push(['bad', 'Archivo demasiado grande (' + fmt.size(i.file.size) + ')']);
      if (k.length >= 3 && items.some(o => o !== i && o.on && Ficha.key(o.part) === k)) l.push(['warn', 'Número repetido en este lote']);
      const dup = k.length >= 3 && Ficha.findDuplicate(Api.all('boards'), i.part);
      if (dup) l.push(['warn', 'Ya hay ficha pública: entra como copia privada']);
      if (k.length >= 3 && Api.all('boards').some(b => b.mine && Ficha.key(b.part) === k)) l.push(['warn', 'Tu taller ya tiene una placa con este número']);
      return l;
    }
    const blocked = i => issues(i).some(x => x[0] === 'bad');
    const picker = (multiple, dir, accept) => { const i = h('input', { type: 'file', hidden: true, multiple, accept }); if (dir) i.setAttribute('webkitdirectory', ''); i.addEventListener('change', () => { addFiles(i.files); i.remove(); }); document.body.append(i); i.click(); };

    function draw() {
      clear(out);
      if (done) return summary();
      const drop = h('div', { class: 'bulk-drop' }, icon('upload', 28), h('p', null, h('b', null, 'Elige los archivos o suéltalos aquí'), h('br'), 'Placas de KiCad (.kicad_pcb) o Eagle (.brd), o fotos JPG, PNG o WebP. Hasta ' + MAX + ' por lote.'),
        h('div', { class: 'row' }, btn('Elegir archivos', { kind: 'primary', on: () => picker(true, false, '.kicad_pcb,.brd,image/png,image/jpeg,image/webp,.csv') }), btn('Elegir una carpeta', { on: () => picker(true, true) })),
        h('p', { class: 'hint' }, 'Opcional: un CSV con los datos de cada archivo. ', h('button', { type: 'button', class: 'linkb', onclick: () => picker(false, false, '.csv,text/csv') }, 'Elegir CSV'), ' · ', h('button', { type: 'button', class: 'linkb', onclick: template }, 'Descargar plantilla')));
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer) addFiles(e.dataTransfer.files); });
      if (!running) out.append(drop);
      if (!items.length) return;
      const on = items.filter(i => i.on), ready = on.filter(i => !blocked(i) && i.status !== 'ok'), mine = Api.all('boards').filter(b => b.mine).length;
      const og = select(Object.keys(Model.ORIGIN).map(k => [k, Model.ORIGIN[k]]), origin, { disabled: running }), dc = h('input', { type: 'checkbox', checked: declared, disabled: running }), cf = h('input', { type: 'checkbox', checked: confidential, disabled: running });
      og.addEventListener('change', () => { origin = og.value; draw(); }); dc.addEventListener('change', () => { declared = dc.checked; }); cf.addEventListener('change', () => { confidential = cf.checked; });
      out.append(h('div', { class: 'bulk-opts' },
        h('div', { class: 'form' }, field('Origen de todo el lote', og, origin === 'desconocido' ? 'Sin origen comprobado solo sirven para uso privado. Podrás corregirlo después, placa por placa.' : 'Los detalles (licencia, enlace o permiso) se completan después en cada ficha.'), origin === 'propia' ? h('label', { class: 'check' }, dc, h('span', null, 'Declaro que estas fotos y archivos son míos.')) : null),
        h('label', { class: 'check' }, cf, h('span', null, h('b', null, 'Todo el lote es confidencial. '), 'Nunca se podrá publicar ni aportar desde estas placas. Versión de prueba sin cifrado: no la uses todavía con placas confidenciales reales.'))));
      if (limit && mine + ready.length > limit) out.append(h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'Tu plan guarda hasta ' + limit + ' placas '), 'y ya tienes ' + mine + '. Se subirán las que quepan; las demás quedarán marcadas para reintentar.')));
      const total = on.length, fin = on.filter(i => i.status === 'ok' || i.status === 'bad').length;
      if (running || fin) out.append(h('div', { role: 'status' }, h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(fin), 'aria-label': 'Avance de la carga' }, h('i', { style: 'width:' + (total ? Math.round(fin / total * 100) : 0) + '%' })),
        h('p', { class: 'hint' }, fin + ' de ' + total + ' · ' + on.filter(i => i.status === 'ok').length + ' listas · ' + on.filter(i => i.status === 'bad').length + ' con problema' + (paused ? ' · en pausa: se terminan las que ya iban' : ''))));
      const ST = { '': ['En espera', ''], read: ['Leyendo', 'warn'], up: ['Subiendo', 'warn'], ok: ['Lista', 'ok'], bad: ['Falló', 'bad'] };
      out.append(h('div', { class: 'tablewrap' }, h('table', { class: 'tbl bulk-tbl' },
        h('thead', null, h('tr', null, ['Subir', 'Número de parte', 'Nombre', 'Archivo', 'Revisión previa', 'Estado'].map(x => h('th', null, x)))),
        h('tbody', null, items.map(i => {
          const is = issues(i), lock = running || i.status === 'ok';
          const pn = input({ value: i.part, maxlength: 80, disabled: lock, 'aria-label': 'Número de parte de ' + i.file.name }), nm = input({ value: i.name, maxlength: 100, disabled: lock, 'aria-label': 'Nombre de ' + i.file.name });
          pn.addEventListener('change', () => { i.part = pn.value.trim(); draw(); }); nm.addEventListener('change', () => { i.name = nm.value.trim(); });
          const cb = h('input', { type: 'checkbox', checked: i.on, disabled: lock, 'aria-label': 'Subir ' + i.file.name }); cb.addEventListener('change', () => { i.on = cb.checked; draw(); });
          return h('tr', { class: i.on ? '' : 'skip' }, h('td', null, cb), h('td', null, pn), h('td', null, nm), h('td', null, i.file.name, h('small', null, h('br'), fmt.size(i.file.size))),
            h('td', null, h('div', { class: 'bulk-issues' }, is.length ? is.map(x => h('span', { class: x[0] }, (x[0] === 'bad' ? 'No se puede: ' : 'Aviso: ') + x[1])) : h('span', { class: 'ok' }, 'Sin problemas'))),
            h('td', null, i.on ? badge(ST[i.status][0], ST[i.status][1]) : badge('Omitida'), i.msg ? h('small', null, h('br'), i.msg) : null, i.id ? h('small', null, h('br'), h('a', { href: '#/ficha/' + encodeURIComponent(i.id) }, 'Abrir')) : null));
        })))));
      const failed = on.filter(i => i.status === 'bad');
      out.append(h('div', { class: 'row' },
        !running ? btn(fin ? 'Subir las que faltan (' + ready.filter(i => i.status !== 'bad').length + ')' : 'Subir ' + ready.length + (ready.length === 1 ? ' placa' : ' placas'), { kind: 'primary', icon: 'upload', disabled: !ready.filter(i => i.status !== 'bad').length, on: () => start(false) }) : btn(paused ? 'Continuar' : 'Pausar', { on: () => { paused = !paused; draw(); if (!paused) pump(); } }),
        !running && failed.length ? btn('Reintentar las ' + failed.length + ' que fallaron', { on: () => start(true) }) : null,
        !running && fin ? btn('Terminar y ver el resumen', { on: () => { done = true; draw(); } }) : null,
        !running ? btn('Vaciar la lista', { kind: 'quiet', on: () => { items = []; draw(); } }) : null));
    }

    let active = 0;
    function start(retry) { if (retry) items.forEach(i => { if (i.status === 'bad') { i.status = ''; i.msg = ''; } }); running = true; paused = false; draw(); pump(); }
    function pump() {
      if (!running || paused) return;
      const next = () => items.find(i => i.on && i.status === '' && !blocked(i));
      while (active < 2) { const i = next(); if (!i) break; active++; i.status = 'read'; one(i).finally(() => { active--; draw(); pump(); }); }
      if (!active && !next()) { running = false; Api.load().then(() => { UI.refreshChrome(); draw(); }, () => draw()); }
      draw();
    }
    async function one(i) {
      try {
        const r = await UI.files.readBoardFile(i.file); i.status = 'up'; draw();
        const b = await Api.post('/api/boards', { part: i.part, name: i.name || i.part, maker: i.maker, vehicle: i.vehicle, area: i.area, rev: i.rev, tags: i.tags, origin, declared: origin === 'propia' && declared, confidential, points: [], file: r.text ? { name: r.name, text: r.text } : { name: r.name, dataUrl: r.dataUrl } });
        i.status = 'ok'; i.id = b.id; i.msg = b.duplicate ? 'Copia privada: ya existe la ficha pública' : '';
      } catch (e) { i.status = 'bad'; i.msg = e.message || 'No se pudo subir'; if (e.data && e.data.limit) { items.forEach(o => { if (o.on && o.status === '') { o.status = 'bad'; o.msg = 'No cupo en tu plan'; } }); } if (e.status === 401) running = false; }
    }
    function summary() {
      const ok = items.filter(i => i.status === 'ok'), bad = items.filter(i => i.on && i.status === 'bad'), skip = items.filter(i => !i.on || (i.status === '' ));
      out.append(h('div', { class: 'tiles' }, h('div', { class: 'tile tile-main' }, h('span', null, 'Subidas'), h('strong', null, ok.length), h('small', null, 'Privadas de tu taller')), h('div', { class: 'tile' }, h('span', null, 'Con problema'), h('strong', null, bad.length), h('small', null, 'No se guardaron')), h('div', { class: 'tile' }, h('span', null, 'Omitidas'), h('strong', null, skip.length), h('small', null, 'Las desmarcaste o no se podían subir'))),
        ok.length ? [h('h2', { class: 'sec' }, 'Placas creadas'), h('ul', { class: 'docs' }, ok.map(i => h('li', null, icon('board', 22), h('span', { class: 'doc-name' }, h('b', null, i.part), h('small', null, i.file.name + (i.msg ? ' · ' + i.msg : ''))), h('a', { class: 'btn btn-s', href: '#/ficha/' + encodeURIComponent(i.id) }, 'Abrir'))))] : null,
        bad.length ? [h('h2', { class: 'sec' }, 'No se pudieron subir'), h('ul', { class: 'docs' }, bad.map(i => h('li', null, icon('alert', 22), h('span', { class: 'doc-name' }, h('b', null, i.file.name), h('small', null, i.msg)))))] : null,
        h('p', { class: 'hint' }, 'Siguiente paso: abre cada placa, completa su origen y sus puntos de medición. Cuando esté lista, envíala a revisión para publicarla.'),
        h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/biblioteca' }, 'Ir a la biblioteca'), bad.length ? btn('Volver para reintentar', { on: () => { done = false; draw(); } }) : null, btn('Subir otro lote', { on: () => { items = []; done = false; draw(); } })));
    }
    draw();
    return { title: 'Carga masiva', nav: 'taller', cleanup: () => { paused = true; running = false; } };
  };
})();
