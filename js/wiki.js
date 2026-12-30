/* Wiki de reparación: junta los casos de una misma falla en una misma placa. Sin DOM, con pruebas.
   Un caso: { id, board, falla, por, mediciones: [{ punto, mode, antes, despues, bueno }], causa: [{ clave, pieza, defecto }], prueba: { ok } } */
(function (root) {
  'use strict';
  const D = root.Diario || require('./diario.js'), S = root.Sintomas || require('./sintomas.js');
  /* Solo cuenta lo que se comprobó: se sabe qué era y el equipo quedó probado */
  const comprobado = c => !!(c.prueba && c.prueba.ok === true && c.causa && c.causa.length), clave = c => c.board + '|' + S.norma(c.falla);
  function causas(casos) {
    const M = new Map(), l = casos.filter(comprobado);
    l.forEach(c => { const vistas = new Set(); c.causa.forEach(p => { if (vistas.has(p.clave)) return; vistas.add(p.clave); if (!M.has(p.clave)) M.set(p.clave, { clave: p.clave, pieza: p.pieza, casos: [], defectos: {} }); const g = M.get(p.clave); g.casos.push(c); if (p.defecto) g.defectos[p.defecto] = (g.defectos[p.defecto] || 0) + 1; }); });
    return [...M.values()].map(g => Object.assign(g, { n: g.casos.length, de: l.length, defectos: Object.entries(g.defectos).sort((a, b) => b[1] - a[1]).map(x => x[0]) })).sort((a, b) => b.n - a.n || String(a.pieza).localeCompare(String(b.pieza)));
  }
  const fuera = m => { if (!m.antes) return false; const g = m.bueno || m.despues; return !!g && D.judge(m.mode, m.antes, g).level === 'distinta'; };
  /* Los puntos que salieron mal, primero el que más veces delató la falla */
  function puntos(casos) {
    const M = new Map();
    casos.filter(comprobado).forEach(c => (c.mediciones || []).forEach(m => { const k = m.mode + '|' + D.key({ name: m.punto, mode: m.mode }) + '|' + (m.cond || ''); if (!M.has(k)) M.set(k, { punto: m.punto, mode: m.mode, cond: m.cond || '', bueno: null, mal: [], veces: 0 }); const g = M.get(k); g.veces++; g.bueno = g.bueno || m.bueno || (fuera(m) ? m.despues : null); if (fuera(m)) g.mal.push({ caso: c.id, r: m.antes, causa: c.causa[0] }); }));
    return [...M.values()].filter(g => g.mal.length).sort((a, b) => b.mal.length - a.mal.length || a.veces - b.veces);
  }
  function paginas(casos) {
    const M = new Map(); casos.forEach(c => { const k = clave(c); if (!M.has(k)) M.set(k, { board: c.board, fk: S.norma(c.falla), falla: c.falla, casos: [] }); M.get(k).casos.push(c); });
    /* Lo inventado nunca se suma con lo real: con el primer caso de verdad se van los ejemplos de esa página */
    return [...M.values()].map(p => { if (p.casos.some(c => !c.ejemplo)) p.casos = p.casos.filter(c => !c.ejemplo); p.casos.sort((a, b) => b.created - a.created); return Object.assign(p, { causas: causas(p.casos), puntos: puntos(p.casos), ok: p.casos.filter(comprobado).length, tecnicos: new Set(p.casos.map(c => JSON.stringify(c.por))).size, ejemplo: p.casos.every(c => c.ejemplo) }); }).sort((a, b) => b.casos.length - a.casos.length || a.falla.localeCompare(b.falla));
  }
  root.Wiki = { paginas, causas, puntos, comprobado, fuera }; if (typeof module !== 'undefined') module.exports = root.Wiki;
})(typeof window !== 'undefined' ? window : globalThis);
