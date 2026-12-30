/* Reglas de negocio puras: derechos, publicación, reparto y proyección. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const HOLD_DAYS = 21, AUTHOR_SHARE = 0.6;
  const ORIGIN = { propia: 'Fotos o mediciones propias', abierta: 'Hardware abierto', permiso: 'Con permiso escrito', desconocido: 'Origen sin comprobar' };
  const cents = v => Math.round(v * 100) / 100;

  function rights(b) {
    const no = why => ({ ok: false, why });
    if (b.confidential) return no('Placa confidencial: solo uso interno');
    if (b.origin === 'propia') return b.declared ? { ok: true, why: 'Autoría declarada' } : no('Falta declarar que el material es tuyo');
    if (b.origin === 'abierta') return b.license && /^https?:\/\//.test(b.source || '') ? { ok: true, why: b.license } : no('Falta la licencia o el enlace a la fuente');
    if (b.origin === 'permiso') return (b.evidence || '').trim().length >= 10 ? { ok: true, why: 'Permiso registrado' } : no('Falta describir el permiso: quién, cuándo y para qué');
    return no('Sin origen comprobado: solo uso privado');
  }

  function caseIssues(c, board) {
    const out = [];
    if (!board) out.push('Elige una placa');
    else { const r = rights(board); if (!r.ok) out.push('Derechos: ' + r.why); }
    if ((c.title || '').trim().length < 8) out.push('Escribe un título descriptivo');
    if ((c.symptom || '').trim().length < 15) out.push('Describe el síntoma');
    const steps = c.steps || [];
    if (steps.length < 3) out.push('Agrega al menos 3 mediciones');
    if (steps.some(s => !(s.title || '').trim() || !(s.expected || '').trim())) out.push('Cada medición necesita nombre y valor esperado');
    if ((c.solution || '').trim().length < 20) out.push('Explica la reparación y cómo la comprobaste');
    if (!(c.price >= 1 && c.price <= 50)) out.push('El precio debe estar entre 1 y 50 créditos');
    return out;
  }

  const split = (price, share = AUTHOR_SHARE) => { const author = cents(price * share); return { author, platform: cents(price - author) }; };
  /* blocked: ids de casos con un reporte grave pendiente; su pago sigue retenido */
  function balance(sales, now, blocked = []) {
    const out = { held: 0, ready: 0, refunded: 0, platform: 0 };
    sales.forEach(s => {
      if (s.refunded) { out.refunded += s.author; return; }
      out.platform += s.platform;
      out[now - s.date >= HOLD_DAYS * 864e5 && !blocked.includes(s.caseId) ? 'ready' : 'held'] += s.author;
    });
    Object.keys(out).forEach(k => { out[k] = cents(out[k]); });
    return out;
  }

  const BASE = {
    signups: 300, growth: 8, convPro: 4, convShop: 0.5, pricePro: 9, priceShop: 29, churnPro: 7, churnShop: 3.5, churnFree: 15,
    casesPer100: 3, priceCase: 5, poolPro: 40, poolShop: 20, authorCase: 60, feePct: 5, feeFix: 0.3, fixed: 900, reviews: 40, reviewCost: 4, acquisition: 1, months: 24
  };
  function project(input) {
    const p = Object.assign({}, BASE, input), rows = [], pc = v => v / 100;
    let free = 0, pro = 0, shop = 0, cash = 0, signups = p.signups;
    for (let m = 1; m <= p.months; m++) {
      if (m > 1) signups *= 1 + pc(p.growth);
      free = free * (1 - pc(p.churnFree)) + signups * (1 - pc(p.convPro) - pc(p.convShop));
      pro = pro * (1 - pc(p.churnPro)) + signups * pc(p.convPro);
      shop = shop * (1 - pc(p.churnShop)) + signups * pc(p.convShop);
      const sold = free * pc(p.casesPer100), rPro = pro * p.pricePro, rShop = shop * p.priceShop, rCase = sold * p.priceCase;
      const net = (r, n) => Math.max(0, r - r * pc(p.feePct) - n * p.feeFix);
      /* Los casos se pagan con paquetes de 10 créditos: la cuota fija se reparte */
      const nPro = net(rPro, pro), nShop = net(rShop, shop), nCase = net(rCase, rCase / 10);
      const revenue = rPro + rShop + rCase, fees = revenue - nPro - nShop - nCase;
      const authors = nPro * pc(p.poolPro) + nShop * pc(p.poolShop) + rCase * pc(p.authorCase);
      const costs = p.fixed + p.reviews * p.reviewCost + signups * p.acquisition;
      const profit = revenue - fees - authors - costs;
      cash += profit;
      rows.push({ m, signups, free, pro, shop, revenue, fees, authors, costs, profit, cash });
    }
    const firstProfit = rows.find((r, i) => rows.slice(i).every(x => x.profit > 0));
    return { rows, last: rows[rows.length - 1], breakEven: firstProfit ? firstProfit.m : null, need: Math.max(0, -Math.min(0, ...rows.map(r => r.cash))) };
  }

  root.Model = { ORIGIN, HOLD_DAYS, AUTHOR_SHARE, BASE, rights, caseIssues, split, balance, project };
  if (typeof module !== 'undefined') module.exports = root.Model;
})(typeof window !== 'undefined' ? window : globalThis);
