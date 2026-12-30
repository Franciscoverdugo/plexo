/* Cliente del servidor: sesión por cookie, estado en memoria y errores en español. Las reglas viven en el servidor. */
(function () {
  'use strict';
  class ApiError extends Error { constructor(status, msg, data) { super(msg); this.status = status; this.data = data || {}; } }
  const TABLES = ['boards', 'cases', 'contribs', 'reports', 'requests', 'feedback', 'sales'];
  const FALLBACK = { 400: 'El servidor no aceptó los datos.', 401: 'Tu sesión terminó. Vuelve a entrar.', 403: 'No tienes permiso para hacer esto.', 404: 'Eso ya no existe.', 409: 'Hay un conflicto con algo que ya existe.', 413: 'El archivo es demasiado grande para el servidor.', 429: 'Demasiados intentos. Espera un momento.' };
  let state = null, index = {};
  const files = new Map();

  async function req(method, path, body) {
    const opt = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (method !== 'GET') opt.headers['X-App'] = '1';
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(path, opt); } catch (e) { throw new ApiError(0, 'No hay conexión con el servidor. Revisa que esté encendido e inténtalo de nuevo.'); }
    let data = null; const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      const pub = /^\/api\/(login|register|clave|olvide)$/.test(path);
      /* Sin cuenta se puede ver todo lo público; al querer escribir se ofrece entrar, sin perder la pantalla */
      if (res.status === 401 && !pub && state && state.visita) { if (method !== 'GET' && Api.onCuenta) Api.onCuenta(); throw new ApiError(401, 'Entra con tu cuenta para hacer esto.', data); }
      if (res.status === 401 && !pub) { state = null; index = {}; files.clear(); if (Api.onAuth) Api.onAuth(); }
      throw new ApiError(res.status, (data && typeof data.error === 'string' && data.error) || FALLBACK[res.status] || 'El servidor tuvo un problema. Inténtalo de nuevo.', data);
    }
    if (window.Idioma && Idioma.en && data) gente(path, text);
    return data;
  }
  /* En inglés, los nombres de personas y talleres se dejan como están */
  function gente(path, text) {
    const re = /^\/api\/aportes/.test(path) ? /"(?:byName|name)":"((?:[^"\\]|\\.)+)"/g : path === '/api/foro' ? /"(?:byName|lastBy|by)":"((?:[^"\\]|\\.)+)"/g : /"(?:byName|lastBy|orgName)":"((?:[^"\\]|\\.)+)"/g;
    new Set([...text.matchAll(re)].map(m => m[1])).forEach(n => { try { Idioma.deja(JSON.parse('"' + n + '"')); } catch (e) { /* nombre ilegible */ } });
  }
  function set(s) {
    state = s && typeof s === 'object' ? s : null; index = {};
    if (!state) return;
    if (window.Idioma && Idioma.en) { (state.units || []).forEach(u => { Idioma.deja(u.label); Idioma.deja(u.cliente); }); (state.carpetas || []).forEach(c => Idioma.deja(c.name)); }
    TABLES.forEach(t => { if (!Array.isArray(state[t])) state[t] = []; index[t] = new Map(state[t].map(r => [r.id, r])); });
    if (!Array.isArray(state.unlocked)) state.unlocked = [];
    if (!Array.isArray(state.team)) state.team = [];
  }

  const Api = {
    ApiError, onAuth: null, onCuenta: null,
    get: p => req('GET', p), post: (p, b) => req('POST', p, b || {}), put: (p, b) => req('PUT', p, b || {}), patch: (p, b) => req('PATCH', p, b || {}), del: p => req('DELETE', p),
    get state() { return state; },
    get me() { return state && state.me; },
    async load() { set(await req('GET', '/api/state')); return state; },
    /* Cambia algo y vuelve a leer el estado: el servidor decide qué quedó */
    async act(method, path, body) { const r = await req(method, path, body === undefined && method !== 'DELETE' ? {} : body); await this.load(); return r; },
    drop() { state = null; index = {}; files.clear(); },
    /* La tarjeta de un proyecto no sale en listas ni buscadores: se abre desde su proyecto, con one() */
    all: t => state && state[t] ? t === 'boards' ? state[t].filter(b => !b.unit) : state[t].slice() : [],
    one: (t, id) => index[t] ? index[t].get(id) : undefined,
    fileKey: b => b.plano ? 'plano|' + b.plano : b.id + '|' + ((b.versions || []).length),
    cached(b) { const f = b ? files.get(this.fileKey(b)) : null; return f && typeof f.then !== 'function' ? f : null; },
    async file(b) {
      const k = this.fileKey(b);
      if (!files.has(k)) files.set(k, req('GET', b.plano ? '/api/planos/' + encodeURIComponent(b.plano) + '/file' : '/api/boards/' + encodeURIComponent(b.id) + '/file').then(f => { files.set(k, f); return f; }, e => { files.delete(k); throw e; }));
      return files.get(k);
    },
    uid: () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16)
  };
  window.Api = Api;
})();
