/* Cuenta pasos y fallas para mejorar la página. No envía lo que se escribe, se busca ni se mide. */
(function () {
  'use strict';
  let pasos = [], fallas = [], total = 0, pantalla = 'inicio'; const vistas = new Set();
  /* De dónde llega la visita: solo el nombre del sitio, o la etiqueta ?de= de un enlace propio */
  const origen = (() => { const o = { de: new URLSearchParams(location.search).get('de') || '' }; try { o.sitio = new URL(document.referrer).hostname; } catch (e) { o.sitio = ''; } return o; })();
  function envia() {
    if (!Api.state || (!pasos.length && !fallas.length)) return; const body = JSON.stringify({ pasos: pasos.splice(0, 40), fallas: fallas.splice(0, 5), origen });
    fetch('/api/uso', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body }).catch(() => { /* medir nunca estorba */ });
  }
  UI.mide = (paso, ref) => { pasos.push([paso, ref || '']); if (pasos.length >= 40) envia(); };
  let antes = ''; UI.pantallaAntes = () => antes; UI.midePantalla = n => { if (n !== 'comentarios') antes = n; pantalla = n; UI.mide('pantalla', n); };
  UI.falla = e => { const pila = String((e && e.stack) || '').split('\n').find(l => /\/js\//.test(l)) || '', texto = (((e && e.message) || String(e)) + ' ' + pila.trim()).slice(0, 600), k = pantalla + texto; if (vistas.has(k) || ++total > 20) return; vistas.add(k); fallas.push({ pantalla, texto }); envia(); };
  window.addEventListener('error', e => { if (/^ResizeObserver loop/.test(e.message || '')) return; /* aviso del navegador, no una falla */ if (e.error || e.message) UI.falla(e.error || { message: e.message }); });
  window.addEventListener('unhandledrejection', e => { const r = e.reason; if (r instanceof Api.ApiError || (r && r.name === 'AbortError')) return; UI.falla(r); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envia(); });
  setInterval(envia, 20000);
})();
