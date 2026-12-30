/* Medición de uso propia: qué pasos da la gente y qué falla. Una fila por persona, día y paso; nunca lo que alguien escribe, busca o mide. */
const db = require('./db.cjs'), A = require('./auth.cjs');
db.raw.exec(`CREATE TABLE IF NOT EXISTS uso(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, dia TEXT NOT NULL, paso TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', veces INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(dia,user,paso,ref)) STRICT;
CREATE TABLE IF NOT EXISTS fallas(id INTEGER PRIMARY KEY, lado TEXT NOT NULL, pantalla TEXT NOT NULL, texto TEXT NOT NULL, veces INTEGER NOT NULL DEFAULT 1, primera INTEGER NOT NULL, ultima INTEGER NOT NULL, resuelta INTEGER NOT NULL DEFAULT 0, UNIQUE(lado,pantalla,texto)) STRICT;`);
const DIAS = 180, now = () => Date.now(), dia = (t = now()) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const PANTALLAS = ['inicio', 'biblioteca', 'placa', 'diario', 'comparar', 'conocidas', 'conocida', 'componentes', 'componente', 'comunidad', 'casos', 'caso', 'crear', 'editor', 'masiva', 'aportes', 'ganancias', 'negocio', 'taller', 'admin', 'uso', 'calidad', 'trafico', 'moderacion', 'comentarios', '404'];
/* Lo que el navegador puede reportar. «pagado» no está: solo lo confirmará la tienda, nunca el navegador. */
const CLIENTE = { pantalla: PANTALLAS, buscar: ['con', 'conocida', 'sin'], medir: [''], kit_ver: null, kit_comprar: null, kit_pagar: null };
/* Lo que cuenta el servidor al guardar algo */
const HECHOS = [[/^POST \/api\/boards\/[^/]+\/(measure|readings)$/, 'midio'], [/^POST \/api\/units\/[^/]+\/readings$/, 'midio'], [/^POST \/api\/(contribs|boards\/[^/]+\/(marks|versiones|planos)|correcciones)$/, 'aporto'], [/^POST \/api\/marks\/[^/]+\/(points|pins)$/, 'aporto'], [/^POST \/api\/(contribs\/[^/]+\/verdict|correcciones\/[^/]+\/voto)$/, 'valido'], [/^POST \/api\/boards\/[^/]+\/temas$/, 'pregunto'], [/^POST \/api\/boards\/[^/]+\/comments$/, 'escribio'], [/^POST \/api\/units$/, 'diario'], [/^POST \/api\/boards$/, 'ficha']];
const suma = (user, paso, ref = '') => db.run('INSERT INTO uso(user,dia,paso,ref) VALUES(?,?,?,?) ON CONFLICT(dia,user,paso,ref) DO UPDATE SET veces=veces+1', user, dia(), paso, ref);
const hecho = (u, method, p) => { const k = HECHOS.find(([re]) => re.test(method + ' ' + p)); if (k) try { suma(u.id, k[1]); } catch (e) { console.error('uso', e.message); } };
/* Sin correos, direcciones, textos entre comillas ni identificadores: solo lo necesario para encontrar la falla */
const limpia = s => String(s || '').slice(0, 1200).replace(/\/(?:Users|home|private|var|root)\/[^\s:)]*\//g, '').replace(/https?:\/\/[^\s/)]+/g, '').replace(/[^\s@]+@[^\s@]+/g, '(correo)').replace(/data:[^\s]+/g, '(archivo)').replace(/"[^"]*"|'[^']*'|«[^»]*»|“[^”]*”/g, '(texto)').replace(/\b[\da-f]{12,}\b/gi, '(id)').replace(/\s+/g, ' ').trim().slice(0, 240);
function falla(lado, pantalla, texto) {
  try {
    const t = limpia(texto) || 'Sin mensaje', n = now(); if (!db.get('SELECT 1 FROM fallas WHERE lado=? AND pantalla=? AND texto=?', lado, pantalla, t) && db.get('SELECT count(*) AS n FROM fallas WHERE lado=?', lado).n >= 250) return;
    db.run('INSERT INTO fallas(lado,pantalla,texto,primera,ultima) VALUES(?,?,?,?,?) ON CONFLICT(lado,pantalla,texto) DO UPDATE SET veces=veces+1,ultima=excluded.ultima,resuelta=0', lado, pantalla, t, n, n);
  } catch (e) { console.error('fallas', e.message); }
}
function recibe(u, b) {
  if (u) A.limit('uso:' + u.id, 600, 36e5); const l = u && Array.isArray(b.pasos) ? b.pasos.slice(0, 40) : [], f = Array.isArray(b.fallas) ? b.fallas.slice(0, 5) : [];
  db.tx(() => l.forEach(x => { if (!Array.isArray(x) || !Object.hasOwn(CLIENTE, x[0])) return; const ok = CLIENTE[x[0]], ref = String(x[1] || ''); if (ok ? ok.includes(ref) : /^[\w-]{1,40}$/.test(ref)) suma(u.id, x[0], ref); }));
  f.forEach(x => { if (x && typeof x === 'object') falla('navegador', PANTALLAS.includes(x.pantalla) ? x.pantalla : 'otra', x.texto); }); return { ok: true };
}
const admin = u => { if (u.role !== 'admin') throw new A.Fail(403, 'No tienes permiso para hacer esto'); };
function resumen(u, dias) {
  admin(u); const n = [7, 30, 90].includes(Number(dias)) ? Number(dias) : 30, desde = dia(now() - (n - 1) * 864e5), F = "FROM uso JOIN users ON users.id=uso.user WHERE users.role<>'admin' AND dia>=?";
  const cuenta = (w, ...a) => db.get(`SELECT count(DISTINCT user) AS n ${F}${w ? ' AND ' + w : ''}`, desde, ...a).n, activos = d => db.get(`SELECT count(DISTINCT user) AS n ${F}`, dia(now() - (d - 1) * 864e5)).n;
  return {
    dias: n, guarda: DIAS, activos: { hoy: activos(1), semana: activos(7), mes: activos(30) },
    comunidad: [['Entraron', cuenta('')], ['Abrieron una placa', cuenta("paso='pantalla' AND ref='placa'")], ['Abrieron la herramienta de medir', cuenta("paso='medir'")], ['Guardaron una medición', cuenta("paso='midio'")], ['Aportaron, validaron o preguntaron', cuenta("paso IN('aporto','valido','pregunto','escribio')")], ['Volvieron otro día', db.get(`SELECT count(*) AS n FROM (SELECT user ${F} GROUP BY user HAVING count(DISTINCT dia)>1)`, desde).n]],
    buscar: Object.fromEntries(['con', 'conocida', 'sin'].map(r => [r, db.get(`SELECT coalesce(sum(veces),0) AS n ${F} AND paso='buscar' AND ref=?`, desde, r).n])),
    tienda: [['Vieron un kit', 'kit_ver'], ['Tocaron «Comprar»', 'kit_comprar'], ['Llegaron al pago', 'kit_pagar'], ['Pagaron', 'pagado']].map(([t, p]) => [t, cuenta('paso=?', p)]),
    pantallas: db.all(`SELECT ref, count(DISTINCT user) AS personas, sum(veces) AS veces ${F} AND paso='pantalla' GROUP BY ref ORDER BY veces DESC LIMIT 12`, desde),
    fallas: db.all('SELECT id,lado,pantalla,texto,veces,primera,ultima FROM fallas WHERE resuelta=0 ORDER BY ultima DESC LIMIT 50')
  };
}
const resuelta = (u, id) => { admin(u); if (!db.run('UPDATE fallas SET resuelta=1 WHERE id=?', Number(id) || 0).changes) throw new A.Fail(404, 'No se encontró'); return { ok: true }; };
const limpiar = () => { db.run('DELETE FROM uso WHERE dia<?', dia(now() - DIAS * 864e5)); db.run('DELETE FROM fallas WHERE ultima<?', now() - DIAS * 864e5); };
limpiar(); setInterval(limpiar, 864e5).unref();
module.exports = { PANTALLAS, hecho, falla, recibe, resumen, resuelta, limpia };
