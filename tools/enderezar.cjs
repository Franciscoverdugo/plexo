'use strict';
/* Usa el Chrome instalado sin ventana; la foto no sale de esta computadora. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const [a, b, q, razon, max] = process.argv.slice(2); if (!q) { console.error('Uso: enderezar entrada.jpg salida.jpg "[[x,y],…]" [razon] [max]'); process.exit(1); }
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'enderezar-')), html = path.join(d, 'p.html'), im = 'data:image/jpeg;base64,' + fs.readFileSync(a).toString('base64');
fs.writeFileSync(html, `<script>${fs.readFileSync(path.join(__dirname, '../js/enderezar.js'), 'utf8')}</script><img id="i" src="${im}"><pre id="o"></pre><script>document.getElementById('i').decode().then(()=>{const i=document.getElementById('i'),c=Enderezar.aplicar(i,${JSON.stringify(JSON.parse(q))},{razon:${+razon || 0},max:${+max || 3200}});i.remove();document.getElementById('o').textContent=c?c.razon.toFixed(4)+' '+c.width+'x'+c.height+' '+c.toDataURL('image/jpeg',.9):'esquinas no válidas'})</script>`);
const out = execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--virtual-time-budget=30000', '--dump-dom', 'file://' + html], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString(), m = /<pre id="o">([\d.]+) (\S+) data:image\/jpeg;base64,([^<]+)</.exec(out);
fs.rmSync(d, { recursive: true }); if (!m) { console.error('No se pudo enderezar'); process.exit(1); } fs.writeFileSync(b, Buffer.from(m[3], 'base64')); console.log('razón', m[1], m[2]);
