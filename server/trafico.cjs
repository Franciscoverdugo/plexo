/* Tráfico sin cookies ni datos personales. Cada visitante es una huella de su dirección y navegador con una clave que cambia
   y se borra cada día: sirve para contar personas de un día, no para seguirlas al siguiente. No se guarda la dirección. */
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs'), AJ = require('./ajustes.cjs');
db.raw.exec(`CREATE TABLE IF NOT EXISTS visitas(dia TEXT NOT NULL, quien TEXT NOT NULL, cuenta INTEGER NOT NULL DEFAULT 0, origen TEXT NOT NULL, equipo TEXT NOT NULL, paginas INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(dia,quien)) STRICT;
CREATE TABLE IF NOT EXISTS vistas(dia TEXT NOT NULL, que TEXT NOT NULL, ref TEXT NOT NULL, veces INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(dia,que,ref)) STRICT;`);
const DIAS = 180, now = () => Date.now(), dia = (t = now()) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram|curl|wget|python|monitor/i, TOPE = 50000;
let sal = null; function clave() { const d = dia(); if (!sal || sal.d !== d) { try { sal = JSON.parse(AJ.lee('sal', 'null')); } catch { sal = null; } if (!sal || sal.d !== d) { sal = { d, k: crypto.randomBytes(32).toString('hex') }; AJ.pon('sal', JSON.stringify(sal)); } } return sal.k; }
const equipo = ua => /ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? 'Tableta' : /mobi|iphone|android/i.test(ua) ? 'Teléfono' : 'Computadora';
const SITIOS = [[/(^|\.)google\./, 'Google'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'], [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'], [/(^|\.)tiktok\.com$/, 'TikTok'], [/(^|\.)reddit\.com$/, 'Reddit'], [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'X'], [/(^|\.)bing\.com$/, 'Bing'], [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo']];
/* El origen es el nombre del sitio o la etiqueta ?de= de un enlace propio; nunca la dirección completa */
function origen(x, host) {
  const de = String((x && x.de) || '').toLowerCase(); if (/^[a-z0-9-]{2,24}$/.test(de)) return 'Enlace: ' + de; const h = String((x && x.sitio) || '').toLowerCase().replace(/^www\./, '');
  if (!/^[a-z0-9.-]{3,60}$/.test(h) || !h.includes('.') || h === String(host || '').split(':')[0].replace(/^www\./, '') || /^[\d.]+$/.test(h) || /^accounts\.google\./.test(h)) return 'Directo'; const s = SITIOS.find(([re]) => re.test(h)); return s ? s[1] : h;
}
const sube = (que, ref) => db.run('INSERT INTO vistas(dia,que,ref) VALUES(?,?,?) ON CONFLICT(dia,que,ref) DO UPDATE SET veces=veces+1', dia(), que, ref);
/* pasos: los mismos que cuenta uso.cjs. Las visitas de la administración no cuentan. */
function recibe(u, b, ip, ua, host, pantallas) {
  ua = String(ua || ''); if (u && u.role === 'admin' || !ua || BOT.test(ua)) return; const l = (Array.isArray(b.pasos) ? b.pasos.slice(0, 40) : []).filter(Array.isArray), pag = l.filter(x => x[0] === 'pantalla' && pantallas.includes(x[1])), inv = u ? [] : l.filter(x => x[0] === 'invita' && ['vio', 'toco', 'demo'].includes(x[1])).slice(0, 4); if (!pag.length && !inv.length) return;
  const d = dia(), quien = crypto.createHmac('sha256', clave()).update(ip + '|' + ua).digest('base64url').slice(0, 22); if (!db.get('SELECT 1 FROM visitas WHERE dia=? AND quien=?', d, quien) && db.get('SELECT count(*) AS n FROM visitas WHERE dia=?', d).n >= TOPE) return;
  db.tx(() => {
    db.run('INSERT INTO visitas(dia,quien,cuenta,origen,equipo,paginas) VALUES(?,?,?,?,?,?) ON CONFLICT(dia,quien) DO UPDATE SET paginas=paginas+excluded.paginas,cuenta=max(cuenta,excluded.cuenta)', d, quien, u ? 1 : 0, origen(b.origen, host), equipo(ua), pag.length);
    inv.forEach(x => sube('invita', x[1])); pag.forEach(x => sube('pantalla', x[1])); l.filter(x => x[0] === 'ver' && /^[\w-]{1,40}$/.test(String(x[1]))).forEach(x => { if (db.get('SELECT 1 FROM boards WHERE id=? AND public=1 AND confidential=0', String(x[1]))) sube('placa', String(x[1])); });
  });
}
function resumen(u, dias) {
  if (u.role !== 'admin') throw new A.Fail(403, 'No tienes permiso para hacer esto'); const n = [7, 30, 90].includes(Number(dias)) ? Number(dias) : 30, D = [...Array(n)].map((_, i) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - (n - 1 - i)); return dia(t.getTime()); }), desde = D[0], antes = (() => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - (2 * n - 1)); return dia(t.getTime()); })();
  const M = new Map(db.all('SELECT dia,count(*) AS v,sum(cuenta) AS c,sum(paginas) AS p FROM visitas WHERE dia>=? GROUP BY dia', desde).map(r => [r.dia, r])), t0 = new Date(desde + 'T00:00:00').getTime(), altas = new Map(); db.all("SELECT created FROM users WHERE created>=? AND id<>'sistema'", t0).forEach(r => { const d = dia(r.created); altas.set(d, (altas.get(d) || 0) + 1); });
  const suma = (a, z) => db.get('SELECT count(*) AS visitas,coalesce(sum(cuenta),0) AS cuentas,coalesce(sum(paginas),0) AS paginas,coalesce(sum(paginas=1),0) AS una FROM visitas WHERE dia>=? AND dia<?', a, z), por = c => db.all(`SELECT ${c} AS k,count(*) AS n FROM visitas WHERE dia>=? GROUP BY ${c} ORDER BY n DESC,k LIMIT 10`, desde), vistas = (q, max) => db.all('SELECT ref AS k,sum(veces) AS n FROM vistas WHERE que=? AND dia>=? GROUP BY ref ORDER BY n DESC,k LIMIT ?', q, desde, max);
  const nombre = id => { const b = db.get('SELECT body FROM boards WHERE id=? AND public=1 AND confidential=0', id); if (!b) return null; const x = JSON.parse(b.body); return x.name || x.part; };
  return { dias: n, guarda: DIAS, total: Object.assign(suma(desde, '9999'), { altas: [...altas.values()].reduce((a, x) => a + x, 0) }), antes: suma(antes, desde), serie: D.map(d => { const r = M.get(d); return { dia: d, visitas: r ? r.v : 0, cuentas: r ? r.c : 0, paginas: r ? r.p : 0, altas: altas.get(d) || 0 }; }), origen: por('origen'), equipo: por('equipo'), placas: vistas('placa', 12).map(r => Object.assign(r, { nombre: nombre(r.k) })).filter(r => r.nombre), pantallas: vistas('pantalla', 12), invita: Object.fromEntries(vistas('invita', 3).map(r => [r.k, r.n])) };
}
const limpiar = () => { const d = dia(now() - DIAS * 864e5); db.run('DELETE FROM visitas WHERE dia<?', d); db.run('DELETE FROM vistas WHERE dia<?', d); clave(); }; limpiar(); setInterval(limpiar, 36e5).unref();
module.exports = { recibe, resumen, origen };
