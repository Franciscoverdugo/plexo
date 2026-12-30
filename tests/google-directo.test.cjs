/* Entrar con el botón de Google: sin clave secreta, con firma comprobada */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), http = require('http'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-gdir-')), PORT = 5600 + process.pid % 200, U = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test', GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: '', URL_PUBLICA: U, GOOGLE_LLAVES_PRUEBA: `http://127.0.0.1:${PORT + 1200}/certs` };
const K = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), MALA = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'); let srv, certs, admin;
const post = (p, b, ck = '') => fetch(U + p, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json', Cookie: ck }, body: JSON.stringify(b) }), firma = (c, k = K, alg = 'RS256') => { const x = b64({ alg, kid: 'k1' }) + '.' + b64(c); return x + '.' + crypto.sign('RSA-SHA256', Buffer.from(x), k.privateKey).toString('base64url'); };
test.before(async () => {
  certs = http.createServer((q, s) => s.end(JSON.stringify({ keys: [{ ...K.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }))); await new Promise(r => certs.listen(PORT + 1200, '127.0.0.1', r));
  const o = execFileSync('node', ['server/cuentas.cjs', 'crear', 'admin@test.mx', 'admin', 'Taller', 'admin'], { cwd: ROOT, env }).toString(); srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 400));
  admin = (await post('/api/login', { email: 'admin@test.mx', password: /Contraseña: (.+)/.exec(o)[1] })).headers.get('set-cookie').split(';')[0];
});
test.after(() => { srv.kill(); certs.close(); });
async function viaje(p, x = { modo: 'entrar' }, o = {}) {
  const r = await post('/api/google/ir', {}), j = await r.json(), g = r.headers.get('set-cookie').split(';')[0], c = { iss: 'https://accounts.google.com', aud: 'cliente', exp: Date.now() / 1000 + 600, nonce: j.nonce, email_verified: true, name: 'Lola', ...p }, cred = firma(c, o.llave, o.alg), ck = [o.sinCookie ? '' : g, o.sesion || ''].filter(Boolean).join('; '), z = await post('/api/google/pase', { credential: cred, ...x }, ck);
  return { s: z.status, a: (await z.json()).a, sesion: (z.headers.getSetCookie().find(k => k.startsWith('sesion=')) || '').split(';')[0], otra: () => post('/api/google/pase', { credential: cred, ...x }, ck).then(k => k.json()) };
}
const lola = { sub: '1', email: 'lola@test.mx' };
test('botón de Google: respeta la invitación, entra y el pase sirve una sola vez', async () => {
  const e = await (await fetch(U + '/api/google')).json(); assert.deepEqual([e.listo, e.directo], [true, true]); assert.match((await fetch(U + '/')).headers.get('content-security-policy'), /accounts\.google\.com\/gsi\/client/);
  await fetch(U + '/api/admin/registro', { method: 'PUT', headers: { 'X-App': '1', 'Content-Type': 'application/json', Cookie: admin }, body: '{"modo":"invitacion"}' }); assert.equal((await viaje(lola)).a, '/?google=nueva#/registro'); assert.equal((await viaje(lola, { modo: 'registro', invite: 'NADA' })).s, 400);
  const code = (await (await post('/api/admin/invites', { orgName: 'Taller L' }, admin)).json()).code; let r = await viaje(lola, { modo: 'registro', invite: code }); assert.equal(r.a, '/#/inicio'); assert.ok(r.sesion); r = await viaje(lola); assert.ok(r.sesion); assert.match((await r.otra()).a, /vencio/);
});
test('botón de Google: firma ajena, sin firma, otro destinatario, vencido, nonce ajeno o sin cookie no entran', async () => {
  for (const [p, o] of [[{}, { llave: MALA }], [{}, { alg: 'none' }], [{}, { alg: 'HS256' }], [{ aud: 'otro' }], [{ exp: 1 }], [{ nonce: 'x' }], [{ iss: 'https://malo.test' }], [{}, { sinCookie: true }]]) { const r = await viaje({ ...lola, ...p }, undefined, o); assert.equal(r.sesion, '', JSON.stringify([p, o])); assert.match(r.a, /google=(fallo|vencio)/); }
});
test('botón de Google: conectar pide sesión y nunca une cuentas por correo', async () => {
  const yo = { sub: '7', email: 'admin@test.mx' }; assert.equal((await viaje(yo)).a, '/?google=existe#/entrar'); assert.equal((await viaje(yo, { modo: 'conectar' })).s, 401); assert.equal((await viaje(yo, { modo: 'conectar' }, { sesion: admin })).a, '/?google=conectada#/taller'); assert.ok((await viaje(yo)).sesion);
});
