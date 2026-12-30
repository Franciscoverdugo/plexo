/* La revisión guiada: privada, guardada por versión, y lo que la placa sabe vuelve como puntos sugeridos */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-rev-')), PORT = 9400 + process.pid % 400, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' }, PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let srv, B, V, C; const ck = {};
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c && who) ck[who] = c.split(';')[0]; return { s: r.status, b: await r.json().catch(() => null) }; }
const debe = async (s, ...a) => { const r = await call(...a); assert.equal(r.s, s, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; }, ok = (...a) => debe(200, ...a);
test.before(async () => {
  execFileSync('node', ['server/contenido.cjs'], { cwd: ROOT, env, stdio: 'ignore' }); const p = {};
  for (const [n, role] of [['admin', 'admin'], ['ana', 'usuario'], ['beto', 'usuario'], ['caro', 'usuario'], ['dani', 'usuario']]) p[n] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', n + '@test.mx', n, 'Taller ' + n, role], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 400)); for (const n in p) await ok(n, 'POST', '/api/login', { email: n + '@test.mx', password: p[n] });
  B = 'obd-phonesappleip6'; C = 'R:' + 'A8';
});
test.after(() => srv.kill());
const Z = { zonas: [{ id: 'z1', doc: 'd', n: 'Potencia', c: 9, at: [10, 20], w: 50, h: 40 }], off: [{ id: 'p1', doc: 'd', at: [12.34, 5], t: 'Entrada', mode: 'ohm', exp: { min: 1, max: 2 }, src: 'x', mal: false, malo: '<b>' }], on: [{ id: 'p2', doc: 'd', at: [1, 2], t: 'V', mode: 'ohm' }], tierra: { d: [3, 4], __proto__: [1, 2] }, ali: { doc: 'd', r: [1, 1], n: [2, 2], v: 5000, a: -1 } };
let U;
test('se guarda limpia, por versión, y solo la ve su dueño', async () => {
  U = (await ok('ana', 'POST', '/api/units', { boardId: B, state: 'falla', symptom: 'Sin imagen' })).id; let r = await ok('ana', 'GET', `/api/units/${U}/revision`); assert.equal(r.n, 0); assert.deepEqual(r.body.zonas, []); assert.equal(r.falla, 'Sin imagen'); assert.ok(r.fallas.some(f => f.falla === 'Sin imagen' && f.piezas.length));
  assert.equal((await ok('ana', 'PUT', `/api/units/${U}/revision`, { n: 0, body: Z })).n, 1); r = (await ok('ana', 'GET', `/api/units/${U}/revision`)).body; assert.equal(r.zonas[0].c, 5); assert.deepEqual(r.off[0].at, [12.3, 5]); assert.equal(r.off[0].malo, undefined); assert.equal(r.on[0].mode, 'V'); assert.deepEqual(r.tierra, { d: [3, 4] }); assert.equal(r.ali.v, 1000); assert.equal(r.ali.a, 0);
  const x = await debe(409, 'ana', 'PUT', `/api/units/${U}/revision`, { n: 0, body: {} }); assert.equal(x.revision.n, 1); assert.equal(x.revision.body.off.length, 1);
  for (const q of ['beto', '']) for (const m of ['GET', 'PUT']) { const s = (await call(q, m, `/api/units/${U}/revision`, m === 'PUT' ? { n: 1, body: {} } : undefined)).s; assert.ok(q ? [403, 404].includes(s) : s === 401, q + m + s); }
});
test('una lectura compartida llega como punto sugerido al siguiente proyecto; la privada no', async () => {
  const b = (await ok('ana', 'GET', '/api/state')).boards.find(x => x.id === 'obd-laptopsapple8202936'); assert.ok(b); const mio = (await ok('ana', 'POST', '/api/units', { boardId: b.id, state: 'buena' })).id, otro = (await ok('beto', 'POST', '/api/units', { boardId: b.id, state: 'falla' })).id;
  const s0 = (await ok('beto', 'GET', `/api/units/${otro}/revision`)).puntos; assert.ok(s0.length > 20); const p = s0.find(q => q.mode === 'V' && q.exp.value > 0); const pide = async () => (await ok('beto', 'GET', `/api/units/${otro}/revision`)).puntos.find(q => q.pid === p.pid);
  await ok('ana', 'POST', `/api/units/${mio}/readings`, { stage: 'antes', items: [{ name: p.t, mode: 'V', raw: '3.21', pointId: p.pid }] }); assert.deepEqual((await pide()).exp, p.exp);
  const k0 = await ok('', 'GET', `/api/boards/${b.id}/saber`), l = (await ok('ana', 'GET', '/api/units/' + mio)).readings; await ok('ana', 'POST', `/api/units/${mio}/contribute`, { ids: l.map(x => x.id), state: 'buena' }); const k1 = await ok('', 'GET', `/api/boards/${b.id}/saber`); assert.ok(k1.gente >= k0.gente && k1.porValidar + k1.gente > k0.porValidar + k0.gente, JSON.stringify([k0, k1])); assert.ok(k1.piezas > 10 && k1.valores > 20);
});
test('se va con el proyecto y viene en mi descarga', async () => { const e = await ok('ana', 'GET', '/api/export'); assert.equal(e.units.find(x => x.id === U).revision.off.length, 1); await ok('ana', 'DELETE', '/api/units/' + U); await debe(404, 'ana', 'GET', `/api/units/${U}/revision`); });
test('de una placa privada no se cuenta nada', async () => { const b = await ok('ana', 'POST', '/api/boards', { name: 'Privada', part: 'PRV-1', maker: 'X', area: 'Industrial', origin: 'propia', declared: true, confidential: true, points: [], file: { name: 'f.png', dataUrl: PNG } }); await debe(404, 'ana', 'GET', `/api/boards/${b.id}/saber`); await debe(404, '', 'GET', `/api/boards/${b.id}/saber`); });
test('las zonas sugeridas no confunden un conmutador de video con una fuente', () => { const X = require('../js/bloque.js'); assert.equal(X.de('', 'Conmutador DisplayPort').bloque, 'Comunicación'); assert.equal(X.de('', 'Controlador de voltaje del procesador').bloque, 'Potencia'); });
