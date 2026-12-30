/* Entrar y registrarse con Google (OpenID Connect, código de autorización con PKCE).
   Con GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y URL_PUBLICA; en la consola de Google se autoriza la dirección URL_PUBLICA + /api/google/vuelta.
   Solo con GOOGLE_CLIENT_ID y URL_PUBLICA se usa el botón de Google (directo): la consola debe tener URL_PUBLICA como origen de JavaScript. */
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs'), AJ = require('./ajustes.cjs');
const ID = process.env.GOOGLE_CLIENT_ID || '', SECRETO = process.env.GOOGLE_CLIENT_SECRET || '', BASE = (process.env.URL_PUBLICA || 'http://localhost:' + (process.env.PORT || 4173)).replace(/\/+$/, ''), VUELTA = BASE + '/api/google/vuelta';
const CANJE = process.env.NODE_ENV === 'test' && process.env.GOOGLE_CANJE_PRUEBA || 'https://oauth2.googleapis.com/token', listo = !!ID, directo = !!ID && !SECRETO, VIDA = directo ? 36e5 : 6e5;
const LLAVES = process.env.NODE_ENV === 'test' && process.env.GOOGLE_LLAVES_PRUEBA || 'https://www.googleapis.com/oauth2/v3/certs'; let llaves = { hasta: 0, l: [] };
db.raw.exec('CREATE TABLE IF NOT EXISTS google(sub TEXT PRIMARY KEY, user TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL) STRICT');
/* Los intentos con el botón se guardan en la base: un reinicio del servidor no los pierde. */
db.raw.exec('CREATE TABLE IF NOT EXISTS google_intento(state TEXT PRIMARY KEY, nonce TEXT NOT NULL, hasta INTEGER NOT NULL) STRICT');
const espera = new Map(), azar = () => crypto.randomBytes(32).toString('base64url');
const limpia = () => { const n = Date.now(); for (const [k, x] of espera) if (x.hasta < n || espera.size > 2000) espera.delete(k); };

/* Prepara el viaje a Google. modo: entrar, registro (con invitación) o conectar (con sesión abierta). */
function ir(x, u, ip, host) {
  if (!listo) throw new A.Fail(503, 'El acceso con Google todavía no está configurado. Usa tu correo y contraseña.');
  if (host !== new URL(BASE).host) throw new A.Fail(400, 'Google solo funciona desde ' + BASE + '. Abre Plexo Electronics en esa dirección.');
  A.limit('go:' + ip, directo ? 120 : 30, 9e5); limpia(); if (directo) { const state = azar(), nonce = azar(); db.run('DELETE FROM google_intento WHERE hasta<?', Date.now()); db.run('INSERT INTO google_intento VALUES(?,?,?)', state, nonce, Date.now() + VIDA); return { id: ID, nonce, state }; }
  const modo = ['registro', 'conectar'].includes(x.modo) ? x.modo : 'entrar', invite = String(x.invite || '').trim().slice(0, 60);
  if (modo === 'conectar' && !u) throw new A.Fail(401, 'Inicia sesión para continuar'); if (modo === 'registro' && !A.invitado(invite)) throw new A.Fail(400, 'La invitación no es válida o ya venció');
  const state = azar(), v = azar(), nonce = azar(); espera.set(state, { v, nonce, modo, invite, user: u ? u.id : null, hasta: Date.now() + VIDA });
  const q = new URLSearchParams({ client_id: ID, redirect_uri: VUELTA, response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: crypto.createHash('sha256').update(v).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account' });
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, state };
}
/* El id_token llega directo de Google por TLS, por eso basta revisar emisor, destinatario, vigencia y nonce. */
async function persona(code, x) {
  const r = await fetch(CANJE, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: ID, client_secret: SECRETO, redirect_uri: VUELTA, grant_type: 'authorization_code', code_verifier: x.v }) });
  if (!r.ok) throw new Error('Google respondió ' + r.status); const c = JSON.parse(Buffer.from(String((await r.json()).id_token).split('.')[1], 'base64url').toString('utf8'));
  return revisa(c, x);
}
function revisa(c, x) { if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== ID || !(c.exp * 1000 > Date.now()) || c.nonce !== x.nonce || !c.sub) throw new Error('Respuesta de Google no válida'); return c; }
/* Con el botón, el id_token pasa por el navegador: además se comprueba la firma con las llaves públicas de Google. */
async function firmado(t, x) {
  const [a, b, f, ...mas] = String(t || '').slice(0, 8000).split('.'), J = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8')); if (!a || !b || !f || mas.length) throw new Error('Pase incompleto'); const cab = J(a); if (cab.alg !== 'RS256') throw new Error('Firma no aceptada');
  const busca = () => llaves.l.find(k => k.kid === cab.kid && k.kty === 'RSA'); if (llaves.hasta < Date.now() || (!busca() && llaves.hasta < Date.now() + 3540e3)) { const r = await fetch(LLAVES, { redirect: 'error', signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('Llaves de Google: ' + r.status); llaves = { l: (await r.json()).keys || [], hasta: Date.now() + 36e5 }; }
  const k = busca(); if (!k || !crypto.verify('RSA-SHA256', Buffer.from(a + '.' + b), crypto.createPublicKey({ key: k, format: 'jwk' }), Buffer.from(f, 'base64url'))) throw new Error('Firma no válida'); return revisa(J(b), x);
}
/* Pase del botón: mismo resultado que vuelta(), sin salir de la página. */
async function pase(b, cookie, u, ip) {
  if (!directo) throw new A.Fail(404, 'No existe'); A.limit('gv:' + ip, 40, 9e5); const x = db.get('SELECT nonce,hasta FROM google_intento WHERE state=?', cookie || ''), modo = ['registro', 'conectar'].includes(b.modo) ? b.modo : 'entrar', invite = String(b.invite || '').trim().slice(0, 60);
  if (modo === 'conectar' && !u) throw new A.Fail(401, 'Inicia sesión para continuar'); if (modo === 'registro' && !A.invitado(invite)) throw new A.Fail(400, 'La invitación no es válida o ya venció'); db.run('DELETE FROM google_intento WHERE state=?', cookie || '');
  if (!x || x.hasta < Date.now()) return { a: '/?google=vencio#/entrar' }; let g; try { g = await firmado(b.credential, x); } catch (e) { console.error(new Date().toISOString(), 'google', e.message); return { a: '/?google=fallo#/' + (modo === 'conectar' ? 'taller' : modo) }; }
  return entra(g, { modo, invite, user: u ? u.id : null }, u);
}
/* Regreso de Google: devuelve { a: dirección, sesion? }. Nunca une cuentas solo por tener el mismo correo. */
async function vuelta(q, cookie, u) {
  const state = q.get('state') || '', x = espera.get(state); espera.delete(state); const a = (r, h) => ({ a: '/?google=' + r + '#/' + (h || 'entrar') });
  if (!x || x.hasta < Date.now() || !cookie || cookie !== state) return a('vencio'); const casa = x.modo === 'conectar' ? 'taller' : x.modo; if (q.get('error') || !q.get('code')) return a('cancelo', casa);
  let g; try { g = await persona(q.get('code'), x); } catch (e) { console.error(new Date().toISOString(), 'google', e.message); return a('fallo', casa); }
  return entra(g, x, u);
}
async function entra(g, x, u) {
  const a = (r, h) => ({ a: '/?google=' + r + '#/' + (h || 'entrar') }), casa = x.modo === 'conectar' ? 'taller' : x.modo;
  const sub = String(g.sub).slice(0, 255), ya = db.get('SELECT u.id,u.disabled FROM google g JOIN users u ON u.id=g.user WHERE g.sub=?', sub);
  if (x.modo === 'conectar') { if (!u || u.id !== x.user) return a('vencio'); if (ya && ya.id !== u.id) return a('ocupada', casa); if (!ya) { if (db.get('SELECT 1 FROM google WHERE user=?', u.id)) return a('otra', casa); db.run('INSERT INTO google VALUES(?,?,?)', sub, u.id, Date.now()); } return a('conectada', casa); }
  if (ya) return ya.disabled ? a('bloqueada') : { a: '/#/inicio', sesion: A.session(ya.id) };
  const correo = g.email_verified === true ? String(g.email || '').toLowerCase() : ''; if (!correo) return a('correo'); if (db.get('SELECT 1 FROM users WHERE email=?', correo)) return a('existe');
  const libre = x.modo !== 'registro'; if (libre && !AJ.abierto()) return a('nueva', 'registro');
  try { const nombre = String(g.name || '').trim(), id = await (libre ? A.libre : A.alta)({ invite: x.invite, email: correo, name: nombre.length > 1 ? nombre.slice(0, 80) : correo.split('@')[0].padEnd(2, '.'), password: azar() }, n => db.run('INSERT INTO google VALUES(?,?,?)', sub, n, Date.now())); return { a: '/#/inicio', sesion: A.session(id) }; } catch (e) { if (e instanceof A.Fail) return a('invitacion', 'registro'); throw e; }
}
const estado = u => ({ listo, directo, abierto: listo && AJ.abierto(), correo: require('./claves.cjs').listo, conectada: !!(u && db.get('SELECT 1 FROM google WHERE user=?', u.id)) });
module.exports = { ir, vuelta, pase, estado, VIDA, directo };
