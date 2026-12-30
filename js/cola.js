/* Sin internet: lo que se mide o se anota espera en este aparato y sale solo cuando vuelve la conexión. Cada envío lleva su número, así nunca se guarda dos veces. */
(function () {
  'use strict';
  const clave = () => Api.me ? 'placalab-cola-' + Api.me.id : '', lee = () => { try { const l = JSON.parse(localStorage.getItem(clave()) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const guarda = l => { if (!clave()) return false; try { if (l.length) localStorage.setItem(clave(), JSON.stringify(l)); else localStorage.removeItem(clave()); return true; } catch (e) { return false; } };
  const numero = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join(''), avisa = () => window.dispatchEvent(new Event('cola'));
  const sinRed = e => e && (e.status === 0 || (e.status >= 502 && e.status <= 504)); let andando = false;
  const Cola = {
    /* info: { unit, lecturas: [...] o nota: 'texto' }, para enseñarlo mientras espera */
    async manda(path, body, info) {
      const b = Object.assign({ envio: numero() }, body);
      try { return await Api.post(path, b); } catch (e) { if (!sinRed(e) || !Api.me) throw e; const l = lee(); l.push(Object.assign({ id: b.envio, path, body: b, en: Date.now() }, info)); if (!guarda(l)) throw e; avisa(); return { pendiente: true }; }
    },
    de: unit => lee().filter(x => x.unit === unit), cuantas: () => lee().length,
    quita(id) { guarda(lee().filter(x => x.id !== id)); avisa(); },
    lecturas: unit => Cola.de(unit).flatMap(x => (x.lecturas || []).map(r => Object.assign({}, r, { id: 'cola:' + x.id, cola: x.id, created: x.en, pend: true, mal: x.mal }))),
    notas: unit => Cola.de(unit).filter(x => x.nota).map(x => ({ id: 'cola:' + x.id, cola: x.id, kind: 'nota', text: x.nota, created: x.en, mine: true, pend: true, mal: x.mal })),
    async envia() {
      if (andando || !Api.me || !lee().some(x => !x.mal)) return; andando = true; let n = 0, malas = 0;
      try {
        for (const x of lee().filter(y => !y.mal)) {
          try { await Api.post(x.path, Object.assign({}, x.body, { hace: Date.now() - x.en })); guarda(lee().filter(y => y.id !== x.id)); n++; }
          catch (e) { if (sinRed(e) || e.status === 401 || e.status === 429 || e.status >= 500) break; guarda(lee().map(y => y.id === x.id ? Object.assign(y, { mal: e.message }) : y)); malas++; }
        }
      } finally { andando = false; }
      if (n) { UI.toast(n === 1 ? 'Volvió la conexión: se envió lo que esperaba' : 'Volvió la conexión: se enviaron ' + n + ' pendientes'); try { await Api.load(); UI.refreshChrome(); } catch (e) { /* se vuelve a leer después */ } }
      if (malas) UI.toast('Algo que esperaba no se pudo guardar. Míralo en su proyecto.', 'bad'); if (n || malas) avisa();
    }
  };
  window.Cola = Cola; window.addEventListener('online', () => Cola.envia()); document.addEventListener('visibilitychange', () => { if (!document.hidden) Cola.envia(); }); setInterval(() => { if (!document.hidden) Cola.envia(); }, 20000);
})();
