/* Encapsulados: dónde queda cada terminal vista desde arriba. Coordenadas de -0.5 a 0.5 dentro del recuadro. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const r3 = v => Math.round(v * 1000) / 1000, spread = (i, n) => n === 1 ? 0 : -0.42 + 0.84 * i / (n - 1);
  /* pin: [número, x, y, nombre] */
  const side = { l: (n, a, c) => [n, -0.45, spread(a, c), ''], r: (n, a, c) => [n, 0.45, spread(c - 1 - a, c), ''], b: (n, a, c) => [n, spread(a, c), 0.45, ''], t: (n, a, c) => [n, spread(c - 1 - a, c), -0.45, ''] };
  const run = (k, from, c) => Array.from({ length: c }, (_, i) => side[k](String(from + i), i, c));
  const FAMILIAS = {
    dos: { name: '2 terminales', sub: 'Capacitor, resistencia, diodo', n: [2], ratio: 2, pins: () => [['1', -0.42, 0, ''], ['2', 0.42, 0, '']] },
    sot: { name: '3 a 6 terminales', sub: 'SOT-23', n: [3, 5, 6], ratio: 1, pins: n => n === 3 ? [['1', -0.42, -0.36, ''], ['2', -0.42, 0.36, ''], ['3', 0.42, 0, '']] : n === 5 ? [...run('l', 1, 3), ['4', 0.45, 0.42, ''], ['5', 0.45, -0.42, '']] : [...run('l', 1, 3), ...run('r', 4, 3)] },
    aleta: { name: '3 y aleta', sub: 'SOT-223, DPAK', n: [3], ratio: 1, pins: () => [...run('l', 1, 3), ['2', 0.4, 0, '']] },
    lados: { name: 'Dos lados', sub: 'SOIC, TSSOP, DFN', n: [8, 10, 14, 16, 20, 24, 28, 32, 48], ratio: 0, pins: n => [...run('l', 1, n / 2), ...run('r', n / 2 + 1, n / 2)] },
    cuatro: { name: 'Cuatro lados', sub: 'QFN, QFP', n: [12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 80, 100, 128, 144], ratio: 1, pins: n => ['l', 'b', 'r', 't'].flatMap((k, i) => run(k, 1 + i * n / 4, n / 4)) },
    bolas: { name: 'Bolas debajo', sub: 'BGA, blindaje u otro', n: [0], ratio: 0, pins: () => [] }
  };
  const pins = (k, n) => { const f = FAMILIAS[k]; return f ? f.pins(f.n.includes(n) ? n : f.n[0]).map(p => [p[0], r3(p[1]), r3(p[2]), p[3]]) : []; };
  /* Del dibujo del catálogo: usa la posición real de cada terminal */
  function deCatalogo(c) {
    const P = c && c.shape && Array.isArray(c.shape.pads) ? c.shape.pads : []; if (!P.length) return null; const names = new Map((c.pins || []).map(p => [String(p.num), String(p.name || '').replace(/~\{([^}]*)\}/g, '$1')]));
    const xs = P.flatMap(p => [p[1] - ext(p, 0), p[1] + ext(p, 0)]), ys = P.flatMap(p => [p[2] - ext(p, 1), p[2] + ext(p, 1)]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0 || 1, h = y1 - y0 || 1, seen = new Set();
    const l = P.filter(p => p[0] !== '' && p[0] != null).map(p => [String(p[0]), r3((p[1] - x0) / w - 0.5), r3((p[2] - y0) / h - 0.5), (names.get(String(p[0])) || '').slice(0, 40)]).filter(p => { const k = p.slice(0, 3).join(); return !seen.has(k) && seen.add(k); });
    return { pins: l.slice(0, 400), ratio: w / h };
  }
  /* De las medidas reales de una huella: cuerpo, terminales visibles y su lugar dentro del recuadro. p: [pin, x, y, ancho, alto, oculta] */
  const codigo = n => (/^Package_/.test(n) ? String(n).split(':').pop().replace(/^(?!PowerPAK|DirectFET)[A-Za-z]+_(?=[^_]*\d)/, '') : String(n || '').split(':').pop()).replace(/^(Nexperia|Infineon|Texas|JEITA|JEDEC|Vishay|OnSemi|ONSemi|Analog|Linear|Microchip|Maxim|STC|ST|NXP|Diodes|Rohm|Toshiba|Fairchild|Wuerth|AMS|Allegro|Bosch|Silicon_?Labs|Sensirion|Qorvo|Skyworks|Cypress|Renesas|Monolithic_Power|MPS)_(?=.)/, '').replace(/^[A-Z]{2,4}\d{4}[A-Z]_(?=[A-Z])/, '').replace(/^[A-Z]{3}_(?=[A-Z]*(QFN|SON|BGA|SOP|DFN))/, '').replace(/_.*/, '');
  function deForma(name, s, n) {
    const L = (s.lines || []).map(l => l.map(Number)), len = l => Math.hypot(l[2] - l[0], l[3] - l[1]), P = (s.pads || []).filter(p => p[0] !== '' && p[0] != null).map(p => [String(p[0]), p[1], p[2], 2 * ext(p, 0), 2 * ext(p, 1)]); if (!P.length) return null;
    const V = L.filter(l => Math.abs(l[0] - l[2]) < .01), H = L.filter(l => Math.abs(l[1] - l[3]) < .01), big = (A, k) => { const m = Math.max(0, ...A.map(len)); return A.filter(l => len(l) >= m * .6).map(l => l[k]); }, vx = big(V, 0), hy = big(H, 1), cx = P.map(p => p[1]), cy = P.map(p => p[2]);
    let b = vx.length > 1 && hy.length > 1 ? [Math.min(...vx), Math.min(...hy), Math.max(...vx), Math.max(...hy)] : [Math.min(...cx), Math.min(...cy), Math.max(...cx), Math.max(...cy)]; if (b[2] - b[0] < .2) { b[0] -= .4; b[2] += .4; } if (b[3] - b[1] < .2) { b[1] -= .4; b[3] += .4; }
    const area = (b[2] - b[0]) * (b[3] - b[1]), keep = []; P.sort((x, y) => y[3] * y[4] - x[3] * x[4]).forEach(p => { if (!keep.some(k => k[0] === p[0] && Math.abs(k[1] - p[1]) <= k[3] / 2 && Math.abs(k[2] - p[2]) <= k[4] / 2)) keep.push(p); });
    const Q = keep.map(([k, x, y, w, h]) => {
      const r = [x - w / 2, y - h / 2, x + w / 2, y + h / 2], out = [b[0] - r[0], b[1] - r[1], r[2] - b[2], r[3] - b[3]], i = out.indexOf(Math.max(...out)), o = out[i], long = i % 2 ? h : w; if (o <= .04) return [k, x, y, w, h, 1];
      if (o >= long) return [k, x, y, w, h, 0]; if (o / long < .35 && w * h < area * .25) return [k, x, y, w, h, 0]; const z = r.slice(); if (i === 0) z[2] = b[0]; if (i === 1) z[3] = b[1]; if (i === 2) z[0] = b[2]; if (i === 3) z[1] = b[3]; return [k, (z[0] + z[2]) / 2, (z[1] + z[3]) / 2, z[2] - z[0], z[3] - z[1], 0];
    });
    const x0 = Math.min(b[0], ...Q.map(p => p[1] - p[3] / 2)), x1 = Math.max(b[2], ...Q.map(p => p[1] + p[3] / 2)), y0 = Math.min(b[1], ...Q.map(p => p[2] - p[4] / 2)), y1 = Math.max(b[3], ...Q.map(p => p[2] + p[4] / 2)), w = x1 - x0, h = y1 - y0, nx = v => r3((v - x0) / w - .5), ny = v => r3((v - y0) / h - .5), short = name.split(':').pop();
    /* Algunas huellas empiezan con el fabricante y su clave: Nexperia_HUSON-8…, Texas_RGE0024H_VQFN-24… El encapsulado es lo que sigue. */
    const code = codigo(name), size = /(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)mm/.exec(short), alias = ALIAS.find(a => a[0].test(code));
    return { n: name, l: alias ? alias[1] : code, s: [alias && alias[1] !== code ? code : '', size ? size[1] + ' × ' + size[2] + ' mm' : ''].filter(Boolean).join(' · '), g: name.split(':')[0].replace(/^Package_/, ''), c: n || 0, r: r3(w / h), b: [nx(b[0]), ny(b[1]), nx(b[2]), ny(b[3])], p: Q.sort((a, c) => a[0].localeCompare(c[0], 'en', { numeric: true })).slice(0, 400).map(p => [p[0], nx(p[1]), ny(p[2]), r3(p[3] / w), r3(p[4] / h), p[5]]) };
  }
  const ALIAS = [[/^TO-252-2/, 'DPAK'], [/^TO-252-4/, 'DPAK de 5 terminales'], [/^TO-263-2/, 'D2PAK'], [/^TO-263-[4-9]/, 'D2PAK de varias terminales'], [/^SOIC-8$/, 'SO-8'], [/^SOIC-(\d+)W?$/, null], [/^D_SMA/, 'Diodo SMA'], [/^D_SMB/, 'Diodo SMB'], [/^D_SMC/, 'Diodo SMC']].filter(a => a[1]);
  /* Piezas de dos terminales que no traen número de parte */
  const chip = (n, l, s, r, k, c) => ({ n: 'Basico:' + n, l, s, g: 'Basico', c, r, b: [-.5 + k, -.5, .5 - k, .5], p: [['1', -.5 + k / 2, 0, k, 1, 0], ['2', .5 - k / 2, 0, k, 1, 0]] });
  const BASICOS = [chip('chip', 'Chip de 2 terminales', 'Capacitor, resistencia, bobina', 1.75, .24, 4000), chip('chip-largo', 'Chip largo de 2 terminales', 'Resistencia, fusible, diodo', 2.5, .2, 900), Object.assign(chip('lata', 'Capacitor de lata', 'Electrolítico, visto desde arriba', 1.25, .1, 300), {}), { n: 'Basico:bolas', l: 'Bolas debajo', s: 'BGA o blindaje: no se ven terminales', g: 'Basico', c: 1, r: 1, b: [-.5, -.5, .5, .5], p: [] }];
  /* Recuadro de una terminal en la foto: centro, ancho y alto */
  /* Pieza inclinada en la foto: ang son grados en el sentido del reloj, de -45 a 45. Los cuartos de vuelta van aparte, en rot. */
  const inclina = (m, x, y, atras) => { const a = (m.ang || 0) * Math.PI / 180 * (atras ? -1 : 1); if (!a) return [x, y]; const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
  const angulo = v => { const n = Number(v); return Number.isFinite(n) && n >= -45 && n <= 45 ? Math.round(n * 10) / 10 : 0; };
  /* Distancia al centro, medida a lo largo de los lados de la pieza */
  const dentro = (m, at) => inclina(m, at[0] - m.at[0], at[1] - m.at[1], true);
  /* Un lugar de la foto a tanta distancia del centro, siguiendo la inclinación */
  const desde = (m, dx, dy) => { const [x, y] = inclina(m, dx, dy); return [m.at[0] + x, m.at[1] + y]; };
  /* Dibuja en un lienzo de W×H la zona de w×h alrededor de la pieza, ya derecha */
  const derecha = (g, im, m, w, h, W, H) => { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.translate(W / 2, H / 2); g.scale(W / w, H / h); g.rotate(-(m.ang || 0) * Math.PI / 180); g.drawImage(im, -m.at[0], -m.at[1]); g.restore(); };
  const pata = (m, p) => { const odd = (m.rot || 0) % 2, [x, y] = poner(m, p); return { x, y, w: (odd ? p[5] : p[4]) * m.w, h: (odd ? p[4] : p[5]) * m.h }; };
  /* Lo contrario: de un recuadro en la foto al lugar y tamaño dentro de la pieza */
  const dePata = (m, r) => { const odd = (m.rot || 0) % 2, [x, y] = quitar(m, [r.x, r.y]), w = r3(r.w / m.w), h = r3(r.h / m.h); return odd ? [x, y, h, w] : [x, y, w, h]; };
  const ext = (p, axis) => { const t = Math.abs((p[5] || 0) % 180) === 90; return (axis ? (t ? p[3] : p[4]) : (t ? p[4] : p[3])) / 2; };
  /* Posición en la foto. rot: cuartos de vuelta en el sentido del reloj */
  const turn = (x, y, rot) => { for (let i = 0; i < ((rot % 4) + 4) % 4; i++) [x, y] = [-y, x]; return [x, y]; };
  const poner = (m, p) => { const [x, y] = turn(p[1], p[2], m.rot || 0); return desde(m, x * m.w, y * m.h); };
  const quitar = (m, at) => { const [a, b] = dentro(m, at), [x, y] = turn(a / m.w, b / m.h, 4 - (m.rot || 0)); return [r3(x), r3(y)]; };
  /* En qué lado va cada terminal: 0 izquierda, 1 arriba, 2 derecha, 3 abajo, -1 al centro. l: [{x,y,w,h}], b: orillas del cuerpo */
  const med = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
  function lados(l, b) {
    const W = b[2] - b[0], H = b[3] - b[1], W2 = Math.max(W, H);
    return l.map((p, i) => {
      const d = [p.x - p.w / 2 - b[0], p.y - p.h / 2 - b[1], b[2] - p.x - p.w / 2, b[3] - p.y - p.h / 2], m = Math.min(...d), ox = Math.abs(p.x - (b[0] + b[2]) / 2) / W, oy = Math.abs(p.y - (b[1] + b[3]) / 2) / H; if (m > .16 * Math.min(W, H) || (l.length > 2 && ox < .1 && oy < .1)) return -1;
      /* En una esquina decide con quién está formada: sus vecinas de columna o de fila */
      const lr = d[0] <= d[2] ? 0 : 2, tb = d[1] <= d[3] ? 1 : 3; if (oy < .12 && ox > .12) return lr; if (ox < .12 && oy > .12) return tb; if (Math.abs(d[lr] - d[tb]) > .14 * W2) return d[lr] < d[tb] ? lr : tb;
      const col = l.filter((q, j) => j !== i && Math.abs(q.x - p.x) < Math.max(p.w, q.w) * .6).length, fil = l.filter((q, j) => j !== i && Math.abs(q.y - p.y) < Math.max(p.h, q.h) * .6).length; if (col !== fil) return col > fil ? lr : tb;
      const e = p.w / p.h; return e > 1.2 ? lr : e < .83 ? tb : d[lr] <= d[tb] ? lr : tb;
    });
  }
  /* Lo que cualquiera puede contar viendo la pieza: cuántas patas y en cuántos lados */
  function acomodo(f) {
    const r = f.r || 1, l = f.p.map(p => ({ x: p[1] * r, y: p[2], w: p[3] * r, h: p[4] })), k = lados(l, [f.b[0] * r, f.b[1], f.b[2] * r, f.b[3]]), s = [0, 1, 2, 3].map(i => k.filter(x => x === i).length), n = s.reduce((a, x) => a + x, 0), centro = k.length - n;
    /* Las mismas terminales repartidas también por dentro son bolas o contactos escondidos */
    const debajo = !f.p.length || /BGA|CSP/.test(f.g + f.n) || centro > Math.max(4, n * .19), cuantos = s.filter(Boolean).length; return { s, k, n: debajo ? f.p.length : n, centro: debajo ? 0 : centro, lados: debajo ? 0 : cuantos };
  }
  const cajaDe = l => [Math.min(...l.map(p => p.x - p.w / 2)), Math.min(...l.map(p => p.y - p.h / 2)), Math.max(...l.map(p => p.x + p.w / 2)), Math.max(...l.map(p => p.y + p.h / 2))];
  /* Lo dibujado, en medidas de la foto */
  const trazos = m => (m.terms || []).filter(p => p[4] && !/^P\d+$/.test(p[0])).map(p => Object.assign({ k: p[0] }, pata(m, p)));
  const recta = (u, v) => { const n = u.length, mu = u.reduce((a, x) => a + x, 0) / n, mv = v.reduce((a, x) => a + x, 0) / n, d = u.reduce((a, x) => a + (x - mu) ** 2, 0); return d < 1e-9 ? null : (q => [mv - q * mu, q])(u.reduce((a, x, i) => a + (x - mu) * (v[i] - mv), 0) / d); };
  /* Empareja un dibujo hecho a mano: mismo tamaño, misma separación y lados alineados. No agrega ni quita terminales. */
  function parejo(m) {
    const l = trazos(m); if (l.length < 2) return l; const b = cajaDe(l), k = lados(l, b), g = i => l.filter((p, j) => k[j] === i), out = l.map(p => ({ ...p }));
    if (k.filter(x => x < 0).length > Math.max(1, l.length * .25)) { const w = med(l.map(p => p.w)), h = med(l.map(p => p.h)); return out.map(p => ({ ...p, w, h })); }
    for (const [a, z, c, t, cw, tw] of [[0, 2, 'x', 'y', 'w', 'h'], [1, 3, 'y', 'x', 'h', 'w']]) {
      const A = g(a), Z = g(z), J = [...A, ...Z]; if (!J.length) continue; const dw = med(J.map(p => p[cw])), dt = med(J.map(p => p[tw])), ln = [];
      for (const S of [A, Z]) {
        if (!S.length) { ln.push(null); continue; } const s = S.slice().sort((p, q) => p[t] - q[t]), cc = med(s.map(p => p[c])), gaps = s.slice(1).map((p, i) => p[t] - s[i][t]), paso = gaps.length ? Math.min(...gaps.filter(x => x > med(gaps) * .6)) : 0, base = gaps.length ? med(gaps.filter(x => x < paso * 1.5)) : 0;
        const ix = [0]; gaps.forEach(x => ix.push(ix.at(-1) + Math.max(1, Math.round(x / (base || 1))))); ln.push({ s, cc, ix, f: s.length > 1 ? recta(ix, s.map(p => p[t])) : null });
      }
      /* Dos lados iguales quedan uno frente al otro */
      const [p, q] = ln; if (p && q && p.f && q.f && p.ix.join() === q.ix.join() && Math.abs(p.f[0] - q.f[0]) < Math.abs(p.f[1]) * .45) p.f = q.f = [(p.f[0] + q.f[0]) / 2, (p.f[1] + q.f[1]) / 2];
      ln.filter(Boolean).forEach(L => L.s.forEach((pt, i) => { const o = out[l.indexOf(pt)]; o[c] = L.cc; o[cw] = dw; o[tw] = dt; if (L.f) o[t] = L.f[0] + L.f[1] * L.ix[i]; }));
    }
    return out;
  }
  /* Acomoda un encapsulado de la biblioteca sobre lo dibujado; caja es el recuadro que puso la persona. Devuelve { rot, at, w, h, e } con e = qué tan mal queda, o null si no tiene las mismas terminales. */
  const NORMAL = /^(SO|SO_J-Lead|SON|TO_SOT_\w+|DFN_QFN|QFP|LGA|CSP|BGA|DIP|LCC|DirectFET|Diode_SMD|LED_SMD|Inductor_SMD|Basico)$/;
  function encajar(l, f, caja) {
    if (!l.length) return null; const kd = lados(l, cajaDe(l)), a = acomodo(f), D = l.filter((p, i) => kd[i] >= 0), F = f.p.filter((p, i) => a.k[i] >= 0); if (D.length < 2 || D.length !== F.length || !a.lados) return null; const cd = [0, 1, 2, 3].map(i => kd.filter(x => x === i).length), sueltas = l.length - D.length; let best = null;
    for (let rot = 0; rot < 4; rot++) {
      const giradas = F.map(p => { const [x, y] = turn(p[1], p[2], rot), odd = rot % 2; return { k: p[0], x, y, w: odd ? p[4] : p[3], h: odd ? p[3] : p[4] }; }), cf = [0, 1, 2, 3].map(i => a.s[(i - rot + 4) % 4]); if (cf.join() !== cd.join()) continue;
      const kf = F.map((p, i) => (a.k[f.p.indexOf(p)] + rot) % 4), par = []; for (let i = 0; i < 4; i++) { const t = i % 2 ? 'x' : 'y', o = (x, y) => x[t] - y[t], A = D.filter(p => kd[l.indexOf(p)] === i).sort(o), B = giradas.filter((p, j) => kf[j] === i).sort(o); A.forEach((p, j) => par.push([p, B[j]])); }
      const r = rot % 2 ? 1 / f.r : f.r, eje = (c, s) => { const z = recta(par.map(q => q[1][c]), par.map(q => q[0][c])); return z && z[1] > 0 ? z : null; }; let X = eje('x'), Y = eje('y'); if (!X && !Y) continue;
      if (!X) { const w = Y[1] * r; X = [par.reduce((s, q) => s + q[0].x - q[1].x * w, 0) / par.length, w]; } if (!Y) { const h = X[1] / r; Y = [par.reduce((s, q) => s + q[0].y - q[1].y * h, 0) / par.length, h]; }
      const paso = Math.max(1e-6, Math.min(...D.flatMap((p, i) => D.slice(i + 1).map(q => Math.hypot(p.x - q.x, p.y - q.y))))), rms = Math.sqrt(par.reduce((s, [p, q]) => s + (p.x - X[0] - q.x * X[1]) ** 2 + (p.y - Y[0] - q.y * Y[1]) ** 2, 0) / par.length) / paso, tam = par.reduce((s, [p, q]) => s + Math.min(1.5, Math.abs(Math.log(p.w / Math.max(1e-6, q.w * X[1])))) + Math.min(1.5, Math.abs(Math.log(p.h / Math.max(1e-6, q.h * Y[1])))), 0) / par.length;
      const e = rms + Math.abs(Math.log(X[1] / Y[1] / r)) * .8 + (caja ? (Math.abs(Math.log(X[1] / caja.w)) + Math.abs(Math.log(Y[1] / caja.h))) * .4 : 0) + tam * .12 + (par.some(q => q[0].k !== q[1].k) ? .01 + .03 * par.filter(q => q[0].k !== q[1].k).length / par.length : 0) + (a.centro === sueltas ? 0 : .06) + (NORMAL.test(f.g) ? 0 : .15) - Math.min(.05, Math.log10(1 + (f.c || 0)) * .017);
      if (!best || e < best.e) best = { rot, at: [X[0], Y[0]], w: X[1], h: Y[1], e };
    }
    return best;
  }
  /* Sin saberse el nombre: «8 patas en 2 lados» */
  function describe(f) { const a = acomodo(f); return !f.p.length || !a.lados ? (f.p.length ? f.p.length + ' por debajo' : 'Bolas por debajo') : a.n + (a.n === 1 ? ' pata' : ' patas') + (a.lados > 1 ? ' en ' + a.lados + ' lados' : ' en 1 lado') + (a.centro ? ' y centro' : ''); }
  /* Mover el pin 1. l: terminales en la foto [{k,x,y,w,h}]; k: el número que hoy trae la que debe ser 1. Los demás siguen en contra del reloj.
     Devuelve { a: número de antes → número nuevo, raro: ese orden no es el normal visto desde arriba }, o null si no se puede (bolas, nombres con letras). */
  function orilla(l) {
    if (l.length < 2) return null; const r = lados(l, cajaDe(l)), uno = new Map(), dentro = new Set(); if (l.length === 2) return [0, 1].map(i => ({ k: l[i].k, r: i * 2 }));
    l.forEach((p, i) => { if (!/^\d+$/.test(p.k)) return; if (r[i] < 0) { dentro.add(p.k); return; } const j = uno.get(p.k); if (j === undefined || p.w * p.h < l[j].w * l[j].h) uno.set(p.k, i); });
    if (uno.size < 2 || l.some(p => !/^\d+$/.test(p.k)) || [...dentro].filter(k => !uno.has(k)).length > Math.max(2, uno.size * .2)) return null; const I = [...uno.values()], van = { 0: (a, b) => a.y - b.y, 3: (a, b) => a.x - b.x, 2: (a, b) => b.y - a.y, 1: (a, b) => b.x - a.x };
    return [0, 3, 2, 1].flatMap(s => I.filter(i => r[i] === s).map(i => l[i]).sort(van[s]).map(p => ({ k: p.k, r: s })));
  }
  function moverUno(l, k) {
    const O = orilla(l), s = O ? O.findIndex(p => p.k === k) : -1; if (s < 0) return null; const n = O.length, gira = (a, i) => [...a.slice(i), ...a.slice(0, i)], u = O.findIndex(p => p.k === '1'); let a;
    if (n < 4) { const b = u < 0 ? O[0].k : '1'; return { a: new Map(O.map(p => [p.k, p.k === k ? b : p.k === b ? k : p.k])), raro: false }; }
    let L = u < 0 ? O.map(p => p.k).sort((x, y) => x - y) : gira(O, u).map(p => p.k); if (u >= 0 && Number(L[1]) > Number(L.at(-1))) L = [L[0], ...L.slice(1).reverse()];
    const f = O.filter(p => p.r === O[s].r), i = f.findIndex(p => p.k === k), c = new Set(O.map(p => p.r)).size, ult = c < 3 && f.length > 1 && i === f.length - 1; a = gira(O, s); if (ult) a = [a[0], ...a.slice(1).reverse()];
    return { a: new Map(a.map((p, j) => [p.k, L[j]])), raro: c === 1 ? i > 0 && !ult : c === 2 && (i > 0 || f.length < n / 2) };
  }
  /* El siguiente lugar donde suele ir el pin 1: la otra esquina, girando */
  function otroUno(l) {
    const O = orilla(l); if (!O) return null; const n = O.length, u = Math.max(0, O.findIndex(p => p.k === '1')); for (let j = 1; j < n; j++) { const p = O[(u + j) % n], f = O.filter(q => q.r === p.r); if (n < 4 || (f[0] === p && (new Set(O.map(q => q.r)).size !== 2 || f.length >= n / 2)) || (f.length === n && f.at(-1) === p)) return p.k; } return null;
  }
  const POR_VER = 'Encapsulado por identificar', sinIdentificar = p => p === POR_VER || p === 'Dibujado en la foto';
  root.Encapsulado = { codigo, moverUno, otroUno, lados, acomodo, trazos, parejo, encajar, describe, cajaDe, POR_VER, sinIdentificar, deForma, BASICOS, pata, dePata, FAMILIAS, pins, deCatalogo, poner, quitar, inclina, angulo, dentro, desde, derecha };
  if (typeof module !== 'undefined') module.exports = root.Encapsulado;
})(typeof window !== 'undefined' ? window : globalThis);
