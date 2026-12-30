const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'placalab-cat-')), PORT = 5900 + process.pid % 90, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' };
let srv; const ck = {};
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: body && JSON.stringify(body) }), c = r.headers.get('set-cookie'); if (c) ck[who] = c.split(';')[0]; return { s: r.status, b: await r.json() }; }
const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, a.slice(0, 3).join(' ') + ' → ' + JSON.stringify(r.b).slice(0, 200)); return r.b; };
const busca = async q => (await ok('ana', 'GET', '/api/catalogo?q=' + encodeURIComponent(q))).items, nombres = l => l.map(x => x.maker + ' ' + x.name);
test.before(async () => {
  const p = {}; for (const k of ['ana', 'beto']) p[k] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', k + '@test.mx', k, 'Taller ' + k, 'usuario'], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 300));
  for (const k in p) await ok(k, 'POST', '/api/login', { email: k + '@test.mx', password: p[k] });
});
test.after(() => srv.kill());

test('sin cuenta se consulta, pero no se pide', async () => { assert.equal((await call('nadie', 'GET', '/api/catalogo?q=t480')).s, 200); assert.equal((await call('nadie', 'POST', '/api/catalogo/x/pedir', {})).s, 401); });
test('encuentra por número de tarjeta, tipo, modelo y código', async () => {
  for (const [q, n] of [['0J0JFW', 'Dell Inspiron 5584'], ['j0jfw', 'Dell Inspiron 5584'], ['8079', 'HP EliteBook 840 G3'], ['ms-7c37', 'MSI X570-A PRO'], ['20L5S01500', 'Lenovo ThinkPad T480'], ['sm-a525f', 'Samsung Galaxy A52 4G'], ['placa dell 0J0JFW', 'Dell Inspiron 5584']]) assert.ok(nombres(await busca(q)).includes(n), q);
  assert.equal(nombres(await busca('galaxy s9+'))[0], 'Samsung Galaxy S9+'); assert.equal((await busca('zzqqxx99')).length, 0);
});
test('texto raro no rompe la búsqueda', async () => { for (const q of ['"', "' OR 1=1 --", '* NEAR(', '%', '\u0000', 'ñ'.repeat(300), '😀😀', 'a"b*']) await busca(q); });
test('no trae nombres genéricos ni se cuenta como fichas', async () => {
  const l = await ok('ana', 'GET', '/api/catalogo'); assert.ok(l.total > 15000); assert.ok(l.clases.every(c => c.items.length)); for (const c of l.clases) for (const x of c.items) assert.ok(!/to be filled|default string|system product/i.test(x.name), x.name);
  const s = await ok('ana', 'GET', '/api/state'); assert.ok(s.boards.length < 1000); assert.ok(!JSON.stringify(s).includes('0J0JFW'));
});
test('cada placa dice su fuente y su licencia', async () => { const c = await ok('ana', 'GET', '/api/catalogo/' + (await busca('0J0JFW'))[0].id); assert.ok(c.src.length && c.src.every(s => s.lic && /^https:/.test(s.url))); assert.ok(c.pn.some(x => x[0] === '0J0JFW')); assert.equal((await call('ana', 'GET', '/api/catalogo/no-existe')).s, 404); });
test('pedir la ficha junta a las personas en una sola solicitud', async () => {
  const id = (await busca('0J0JFW'))[0].id; assert.equal((await ok('ana', 'POST', `/api/catalogo/${id}/pedir`, {})).pedidos, 1); assert.equal((await ok('ana', 'POST', `/api/catalogo/${id}/pedir`, {})).pedidos, 1); assert.equal((await ok('beto', 'POST', `/api/catalogo/${id}/pedir`, {})).pedidos, 2);
  const r = (await ok('ana', 'GET', '/api/state')).requests.filter(x => x.part === 'Dell Inspiron 5584'); assert.equal(r.length, 1); assert.equal(r[0].votes, 2);
});
test('el catálogo no trae series, tamaños imposibles ni máquinas virtuales', () => {
  const { DatabaseSync } = require('node:sqlite'), d = new DatabaseSync(path.join(ROOT, 'fuentes/catalogo/catalogo.db'), { readOnly: true });
  for (const r of d.prepare('SELECT id,maker,name,body FROM placas').all()) { const b = JSON.parse(r.body); assert.ok(!/qemu|kvm|vmware|acidanthera|please change/i.test(r.maker + ' ' + r.name), r.id); for (const [n] of b.pn || []) assert.ok(!/\d{9,}/.test(n), r.id + ' ' + n); for (const x of b.rom || []) assert.ok(!/^(0|3|5|10|11|14|4096) MB$/.test(x), r.id + ' ' + x); assert.ok(!/(card|SD|eMMC|4GB) MB/.test(r.body), r.id); }
  const z = JSON.stringify(d.prepare("SELECT body FROM placas WHERE id='rou-zyxel-gs1900-24hp'").get()); assert.ok(z.includes('nivel por confirmar')); assert.ok(!/· 15 V/.test(z));
});
test('las lecturas imposibles de la fuente no llegan a las fichas', () => {
  const o = execFileSync('node', ['server/contenido.cjs', '--solo-ver'], { cwd: ROOT, env }).toString(); for (const x of ['820-3332 PP5V_S0 V 0.399', '820-3476 PP1V5_S0 V 1.05', '820-01041 PP0V82_SLPDDR V 1.8', '820-3787 CHGR_BGATE diodo 5']) assert.ok(o.includes(x), x);
  const n = Number(/imposibles: (\d+)/.exec(o)[1]); assert.ok(n > 20 && n < 60, 'retira ' + n);
});
