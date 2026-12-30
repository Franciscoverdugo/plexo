/* Una ficha por número de parte: aportes revisados, consenso de mediciones y reparto. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const M = root.Model || (typeof require !== 'undefined' ? require('./model.js') : null);
  const WEIGHT = { placa: 40, foto: 5, punto: 3, lectura: 1, mejora: 5, caso: 0, componente: 3, version: 1 };
  const KINDS = { placa: 'Placa base', foto: 'Foto', punto: 'Punto de medición', lectura: 'Lectura', mejora: 'Mejora', caso: 'Caso resuelto', componente: 'Componente marcado', version: 'Número de placa', plano: 'CAD o esquemático' };
  const CASE_PART = 0.7, MAX_READERS = 5, MIN_POINTS = 5;

  /* "0 261-200.081" y "0261200081" son la misma placa */
  const key = pn => String(pn || '').normalize('NFKD').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
  const findDuplicate = (boards, pn, selfId) => { const k = key(pn); return k ? boards.find(b => b.public && !b.confidential && b.id !== selfId && key(b.part) === k) || null : null; };

  const filled = (v, n) => String(v || '').trim().length >= n;
  /* Control de calidad automático, antes de la revisión humana: [{ok, label}] */
  function checks(contrib, board, boards) {
    const p = contrib.payload || {}, r = board ? M.rights(board) : { ok: false, why: 'Falta la placa' };
    const c = (ok, label) => ({ ok: !!ok, label });
    /* Una placa confidencial no publica nada: ni ficha, ni lecturas, ni casos */
    if (board && board.confidential) return [c(false, 'Placa confidencial: su información no se puede publicar')];
    if (contrib.kind === 'placa') return [
      c(key(board && board.part).length >= 3, 'Número de parte'), c(filled(board && board.maker, 2), 'Fabricante'),
      c(board && (board.photo || board.data || board.builtin), 'Foto o archivo de la placa'), c(r.ok, 'Derechos: ' + r.why),
      c(((board && board.points) || []).length >= MIN_POINTS, 'Al menos ' + MIN_POINTS + ' puntos de medición'),
      c(!findDuplicate(boards || [], board && board.part, board && board.id), 'No existe otra ficha con este número')
    ];
    if (contrib.kind === 'lectura') return [
      c(((board && board.points) || []).some(x => x.id === p.pointId), 'Punto de la ficha'), c(Number.isFinite(p.value) || p.text === 'OL' || filled(p.text, 3), 'Valor medido'),
      c(['buena', 'falla'].includes(p.state), 'Estado de la placa: buena o con falla')
    ];
    if (contrib.kind === 'punto') return [c(filled(p.name, 3), 'Nombre del punto'), c(p.at || (p.ref && p.pin), 'Ubicación en la placa'), c(/^(V|Vca|ohm|cont|diodo|F|Fs|A|Aca|Hz|pct|C|onda)$/.test(p.mode || ''), 'Tipo de medición'), c(filled(p.condition, 4), 'Condición, por ejemplo: con 12 V')];
    if (contrib.kind === 'foto') return [c(/^data:image\/(png|jpeg|webp);base64,/.test(p.url || ''), 'Imagen válida'), c(p.declared, 'La foto es tuya')];
    if (contrib.kind === 'caso') { const i = M.caseIssues(p, board); return i.length ? i.map(x => c(false, x)) : [c(true, 'Caso completo')]; }
    if (contrib.kind === 'plano') return [c(p.origin, 'Origen declarado: ' + ((M.ORIGIN || {})[p.origin] || 'sin dato') + (p.license ? ', ' + p.license : ''))];
    return [c(filled(contrib.note, 15), 'Explica la mejora')];
  }
  const ready = list => list.every(x => x.ok);
  function review(contrib, to, note, now) {
    if (contrib.status !== 'revision') throw new Error('Este aporte ya se revisó');
    if (!['publicado', 'devuelto'].includes(to)) throw new Error('Decisión no válida');
    if (to === 'devuelto' && !filled(note, 10)) throw new Error('Explica qué falta para poder publicarlo');
    return Object.assign({}, contrib, { status: to, reviewNote: String(note || '').trim(), reviewed: now });
  }

  const median = v => { const s = v.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  /* Una lectura por persona (la más reciente) para que nadie domine el resultado */
  function consensus(point, contribs, state = 'buena') {
    const last = new Map();
    contribs.filter(c => c.kind === 'lectura' && c.status === 'publicado' && c.payload.pointId === point.id && c.payload.state === state && Number.isFinite(c.payload.value))
      .sort((a, b) => a.created - b.created).forEach(c => last.set(c.by, c.payload.value));
    const v = [...last.values()];
    if (!v.length) return { people: 0, median: null, min: null, max: null, label: 'Sin lecturas' };
    const mid = median(v), min = Math.min(...v), max = Math.max(...v), wide = v.length > 1 && max - min > Math.max(Math.abs(mid) * 0.3, Math.abs(mid) < 0.02 ? 0 : 0.1);
    return { people: v.length, median: mid, min, max, label: wide ? 'Lecturas distintas' : v.length >= 3 ? 'Confirmada' : v.length === 2 ? 'Coinciden 2 personas' : 'Una sola lectura' };
  }

  /* Peso de cada persona en la ficha. Solo las primeras 5 personas por punto suman lecturas. */
  function weights(contribs) {
    const out = {}, seen = {};
    contribs.filter(c => c.status === 'publicado').sort((a, b) => a.created - b.created).forEach(c => {
      if (c.kind === 'lectura') {
        const k = c.payload.pointId + '|' + c.payload.state, s = seen[k] || (seen[k] = new Set());
        if (s.has(c.by) || s.size >= MAX_READERS) return;
        s.add(c.by);
      }
      const w = c.kind === 'componente' && (c.payload.red || c.payload.tierra || c.payload.solo) ? 1 : WEIGHT[c.kind]; if (w) out[c.by] = (out[c.by] || 0) + w;
    });
    return out;
  }
  /* 70% de lo que toca a autores va a quien resolvió el caso; 30% a quienes construyeron la ficha */
  function splitSale(price, share, caseAuthor, contribs) {
    const total = Math.round(price * share * 100), w = weights(contribs), sum = Object.values(w).reduce((a, b) => a + b, 0);
    const people = {}, base = sum ? total - Math.round(total * CASE_PART) : 0; let given = 0;
    Object.keys(w).forEach(k => { const x = Math.floor(base * w[k] / sum); if (x) people[k] = x; given += x; });
    people[caseAuthor] = (people[caseAuthor] || 0) + total - given;
    Object.keys(people).forEach(k => { people[k] /= 100; });
    return { people, authors: total / 100, platform: (Math.round(price * 100) - total) / 100 };
  }

  root.Ficha = { KINDS, WEIGHT, MIN_POINTS, key, findDuplicate, checks, ready, review, consensus, weights, splitSale };
  if (typeof module !== 'undefined') module.exports = root.Ficha;
})(typeof window !== 'undefined' ? window : globalThis);
