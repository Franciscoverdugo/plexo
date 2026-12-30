/* Fallas de cada placa: se leen sin cuenta, las arman y confirman los talleres */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-ave-')), PORT = 8200 + process.pid % 400, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' }, PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let srv, B, V, C; const ck = {};
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c && who) ck[who] = c.split(';')[0]; return { s: r.status, b: await r.json().catch(() => null) }; }
const debe = async (s, ...a) => { const r = await call(...a); assert.equal(r.s, s, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; }, ok = (...a) => debe(200, ...a);
const de = (r, f) => r.fallas.find(x => x.falla === f), url = id => `/api/boards/${id}/averias`;
test.before(async () => {
  execFileSync('node', ['server/contenido.cjs'], { cwd: ROOT, env, stdio: 'ignore' }); const p = {};
  for (const [n, role] of [['admin', 'admin'], ['ana', 'usuario'], ['beto', 'usuario'], ['caro', 'usuario'], ['dani', 'usuario']]) p[n] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', n + '@test.mx', n, 'Taller ' + n, role], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 400)); for (const n in p) await ok(n, 'POST', '/api/login', { email: n + '@test.mx', password: p[n] });
  B = 'obd-phonesappleip6'; C = 'R:' + 'A8';
});
test.after(() => srv.kill());
test('sin cuenta se leen, no se escriben; empiezan por los conectores', async () => {
  const r = await ok('', 'GET', url(B)); V = de(r, 'Sin imagen').pistas[0]; assert.equal(V.pieza, 'J2019'); assert.equal(V.sistema, true); assert.equal(V.si, 0); assert.ok((await ok('', 'GET', '/api/state')).boards.find(b => b.id === B).fallas >= 5);
  await debe(401, '', 'POST', url(B), { falla: 'Sin imagen', clave: C }); await debe(401, '', 'POST', `/api/averias/${V.id}/voto`, { ok: true }); await debe(401, '', 'DELETE', '/api/averias/' + V.id);
});
test('agregar, repetir cuenta como confirmación y el voto propio no', async () => {
  let r = await ok('ana', 'POST', url(B), { falla: 'Se reinicia', clave: C, defecto: 'corto' }), p = de(r, 'Se reinicia').pistas[0]; assert.equal(p.mine, true); assert.equal(p.defecto, 'corto'); assert.equal(p.si, 0); await debe(400, 'ana', 'POST', url(B), { falla: 'se reinicia SOLA', clave: C }); await debe(400, 'ana', 'POST', `/api/averias/${p.id}/voto`, { ok: true });
  r = await ok('beto', 'POST', url(B), { falla: ' reinicia sola', clave: C }); assert.equal(r.repetida, true); assert.equal(de(r, 'Se reinicia').pistas.length, 1); assert.equal(de(r, 'Se reinicia').pistas[0].si, 1);
  await debe(403, 'ana', 'DELETE', '/api/averias/' + p.id); r = await ok('beto', 'POST', `/api/averias/${p.id}/voto`, { ok: null }); assert.equal(de(r, 'Se reinicia').pistas[0].si, 0); r = await ok('ana', 'DELETE', '/api/averias/' + p.id); assert.equal(de(r, 'Se reinicia'), undefined);
});
test('dos talleres dicen que no: deja de salir', async () => { await ok('ana', 'POST', `/api/averias/${V.id}/voto`, { ok: false }); assert.ok(de(await ok('', 'GET', url(B)), 'Sin imagen')); await ok('beto', 'POST', `/api/averias/${V.id}/voto`, { ok: false }); assert.equal(de(await ok('', 'GET', url(B)), 'Sin imagen'), undefined); });
test('lo que quita un revisor no vuelve solo', async () => { const p = de(await ok('ana', 'GET', url(B)), 'No carga').pistas[0]; await debe(403, 'ana', 'DELETE', '/api/averias/' + p.id); await ok('admin', 'DELETE', '/api/averias/' + p.id); assert.equal(de(await ok('', 'GET', url(B)), 'No carga'), undefined); await debe(400, 'ana', 'POST', url(B), { falla: 'No carga', clave: p.clave }); });
test('no entran enlaces, piezas inventadas ni placas privadas', async () => {
  await debe(400, 'ana', 'POST', url(B), { falla: 'mira https://x.mx', clave: C }); await debe(400, 'ana', 'POST', url(B), { falla: 'Sin imagen', clave: 'R:noexiste99' }); await debe(400, 'ana', 'POST', url(B), { falla: 'x', clave: C });
  const b = await ok('ana', 'POST', '/api/boards', { name: 'Privada', part: 'PRV-1', maker: 'X', area: 'Industrial', origin: 'propia', declared: true, confidential: true, points: [], file: { name: 'f.png', dataUrl: PNG } }); await debe(400, 'ana', 'GET', url(b.id)); await debe(404, 'beto', 'GET', url(b.id)); assert.ok([401, 404].includes((await call('', 'GET', url(b.id))).s));
});
test('mis fallas van en mi descarga', async () => { await ok('dani', 'POST', url(B), { falla: 'Se calienta', clave: C }); const e = await ok('dani', 'GET', '/api/export'); assert.equal(e.averias.length, 1); assert.equal(e.averias[0].falla, 'Se calienta'); });
test('una falla que no está en la lista espera a un revisor', async () => {
  for (const f of ['no sirve', 'está mala', 'aaaaaaaa', 'zumba']) await debe(400, 'caro', 'POST', url(B), { falla: f, clave: C });
  let r = await ok('caro', 'POST', url(B), { falla: 'zumba al conectar la fuente.', clave: C }); assert.equal(r.espera, true); const p = de(r, 'Zumba al conectar la fuente').pistas[0]; assert.equal(p.revisa, true); assert.equal(de(await ok('beto', 'GET', url(B)), 'Zumba al conectar la fuente'), undefined); assert.equal(de(await ok('', 'GET', url(B)), 'Zumba al conectar la fuente'), undefined);
  await debe(400, 'beto', 'POST', `/api/averias/${p.id}/voto`, { ok: true }); await debe(403, 'caro', 'POST', `/api/averias/${p.id}/revisar`, {}); assert.deepEqual((await ok('beto', 'GET', '/api/state')).fallasNuevas, []); assert.equal((await ok('admin', 'GET', '/api/state')).fallasNuevas[0].id, p.id);
  await ok('admin', 'POST', `/api/averias/${p.id}/revisar`, { falla: 'Zumba al conectar' }); assert.equal(de(await ok('', 'GET', url(B)), 'Zumba al conectar').pistas[0].byName, 'caro'); r = await ok('beto', 'POST', url(B), { falla: 'ZUMBA AL CONECTAR', clave: C }); assert.equal(r.repetida, true);
  /* Con el nombre común se junta con la que ya existía */
  r = await ok('ana', 'POST', url(B), { falla: 'hierve cuando la prendes', clave: C }); const h = de(r, 'Hierve cuando la prendes').pistas[0], antes = de(r, 'Se calienta').pistas[0].si; r = await ok('admin', 'POST', `/api/averias/${h.id}/revisar`, { falla: 'Se calienta' }); assert.equal(de(r, 'Se calienta').pistas.length, 1); assert.equal(de(r, 'Se calienta').pistas[0].si, antes + 1);
});
test('los nombres comunes no chocan y juntan las formas de decirlo', () => {
  const S = require('../js/sintomas.js'); for (const n of S.todas) assert.equal(S.dentro(n), n); for (const [a, b] of [['La trae porque no prende', 'No enciende'], ['Sin imagen. Antes: otra cosa', 'Sin imagen'], ['iPhone golpeado', ''], ['', '']]) assert.equal(S.dentro(a), b); for (const n of S.todas) assert.equal(S.exacta(n), n); for (const [a, b] of [['no prende', 'No enciende'], ['Está muerta', 'No enciende'], ['bota el fusible', 'Quema el fusible'], ['no flashea', 'No se puede programar']]) assert.equal(S.exacta(a), b); assert.ok(S.busca('touch', 'Teléfonos y tabletas').includes('Táctil no responde'));
  for (const a of ['Teléfonos y tabletas', 'Computadoras', 'Consolas', 'Automotriz', 'Industrial', 'Embebidos y MCU', 'Otra']) for (const n of S.deArea(a)) assert.ok(S.todas.includes(n), n); assert.ok(!S.deArea('Industrial').includes('Táctil no responde'));
});
