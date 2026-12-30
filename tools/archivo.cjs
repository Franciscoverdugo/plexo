/* Archivo de hojas de datos en un disco propio. Los PDF se quedan ahí; al sitio solo suben datos sueltos con su página y el enlace del fabricante.
   node tools/archivo.cjs baja  CARPETA    baja los PDF que faltan (uno a la vez por sitio, con pausa y respetando robots.txt)
   node tools/archivo.cjs texto CARPETA    saca el texto con su lugar en la página, para leer tablas
   node tools/archivo.cjs va    CARPETA    cuánto lleva
   CARPETA/hojas/sitio/PIEZA-id.pdf   CARPETA/texto/id.json.gz   CARPETA/hojas.db (índice) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), { fork } = require('child_process'), { DatabaseSync } = require('node:sqlite'), R = path.join(__dirname, '..');
const id = u => crypto.createHash('sha1').update(u).digest('hex').slice(0, 16), U = u => u.trim().replace(/^http:/, 'https:'), espera = ms => new Promise(r => setTimeout(r, ms)), TOPE = 60e6, LUGAR = 20e9, AGENTE = 'Mozilla/5.0 (compatible; datasheet-archiver/1.0)';
/* Tiendas y copias de terceros: no son la fuente, y sus condiciones no permiten bajar en serie */
const AJENOS = /(^|\.)(mouser|digikey|farnell|arrow|rs-online|lcsc|datasheetcatalog|alldatasheet|datasheetspdf|datasheet4u|octopart|componentsearchengine|aliexpress|amazon|ebay|github|githubusercontent|google|dropbox|sparkfun|adafruit)\.[a-z.]+$/i;
/* Lo primero, lo que se ve en reparación */
const ANTES = /^(Transistor|Regulator|Battery|Power|Driver|Interface|Memory|Analog_Switch|Audio|Amplifier|Comparator|Logic|Sensor_(Temp|Curr)|Reference|Timer|Converter_DCDC$)/;
function abre(dir) {
  const disco = /^\/Volumes\/[^/]+/.exec(path.resolve(dir)); if (disco && (!fs.existsSync(disco[0]) || fs.statSync(disco[0]).dev === fs.statSync('/').dev)) throw new Error('El disco ' + disco[0] + ' no está conectado');
  fs.mkdirSync(path.join(dir, 'hojas'), { recursive: true }); fs.mkdirSync(path.join(dir, 'texto'), { recursive: true }); const db = new DatabaseSync(path.join(dir, 'hojas.db')); db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=8000;
    CREATE TABLE IF NOT EXISTS hojas(id TEXT PRIMARY KEY, url TEXT NOT NULL, sitio TEXT NOT NULL, archivo TEXT, sha256 TEXT, bytes INTEGER, paginas INTEGER, estado TEXT NOT NULL DEFAULT 'falta', veces INTEGER NOT NULL DEFAULT 0, fecha TEXT, turno INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS piezas(hoja TEXT NOT NULL REFERENCES hojas(id), nombre TEXT NOT NULL, lib TEXT NOT NULL, fabricante TEXT NOT NULL, PRIMARY KEY(hoja,nombre));`); return db;
}
function apunta(db) {
  const c = new DatabaseSync(R + '/fuentes/componentes/componentes.db', { readOnly: true }), h = db.prepare('INSERT OR IGNORE INTO hojas(id,url,sitio,estado,turno) VALUES(?,?,?,?,?)'), p = db.prepare('INSERT OR IGNORE INTO piezas VALUES(?,?,?,?)'); db.exec('BEGIN');
  const l = c.prepare("SELECT name,lib,maker,sheet FROM parts WHERE sheet LIKE 'http%'").all(); for (const x of JSON.parse(fs.readFileSync(R + '/fuentes/chips-hojas.json', 'utf8'))) l.unshift({ name: x.name, lib: 'Transistor', maker: x.maker, sheet: x.sheet });
 
  /* Las que más llegan a un taller y no trae el catálogo: van primero. Su enlace se prueba al bajar; si no abre la hoja de esa pieza, no se usa. */
  for (const x of JSON.parse(fs.readFileSync(R + '/fuentes/reparacion.json', 'utf8'))) l.unshift({ name: x.name, lib: 'Reparacion', maker: x.maker, sheet: x.sheet });
  for (const r of l) { let u; try { u = new URL(U(r.sheet)); } catch { continue; } if (u.protocol !== 'https:' || u.port || !/\.[a-z]{2,}$/i.test(u.hostname)) continue; const k = id(u.href), s = u.hostname.replace(/^www\d?\./, ''); h.run(k, u.href, s, AJENOS.test(s) ? 'ajena' : 'falta', r.lib === 'Reparacion' ? -1 : ANTES.test(r.lib) ? 0 : /^MCU|^FPGA|^CPU/.test(r.lib) ? 2 : 1); p.run(k, r.name, r.lib, r.maker || ''); } db.exec('COMMIT'); c.close();
}
/* Reglas de robots.txt para todos: gana la regla más larga */
function reglas(t) { const l = []; let mio = false, cab = false; for (const r of t.split(/\r?\n/)) { const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(r); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim(); if (k === 'user-agent') { mio = (cab && mio) || v === '*'; cab = true; } else { cab = false; if (mio && v) l.push([k === 'allow', v]); } } return l; }
function permite(l, ruta) { let g = null; for (const [ok, v] of l) { const re = new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')); if (re.test(ruta) && (!g || v.length > g[1] || (v.length === g[1] && ok))) g = [ok, v.length]; } return !g || g[0]; }
const pide = (u, tipo) => fetch(u, { headers: { 'User-Agent': AGENTE, Accept: tipo }, signal: AbortSignal.timeout(90000) });
async function baja(dir) {
  const db = abre(dir); apunta(db); const pon = db.prepare('UPDATE hojas SET estado=?,archivo=?,sha256=?,bytes=?,veces=veces+1,fecha=? WHERE id=?'), G = new Map(); let n = 0, alto = false; process.on('SIGTERM', () => { alto = true; });
  for (const r of db.prepare("SELECT h.*,(SELECT min(nombre) FROM piezas WHERE hoja=h.id) AS pieza FROM hojas h WHERE estado IN ('falta','luego') AND veces<4 ORDER BY turno,id").all()) { if (!G.has(r.sitio)) G.set(r.sitio, []); G.get(r.sitio).push(r); }
  const sitio = async l => {
    let R0 = []; try { const q = await pide(new URL('/robots.txt', l[0].url), 'text/plain'); if (q.ok) R0 = reglas((await q.text()).slice(0, 2e5)); } catch { /* sin reglas */ } let no = 0;
    for (const r of l) {
      if (alto) return; if (no >= 5) { console.log(r.sitio, 'no deja bajar; se detiene'); return; } const v = new URL(r.url); if (!permite(R0, v.pathname + v.search)) { pon.run('robots', null, null, null, new Date().toISOString(), r.id); continue; }
      const s = fs.statfsSync(dir); if (s.bavail * s.bsize < LUGAR) { alto = true; console.log('Queda poco lugar en el disco'); return; } let est, arch = null, sha = null, largo = null;
      try {
        const q = await pide(r.url, 'application/pdf,*/*;q=0.5'); if (!q.ok) { est = [403, 429, 401, 500, 502, 503, 504].includes(q.status) ? 'luego' : 'no-esta'; if (est === 'luego') no++; if (q.body) await q.body.cancel(); }
        else if (Number(q.headers.get('content-length')) > TOPE) { est = 'grande'; await q.body.cancel(); }
        else { const b = Buffer.from(await q.arrayBuffer()); if (b.length > TOPE) est = 'grande'; else if (!b.subarray(0, 1024).includes('%PDF-')) { est = 'no-es-pdf'; no += .5; } else { no = 0; const d = path.join('hojas', r.sitio.replace(/[^\w.-]/g, '_')); arch = path.join(d, r.pieza.replace(/[^\w.+-]/g, '_').slice(0, 50) + '-' + r.id.slice(0, 6) + '.pdf'); fs.mkdirSync(path.join(dir, d), { recursive: true }); fs.writeFileSync(path.join(dir, arch + '.parte'), b); fs.renameSync(path.join(dir, arch + '.parte'), path.join(dir, arch)); est = 'pdf'; largo = b.length; sha = crypto.createHash('sha256').update(b).digest('hex'); } }
      } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOSPC') throw e; est = 'luego'; no++; }
      pon.run(est, arch, sha, largo, new Date().toISOString(), r.id); if (++n % 100 === 0) console.log(new Date().toISOString(), n, 'pedidas'); await espera(no ? 6000 : 1500);
    }
  };
  /* Hasta 14 sitios a la vez, y nunca dos pedidos al mismo */
  const cola = [...G.values()].sort((a, b) => b.length - a.length); await Promise.all(Array.from({ length: 14 }, async () => { while (cola.length && !alto) await sitio(cola.shift()); })); va(dir, db);
}
function va(dir, db = abre(dir)) { console.log(db.prepare('SELECT estado,count(*) AS n,round(sum(bytes)/1e6) AS MB FROM hojas GROUP BY estado ORDER BY n DESC').all().map(r => `${r.estado} ${r.n}${r.MB ? ' (' + r.MB + ' MB)' : ''}`).join(' · ')); console.log('con texto', fs.readdirSync(path.join(dir, 'texto')).filter(f => f.endsWith('.gz')).length); }
/* El texto se saca aparte, en varios procesos: un PDF dañado solo tira al suyo */
async function texto(dir) {
  const db = abre(dir), ya = new Set(fs.readdirSync(path.join(dir, 'texto')).map(f => f.slice(0, 16))), l = db.prepare("SELECT id,archivo FROM hojas WHERE estado='pdf' ORDER BY turno,id").all().filter(r => !ya.has(r.id)), pag = db.prepare('UPDATE hojas SET paginas=? WHERE id=?'); let n = 0;
  await Promise.all(Array.from({ length: 5 }, () => new Promise(fin => {
    let h = null, r = null, t = null; const sigue = () => { clearTimeout(t); r = l.shift(); if (!r) { if (h) h.kill(); fin(); return; } if (!h) { h = fork(__filename, ['lee', dir], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], execArgv: ['--max-old-space-size=1500'] }); const yo = h; h.on('message', m => { if (yo !== h) return; if (m.paginas) pag.run(m.paginas, r.id); if (++n % 200 === 0) console.log(n, 'leídas'); sigue(); }); h.on('exit', () => { if (yo !== h) return; h = null; if (r) { fs.writeFileSync(path.join(dir, 'texto', r.id + '.mal'), ''); sigue(); } }); } t = setTimeout(() => h && h.kill('SIGKILL'), 120000); h.send(r); }; sigue();
  }))); console.log(n, 'leídas en total');
}
async function lee(dir) {
  const L = await import(R + '/js/pdf-6.5.438/pdf.min.mjs'); L.GlobalWorkerOptions.workerSrc = 'file://' + R + '/js/pdf-6.5.438/pdf.worker.min.mjs'; process.on('unhandledRejection', () => {});
  process.on('message', async r => {
    const sale = path.join(dir, 'texto', r.id); try {
      const pdf = await L.getDocument({ data: new Uint8Array(fs.readFileSync(path.join(dir, r.archivo))), isEvalSupported: false, verbosity: 0, disableFontFace: true }).promise, N = pdf.numPages, out = [];
      /* Las tablas de marcas suelen venir al final; de un manual enorme bastan el principio y el final */
      for (let i = 1; i <= N; i++) { if (N > 90 && i > 40 && i <= N - 50) continue; const p = await pdf.getPage(i), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(); out.push({ n: i, w: v.width, h: v.height, items: t.items.filter(x => x.str && x.str.trim()).map(x => { const m = L.Util.transform(v.transform, x.transform); return { s: x.str, x: +m[4].toFixed(1), y: +m[5].toFixed(1), w: +x.width.toFixed(1), h: +(x.height || Math.hypot(m[2], m[3])).toFixed(1), r: Math.abs(m[1]) > Math.abs(m[0]) ? 1 : 0 }; }) }); p.cleanup(); }
      fs.writeFileSync(sale + '.tmp', zlib.gzipSync(JSON.stringify(out))); fs.renameSync(sale + '.tmp', sale + '.json.gz'); await pdf.loadingTask.destroy(); process.send({ paginas: N });
    } catch { fs.writeFileSync(sale + '.mal', ''); process.send({}); }
  });
}
const abreTexto = (dir, k) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'texto', k + '.json.gz'))));
module.exports = { reglas, permite, abre, abreTexto };
if (require.main === module) { const [, , q, dir] = process.argv, F = { baja, texto, va, lee }; if (!dir || !Object.hasOwn(F, q)) { console.error('node tools/archivo.cjs baja|texto|va CARPETA'); process.exit(1); } Promise.resolve(F[q](dir)).catch(e => { console.error(e.message); process.exit(1); }); }
