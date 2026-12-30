/* El esquema de una pieza, dibujado. Un MOSFET se puede encender para ver por dónde pasa la corriente; cualquier otro chip se dibuja con sus pines ordenados por función.
   Cada terminal se toca y dice a qué pines va. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] != null) e.setAttribute(x, a[x]); k.flat().forEach(c => c != null && e.append(c)); return e; }, h = UI.h;
  const L = (d, c) => s('path', { d, class: c }), L10 = (es, en) => Idioma.en ? en : es, une = l => l.length > 1 ? l.slice(0, -1).join(', ') + L10(' y ', ' and ') + l.at(-1) : l[0];
  /* Junto al símbolo hay poco lugar: 5 a 8 */
  const corto = l => l.length > 2 && l.every((n, i) => !i || Number(n) === Number(l[i - 1]) + 1) ? l[0] + L10(' a ', ' to ') + l.at(-1) : l.length > 3 ? l.slice(0, 3).join(', ') + '…' : une(l);
  const pines = l => (l.length > 1 ? L10('pines ', 'pins ') : 'pin ') + (l.length > 4 ? l.slice(0, 3).join(', ') + L10(' y ', ' and ') + (l.length - 3) + L10(' más', ' more') : une(l));
  const toca = (e, va) => { e.addEventListener('click', va); e.addEventListener('keydown', k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); va(); } }); return e; };
  /* Tocar otra vez la misma terminal pasa al siguiente de sus pines */
  const sigue = (P, sel, onPin) => () => onPin(P[(P.indexOf(sel) + 1) % P.length]);
  /* En canal P la fuente va arriba, como en las hojas de los fabricantes */
  function uno(t, c, sel, onPin, on) {
    const [ar, ab] = c === 'P' ? ['S', 'D'] : ['D', 'S'], g = s('svg', { viewBox: '-78 -34 340 322', class: 'sim-svg' + (on ? ' prende' : ''), role: 'group', 'aria-label': 'Transistor ' + (t.i || '') });
    const nodo = (r, hilos, x, y, tx, ty, an) => {
      const P = t[r], si = P.includes(sel), e = s('g', { class: 'sim-t' + (si ? ' on' : ''), role: 'button', tabindex: 0, 'aria-pressed': String(si), 'aria-label': t.n[r] + ', ' + pines(P) });
      e.append(s('rect', { class: 'toque', ...(r === 'G' ? { x: -78, y: 84, width: 118, height: 92 } : { x: 128, y: y < 120 ? -34 : 212, width: 134, height: 62 }) }), ...hilos.map(d => L(d)), s('circle', { cx: x, cy: y, r: 7 }), s('text', { class: 'sim-n', x: tx, y: ty, 'text-anchor': an }, t.n[r]), s('text', { class: 'sim-p', x: tx, y: ty + 26, 'text-anchor': an }, P.length > 1 ? corto(P) : pines(P)));
      return toca(e, sigue(P, sel, onPin));
    };
    /* El cuerpo se une a la fuente: arriba en P, abajo en N. La flecha entra en N y sale en P. */
    const fijo = s('g', { class: 'sim-f' }, L('M106 82V106M106 118V142M106 154V178'), c ? [L(c === 'P' ? 'M106 130H150V94' : 'M106 130H150V166'), L(c === 'P' ? 'M138 130L122 122V138Z' : 'M110 130L126 122V138Z', 'lleno'), L('M150 62H192V118M150 198H192V140M180 118H204'), L('M192 118L180 140H204Z', 'lleno'), s('circle', { class: 'lleno', cx: 150, cy: 62, r: 4 }), s('circle', { class: 'lleno', cx: 150, cy: 198, r: 4 })] : null);
    g.append(nodo(ar, ['M106 94H150V10'], 150, 3, 168, 2, 'start'), nodo(ab, ['M106 166H150V250'], 150, 257, 168, 246, 'start'), nodo('G', ['M94 88V172M94 130H12'], 5, 130, -8, 128, 'end'), fijo);
    if (on) g.append(L('M150 14V94H106V166H150V248', 'sim-va')); return g;
  }
  /* Lo que se espera medir en cada estado, con los números de su hoja cuando los hay */
  function dice(t, c, on, d, i) {
    const { G, S, D } = t.n, v = d && d.vth && d.vth[i], ar = c === 'P' ? L10('abajo', 'below') : L10('arriba', 'above');
    if (!on) return L10(`Con ${G} al mismo voltaje que ${S} no conduce. Si con carga ${D} y ${S} miden igual, revisa si está en corto.`, `With ${G} at the same voltage as ${S} it does not conduct. If ${D} and ${S} read the same under load, check for a short.`);
    return (v ? L10(`Empieza a encender cuando ${G} está entre ${v[0]} y ${v[1]} V ${ar} de ${S}. `, `It starts to turn on when ${G} is ${v[0]} to ${v[1]} V ${ar} ${S}. `) : L10(`Enciende cuando ${G} está varios volts ${ar} de ${S}. `, `It turns on when ${G} is a few volts ${ar} ${S}. `)) + L10(`Ya encendido, ${D} y ${S} miden casi lo mismo.`, `Once on, ${D} and ${S} read almost the same.`);
  }
  const aguanta = (t, d, i) => { const l = []; if (d && d.vds) l.push(L10(`${d.vds[i]} V entre ${t.n.D} y ${t.n.S}`, `${d.vds[i]} V between ${t.n.D} and ${t.n.S}`)); if (d && d.vgs) l.push(L10(`±${d.vgs[i]} V entre ${t.n.G} y ${t.n.S}`, `±${d.vgs[i]} V between ${t.n.G} and ${t.n.S}`)); return l.length ? L10('Aguanta hasta ', 'Withstands up to ') + une(l) + '.' : ''; };
  /* on: Set con los transistores encendidos. Se queda en la pantalla mientras la ficha siga abierta. */
  UI.simboloDibuja = (trans, canal, sel, onPin, o = {}) => h('div', { class: 'sim' }, trans.map((t, i) => { const c = canal[i], on = !!c && !!o.on && o.on.has(i); return h('figure', { class: 'sim-u' }, h('figcaption', null, c ? 'MOSFET canal ' + c : 'MOSFET'), uno(t, c, sel, onPin, on),
    c && o.on ? h('div', { class: 'sim-modo', role: 'group', 'aria-label': 'Estado del transistor' }, [[false, 'Apagado'], [true, 'Encendido']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(on === k), onclick: () => { if (k) o.on.add(i); else o.on.delete(i); o.cambia(); } }, n))) : null,
    c && o.on ? h('p', { class: 'sim-dice', translate: 'no', 'aria-live': 'polite' }, dice(t, c, on, o.datos, i)) : null, c && aguanta(t, o.datos, i) ? h('p', { class: 'sim-lim', translate: 'no' }, aguanta(t, o.datos, i)) : null); }));

  /* Cualquier otro chip: alimentación arriba, tierra abajo, entradas a la izquierda y salidas a la derecha */
  UI.bloqueDibuja = function (b, name, sel, onPin) {
    const F = 44, C = 96, cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t, corto = l => l.length > 3 ? l.slice(0, 2).join(', ') + '… +' + (l.length - 2) : l.join(', '), nV = Math.max(b.izq.length, b.der.length), nH = Math.max(b.arriba.length, b.abajo.length), W = Math.max(270, nH * C + 30), H = Math.max(120, nV * F + 40), mt = b.arriba.length ? 62 : 8, mb = b.abajo.length ? 62 : 8, X = 76;
    const g = s('svg', { viewBox: `${-X} ${-mt} ${W + 2 * X} ${H + mt + mb}`, class: 'sim-svg blo-svg', role: 'group', 'aria-label': 'Esquema de ' + name }); g.style.setProperty('--w', W + 2 * X); g.append(s('rect', { class: 'blo', x: 0, y: 0, width: W, height: H }));
    const pon = (x, px, py, k) => {
      const si = x.pins.includes(sel), e = s('g', { class: 'sim-t blo-t' + (si ? ' on' : ''), role: 'button', tabindex: 0, 'aria-pressed': String(si), 'aria-label': x.n + ', ' + pines(x.pins) }), T = (c, tx, ty, an, t) => s('text', { class: c, x: tx, y: ty, 'text-anchor': an }, t), q = { izq: [-X, py - 20, X + W / 2 - 4, 40], der: [W / 2 + 4, py - 20, X + W / 2 - 4, 40], arriba: [px - C / 2 + 2, -mt, C - 4, mt + 30], abajo: [px - C / 2 + 2, H - 30, C - 4, mb + 30] }[k];
      e.append(s('rect', { class: 'toque', x: q[0], y: q[1], width: q[2], height: q[3] }));
      if (k === 'izq') e.append(L(`M0 ${py}H-30`), T('sim-n', 10, py + 6, 'start', cut(x.n, 12)), T('sim-p', -36, py + 5, 'end', corto(x.pins))); else if (k === 'der') e.append(L(`M${W} ${py}H${W + 30}`), T('sim-n', W - 10, py + 6, 'end', cut(x.n, 12)), T('sim-p', W + 36, py + 5, 'start', corto(x.pins)));
      else { const a = k === 'arriba'; e.append(L(a ? `M${px} 0V-30` : `M${px} ${H}V${H + 24}`), a ? L(`M${px - 9} -30H${px + 9}`) : L(`M${px - 14} ${H + 24}H${px + 14}M${px - 9} ${H + 30}H${px + 9}M${px - 4} ${H + 36}H${px + 4}`), T('sim-n', px, a ? 22 : H - 10, 'middle', cut(x.n, 10)), T('sim-p', px, a ? -40 : H + 56, 'middle', corto(x.pins))); }
      g.append(toca(e, sigue(x.pins, sel, onPin)));
    };
    const y = (l, i) => H / 2 + (i - (l.length - 1) / 2) * F, x = (l, i) => W / 2 + (i - (l.length - 1) / 2) * C; for (const k of ['izq', 'der']) b[k].forEach((q, i) => pon(q, 0, y(b[k], i), k)); for (const k of ['arriba', 'abajo']) b[k].forEach((q, i) => pon(q, x(b[k], i), 0, k)); return h('div', { class: 'blo-caja' }, g);
  };
})();
