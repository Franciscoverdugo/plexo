const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'placalab-google-')), PORT = 4960 + process.pid % 30, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test', GOOGLE_CLIENT_ID: 'cliente', GOOGLE_CLIENT_SECRET: 'secreto', URL_PUBLICA: `http://127.0.0.1:${PORT}`, GOOGLE_CANJE_PRUEBA: `http://127.0.0.1:${PORT + 1300}/token` };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let srv; const cookies = {};
async function call(who, method, p, body, h = {}) {
  const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(cookies[who] ? { Cookie: cookies[who] } : {}), ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
  const c = r.headers.get('set-cookie'); if (c && who) cookies[who] = c.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, b: j, h: r.headers };
}
const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 300)); return r.b; };
const fails = async (code, ...a) => { const r = await call(...a); assert.equal(r.s, code, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 300)); return r.b; };
const st = who => ok(who, 'GET', '/api/state');
test.before(async () => {
  for (const [k, role] of [['admin', 'admin'], ['ana', 'usuario'], ['beto', 'usuario'], ['rev', 'revisor']]) {
    const o = execFileSync('node', ['server/cuentas.cjs', 'crear', k + '@test.mx', k, 'Taller ' + k, role], { cwd: ROOT, env }).toString(); cookies[k + ':p'] = /Contraseña: (.+)/.exec(o)[1];
  }
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 400));
  for (const k of ['admin', 'ana', 'beto', 'rev']) await ok(k, 'POST', '/api/login', { email: k + '@test.mx', password: cookies[k + ':p'] });
});
test.after(() => srv.kill());

/* Un Google de mentira: contesta el canje con los datos de la persona que toca */
const http = require('http'); let quien = {}, pedido = null, google;
test.before(() => new Promise(r => { google = http.createServer((q, s) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { pedido = new URLSearchParams(b); const c = Object.assign({ iss: 'https://accounts.google.com', aud: 'cliente', exp: Date.now() / 1000 + 600 }, quien); s.end(JSON.stringify({ id_token: 'x.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.x' })); }); }).listen(PORT + 1300, '127.0.0.1', r); }));
test.after(() => google.close());
async function viaje(persona, datos, sesion, trampa = {}) {
  const r = await fetch(URL_ + '/api/google/ir', { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(sesion ? { Cookie: cookies[sesion] } : {}) }, body: JSON.stringify(datos) }), j = await r.json(); if (!r.ok) return { s: r.status, e: j.error };
  const u = new URL(j.url), g = r.headers.get('set-cookie').split(';')[0]; quien = Object.assign({ nonce: u.searchParams.get('nonce') }, persona); const v = await fetch(URL_ + '/api/google/vuelta?' + new URLSearchParams({ code: 'abc', state: trampa.state || u.searchParams.get('state') }), { redirect: 'manual', headers: { Cookie: [trampa.sinCookie ? '' : g, sesion ? cookies[sesion] : ''].filter(Boolean).join('; ') } });
  return { u, s: v.status, a: v.headers.get('location'), sesion: (v.headers.getSetCookie().find(c => c.startsWith('sesion=')) || '').split(';')[0] };
}
const invita = async () => (await ok('admin', 'POST', '/api/admin/invites', { orgName: 'Taller Google' })).code, lola = { sub: '111', email: 'lola@test.mx', email_verified: true, name: 'Lola' };
test('google: sin invitación no se crea la cuenta; con invitación sí, y después entra sola', async () => {
  await ok('admin', 'PUT', '/api/admin/registro', { modo: 'invitacion' }); let r = await viaje(lola, { modo: 'entrar' }); assert.equal(r.u.host, 'accounts.google.com'); assert.equal(r.u.searchParams.get('code_challenge_method'), 'S256'); assert.equal(r.a, '/?google=nueva#/registro'); assert.equal(r.sesion, ''); assert.equal((await viaje(lola, { modo: 'registro', invite: 'NADA' })).s, 400);
  const code = await invita(); r = await viaje(lola, { modo: 'registro', invite: code }); assert.equal(r.a, '/#/inicio'); assert.ok(r.sesion); assert.ok(pedido.get('code_verifier').length > 40); cookies.lola = r.sesion; const s = await st('lola'); assert.deepEqual([s.me.name, s.me.email, s.me.role], ['Lola', 'lola@test.mx', 'usuario']);
  assert.equal((await viaje({ ...lola, sub: '222', email: 'otra@test.mx' }, { modo: 'registro', invite: code })).s, 400, 'la invitación sirve una vez'); r = await viaje(lola, { modo: 'entrar' }); assert.ok(r.sesion);
});
test('google: con el registro abierto cualquiera crea su cuenta, con su propio taller y sin permisos', async () => {
  await fails(403, 'ana', 'PUT', '/api/admin/registro', { modo: 'abierto' }); await ok('admin', 'PUT', '/api/admin/registro', { modo: 'abierto' }); assert.equal((await ok('', 'GET', '/api/google')).abierto, true);
  const r = await viaje({ sub: '900', email: 'nuevo@test.mx', email_verified: true, name: 'Nuevo Técnico' }, { modo: 'entrar' }); assert.equal(r.a, '/#/inicio'); cookies.nuevo = r.sesion; const s = await st('nuevo'); assert.deepEqual([s.me.role, s.me.orgRole, s.me.orgName, s.team.length], ['usuario', 'dueño', 'Taller de Nuevo Técnico', 1]);
  assert.equal((await viaje({ sub: '901', email: 'falso@test.mx', email_verified: false, name: 'Falso' }, { modo: 'entrar' })).a, '/?google=correo#/entrar'); assert.equal((await viaje({ sub: '902', email: 'ana@test.mx', email_verified: true, name: 'Otra Ana' }, { modo: 'entrar' })).a, '/?google=existe#/entrar');
});
test('google: el mismo correo no une cuentas; se conecta con la sesión abierta', async () => {
  const ana = { sub: '333', email: 'ana@test.mx', email_verified: true, name: 'Ana' }; let r = await viaje(ana, { modo: 'entrar' }); assert.equal(r.a, '/?google=existe#/entrar'); assert.equal(r.sesion, ''); assert.equal((await viaje(ana, { modo: 'conectar' })).s, 401);
  r = await viaje(ana, { modo: 'conectar' }, 'ana'); assert.equal(r.a, '/?google=conectada#/taller'); assert.equal((await ok('ana', 'GET', '/api/google')).conectada, true); assert.ok((await viaje(ana, { modo: 'entrar' })).sesion); assert.equal((await viaje(ana, { modo: 'conectar' }, 'beto')).a, '/?google=ocupada#/taller');
});
test('google: estado ajeno, sin cookie, otro destinatario, vencido o nonce distinto no entran', async () => {
  for (const [p, t] of [[lola, { state: 'x' }], [lola, { sinCookie: true }], [{ ...lola, aud: 'otro' }], [{ ...lola, exp: 1 }], [{ ...lola, nonce: 'x' }], [{ ...lola, iss: 'https://malo.test' }]]) { const r = await viaje(p, { modo: 'entrar' }, null, t); assert.equal(r.s, 303); assert.equal(r.sesion, '', JSON.stringify([p, t])); assert.match(r.a, /google=(vencio|fallo)/); }
  assert.equal((await viaje({ ...lola, sub: '9', email: 'nuevo@test.mx', email_verified: false }, { modo: 'entrar' })).a, '/?google=correo#/entrar');
});
test('tipo de pieza: la provisional la corrige cualquiera; con número de parte, solo su autor', async () => {
  const foto = { part: 'TIPO-1', name: 'Equipo', maker: 'Acme', area: 'Industrial', origin: 'propia', declared: true, points: Array.from({ length: 5 }, (_, i) => ({ id: 'p' + i, name: 'Punto ' + i, at: [i, i], mode: 'V', condition: 'Con 24 V' })), file: { name: 'a.png', dataUrl: PNG } }, b = await ok('ana', 'POST', '/api/boards', foto), c = await ok('ana', 'POST', `/api/boards/${b.id}/publish`); await ok('rev', 'POST', `/api/contribs/${c.id}/review`, { to: 'publicado' });
  const m = await ok('ana', 'POST', `/api/boards/${b.id}/marks`, { doc: '', solo: true, tipo: 'chip', at: [50, 50], w: 20, h: 20, pins: [] }), r = `/api/marks/${m.id}/tipo`; assert.equal(m.payload.t, 'Chip 1'); const x = await ok('beto', 'POST', r, { tipo: 'capacitor' }); assert.deepEqual([x.payload.t, x.payload.tipo], ['Capacitor 1', 'capacitor']); await fails(400, 'ana', 'POST', r, { tipo: 'constructor' }); await fails(400, 'ana', 'POST', r, { tipo: 'punto' });
  const n = await ok('ana', 'POST', `/api/boards/${b.id}/marks`, { doc: '', t: 'SS34', tipo: 'chip', at: [150, 50], w: 20, h: 20, pins: [] }), q = `/api/marks/${n.id}/tipo`; await fails(403, 'beto', 'POST', q, { tipo: 'diodo' }); assert.deepEqual((({ t, tipo }) => [t, tipo])((await ok('ana', 'POST', q, { tipo: 'diodo' })).payload), ['SS34', 'diodo']);
});
