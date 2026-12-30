const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'placalab-uso-')), PORT = 5400 + process.pid % 400, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' };
let srv; const ck = {};
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c) ck[who] = c.split(';')[0]; return { s: r.status, b: await r.json() }; }
const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, a.slice(0, 3).join(' ') + ' → ' + JSON.stringify(r.b).slice(0, 200)); return r.b; };
test.before(async () => {
  const p = {}; for (const [k, role] of [['admin', 'admin'], ['ana', 'usuario'], ['beto', 'usuario']]) p[k] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', k + '@test.mx', k, 'Taller ' + k, role], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 300));
  for (const k in p) await ok(k, 'POST', '/api/login', { email: k + '@test.mx', password: p[k] });
});
test.after(() => srv.kill());
const R = () => ok('admin', 'GET', '/api/admin/uso/30');

test('cuenta personas, no clics, y no cuenta a los administradores', async () => {
  for (const w of ['ana', 'ana', 'beto', 'admin']) await ok(w, 'POST', '/api/uso', { pasos: [['pantalla', 'inicio'], ['buscar', 'sin']] });
  await ok('ana', 'POST', '/api/uso', { pasos: [['pantalla', 'placa'], ['medir', '']] });
  const r = await R(), c = Object.fromEntries(r.comunidad); assert.equal(c['Entraron'], 2); assert.equal(c['Abrieron una placa'], 1); assert.equal(c['Abrieron la herramienta de medir'], 1); assert.equal(c['Volvieron otro día'], 0); assert.equal(r.buscar.sin, 3); assert.equal(r.activos.hoy, 2);
});
test('solo acepta pasos conocidos: ni texto libre ni compras inventadas', async () => {
  await ok('ana', 'POST', '/api/uso', { pasos: [['pantalla', 'mi placa secreta'], ['buscar', '820-02016'], ['pagado', 'kit-1'], ['midio', ''], ['constructor', 'x'], ['kit_ver', 'texto con espacios'], ['kit_ver', 'kit-1'], 'x', null] });
  const r = await R(); assert.deepEqual(r.tienda.map(x => x[1]), [1, 0, 0, 0]); assert.equal(r.comunidad[3][1], 0); assert.ok(!JSON.stringify(r).includes('secreta')); assert.ok(!JSON.stringify(r).includes('820-02016'));
});
test('lo que se guarda lo cuenta el servidor', async () => {
  const b = (await ok('ana', 'GET', '/api/state')).boards.find(x => x.public); await ok('ana', 'POST', `/api/boards/${b.id}/temas`, { title: '¿Alguien midió esta línea?' }); assert.equal((await R()).comunidad[4][1], 1);
});
test('las fallas llegan sin datos personales y se marcan resueltas', async () => {
  const f = { pantalla: 'placa', texto: "No se puede leer 'Placa de Juan' de ana@test.mx en http://192.168.1.5:4173/js/ui-ficha.js:20:5 https://x.test/js/a.js" }; await ok('ana', 'POST', '/api/uso', { fallas: [f, f] });
  let r = await R(); assert.equal(r.fallas.length, 1); assert.equal(r.fallas[0].veces, 2); for (const x of ['Juan', 'ana@', '192.168']) assert.ok(!r.fallas[0].texto.includes(x), r.fallas[0].texto); assert.ok(r.fallas[0].texto.includes('ui-ficha.js:20:5'));
  await ok('admin', 'POST', '/api/admin/fallas/' + r.fallas[0].id, {}); assert.equal((await R()).fallas.length, 0); await ok('beto', 'POST', '/api/uso', { fallas: [f] }); assert.equal((await R()).fallas.length, 1, 'si vuelve a pasar, reaparece');
});
test('el resumen es solo para administradores', async () => { for (const [m, p] of [['GET', '/api/admin/uso/30'], ['POST', '/api/admin/fallas/1']]) assert.equal((await call('ana', m, p, m === 'POST' ? {} : undefined)).s, 403); assert.equal((await call('', 'POST', '/api/uso', {})).s, 200); assert.equal((await call('', 'GET', '/api/admin/uso/30')).s, 401); });
test('un archivo perdido o dañado no deja sin página a los demás', async () => {
  const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(DIR, 'placalab.db')); d.exec('PRAGMA busy_timeout=3000'); const u = d.prepare("SELECT * FROM users WHERE email='ana@test.mx'").get(), n = Date.now();
  d.prepare('INSERT INTO boards(id,org,by_user,pn,public,confidential,file,body,created) VALUES(?,?,?,?,1,0,?,?,?)').run('rota', u.org, u.id, 'ROTA1', u.org + '/no-existe.json', JSON.stringify({ part: 'ROTA-1', name: 'Rota', kind: 'kicad', points: [] }), n);
  d.prepare('INSERT INTO contribs(id,board,by_user,kind,status,body,created) VALUES(?,?,?,?,?,?,?)').run('lrota', 'rota', u.id, 'lectura', 'revision', JSON.stringify({ payload: { pointId: 'r:VCC|V', value: 5, state: 'buena' }, note: '' }), n); 
  const s = await ok('beto', 'GET', '/api/state'); assert.ok(s.boards.find(b => b.id === 'rota')); assert.ok(s.contribs.find(c => c.id === 'lrota'), 'la medición se conserva');
  d.prepare("UPDATE boards SET body='{mal' WHERE id='rota'").run(); d.close(); const t = await ok('beto', 'GET', '/api/state'); assert.ok(t.boards.length > 0); assert.ok(!t.boards.some(b => b.id === 'rota'));
});
