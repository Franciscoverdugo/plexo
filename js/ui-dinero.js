/* Ganancias (créditos de prueba) y simulador de negocio (supuestos, no pronósticos). */
(function () {
  'use strict';
  const { h, clear, icon, badge, fmt, empty } = UI;
  const NS = 'http://www.w3.org/2000/svg', DAY = 864e5;
  const s = (tag, attrs, ...kids) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); kids.forEach(k => k != null && el.append(k)); return el; };
  const tile = (label, value, text, cls) => h('div', { class: 'tile' + (cls ? ' ' + cls : '') }, h('span', null, label), h('strong', null, value), h('small', null, text));

  UI.views.ganancias = function (root) {
    root.className = 'page';
    const now = Date.now(), sales = Api.all('sales').sort((a, b) => b.date - a.date), bal = (Api.state && Api.state.balance) || { ready: 0, held: 0, refunded: 0 };
    const held = new Set(Api.all('cases').filter(c => UI.quality(c).hold).map(c => c.id));
    root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Ganancias'), h('p', { class: 'lead' }, 'Lo que te toca por los casos que resolviste y por las fichas que ayudaste a construir.'))),
      h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'Créditos de prueba, no dinero. '), 'Esta versión no cobra ni paga. Las cifras muestran cómo funcionaría el reparto si 1 crédito valiera 1 USD.')));
    if (!sales.length) {
      root.append(empty('coins', 'Todavía no hay ganancias', 'Hay dos formas de ganar: publicar un caso resuelto, o aportar puntos, lecturas y fotos aprobados a una ficha pública (recibes una parte de cada caso que se venda sobre ella). Aparecerán aquí cuando un colega desbloquee un caso.',
        h('a', { class: 'btn btn-primary', href: '#/crear' }, 'Documentar un caso'), h('a', { class: 'btn', href: '#/biblioteca' }, 'Aportar a una ficha')));
      return { title: 'Ganancias', nav: 'ganancias' };
    }
    root.append(h('div', { class: 'tiles' },
      tile('Disponible', fmt.credits(bal.ready), 'Pasó la espera de ' + Model.HOLD_DAYS + ' días. En el producto real se podría retirar.', 'tile-main'),
      tile('En espera', fmt.credits(bal.held), 'Cada pago espera ' + Model.HOLD_DAYS + ' días por si el comprador pide reembolso.'),
      tile('Reembolsado', fmt.credits(bal.refunded), 'Ventas devueltas: no se pagan.')));
    const blocked = [...new Set(sales.filter(x => held.has(x.caseId)).map(x => x.title))];
    if (blocked.length) root.append(h('p', { class: 'note warn' }, icon('alert', 18), h('span', null, h('b', null, 'Pagos retenidos por un reporte. '), 'Estos casos tienen un reporte de seguridad o de derechos sin resolver, así que lo que generan sigue en espera aunque pasen los ' + Model.HOLD_DAYS + ' días: ' + blocked.map(t => '«' + t + '»').join(', ') + '. Se libera cuando un revisor lo resuelva.')));
    root.append(h('h2', { class: 'sec' }, 'Por qué ganas'), h('div', { class: 'why' },
      h('div', null, h('span', null, 'Por resolver casos'), h('small', null, 'De cada venta, 60% es para autores (70% si el caso es «Destacado»). De esa parte, 70% va a quien resolvió el caso; todo, si nadie más construyó la ficha.')),
      h('div', null, h('span', null, 'Por construir fichas'), h('small', null, 'El otro 30% se reparte entre quienes aportaron la placa, puntos, lecturas, fotos y mejoras aprobados, según su peso. El detalle está en la pestaña «Aportes» de cada ficha.'))));
    const by = new Map();
    sales.forEach(x => { const r = by.get(x.caseId) || { title: x.title, n: 0, ref: 0, gross: 0, mine: 0 }; if (x.refunded) r.ref++; else { r.n++; r.gross += x.price; r.mine += x.author; } by.set(x.caseId, r); });
    root.append(h('h2', { class: 'sec' }, 'Ventas por caso'), h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, h('th', null, 'Caso'), h('th', { class: 'num' }, 'Ventas'), h('th', { class: 'num' }, 'Reembolsos'), h('th', { class: 'num' }, 'Pagado por compradores'), h('th', { class: 'num' }, 'Tu parte'))),
      h('tbody', null, [...by.values()].sort((a, b) => b.mine - a.mine).map(r => h('tr', null, h('td', null, r.title), h('td', { class: 'num' }, r.n), h('td', { class: 'num' }, r.ref), h('td', { class: 'num' }, fmt.credits(r.gross)), h('td', { class: 'num' }, h('b', null, fmt.credits(Math.round(r.mine * 100) / 100)))))))));
    root.append(h('h2', { class: 'sec' }, 'Movimientos'), h('ul', { class: 'moves' }, sales.slice(0, 40).map(x => {
      const free = x.date + Model.HOLD_DAYS * DAY, st = x.refunded ? ['Reembolsada', 'bad'] : held.has(x.caseId) ? ['Retenida por reporte', 'warn'] : now >= free ? ['Disponible', 'ok'] : ['En espera hasta el ' + fmt.date(free), 'ink'];
      const cs = Api.one('cases', x.caseId);
      return h('li', null, h('div', null, h('b', null, x.title), h('small', null, fmt.date(x.date) + ' · venta de ' + fmt.credits(x.price) + (cs ? (cs.mine ? ' · resolviste el caso' : ' · aportaste a la ficha') : ''))), h('div', { class: 'move-r' }, h('strong', { class: x.refunded ? 'struck' : '' }, fmt.credits(x.author)), badge(st[0], st[1])));
    })), sales.length > 40 ? h('p', { class: 'hint' }, 'Se muestran los 40 movimientos más recientes de ' + sales.length + '.') : null);
    return { title: 'Ganancias', nav: 'ganancias' };
  };

  /* ---------- Negocio ---------- */
  const SCEN = { Prudente: { signups: 150, growth: 5, convPro: 2.5, convShop: 0.3 }, Base: {}, Fuerte: { signups: 500, growth: 10, convPro: 5, convShop: 0.8 } };
  const GROUPS = [
    ['Crecimiento', [['signups', 'Registros nuevos en el primer mes', 10, 0, 100000], ['growth', 'Crecimiento mensual de registros (%)', 0.5, -20, 100], ['acquisition', 'Costo por conseguir cada registro (USD)', 0.25, 0, 100], ['months', 'Meses a simular', 1, 6, 60]]],
    ['Quién paga', [['convPro', 'Registros que contratan el plan Pro (%)', 0.1, 0, 100], ['convShop', 'Registros que contratan el plan Taller (%)', 0.1, 0, 100], ['churnPro', 'Bajas mensuales del plan Pro (%)', 0.5, 0, 100], ['churnShop', 'Bajas mensuales del plan Taller (%)', 0.5, 0, 100], ['churnFree', 'Usuarios gratis que dejan de entrar cada mes (%)', 1, 0, 100]]],
    ['Precios', [['pricePro', 'Plan Pro al mes (USD)', 1, 0, 1000], ['priceShop', 'Plan Taller al mes (USD)', 1, 0, 5000], ['priceCase', 'Precio medio de un caso (USD)', 0.5, 0, 50], ['casesPer100', 'Casos comprados al mes por cada 100 usuarios gratis', 0.5, 0, 500]]],
    ['Pago a autores', [['authorCase', 'Parte de cada caso vendido que va a autores (%)', 1, 0, 100], ['poolPro', 'Parte del ingreso Pro que va a autores (%)', 1, 0, 100], ['poolShop', 'Parte del ingreso Taller que va a autores (%)', 1, 0, 100]]],
    ['Costos', [['fixed', 'Costos fijos al mes (USD)', 50, 0, 1000000], ['reviews', 'Aportes revisados al mes', 5, 0, 100000], ['reviewCost', 'Costo de revisar cada aporte (USD)', 0.5, 0, 1000], ['feePct', 'Comisión del procesador de pagos (%)', 0.1, 0, 30], ['feeFix', 'Cuota fija por cobro (USD)', 0.05, 0, 5]]]
  ];
  const KEY = 'placalab-negocio';
  UI.views.negocio = function (root) {
    root.className = 'page';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
    const params = {};
    Object.keys(Model.BASE).forEach(k => { if (typeof saved[k] === 'number' && Number.isFinite(saved[k])) params[k] = saved[k]; });
    const scen = () => Object.keys(SCEN).find(n => { const a = Object.assign({}, Model.BASE, SCEN[n]), b = Object.assign({}, Model.BASE, params); return Object.keys(a).every(k => a[k] === b[k]); }) || '';
    const out = h('div'), seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Escenario' }), inputs = {};
    const store = () => { try { localStorage.setItem(KEY, JSON.stringify(params)); } catch (e) { /* sin almacenamiento local */ } };
    const drawSeg = () => { clear(seg); const cur = scen(); Object.keys(SCEN).forEach(n => seg.append(h('button', { type: 'button', 'aria-pressed': String(n === cur), onclick: () => { Object.keys(params).forEach(k => delete params[k]); Object.assign(params, SCEN[n]); Object.keys(inputs).forEach(k => { inputs[k].value = k in params ? params[k] : Model.BASE[k]; inputs[k].removeAttribute('aria-invalid'); }); store(); drawSeg(); drawOut(); } }, n))); if (!cur) seg.append(h('span', { class: 'seg-note' }, 'Personalizado')); };

    function chart(rows, key, title, note) {
      const W = 720, H = 220, L = 58, R = 12, T = 14, B = 26, n = rows.length, vals = rows.map(r => r[key]);
      const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = hi - lo || 1, y = v => T + (hi - v) / span * (H - T - B), bw = (W - L - R) / n;
      const g = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': title + '. ' + note });
      const step = Math.pow(10, Math.floor(Math.log10(span / 3))) || 1, tick = [1, 2, 5, 10].map(m => m * step).find(m => span / m <= 5) || step;
      for (let v = Math.ceil(lo / tick) * tick; v <= hi + 1e-9; v += tick) { g.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? 'axis0' : 'grid' })); const tx = s('text', { x: L - 8, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' }); tx.textContent = (v < -1e-9 ? '−' : '') + (Math.abs(v) >= 1000 ? fmt.num(Math.abs(v) / 1000) + ' mil' : fmt.num(Math.abs(v))); g.append(tx); }
      if (key === 'cash') {
        const pts = rows.map((r, i) => (L + bw * (i + .5)).toFixed(1) + ',' + y(r.cash).toFixed(1));
        g.append(s('polygon', { points: (L + bw * .5) + ',' + y(0) + ' ' + pts.join(' ') + ' ' + (L + bw * (n - .5)) + ',' + y(0), class: 'area' }), s('polyline', { points: pts.join(' '), class: 'line' }));
        const min = rows.reduce((a, r) => r.cash < a.cash ? r : a, rows[0]);
        if (min.cash < 0) { g.append(s('circle', { cx: L + bw * (min.m - .5), cy: y(min.cash), r: 4.5, class: 'dot' })); const tx = s('text', { x: Math.min(W - R - 4, Math.max(L + 4, L + bw * (min.m - .5))), y: Math.max(T + 10, y(min.cash) - 10), class: 'lbl', 'text-anchor': min.m > n * .7 ? 'end' : min.m < n * .2 ? 'start' : 'middle' }); tx.textContent = 'Punto más bajo: ' + fmt.usd0(min.cash) + ' (mes ' + min.m + ')'; g.append(tx); }
      } else rows.forEach((r, i) => { const v = r[key], a = y(Math.max(0, v)), b = y(Math.min(0, v)); g.append(s('rect', { x: (L + bw * i + bw * .14).toFixed(1), y: a, width: (bw * .72).toFixed(1), height: Math.max(1, b - a), rx: 2, class: v < 0 ? 'neg' : 'pos' })); });
      rows.forEach((r, i) => { if (r.m === 1 || r.m % (n > 30 ? 6 : 3) === 0) { const tx = s('text', { x: L + bw * (i + .5), y: H - 8, class: 'tick', 'text-anchor': 'middle' }); tx.textContent = r.m; g.append(tx); } });
      const read = h('p', { class: 'readout' }, note);
      const cursor = s('line', { y1: T, y2: H - B, class: 'cursor', visibility: 'hidden' }); g.append(cursor);
      const at = e => { const b = g.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.left) / b.width * W - L) / bw))), r = rows[i]; cursor.setAttribute('x1', L + bw * (i + .5)); cursor.setAttribute('x2', L + bw * (i + .5)); cursor.setAttribute('visibility', 'visible'); read.textContent = 'Mes ' + r.m + ': ingresos ' + fmt.usd0(r.revenue) + ' · autores ' + fmt.usd0(r.authors) + ' · costos ' + fmt.usd0(r.costs + r.fees) + ' · resultado ' + fmt.usd0(r.profit) + ' · caja ' + fmt.usd0(r.cash); };
      g.addEventListener('pointermove', at); g.addEventListener('pointerdown', at); g.addEventListener('pointerleave', () => { cursor.setAttribute('visibility', 'hidden'); read.textContent = note; });
      return h('figure', { class: 'fig' }, h('figcaption', null, title), g, read);
    }
    function drawOut() {
      const p = Model.project(params), L = p.last, n = p.rows.length, paid = p.rows.reduce((a, r) => a + r.authors, 0);
      clear(out).append(
        h('div', { class: 'tiles tiles-4' },
          tile('Deja de perder dinero', p.breakEven ? 'Mes ' + p.breakEven : 'No en ' + n + ' meses', p.breakEven ? 'Desde ese mes, cada mes cierra en positivo.' : 'Con estos supuestos no llega a sostenerse en el periodo.', 'tile-main'),
          tile('Caja necesaria', fmt.usd0(p.need), 'Lo máximo que hay que poner antes de recuperarlo.'),
          tile('Ingreso en el mes ' + n, fmt.usd0(L.revenue), fmt.num(L.pro + L.shop) + ' suscriptores de pago y ' + fmt.num(L.free) + ' gratis.'),
          tile('Pagado a autores', fmt.usd0(paid), 'Acumulado en ' + n + ' meses.')),
        chart(p.rows, 'profit', 'Resultado de cada mes (USD)', 'Barras hacia abajo: el mes pierde dinero. Pasa el cursor o toca para ver un mes.'),
        chart(p.rows, 'cash', 'Caja acumulada (USD)', 'Suma de todos los resultados hasta ese mes. Caja al final: ' + fmt.usd0(L.cash) + '.'),
        h('details', { class: 'hist' }, h('summary', null, 'Ver la tabla mes por mes'), h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, ['Mes', 'Registros', 'Pro', 'Taller', 'Ingresos', 'Autores', 'Costos y comisiones', 'Resultado', 'Caja'].map((x, i) => h('th', { class: i ? 'num' : '' }, x)))),
          h('tbody', null, p.rows.map(r => h('tr', null, h('td', null, r.m), [fmt.num(r.signups), fmt.num(r.pro), fmt.num(r.shop), fmt.usd0(r.revenue), fmt.usd0(r.authors), fmt.usd0(r.costs + r.fees), fmt.usd0(r.profit), fmt.usd0(r.cash)].map(x => h('td', { class: 'num' }, x)))))))));
    }
    const form = h('form', { class: 'assume', onsubmit: e => e.preventDefault() }, GROUPS.map(([title, rows]) => h('fieldset', null, h('legend', null, title), rows.map(([k, label, step, min, max]) => {
      const i = inputs[k] = h('input', { class: 'in', type: 'number', step, min, max, value: k in params ? params[k] : Model.BASE[k], inputmode: 'decimal', id: 'biz-' + k });
      i.addEventListener('input', () => { const v = Number(i.value); if (i.value === '' || !Number.isFinite(v) || v < min || v > max) { i.setAttribute('aria-invalid', 'true'); return; } i.removeAttribute('aria-invalid'); if (v === Model.BASE[k]) delete params[k]; else params[k] = k === 'months' ? Math.round(v) : v; store(); drawSeg(); drawOut(); });
      return h('div', { class: 'assume-row' }, h('label', { htmlFor: 'biz-' + k }, label), i);
    }))));
    root.append(h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Negocio'), h('p', { class: 'lead' }, 'Simulador para probar si el modelo se sostiene: suscripciones, venta de casos y pago a autores.'))),
      h('p', { class: 'note warn' }, icon('info', 18), h('span', null, h('b', null, 'Son supuestos, no pronósticos. '), 'Ningún número viene de usuarios reales. Cambia cada supuesto y mira qué tan sensible es el resultado antes de creerle a cualquier escenario.')),
      h('div', { class: 'biz' }, h('div', { class: 'biz-out' }, h('div', { class: 'row' }, h('span', { class: 'insp-label' }, 'Escenario'), seg), out), h('div', { class: 'biz-in' }, h('h2', { class: 'sec' }, 'Supuestos'), form)));
    drawSeg(); drawOut();
    return { title: 'Negocio', nav: 'negocio' };
  };
})();
