/* Reconocer una pieza por lo impreso: el cruce con la base, el turno del lector y lo que se aprende */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process'), R = require('../server/rotulo.cjs');
const ROOT = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-rec-')), PORT = 8100 + process.pid % 90, U = `http://127.0.0.1:${PORT}`, env = { ...process.env, DATA_DIR: DIR, PORT: String(PORT), NODE_ENV: 'test' };
const dijo = (...l) => [{ l: l.map(t => ({ t: [t], c: 1 })) }], ix = R.armar([{ name: 'AO4407A', maker: 'Alpha & Omega' }, { name: 'TPS51125', maker: 'Texas Instruments', pins: 24 }, { name: 'TPS51225C', maker: 'Texas Instruments', pins: 20 }, { name: 'ISL6255' }, { name: 'SiR460DP' }, { name: 'LM358' }]), uno = (...l) => (R.buscar(ix, dijo(...l))[0] || { p: {} }).p.name;
test('rótulo: sin las letras del fabricante, con sufijo y con una letra mal leída', () => {
  assert.equal(uno('4407A', 'EA2N13'), 'AO4407A'); assert.equal(uno('TPS', '51125'), 'TPS51125'); assert.equal(uno('TPS51125RGER'), 'TPS51125'); assert.equal(uno('TPS5I125'), 'TPS51125'); assert.equal(uno('LМ358'), 'LM358', 'una eme cirílica vale igual'); assert.equal(uno('Hola'), undefined); assert.equal(uno('R460', 'W38K'), 'SiR460DP', 'el encapsulado del final no se imprime');
  assert.ok(R.buscar(ix, dijo('ISL6256'))[0].s < 6, 'una pieza parecida nunca sale como segura');
});
test('dice: enseña lo que se lee, aunque sea un código corto, pero no una fecha', () => { const D = l => execFileSync('node', ['-e', `console.log(require('./server/reconocer.cjs').dice(${JSON.stringify([...l, ...l])}))`], { cwd: ROOT, env: { ...env, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-rec3-')) } }).toString().trim().split('\n').at(-1); assert.equal(D(dijo('R172', 'W38C')), 'R172'); assert.equal(D(dijo('W38C')), ''); assert.equal(D(dijo('F103DQ', 'R172')), 'F103DQ'); });
let srv, clave, ana; const post = (p, b, ck, h = {}) => fetch(U + p, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json', Cookie: ck || '', ...h }, body: JSON.stringify(b) });
test.before(async () => {
  const o = execFileSync('node', ['server/cuentas.cjs', 'crear', 'ana@test.mx', 'Ana', 'Taller', 'admin'], { cwd: ROOT, env }).toString(); clave = execFileSync('node', ['server/reconocer.cjs', 'clave'], { cwd: ROOT, env }).toString().trim().split('\n').at(-1);
  srv = spawn('node', ['server/index.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r)); await new Promise(r => setTimeout(r, 300)); ana = (await post('/api/login', { email: 'ana@test.mx', password: /Contraseña: (.+)/.exec(o)[1] })).headers.get('set-cookie').split(';')[0];
});
test.after(() => srv.kill());
const foto = 'data:image/jpeg;base64,' + 'A'.repeat(400), lector = (b, k = clave) => post('/api/lector', b, '', { Authorization: 'Bearer ' + k });
test('reconocer: pide cuenta y clave, y sin lector no estorba', async () => {
  assert.equal((await post('/api/reconocer', { foto })).status, 401); assert.equal((await lector({}, 'x'.repeat(43))).status, 401); const r = await (await post('/api/reconocer', { foto }, ana)).json(); assert.deepEqual(r, { activo: false, items: [] });
});
test('reconocer: la foto llega al lector y vuelve la pieza propuesta', async () => {
  const turno = lector({}); await new Promise(r => setTimeout(r, 150)); const pide = post('/api/reconocer', { foto }, ana), t = await (await turno).json(); assert.equal(t.b64, foto.split(',')[1]);
  const otro = lector({ id: t.id, r: dijo('TEXAS', 'UCC3808N') }), r = await (await pide).json(); assert.equal(r.items[0].name, 'UCC3808N'); assert.equal(r.items[0].seguro, true); assert.ok(r.items[0].cat.length); assert.equal((await post('/api/reconocer', { foto: 'data:image/png;base64,AAAA' }, ana)).status, 400);
  const p2 = post('/api/reconocer', { foto }, ana), t2 = await (await otro).json(); lector({ id: t2.id, r: 'basura' }).catch(() => {}); const r2 = await (await p2).json(); assert.deepEqual(r2.items, []); assert.equal(r2.dice, '');
});
test('aprende de las marcas: una sola se propone como posible, dos placas y dos personas la aseguran, y lo ambiguo no cuenta', () => {
  const codigo = `const db=require('./server/db.cjs'),X=require('./server/reconocer.cjs'),R=require('./server/rotulo.cjs'),lee=(...l)=>[{l:l.map(t=>({t:[t],c:1}))}];db.raw.exec('PRAGMA foreign_keys=OFF');let n=0;const pon=(t,b,u,p,st='revision')=>{const id='c'+(++n);db.run("INSERT INTO contribs VALUES(?,?,?,'componente',?,?,?)",id,b,u,st,JSON.stringify({payload:p}),n);[...R.textos(lee(...t),3).keys()].forEach(x=>db.run('INSERT INTO rotulos VALUES(?,?,?,1)',x,id,u));return id},
  v=(...l)=>X.propone(lee(...l),0).map(x=>(x.name||x.what)+(x.seguro?'!':'')).join(),s=[],T=['ZQ727','KX88'];
  s.push(v('ZQ727','KX88'));const a=pon(T,'a','u1',{t:'QX99727',what:'Cargador',tipo:'chip'});s.push(v('ZQ727','KX88'));s.push(v('ZQ727'));pon(T,'b','u2',{t:'QX99727',tipo:'chip'});s.push(v('ZQ727'));
  db.run("UPDATE contribs SET status='devuelto' WHERE id=?",a);s.push(v('ZQ727'));pon(T,'c','u3',{t:'OTRO1234',tipo:'chip'});s.push(v('ZQ727','KX88'));
  const f=['W9H77','LL4'];const m=pon(f,'a','u1',{t:'Transistor 3',solo:true,what:'MOSFET',tipo:'transistor'});s.push(v('W9H77','LL4'));db.run('UPDATE contribs SET body=? WHERE id=?',JSON.stringify({payload:{t:'KZ5517A',tipo:'transistor',what:'MOSFET'}}),m);s.push(v('W9H77','LL4'));console.log(JSON.stringify(s))`;
  assert.deepEqual(JSON.parse(execFileSync('node', ['-e', codigo], { cwd: ROOT, env: { ...env, DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'plexo-rec2-')) } }).toString().trim().split('\n').at(-1)), ['', 'QX99727', '', 'QX99727!', '', '', 'MOSFET', 'KZ5517A']);
});
test('familias: «mosfet» trae sus encapsulados y los acomodos reales de sus pines', async () => {
  const g = async p => (await fetch(U + p, { headers: { Cookie: ana } })).json(), f = (await g('/api/familias')).items.find(x => x.k === 'mosfet'); assert.equal(f.tipo, 'transistor'); assert.ok(f.total > 500 && f.formas.length > 5);
  const r = await g('/api/familias?k=mosfet&forma=' + encodeURIComponent('Package_SO:SOIC-8_3.9x4.9mm_P1.27mm')); assert.ok(r.opciones.length >= 2, 'el doble y el sencillo'); assert.ok(r.opciones.some(o => o.pines[3][1] === 'G' && o.pines[7][1] === 'D')); assert.deepEqual((await g('/api/familias?k=nada&forma=x')).opciones, []);
  assert.equal((await g('/api/identidad?n=NOEXISTE99')).pn, null);
});
test('valor en clave de los tantalios y marcas sin las letras del fabricante', () => {
  const C = require('../js/reconocer.js').clave, L = (...t) => Array.from({ length: 4 }, () => ({ l: t.map(x => ({ t: [x], c: 1 })) }));
  assert.equal(C('CN7').name, '33 µF 16 V'); assert.equal(C('eJ8').name, '220 µF 2.5 V'); assert.equal(C('JA8').name, '100 µF 6.3 V'); for (const x of ['N106', 'R172', 'CN77', 'AB7', '']) assert.equal(C(x), null, x);
  assert.deepEqual(R.valores(L('NEa', 'CN7', '1A1B14'), { dos: true }).l, [{ tipo: 'capacitor', name: '33 µF 16 V' }]); assert.equal(R.valores(L('eJ8'), {}).l[0].name, '220 µF', 'en una foto la e y la E se confunden: no se dice el voltaje'); assert.equal(R.valores(L('330'), { soloClave: true }), null);
  const ix = R.armar([{ name: 'Si7149' }, { name: 'CSD58864' }, { name: 'SKY77812' }, { name: 'LT3957' }]), de = (...t) => (R.buscar(ix, L(...t))[0] || { p: {}, s: 0 }); assert.equal(de('7149').p.name, 'Si7149'); assert.ok(de('7149').s >= 4.6 && de('7149').s < 6, 'cuatro dígitos solo proponen'); assert.ok(de('58864D').s >= 4.6); assert.ok(de('77812-19').s >= 4.6);
});
test('una mala lectura no pasa por segura, y el encapsulado se agrupa por cómo se ve', () => {
  const ix = R.armar([{ name: 'TRI1-1211' }, { name: 'TPS51125' }]), l = [{ l: [{ t: ['51125'], c: 1 }, { t: ['111211'], c: 1 }] }], r = R.buscar(ix, l); assert.equal(r[0].p.name, 'TPS51125'); assert.ok(!r[1] || r[1].s < 5);
  const P = require('../js/paquete.js'), E = require('../js/encapsulado.js'), de = f => P.de(f, E.codigo(f)); assert.deepEqual(de('Package_SO:SOIC-8_3.9x4.9mm_P1.27mm'), ['so']); assert.deepEqual(de('Package_TO_SOT_SMD:SOT-23-5'), ['sot']); assert.deepEqual(de('Package_TO_SOT_SMD:SOT-223-3_TabPin2'), ['pot']); assert.deepEqual(de('Package_TO_SOT_THT:TO-220-3_Vertical'), ['largas']); assert.ok(de('Package_DFN_QFN:QFN-24-1EP_4x4mm_P0.5mm').includes('qfn'));
});
test('lo que halla la Mac: solo con su clave y con enlace https; sale en la búsqueda con sus valores', async () => {
  const pz = (b, k = clave) => post('/api/lector/piezas', b, '', { Authorization: 'Bearer ' + k }), busca = async q => (await (await fetch(U + '/api/piezas/busca?q=' + q)).json()).items, x = { nombre: 'QQT45123', maker: 'Texas Instruments', que: 'Synchronous buck converter', pines: 8, hoja: 'https://www.ti.com/lit/ds/symlink/qqt45123.pdf', marcas: ['ZQ7K'], valores: [{ t: 'car', n: 'Input voltage', s: 'VIN', min: '4.5', max: '18', u: 'V', pag: 5 }] };
  assert.equal((await pz({}, 'x'.repeat(43))).status, 401); assert.equal((await pz({ hechos: [{ ...x, hoja: 'javascript:alert(1)' }] })).status, 400); assert.equal((await busca('QQT45123')).length, 0);
  await fetch(U + '/api/piezas/busca?anota=1&q=QQT45123'); assert.ok((await (await pz({})).json()).faltan.some(f => f.nombre === 'QQT45123'));
  assert.equal((await pz({ hechos: [x] })).status, 200); assert.ok(!(await (await pz({})).json()).faltan.some(f => f.nombre === 'QQT45123')); const r = (await busca('45123'))[0]; assert.equal(r.name, 'QQT45123'); assert.equal(r.hoja, x.hoja); assert.equal(r.bloque, 'Potencia'); assert.equal(r.datos[0].s, 'VIN'); assert.equal((await busca('ZQ7K'))[0].name, 'QQT45123', 'también por su marca corta');
});
