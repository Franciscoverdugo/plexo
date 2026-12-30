/* Español e inglés. La página se escribe en español; en inglés, este archivo cambia cada texto al aparecer, con el diccionario de js/en.js.
   Lo que escribe la gente (mensajes, notas) no se toca. Un texto que falta en el diccionario se queda en español. */
(function (root) {
  'use strict';
  const CLAVE = 'placalab-idioma', HUECO = '{}';
  /* dic: { 'Guardar': 'Save', 'Medir {}': 'Measure {}' }. Cada {} es un valor y conserva su orden. */
  function motor(dic) {
    /* Una forma con pocas letras, como «{} en {}», solo vale con valores de una palabra: si no, traduciría a medias lo que escribe la gente */
    const ajeno = new Set(), exacto = new Map(), formas = [], hecho = new Map(), esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), junta = s => s.replace(/\s+/g, ' ').trim();
    for (const k in dic) {
      if (!k.includes(HUECO)) { exacto.set(junta(k), dic[k]); continue; }
      const p = junta(k).split(HUECO), letras = p.join('').replace(/[^a-záéíóúñü]/gi, '').length; if (letras < 2) continue;
      formas.push({ letras, ini: p[0], fin: p[p.length - 1], re: new RegExp('^' + p.map(esc).join('(.+?)') + '$'), en: dic[k].split(HUECO) });
    }
    formas.sort((a, b) => b.letras - a.letras);
    /* Un valor no puede llevarse el separador, y en una forma corta tiene que ser una palabra o algo conocido */
    const cabe = (f, m) => m.slice(1).every(x => !/^[·:,]|[·:,]$/.test(x.trim()) && (f.letras >= 6 || !/\s/.test(x) || ajeno.has(x) || exacto.has(x))), SEP = [' · ', ': ', ', '];
    function frase(s, nivel) {
      if (ajeno.has(s)) return s;
      const e = exacto.get(s); if (e !== undefined) return e; if (!/[a-záéíóúñ]{2}/i.test(s)) return s;
      /* Si cada parte está en el diccionario, se traduce por partes antes que con una forma */
      for (const sep of SEP) if (s.includes(sep)) { const l = s.split(sep); if (l.every(x => exacto.has(x) || ajeno.has(x))) return l.map(x => ajeno.has(x) ? x : exacto.get(x)).join(sep); }
      /* «ana: guardó una medición»: el nombre se queda y lo demás se traduce entero */
      const dos = s.indexOf(': '); if (dos > 0 && exacto.has(s.slice(dos + 2)) && !exacto.has(s.slice(0, dos + 1))) return frase(s.slice(0, dos), nivel + 1) + ': ' + exacto.get(s.slice(dos + 2));
      if (nivel < 3) {
        for (const f of formas) { if (!s.startsWith(f.ini) || !s.endsWith(f.fin)) continue; const m = f.re.exec(s); if (m && cabe(f, m)) return f.en.map((x, i) => x + (i < f.en.length - 1 ? frase(m[i + 1].trim(), nivel + 1) : '')).join(''); }
      }
      if (nivel < 2) {
        for (const sep of SEP) if (s.includes(sep)) { const l = s.split(sep), t = l.map(x => frase(x.trim(), nivel + 1)); if (t.some((x, i) => x !== l[i].trim())) return t.join(sep); }
      }
      return s;
    }
    const traduce = function (t) {
      const s = String(t); let r = hecho.get(s); if (r !== undefined) return r; const n = junta(s); if (!n || n.length > 1500) return s;
      const x = frase(n, 0); r = x === n ? s : /^\s*/.exec(s)[0] + x + /\s*$/.exec(s)[0]; if (hecho.size > 8000) hecho.clear(); hecho.set(s, r); return r;
    };
    /* Nombres que puso una persona (un proyecto, una carpeta): nunca se traducen, ni dentro de otra frase */
    traduce.deja = n => { const s = junta(String(n || '')); if (s && !ajeno.has(s)) { ajeno.add(s); hecho.clear(); } };
    return traduce;
  }
  if (typeof module === 'object' && module.exports) { module.exports = { motor }; return; }

  let lang = ''; try { lang = localStorage.getItem(CLAVE) || ''; } catch (e) { /* sin almacenamiento */ }
  const pedido = /[?&]lang=(en|es)\b/.exec(location.search); if (pedido) { lang = pedido[1]; try { localStorage.setItem(CLAVE, lang); } catch (e) { /* sin almacenamiento */ } }
  if (lang !== 'en' && lang !== 'es') lang = /^es\b/i.test(navigator.language || 'es') ? 'es' : 'en';
  const I = root.Idioma = { lang, en: lang === 'en', loc: lang === 'en' ? 'en-US' : 'es-MX', t: s => s, nombres: [], deja(n) { if (I.t.deja) I.t.deja(n); else if (I.en) I.nombres.push(n); return n; }, texto: s => String(s).split('\n').map(x => I.t(x)).join('\n'),
    cambia() { try { localStorage.setItem(CLAVE, lang === 'en' ? 'es' : 'en'); } catch (e) { /* sin almacenamiento */ } location.search ? location.replace(location.pathname + location.hash) : location.reload(); } };
  if (!I.en) return;
  const html = document.documentElement; html.lang = 'en'; html.classList.add('idioma-espera');
  const listo = () => html.classList.remove('idioma-espera'), s = document.createElement('script'); s.src = '/js/en.js'; s.onload = arranca; s.onerror = listo; document.head.append(s); setTimeout(listo, 5000);

  /* Lo que escribió una persona se deja igual */
  const AJENO = '[translate="no"], script, style, textarea, code, pre, svg', ATR = ['aria-label', 'placeholder', 'title', 'alt'], puesto = new WeakMap(), puestoA = new WeakMap();
  function nodo(n) {
    const v = n.data; if (!v || puesto.get(n) === v) return; const p = n.parentElement; if (!p || p.closest(AJENO)) return; const x = I.t(v); if (x === v) return;
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', v.trim()); /* sin esto cambiaría el valor que se guarda */
    puesto.set(n, x); n.data = x;
  }
  function atributo(e, a) {
    const v = e.getAttribute(a); if (!v) return; let m = puestoA.get(e); if (m && m[a] === v) return; if (e.closest('[translate="no"]')) return; const x = I.t(v); if (x === v) return;
    if (!m) puestoA.set(e, m = {}); m[a] = x; e.setAttribute(a, x);
  }
  function elemento(e) {
    if (e.nodeType === 3) { nodo(e); return; } if (e.nodeType !== 1) return;
    const w = document.createTreeWalker(e, 5); for (let n = e; n; n = w.nextNode()) if (n.nodeType === 3) nodo(n); else { for (const a of ATR) if (n.hasAttribute(a)) atributo(n, a); if (n.tagName === 'A') { const u = n.getAttribute('href'); if (u === '/privacidad') n.setAttribute('href', '/privacy'); else if (u === '/terminos') n.setAttribute('href', '/terms'); } }
  }
  function arranca() {
    I.t = motor(root.IDIOMA_EN || {}); I.nombres.forEach(I.t.deja); const op = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATR };
    new MutationObserver(l => l.forEach(m => { if (m.type === 'childList') m.addedNodes.forEach(elemento); else if (m.type === 'characterData') nodo(m.target); else atributo(m.target, m.attributeName); })).observe(html, op);
    /* Los letreros sobre la foto se dibujan, no son texto de la página */
    const C = CanvasRenderingContext2D.prototype; ['fillText', 'strokeText', 'measureText'].forEach(k => { const f = C[k]; C[k] = function (t, ...r) { return f.call(this, typeof t === 'string' ? I.t(t) : t, ...r); }; });
    elemento(html); listo();
  }
})(typeof window === 'undefined' ? globalThis : window);
