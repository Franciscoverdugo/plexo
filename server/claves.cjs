/* Contraseña olvidada: un enlace de un solo uso. Se guarda solo su huella. */
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs'), C = require('./correo.cjs');
const BASE = (process.env.URL_PUBLICA || '').replace(/\/+$/, ''), HORA = 36e5, sha = s => crypto.createHash('sha256').update(s).digest('hex');
db.raw.exec('CREATE TABLE IF NOT EXISTS claves(token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT');
const listo = C.listo && /^https?:\/\//.test(BASE);
/* Un enlace nuevo invalida los anteriores de esa cuenta */
function crea(user, dura) { const t = crypto.randomBytes(32).toString('base64url'), expires = Date.now() + dura; db.tx(() => { db.run('DELETE FROM claves WHERE user=? OR expires<?', user, Date.now()); db.run('INSERT INTO claves VALUES(?,?,?)', sha(t), user, expires); }); return { token: t, expires }; }
/* Siempre contesta lo mismo y sin esperar al correo: no revela si una dirección tiene cuenta */
function pide(email, ip) {
  A.limit('olv:' + ip, 10, HORA); const m = String(email || '').trim().toLowerCase().slice(0, 200); if (!listo) throw new A.Fail(503, 'Todavía no enviamos correos. Pide a quien administra la página un enlace para cambiar tu contraseña.');
  setImmediate(() => { try {
    const u = db.get('SELECT id,email FROM users WHERE email=? AND disabled=0', m); if (!u) return; try { A.limit('olvm:' + m, 3, HORA); } catch { return; }
    C.envia(u.email, 'Cambia tu contraseña de Plexo Electronics', `Alguien pidió cambiar la contraseña de tu cuenta de Plexo Electronics.\n\nAbre este enlace para escribir una nueva. Sirve una sola vez y vence en una hora:\n\n${BASE}/#/clave/${crea(u.id, HORA).token}\n\nSi no fuiste tú, ignora este mensaje: tu contraseña sigue igual.\n`).catch(e => { console.error(new Date().toISOString(), 'correo', e.message); require('./uso.cjs').falla('servidor', 'correo', e.message); });
  } catch (e) { console.error('claves', e.message); } }); return { ok: true };
}
const busca = t => db.get('SELECT c.user FROM claves c JOIN users u ON u.id=c.user WHERE c.token=? AND c.expires>? AND u.disabled=0', sha(String(t || '').slice(0, 100)), Date.now());
async function cambia(t, clave, ip) {
  A.limit('cla:' + ip, 20, 9e5); const vence = () => { throw new A.Fail(400, 'Este enlace ya se usó o venció. Pide uno nuevo.'); }; if (!busca(t)) vence(); const h = await A.hash(A.password(clave));
  return db.tx(() => { const r = busca(t); if (!r) vence(); db.run('UPDATE users SET pass=?,temporary=0 WHERE id=?', h, r.user); db.run('DELETE FROM sessions WHERE user=?', r.user); db.run('DELETE FROM claves WHERE user=?', r.user); return A.session(r.user); });
}
/* La administración genera el enlace y lo entrega por el medio que prefiera */
const enlace = id => { if (!db.get('SELECT 1 FROM users WHERE id=? AND disabled=0', id)) throw new A.Fail(404, 'No se encontró una cuenta activa'); return crea(id, 24 * HORA); };
module.exports = { listo, pide, cambia, enlace };
