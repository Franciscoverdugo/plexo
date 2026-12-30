/* Diario de mediciones: leer valores escritos a mano y comparar una placa con otra. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const STATES = { falla: 'Con falla', buena: 'Buena', reparada: 'Reparada', duda: 'Sin diagnóstico' };
  const STAGES = { antes: 'Antes de reparar', despues: 'Después de reparar' };
  /* Las funciones de un multímetro de taller. Fs es la misma capacitancia con la pieza fuera de la placa: no se compara con la de adentro. */
  const MODES = { V: 'Voltaje', Vca: 'Voltaje CA', ohm: 'Resistencia', cont: 'Continuidad', diodo: 'Modo diodo', F: 'Capacitancia', Fs: 'Capacitancia, desoldado', A: 'Corriente', Aca: 'Corriente CA', Hz: 'Frecuencia', pct: 'Ciclo de trabajo', C: 'Temperatura', onda: 'Forma de onda' };
  const TIPOS = Object.keys(MODES).filter(k => k !== 'onda').join('|');
  /* s: símbolo; u: unidades para escribir; par: las dos puntas van en la pieza, no a tierra; una: solo lleva un sensor */
  const INFO = {
    V: { n: 'Voltaje', s: 'V⎓', u: ['V', 'mV'], ej: '3.3', como: 'Placa encendida. Cuida que la punta no toque dos terminales a la vez.' },
    Vca: { n: 'Voltaje CA', s: 'V~', u: ['V', 'mV'], ej: '12', como: 'Placa encendida. Si es corriente de la pared, usa puntas aisladas y no toques la placa.' },
    ohm: { n: 'Resistencia', s: 'Ω', u: ['Ω', 'kΩ', 'MΩ'], ej: '4.7', como: 'Placa apagada, sin batería ni cargador.' },
    cont: { n: 'Continuidad', s: '', u: [], como: 'Placa apagada. Una punta en cada extremo de lo que revisas.', par: true },
    diodo: { n: 'Diodo', s: '', u: ['V', 'mV'], ej: '0.452', como: 'Placa apagada, sin batería ni cargador.' },
    F: { n: 'Capacitancia', s: '', u: ['µF', 'nF', 'pF'], ej: '22', como: 'Placa apagada y capacitor descargado. Una punta en cada lado.', par: true },
    A: { n: 'Corriente', s: 'A⎓', u: ['mA', 'A', 'µA'], ej: '120', como: 'Se mide en serie: abre el circuito y cambia la punta roja a la entrada de amperes. Al terminar, regrésala.', par: true },
    Aca: { n: 'Corriente CA', s: 'A~', u: ['mA', 'A', 'µA'], ej: '120', como: 'Se mide en serie: abre el circuito y cambia la punta roja a la entrada de amperes. Al terminar, regrésala.', par: true },
    Hz: { n: 'Frecuencia', s: 'Hz', u: ['Hz', 'kHz', 'MHz'], ej: '32.768', como: 'Placa encendida. En cristales la punta puede detener la señal: un osciloscopio es más seguro.' },
    pct: { n: 'Ciclo de trabajo', s: '%', u: ['%'], ej: '50', como: 'Placa encendida. Sirve para señales PWM.' },
    C: { n: 'Temperatura', s: '°C', u: ['°C'], ej: '45', como: 'Placa encendida, con el termopar sobre la pieza.', una: true }
  }; INFO.Fs = Object.assign({}, INFO.F, { como: 'Capacitor fuera de la placa y descargado. Una punta en cada lado.' });
  const WORD = { ca: 'Vca', vca: 'Vca', vac: 'Vca', continuidad: 'cont', capacitancia: 'F', cap: 'F', corriente: 'A', frecuencia: 'Hz', temperatura: 'C', v: 'V', volt: 'V', volts: 'V', voltaje: 'V', voltios: 'V', ohm: 'ohm', ohms: 'ohm', 'ω': 'ohm', resistencia: 'ohm', diodo: 'diodo', diode: 'diodo', onda: 'onda' };
  const OPEN = /^(ol|o\.l\.?|abierto|infinito|∞)$/i;
  /* Límites de la comparación: [igual, distinta] como parte del valor bueno, y el mínimo absoluto de cada uno */
  const LIMITS = { V: [0.05, 0.1, 0.05, 0.1], diodo: [0.05, 0.1, 0.015, 0.03], ohm: [0.1, 0.25, 0.5, 1], Vca: [0.05, 0.1, 0.05, 0.1], F: [0.1, 0.25, 3e-12, 8e-12], Fs: [0.1, 0.25, 3e-12, 8e-12], A: [0.1, 0.25, 5e-4, 2e-3], Aca: [0.1, 0.25, 5e-4, 2e-3], Hz: [0.01, 0.05, 0.5, 2], pct: [0.05, 0.1, 1, 3], C: [0.05, 0.12, 2, 5] };
  const BASE = { Vca: 'V', F: 'F', Fs: 'F', A: 'A', Aca: 'A', Hz: 'HZ', pct: '%', C: 'C' }, PRE = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6 };

  const norm = s => String(s || '').normalize('NFKC').replace(/[−–]/g, '-').toUpperCase().replace(/[\s_]+/g, '');
  /* El mismo punto en dos placas: componente y pin si los hay; si no, el nombre */
  const key = r => (r.ref ? 'R:' + norm(r.ref) + '.' + norm(r.pin) : 'N:' + norm(r.name)) + '|' + r.mode;

  /* Cómo le puede decir la gente al mismo punto: «HDMI 1», «HDMI pin 1 · D2+». Las palabras van separadas: «U15 pin 3» no es «U153». */
  const limpio = s => String(s || '').normalize('NFKC').toUpperCase().split('·')[0].split(/[\s_,]+/).filter(x => x && !/^(PIN|PINES|TERMINAL|PATA|PAD)$/.test(x)).join(' ');
  const formas = r => [...new Set([limpio(r.name), r.ref && r.pin ? limpio(r.ref + ' ' + r.pin) : ''].filter(Boolean))];
  /* El único punto de la lista que se llama igual, o null si no hay o si hay duda */
  function parecido(r, lista) { const f = formas(r), l = lista.filter(p => (!r.mode || !p.mode || p.mode === r.mode) && formas(p).some(x => f.includes(x))); return l.length && l.every(p => key(p) === key(l[0])) ? l[0] : null; }

  /* "4.7k", "452 mV", "3,3 V" u "OL" -> {value} o {text} */
  function value(raw, mode) {
    const t = String(raw === undefined || raw === null ? '' : raw).trim(); if (!t) return null;
    if (mode === 'cont') { if (/^(no( pita| beep)?|sin continuidad)$/i.test(t) || OPEN.test(t)) return { value: null, text: 'No pita' }; if (/^(pita|s[ií]|beeps?|yes)$/i.test(t)) return { value: null, text: 'Pita' }; return value(t, 'ohm'); }
    if (OPEN.test(t)) return { value: null, text: 'OL' };
    if (BASE[mode]) {
      const b = BASE[mode], q = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*([pnuµμmk]?)\s*(V|F|A|HZ|%|°?\s?C)?$/i.exec(t); if (!q) return null; const un = (q[3] || '').toUpperCase().replace(/[°\s]/g, '');
      let pre = q[2]; if (/^[PNUK]$/.test(pre)) pre = pre.toLowerCase(); if (pre === 'M' && b !== 'HZ') pre = 'm'; if ((un && un !== b) || (pre && '%C'.includes(b)) || (pre === 'k' && !'HZV'.includes(b)) || (b === 'HZ' && /[pnuµμm]/.test(pre))) return null;
      /* 22 sin unidad puede ser µF, nF o pF: no se adivina */
      if (b === 'F' && !pre && !un) return null; const n = Number((Number(q[1].replace(',', '.')) * PRE[pre]).toPrecision(12)); return ('F%HZ'.includes(b) && n < 0) || (b === '%' && n > 100) ? null : { value: n, text: '' };
    }
    const m = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(mV|V|k|K|M|m|R|[kKM]?(?:Ω|Ω|ohms?))?$/.exec(t);
    if (!m) return mode === 'onda' ? { value: null, text: t.slice(0, 200) } : null;
    const u = m[2] || '', x = u === 'mV' || u === 'm' ? 1e-3 : /^[kK]/.test(u) ? 1e3 : /^M/.test(u) ? 1e6 : 1;
    let n = Number((Number(m[1].replace(',', '.')) * x).toPrecision(12));
    /* Muchos multímetros muestran el modo diodo en milivolts: 452 es 0.452 V */
    if (mode === 'diodo' && !u && Math.abs(n) > 10) n = Number((n / 1000).toPrecision(12));
    return { value: n, text: '' };
  }
  /* Lista pegada, una medición por renglón: punto, tipo, valor y condición (opcional) */
  function parse(text, mode) {
    const items = [], errors = [];
    String(text || '').split(/\r?\n/).forEach((line, i) => {
      const l = line.trim(); if (!l) return;
      const S = '[\\s,;:=]+', V = '(OL|O\\.L\\.?|[+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)\\s*(?:°?C|%|[kKM]?Hz|[pnuµμm]?F|[muµμ]?A|mV|V|k|K|M|m|[kKM]?(?:Ω|Ω|ohms?))?|no pita|pita|no beep|beeps?)';
      let m = new RegExp('^(.+?)' + S + '(volts?|voltaje|voltios|vca|vac|v|ohms?|Ω|Ω|resistencia|diodo|diode|continuidad|capacitancia|cap|corriente|frecuencia|temperatura)' + S + V + '(?:' + S + '(.+))?$', 'i').exec(l), kind, val, cond = '';
      if (m) { kind = WORD[m[2].toLowerCase()] || 'ohm'; val = m[3]; cond = m[4] || ''; }
      else if ((m = new RegExp('^(.+?)' + S + V + '$', 'i').exec(l))) { val = m[2]; kind = /(pita|beeps?)$/i.test(val) ? 'cont' : /F$/i.test(val) ? (mode === 'Fs' ? 'Fs' : 'F') : /Hz$/i.test(val) ? 'Hz' : /%$/.test(val) ? 'pct' : /A$/i.test(val) ? (mode === 'Aca' ? 'Aca' : 'A') : /\d\s*°?C$/i.test(val) ? 'C' : mode === 'Vca' ? 'Vca' : /V$/i.test(val) && mode !== 'diodo' ? 'V' : /(Ω|Ω|ohms?|k)$/i.test(val) ? 'ohm' : mode || 'V'; }
      const v = m && value(val, kind);
      if (!v) return errors.push({ line: i + 1, text: l.slice(0, 120) });
      items.push(Object.assign({ name: m[1].trim().slice(0, 80), mode: kind, condition: cond.trim().slice(0, 160) }, v));
    });
    return { items, errors };
  }

  const isOpen = r => OPEN.test(String(r.text || '').trim()), has = r => Number.isFinite(r.value) || isOpen(r);
  function judge(mode, bad, good) {
    if (mode === 'cont') { const st = r => r && (r.text === 'Pita' || (Number.isFinite(r.value) && Math.abs(r.value) <= 30) ? 1 : r.text === 'No pita' || isOpen(r) || Number.isFinite(r.value) ? 0 : null), x = st(bad), y = st(good); if (x === null || y === null || !bad || !good) return { level: 'manual', why: 'Compáralas a ojo: no hay un valor numérico en las dos' }; return x === y ? { level: 'igual', why: x ? 'Hay continuidad en las dos' : 'Sin continuidad en las dos' } : { level: 'distinta', why: x ? 'Aquí hay continuidad y no debería: posible corto' : 'No hay continuidad y debería: posible pista, fusible o bobina abierta' }; }
    if (mode === 'onda' || !has(bad) || !has(good)) return { level: 'manual', why: 'Compáralas a ojo: no hay un valor numérico en las dos' };
    const a = isOpen(bad), b = isOpen(good);
    if (LIMITS[mode] && !['V', 'diodo', 'ohm'].includes(mode) && (a || b)) return a && b ? { level: 'igual', why: 'Fuera de escala en las dos' } : { level: 'distinta', why: 'Una de las dos quedó fuera de escala: revisa el rango y repite' };
    if (a && b) return { level: 'igual', why: 'Abierto en las dos' };
    if (a) return { level: 'distinta', why: mode === 'V' ? 'Sin lectura en la placa con falla' : 'Abierto en la placa con falla: posible pista, soldadura o componente abierto' };
    if (b) return { level: 'distinta', why: 'La placa buena marca abierto y esta no: posible fuga o corto' };
    const x = bad.value, y = good.value, d = x - y, abs = Math.abs(d), L = LIMITS[mode], base = Math.abs(y), pct = base > 1e-15 ? d / base * 100 : null;
    const level = abs <= Math.max(base * L[0], L[2]) + Math.min(1e-9, L[2] / 100) ? 'igual' : abs <= Math.max(base * L[1], L[3]) + Math.min(1e-9, L[3] / 100) ? 'dudosa' : 'distinta';
    let why = level === 'igual' ? 'Dentro del margen' : level === 'dudosa' ? 'Diferencia pequeña: repite la medición' : d < 0 ? 'Más baja que en la buena' : 'Más alta que en la buena';
    if (level === 'distinta') {
      if (mode === 'V' && base > 0.5 && Math.abs(x) < base * 0.1) why = 'Falta esta tensión: revisa de dónde viene y si la línea está en corto';
      else if (mode === 'diodo' && base > 0.1 && Math.abs(x) < 0.03) why = 'Casi cero: posible corto a tierra en esta línea';
      else if (mode === 'ohm' && base > 20 && Math.abs(x) < 5) why = 'Resistencia muy baja: posible corto en esta línea';
      else if (mode === 'F' || mode === 'Fs') why = d < 0 ? 'Capacitancia baja: posible capacitor dañado o abierto' : mode === 'F' ? 'Más alta: en la placa se suman los capacitores de la misma línea' : 'Más alta de lo esperado: revisa que sea la misma pieza';
      else if (/^A/.test(mode)) why = d > 0 ? 'Consume más: posible fuga o corto' : 'Consume menos: revisa si el circuito arranca';
      else if (mode === 'C' && d > 0) why = 'Más caliente: posible fuga o corto cerca';
    }
    return { level, why, diff: Number(d.toPrecision(6)), pct: pct === null ? null : Math.round(pct * 10) / 10 };
  }

  const cond = r => norm(r.condition);
  /* Qué tiene una pieza que no sirve */
  const DEFECTOS = { corto: 'En corto', abierta: 'Abierta', valor: 'Fuera de valor', quemada: 'Quemada', soldadura: 'Mala soldadura', falta: 'No está', sulfato: 'Sulfatada' };
  /* ¿La medición es de un lado al otro de la pieza? Entonces da un solo valor, sin importar en qué lado se puso cada punta. */
  const DOS = ['capacitor', 'resistencia', 'bobina', 'diodo'], entre = (mode, tipo) => DOS.includes(tipo) && !!((INFO[mode] || {}).par || (mode === 'ohm' && (tipo === 'resistencia' || tipo === 'bobina')) || (mode === 'diodo' && tipo === 'diodo'));
  /* Qué clase de pieza es: lo que dijo la persona o, si no, la letra de su referencia (C12, R4) */
  const LETRA = { C: 'capacitor', R: 'resistencia', L: 'bobina', FB: 'bobina', D: 'diodo', Q: 'transistor', U: 'chip', IC: 'chip', J: 'conector', CN: 'conector', P: 'conector' }, tipoDe = m => m.tipo && m.tipo !== 'otro' ? m.tipo : LETRA[(/^([A-Z]{1,2})\d/.exec(m.t || '') || [])[1]] || '';
  /* La misma pieza en todas sus lecturas. Dos capacitores sin nombre son dos piezas: los distingue su lugar en la foto. */
  const clavePieza = r => r.pza || (/^(m:[\w-]+)\./.exec(r.pointId || '') || [])[1] || (r.ref ? 'R:' + norm(r.ref) + (r.solo && r.box ? '@' + (r.doc || '') + ':' + r.box.at.map(Math.round).join(',') : '') : 'N:' + norm(r.name));
  /* La clave de algo señalado: lo que marcó la gente tiene número; lo que ya venía en la ficha se distingue por su nombre */
  const claveDe = m => m.comp ? 'm:' + m.comp : 'R:' + norm(m.t);
  /* buscar(id) → lo señalado en la foto. Da el nombre y el tipo que la pieza tiene hoy */
  function infoPieza(r, buscar) { const key = clavePieza(r), id = (/^m:([\w-]+)$/.exec(key) || [])[1], p = id && buscar(id); if (!p) return { key }; const pin = (/^m:[\w-]+\.([^|]+)\|/.exec(r.pointId || '') || [])[1] || r.pin, q = (p.pins || []).find(k => k[0] === pin); return { key, id, name: p.t, tipo: tipoDe(p), punto: q ? q[3] || 'Terminal ' + q[0] : undefined }; }
  /* Lecturas ordenadas por pieza: cada pieza con sus renglones (tipo de medición y punto), el último valor y los anteriores.
     info(r) → { key, name, tipo, punto } para usar el nombre de hoy y no el que tenía al medir */
  function porPieza(l, info = () => null) {
    const P = new Map(); l.slice().sort((a, b) => (b.created || 0) - (a.created || 0)).forEach(r => {
      const i = info(r) || {}, k = i.key || clavePieza(r); if (!P.has(k)) P.set(k, { key: k, id: i.id, name: i.name || r.ref || r.name, tipo: i.tipo || r.tipo || '', ultimo: r.created || 0, lineas: new Map() });
      const p = P.get(k), solo = r.entre !== false && entre(r.mode, p.tipo), punto = solo ? '' : i.punto !== undefined ? i.punto : r.ref && r.name && r.name !== r.ref ? String(r.name).replace(r.ref, '').replace(/^[\s·]+/, '') : '', q = r.mode + '|' + (solo ? '' : norm(r.pin)) + '|' + cond(r);
      if (!p.lineas.has(q)) p.lineas.set(q, { mode: r.mode, punto, condition: r.condition || '', ult: r, antes: [] }); else p.lineas.get(q).antes.push(r);
    }); return [...P.values()].map(p => Object.assign(p, { lineas: [...p.lineas.values()] }));
  }
  /* Última lectura de cada punto, tipo y condición */
  function latest(readings, stage) {
    const m = new Map();
    readings.filter(r => !stage || (r.stage || 'antes') === stage).slice().sort((a, b) => (a.created || 0) - (b.created || 0)).forEach(r => m.set(key(r) + '|' + cond(r), r));
    return [...m.values()];
  }
  const ORDER = { distinta: 0, dudosa: 1, condicion: 2, manual: 3, igual: 4, sinReferencia: 5, sinMedir: 6 };
  const LEVELS = { distinta: 'Distinta', dudosa: 'Dudosa', condicion: 'Otra condición', manual: 'A ojo', igual: 'Igual', sinReferencia: 'Sin referencia', sinMedir: 'Falta medir' };
  /* bad y good: listas de lecturas. Devuelve renglones ordenados por importancia y un conteo. */
  function compare(bad, good) {
    const A = latest(bad), B = latest(good), by = new Map(), used = new Set(), rows = [];
    B.forEach(r => { const k = key(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    /* Sin el mismo nombre exacto se busca el parecido, si es uno solo y no lo midió ya con su nombre */
    const deA = new Set(A.map(key)), otro = r => { if (by.has(key(r))) return []; const p = parecido(r, B); return p && !deA.has(key(p)) && !B.filter(x => key(x) === key(p)).some(x => used.has(x)) ? by.get(key(p)) : []; };
    A.forEach(r => {
      const k = key(r), c = by.get(k) || otro(r), g = c.find(x => cond(x) === cond(r)) || c.find(x => !cond(x) || !cond(r)), base = { key: k, name: r.name || r.ref, ref: r.ref, pin: r.pin, at: r.at, side: r.side, mode: r.mode, condition: r.condition || '', bad: r };
      if (g) { used.add(g); const j = judge(r.mode, r, g); if (cond(g) !== cond(r)) j.why += '. Una de las dos lecturas no dice en qué condición se tomó'; return rows.push(Object.assign(base, { good: g }, j)); }
      if (c.length) { c.forEach(x => used.add(x)); return rows.push(Object.assign(base, { good: c[0], level: 'condicion', why: 'Se midieron en condiciones distintas: repite una para poder comparar' })); }
      rows.push(Object.assign(base, { good: null, level: 'sinReferencia', why: 'La placa buena no tiene este punto' }));
    });
    B.filter(r => !used.has(r)).forEach(r => rows.push({ key: key(r), name: r.name || r.ref, ref: r.ref, pin: r.pin, at: r.at, side: r.side, mode: r.mode, condition: r.condition || '', bad: null, good: r, level: 'sinMedir', why: 'Falta medirlo en la placa con falla' }));
    rows.sort((a, b) => ORDER[a.level] - ORDER[b.level] || Math.abs(b.pct || 0) - Math.abs(a.pct || 0));
    const count = {}; Object.keys(ORDER).forEach(k => { count[k] = rows.filter(r => r.level === k).length; });
    return { rows, count, compared: count.distinta + count.dudosa + count.igual };
  }
  const eng = (v, u) => { const a = Math.abs(v), e = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']].filter(x => u === 'Hz' ? x[0] >= 1 : u === 'F' ? x[0] <= 1e-6 || x[0] === 1 : x[0] <= 1), k = e.find(x => a >= x[0] * .99999) || (a ? e.at(-1) : e.find(x => x[0] === 1)); return Number((v / k[0]).toPrecision(5)) + ' ' + k[1] + u; };
  const show = r => !r ? '' : r.mode === 'cont' && Number.isFinite(r.value) ? (Math.abs(r.value) <= 30 ? 'Pita, ' : 'No pita, ') + +r.value.toFixed(2) + ' Ω' : /^(F|Fs|A|Aca|Hz)$/.test(r.mode) && Number.isFinite(r.value) ? eng(r.value, r.mode[0] === 'H' ? 'Hz' : r.mode[0]) : r.mode === 'pct' && Number.isFinite(r.value) ? +r.value.toFixed(1) + ' %' : r.mode === 'C' && Number.isFinite(r.value) ? +r.value.toFixed(1) + ' °C' : r.mode === 'Vca' && Number.isFinite(r.value) ? +r.value.toFixed(3) + ' V~' : isOpen(r) ? 'OL' : !Number.isFinite(r.value) ? r.text || '' : r.mode === 'ohm' ? (Math.abs(r.value) >= 1e6 ? +(r.value / 1e6).toFixed(3) + ' MΩ' : Math.abs(r.value) >= 1e3 ? +(r.value / 1e3).toFixed(3) + ' kΩ' : +r.value.toFixed(3) + ' Ω') : +r.value.toFixed(3) + ' V';

  root.Diario = { formas, parecido, STATES, STAGES, MODES, TIPOS, INFO, LEVELS, LIMITS, key, value, parse, judge, latest, compare, show, DEFECTOS, DOS, entre, porPieza, tipoDe, clavePieza, infoPieza, claveDe };
  if (typeof module !== 'undefined') module.exports = root.Diario;
})(typeof window !== 'undefined' ? window : globalThis);
