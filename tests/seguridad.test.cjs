/* Cada prueba repite un problema que encontró la revisión de seguridad antes de abrir la página */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-seg-')), PORT = 8700 + process.pid % 400, URL_ = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' };
const ck = {}, clave = {}, PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; let srv, B;
async function call(who, method, p, body) { const r = await fetch(URL_ + p, { method, headers: { 'X-App': '1', 'Content-Type': 'application/json', ...(ck[who] ? { Cookie: ck[who] } : {}) }, body: typeof body === 'string' ? body : body && JSON.stringify(body) }), c = r.headers.get('set-cookie'), t = await r.text(); if (c && who) ck[who] = c.split(';')[0]; let b; try { b = JSON.parse(t); } catch { b = t; } return { s: r.status, b }; }
const ok = async (...a) => { const r = await call(...a); assert.equal(r.s, 200, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; }, fails = async (s, ...a) => { const r = await call(...a); assert.equal(r.s, s, a.slice(0, 3).join(' ') + ' → ' + r.s + ' ' + JSON.stringify(r.b).slice(0, 200)); return r.b; };
test.before(async () => {
  execFileSync('node', ['server/contenido.cjs'], { cwd: ROOT, env, stdio: 'ignore' });
  for (const n of ['admin', 'ana', 'beto', 'malo']) clave[n] = /Contraseña: (.+)/.exec(execFileSync('node', ['server/cuentas.cjs', 'crear', n + '@test.mx', n, 'Taller ' + n, n === 'admin' ? 'admin' : 'usuario'], { cwd: ROOT, env }).toString())[1];
  srv = spawn('node', ['--max-old-space-size=400', 'server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r, no) => { srv.stdout.once('data', r); srv.once('exit', () => no(new Error('el servidor no arrancó'))); }); await new Promise(r => setTimeout(r, 300));
  for (const n in clave) await ok(n, 'POST', '/api/login', { email: n + '@test.mx', password: clave[n] });
  B = (await ok('ana', 'GET', '/api/state')).boards.find(b => b.kind === 'datos');
});
test.after(() => { srv.kill(); });
const vive = async () => { const t = Date.now(); await ok('', 'GET', '/api/health'); return Date.now() - t; };

test('un archivo hecho para llenar la memoria no tira la página', async () => {
  const r = await call('malo', 'POST', '/api/boards', { part: 'MALA-1', name: 'x', file: { name: 'a.brd', text: '<?xml version="1.0"?><eagle>' + '<a/>'.repeat(6e6) } }); assert.equal(r.s, 400); assert.match(r.b.error, /No se pudo leer/); await vive();
});
test('un archivo que tarda una eternidad no detiene a los demás', async () => {
  let peor = 0, fin = false; const mira = (async () => { while (!fin) { peor = Math.max(peor, await vive()); await new Promise(r => setTimeout(r, 40)); } })();
  const r = await call('malo', 'POST', `/api/boards/${B.id}/planos`, { kind: 'pcb', texts: [{ name: 'a.brd', text: '<?xml version="1.0"?><eagle>' + '<!--'.repeat(2e5) }] }); fin = true; await mira; assert.equal(r.s, 400); assert.ok(peor < 1500, 'la página esperó ' + peor + ' ms');
});
test('millones de listas vacías y cuerpos grandes donde no toca se rechazan', async () => {
  await fails(400, 'malo', 'POST', '/api/units', '{"a":[' + '[],'.repeat(4e6) + '[]]}'); await fails(413, 'malo', 'POST', '/api/cases', { boardId: B.id, title: 'x'.repeat(2e6) }); await vive();
  const texto = '[,{'.repeat(5e5) + '\\"'; const r = await call('malo', 'POST', '/api/notas', { kind: 'texto', text: texto }); assert.notEqual(r.s, 500); assert.ok(!/Datos no válidos/.test(r.b.error || ''), 'lo que va entre comillas no cuenta');
});
test('los casos en borrador tienen límite', async () => { let s = 200, n = 0; while (s === 200 && n < 60) { s = (await call('malo', 'POST', '/api/cases', { boardId: B.id, title: 'c' + n })).s; n++; } assert.equal(s, 429); assert.ok(n <= 32); });
test('publicar una placa no publica lo que el taller platicó antes', async () => {
  const b = await ok('ana', 'POST', '/api/boards', { part: 'SEG-900', name: 'Placa de ana', maker: 'ACME', area: 'Otra', origin: 'propia', declared: true, evidence: 'La hice yo: permiso de Maria 555', points: Array.from({ length: 5 }, (_, i) => ({ id: 'p' + i, name: 'Punto ' + i, at: [i, i], mode: 'V', condition: 'Con 24 V' })), file: { name: 'a.png', dataUrl: PNG } }), u = `/api/boards/${b.id}`;
  await ok('ana', 'POST', u + '/comments', { text: 'INTERNO el cliente debe 500', foto: PNG }); const t = await ok('ana', 'POST', u + '/temas', { title: 'INTERNO de la falla', text: 'INTERNO detalle', foto: PNG }); const foto = (await ok('ana', 'GET', u + '/comments')).comments[0].foto;
  await ok('ana', 'POST', u + '/publish'); const c = (await ok('admin', 'GET', '/api/state')).contribs.find(x => x.boardId === b.id && x.kind === 'placa'); assert.ok(!JSON.stringify(await ok('admin', 'GET', u + '/comments')).includes('INTERNO')); await ok('admin', 'POST', `/api/contribs/${c.id}/review`, { to: 'publicado' });
  await new Promise(r => setTimeout(r, 5)); await ok('beto', 'POST', u + '/comments', { text: 'Hola, buena placa' });
  for (const w of ['', 'beto', 'admin']) { const l = await ok(w, 'GET', u + '/comments'); assert.ok(!JSON.stringify(l).includes('INTERNO'), w); assert.ok(l.comments.some(x => x.text === 'Hola, buena placa')); assert.ok(!JSON.stringify(await ok(w, 'GET', '/api/foro')).includes('INTERNO')); await fails(404, w, 'GET', '/api/temas/' + t.tema.id); await fails(404, w, 'GET', foto); assert.ok(!JSON.stringify(await ok(w, 'GET', '/api/state')).includes(w === 'admin' ? 'INTERNO' : 'Maria 555')); }
  await fails(404, 'beto', 'POST', u + '/comments', { text: 'me cuelo', tema: t.tema.id }); assert.ok(!(await (await fetch(URL_ + '/h/' + t.tema.id)).text()).includes('INTERNO'));
  assert.ok(JSON.stringify(await ok('ana', 'GET', u + '/comments')).includes('INTERNO el cliente')); await ok('ana', 'GET', '/api/temas/' + t.tema.id); await ok('ana', 'GET', foto);
});
test('equivocarse con el correo de otra persona no la deja fuera desde otra conexión', async () => {
  const A = (() => { const o = process.env.DATA_DIR; process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-lim-')); const a = require('../server/auth.cjs'); process.env.DATA_DIR = o; return a; })();
  for (let i = 0; i < 12; i++) await assert.rejects(A.login('ella@test.mx', 'mala-clave-1', '9.9.9.9')); await assert.rejects(A.login('ella@test.mx', 'mala-clave-1', '9.9.9.9'), e => e.code === 429); await assert.rejects(A.login('ella@test.mx', 'mala-clave-1', '1.1.1.1'), e => e.code === 401);
});
test('las fotos pierden el lugar y la fecha, y conservan el giro', async () => {
  const P = require('../server/app.cjs').util, ifd = Buffer.alloc(8 + 2 + 24 + 4); ifd.write('II', 0, 'latin1'); ifd.writeUInt16LE(42, 2); ifd.writeUInt32LE(8, 4); ifd.writeUInt16LE(2, 8); [[0x112, 3, 1, 6], [0x8825, 4, 1, 99]].forEach(([t, k, n, v], i) => { const o = 10 + i * 12; ifd.writeUInt16LE(t, o); ifd.writeUInt16LE(k, o + 2); ifd.writeUInt32LE(n, o + 4); ifd.writeUInt32LE(v, o + 8); });
  const cuerpo = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), ifd, Buffer.from('GPS SECRETO 29.07N')]), app1 = Buffer.concat([Buffer.from([255, 0xe1, 0, 0]), cuerpo]); app1.writeUInt16BE(cuerpo.length + 2, 2); const resto = Buffer.from('ffdb0004aaaaffda0002112233ffd9', 'hex'), jpg = Buffer.concat([Buffer.from([255, 216]), app1, resto]);
  const r = P.decode('data:image/jpeg;base64,' + jpg.toString('base64'), true).buf; assert.ok(!r.includes('SECRETO')); assert.ok(r.subarray(-resto.length).equals(resto)); assert.equal(r.readUInt16LE(2 + 4 + 6 + 8 + 2 + 8), 6); assert.equal(r.readUInt16BE(2 + 2) + 2 + 2 + resto.length, r.length);
});
