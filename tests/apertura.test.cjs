/* Lo necesario para abrir la página: textos legales, contacto, comentarios, baja de cuenta, límites de espacio y copia diaria */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process'), { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-abre-')), PORT = 8200 + process.pid % 400, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test', ORG_QUOTA_MB: '1' };
const ck = {}, clave = {}, PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; let srv, B;
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'), t = await r.text(); if (c && who) ck[who] = c.split(';')[0]; let b; try { b = JSON.parse(t); } catch { b = t; } return { s: r.status, b }; }
const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; }, fails = async (s, ...a) => { const r = await call(...a); assert.equal(r.s, s, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; };
test.before(async () => {
  execFileSync('node', ['server/contenido.cjs'], { cwd: ROOT, env, stdio: 'ignore' });
  for (const n of ['admin', 'anabel', 'beto']) clave[n] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', n + '@test.mx', n, 'Taller ' + n, n === 'admin' ? 'admin' : 'usuario'], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r, no) => { srv.stdout.once('data', r); srv.once('exit', () => no(new Error('el servidor no arrancó'))); }); await new Promise(r => setTimeout(r, 300));
  for (const n in clave) await ok(n, 'POST', '/api/login', { email: n + '@test.mx', password: clave[n] });
  B = (await ok('anabel', 'GET', '/api/state')).boards.find(b => b.kind === 'datos');
});
test.after(() => { srv.kill(); });

test('privacidad y términos se leen sin cuenta, y el contacto lo pone solo la administración', async () => {
  for (const p of ['/privacidad', '/terminos', '/robots.txt']) await ok('', 'GET', p); const h = await fetch(URL_ + '/', { method: 'HEAD' }); assert.equal(h.status, 200); assert.equal(await h.text(), '');
  await fails(401, '', 'PUT', '/api/admin/contacto', { correo: 'x@test.mx' }); await fails(403, 'anabel', 'PUT', '/api/admin/contacto', { correo: 'x@test.mx' }); await fails(400, 'admin', 'PUT', '/api/admin/contacto', { correo: 'no es correo' });
  await ok('admin', 'PUT', '/api/admin/contacto', { correo: 'hola@test.mx', responsable: '<script>x</script>' }); const t = await ok('', 'GET', '/privacidad'); assert.match(t, /mailto:hola@test\.mx/); assert.ok(!t.includes('<script>x'));
});
test('comentarios: con y sin cuenta, con límite, y solo los lee la administración', async () => {
  await fails(400, '', 'POST', '/api/opiniones', { texto: 'no' }); await ok('', 'POST', '/api/opiniones', { texto: 'No encontré mi placa', contacto: 'luis', pantalla: 'inicio' }); await ok('anabel', 'POST', '/api/opiniones', { texto: 'La foto no abre', contacto: 'se ignora', pantalla: '<b>' });
  await fails(401, '', 'GET', '/api/admin/opiniones'); await fails(403, 'anabel', 'GET', '/api/admin/opiniones'); const l = (await ok('admin', 'GET', '/api/admin/opiniones')).abiertas; assert.equal(l.length, 2); assert.equal(l.find(x => x.nombre === 'anabel').contacto, ''); assert.equal(l.find(x => x.nombre === 'anabel').pantalla, '');
  await fails(403, 'anabel', 'POST', '/api/admin/opiniones/' + l[0].id); await ok('admin', 'POST', '/api/admin/opiniones/' + l[0].id); assert.equal((await ok('admin', 'GET', '/api/admin/opiniones')).total, 1);
  let s = 200; for (let i = 0; i < 12 && s === 200; i++) s = (await call('', 'POST', '/api/opiniones', { texto: 'otra vez ' + i })).s; assert.equal(s, 429);
});
test('el espacio de cada taller tiene límite', async () => {
  const grande = 'data:image/png;base64,' + Buffer.concat([Buffer.from(PNG.split(',')[1], 'base64'), Buffer.alloc(1.2 * 1048576)]).toString('base64'); const r = await fails(400, 'beto', 'POST', '/api/units', { part: 'X-1', name: 'x', photo: grande }); assert.match(r.error, /espacio/);
});
test('borrar la cuenta: se va lo privado y el nombre; lo publicado queda', async () => {
  const x = await ok('anabel', 'POST', '/api/units', { part: 'P-9', name: 'Radio de mi tía', photo: PNG }); await ok('anabel', 'POST', `/api/units/${x.id}/tarjeta`); await ok('anabel', 'POST', '/api/notas', { kind: 'texto', text: 'secreto de anabel' }); await ok('anabel', 'POST', '/api/carpetas', { name: 'Mis cosas' });
  await ok('anabel', 'POST', `/api/boards/${B.id}/comments`, { text: 'Yo la medí ayer' }); const vieja = ck.anabel;
  await fails(400, 'anabel', 'POST', '/api/baja', { confirma: 'no' }); await fails(400, 'admin', 'POST', '/api/baja', { confirma: 'BORRAR' }); await fails(401, '', 'POST', '/api/baja', { confirma: 'BORRAR' }); await ok('anabel', 'POST', '/api/baja', { confirma: 'borrar' });
  ck.anabel = vieja; await fails(401, 'anabel', 'GET', '/api/units'); await fails(401, 'x', 'POST', '/api/login', { email: 'anabel@test.mx', password: clave.anabel });
  const c = (await ok('beto', 'GET', `/api/boards/${B.id}/comments`)).comments.find(k => k.text === 'Yo la medí ayer'); assert.ok(c); assert.ok(!JSON.stringify(c).includes('anabel')); assert.ok(!(await ok('admin', 'GET', '/api/admin/users')).users.some(u => /eliminada/.test(u.email)));
  const d = new DatabaseSync(path.join(DIR, 'placalab.db')); for (const t of d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) { const j = JSON.stringify(d.prepare(`SELECT * FROM "${t.name}"`).all()); assert.ok(!/anabel|mi tía|secreto/.test(j), 'quedó algo en ' + t.name); } d.close();
});
test('la copia diaria se abre y tiene los datos', async () => {
  execFileSync('node', ['-e', "require('./server/diaria.cjs')().then(()=>process.exit())"], { cwd: ROOT, env }); const f = path.join(DIR, 'respaldos/diarios'), l = fs.readdirSync(f); assert.equal(l.length, 1); const d = new DatabaseSync(path.join(f, l[0]), { readOnly: true }); assert.equal(d.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); assert.ok(d.prepare('SELECT count(*) AS n FROM boards').get().n > 10); d.close();
});
