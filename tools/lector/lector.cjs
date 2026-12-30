/* Lector de rótulos para la Mac: pide trabajo al sitio, lee las letras del chip y contesta. La Mac siempre llama; no se abre ningún puerto.
   node tools/lector/lector.cjs https://sitio archivo-con-la-clave */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, execFileSync } = require('child_process'), rl = require('readline');
const [sitio, llave] = process.argv.slice(2); if (!sitio || !llave) { console.error('Uso: node tools/lector/lector.cjs https://sitio archivo-con-la-clave'); process.exit(1); }
const base = new URL(sitio); if (base.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(base.hostname)) { console.error('El sitio debe usar https'); process.exit(1); }
const clave = fs.readFileSync(llave, 'utf8').trim(), src = path.join(__dirname, 'leer.swift'), dir = path.join(os.homedir(), 'Library/Caches/plexo-lector'), bin = path.join(dir, 'leer');
if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs) { fs.mkdirSync(dir, { recursive: true }); execFileSync('swiftc', ['-O', src, '-o', bin], { stdio: 'inherit' }); }
let ojo = null, espera = null;
const abre = () => { ojo = spawn(bin, [], { stdio: ['pipe', 'pipe', 'ignore'] }); rl.createInterface({ input: ojo.stdout }).on('line', l => { if (!espera) return; let o; try { o = JSON.parse(l); } catch { return; } if (o.id === espera.id) espera.ok(o.r); }); ojo.on('exit', () => { ojo = null; if (espera) espera.ok([]); }); ojo.stdin.on('error', () => {}); };
const lee = t => new Promise(ok => { if (!ojo) abre(); const fin = r => { clearTimeout(x); espera = null; ok(r); }, x = setTimeout(() => { if (ojo) ojo.kill('SIGKILL'); fin([]); }, 15000); espera = { id: t.id, ok: fin }; ojo.stdin.write(JSON.stringify({ id: t.id, b64: t.b64 }) + '\n'); });
const dormir = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let hecho = {}, falla = 0; for (;;) {
    try {
      const r = await fetch(new URL('/api/lector', base), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000), headers: { 'X-App': '1', 'Content-Type': 'application/json', Authorization: 'Bearer ' + clave }, body: JSON.stringify(hecho) });
      if (!r.ok) throw new Error('El sitio respondió ' + r.status); const t = await r.json(); hecho = {}; if (falla) console.log(new Date().toISOString(), 'conectado'); falla = 0; if (t.id && t.b64) hecho = { id: t.id, r: await lee(t) };
    } catch (e) { hecho = {}; if (!falla++) console.log(new Date().toISOString(), 'sin conexión:', e.message); await dormir(Math.min(60000, 2000 * 2 ** Math.min(5, falla))); }
  }
})();
