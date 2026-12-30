/* Reglas de comunidad: reportes, correcciones con historial, calidad y reparto. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const DAY = 864e5, REPLY_DAYS = 7, REWARD = 1;
  const TYPES = {
    medicion: { label: 'Medición o dato incorrecto', serious: false },
    falta: { label: 'Falta información', serious: false },
    seguridad: { label: 'Riesgo de seguridad', serious: true },
    derechos: { label: 'Contenido sin permiso', serious: true },
    otro: { label: 'Otro', serious: false }
  };
  const STATUS = { abierto: 'Abierto', corregido: 'Corregido, por confirmar', rechazado: 'El autor no está de acuerdo', confirmado: 'Resuelto', descartado: 'Descartado' };
  const NEXT = {
    abierto: { autor: ['corregido', 'rechazado'], revisor: ['confirmado', 'descartado'] },
    corregido: { usuario: ['confirmado', 'abierto'], revisor: ['confirmado', 'abierto'] },
    rechazado: { usuario: ['abierto'], revisor: ['confirmado', 'descartado', 'abierto'] },
    confirmado: {}, descartado: {}
  };
  const pending = r => r.status !== 'confirmado' && r.status !== 'descartado';
  const serious = r => !!(TYPES[r.type] && TYPES[r.type].serious);

  function reportIssues(r) {
    const out = [];
    if (!TYPES[r.type]) out.push('Elige el tipo de problema');
    if ((r.text || '').trim().length < 15) out.push('Explica qué está mal y qué encontraste tú');
    return out;
  }
  /* Autor corrige o responde; quien reportó confirma o reabre; un revisor decide si no hay acuerdo.
     Derechos y seguridad nunca se cierran sin revisor. */
  function canMove(r, to, role) {
    if (role === 'usuario' && to === 'confirmado' && (r.type === 'derechos' || r.type === 'seguridad')) return false;
    return ((NEXT[r.status] || {})[role] || []).includes(to);
  }
  function move(r, to, role, note, now) {
    if (!canMove(r, to, role)) throw new Error('Ese cambio no está permitido');
    if (role === 'autor' && (note || '').trim().length < 10) throw new Error('Explica tu corrección o respuesta');
    return Object.assign({}, r, { status: to, opened: to === 'abierto' ? now : r.opened || r.created, log: (r.log || []).concat({ date: now, role, status: to, note: (note || '').trim() }) });
  }

  const FIELDS = ['title', 'symptom', 'vehicle', 'area', 'system', 'difficulty', 'minutes', 'safety', 'steps', 'cause', 'solution', 'verify'];
  /* Guarda la versión anterior completa. Quien ya compró recibe la corrección sin pagar otra vez. */
  function correct(c, changes, note, now) {
    if ((note || '').trim().length < 10) throw new Error('Describe qué corregiste');
    const clean = {}, before = {};
    FIELDS.forEach(k => { if (k in changes && JSON.stringify(changes[k]) !== JSON.stringify(c[k])) { clean[k] = changes[k]; before[k] = c[k] === undefined ? null : c[k]; } });
    if (!Object.keys(clean).length) throw new Error('No hay cambios que publicar');
    const v = c.version || 1;
    return Object.assign({}, c, clean, { version: v + 1, updated: now, history: (c.history || []).concat({ n: v + 1, date: now, note: note.trim(), fields: Object.keys(clean), before }) });
  }

  /* feedback: {caseId, version, worked:bool}. Solo cuentan quienes desbloquearon el caso. */
  function quality(c, feedback, reports, now) {
    const f = feedback.filter(x => x.caseId === c.id), rs = reports.filter(x => x.caseId === c.id && pending(x));
    const worked = f.filter(x => x.worked).length, rate = f.length ? worked / f.length : null, grave = rs.filter(serious);
    const late = grave.some(r => r.status === 'abierto' && now - (r.opened || r.created) > REPLY_DAYS * DAY);
    const top = f.length >= 10 && rate >= 0.9 && !grave.length;
    return {
      total: f.length, worked, rate, open: rs.length, hold: grave.length > 0, paused: late,
      warn: grave.some(r => r.type === 'seguridad') ? 'Hay un reporte de seguridad en revisión' : grave.length ? 'Hay un error reportado en revisión' : '',
      level: top ? 'Destacado' : f.length >= 3 && rate >= 0.8 ? 'Comprobado por usuarios' : 'Sin suficientes opiniones',
      share: top ? 0.7 : 0.6
    };
  }
  /* Fondo de suscripciones: se reparte por uso con resultado, no por cantidad de contenido subido. */
  function pool(amount, items) {
    const w = items.map(i => i.hold || i.paused ? 0 : Math.max(0, i.worked) * (i.share === 0.7 ? 1.25 : 1)), sum = w.reduce((a, b) => a + b, 0);
    return items.map((i, n) => ({ caseId: i.caseId, usd: sum ? Math.floor(amount * w[n] / sum * 100) / 100 : 0 }));
  }

  root.Community = { TYPES, STATUS, REPLY_DAYS, REWARD, pending, serious, reportIssues, canMove, move, correct, quality, pool };
  if (typeof module !== 'undefined') module.exports = root.Community;
})(typeof window !== 'undefined' ? window : globalThis);
