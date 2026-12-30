/* Busca en la Mac las hojas que faltan: pregunta al sitio qué piezas se buscaron y no están, prueba el sitio oficial de cada fabricante,
   comprueba que el PDF hable de esa pieza, guarda el PDF en el disco propio y sube solo los datos con su página y su enlace.
   node tools/lector/buscador.cjs https://sitio archivo-con-la-clave CARPETA [una]   («una»: hace una vuelta y termina) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process'), R = path.join(__dirname, '../..'), V = require('../archivo.cjs'), H = require(R + '/js/hoja-pines.js'), T = require(R + '/js/hoja-tablas.js');
const AGENTE = 'Mozilla/5.0 (compatible; datasheet-archiver/1.0)', espera = ms => new Promise(r => setTimeout(r, ms)), TOPE = 40e6;
/* [fabricante, qué números usa, enlace directo a su hoja] */
const FAB = [
  ['Texas Instruments', /^(TPS|TLV|TL|BQ|LM|LP|SN|CSD|OPA|INA|UCC|REF|TMP|TS|TUSB|DRV|ADS|DAC|LMR|LMV|TXS|TXB|ISO|HD3|TCA|PCA|CD4|UC|MSP|CC\d)/, p => 'https://www.ti.com/lit/ds/symlink/' + p.toLowerCase() + '.pdf'],
  ['Alpha & Omega', /^(AO|AON|AOZ|AOD|AOT|AOB)/, p => 'https://www.aosmd.com/pdfs/datasheet/' + p + '.pdf'], ['Analog Devices', /^(AD|LT|LTC|MAX|HMC)/, p => 'https://www.analog.com/media/en/technical-documentation/data-sheets/' + p.toLowerCase() + '.pdf'],
  ['onsemi', /^(NTMFS|NTD|NTR|NTM|NCP|NCV|FDMS|FDS|FDN|FDC|FDV|BSS|MMBT|MBR|NLA|NL|CAT|LM|MC|2N|FAN|NUP|SZ|NTTFS|NVMFS|FDMC)/, p => 'https://www.onsemi.com/pdf/datasheet/' + p.toLowerCase() + '-d.pdf'],
  ['Nexperia', /^(BUK|PSMN|PMV|BC|BAT|BAV|BAS|BZX|BSS|PESD|PMEG|74|2N|NX|PUSB|IP4)/, p => 'https://assets.nexperia.com/documents/data-sheet/' + p + '.pdf'], ['Diodes Incorporated', /^(AP|DMN|DMP|DMG|DMT|AL|PAM|ZX|BAT|SMAJ|SMBJ|B\d|2N|MMBT|BSS|PI3|PI5|SDM|AZ)/, p => 'https://www.diodes.com/assets/Datasheets/' + p + '.pdf'],
  ['STMicroelectronics', /^(ST|L\d|LD|VN|STM32|M24|M95|TDA|LIS|LSM|VIP|ESD|USBLC)/, p => 'https://www.st.com/resource/en/datasheet/' + p.toLowerCase() + '.pdf']
];
/* El número tal cual y sin las letras del encapsulado: TPS51125RGER → TPS51125 */
function formas(n) { const k = n.toUpperCase().replace(/[^A-Z0-9-]/g, ''), l = [k]; let s = k.replace(/-.*$/, ''); if (s !== k && s.length >= 5) l.push(s); for (let i = 0; i < 5 && /[A-Z]$/.test(s) && s.length > 5; i++) { s = s.slice(0, -1); l.push(s); } return [...new Set(l)].slice(0, 6); }
const reglas = new Map();
async function deja(u) { if (!reglas.has(u.host)) { let l = []; try { const q = await fetch(new URL('/robots.txt', u), { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(20000) }); if (q.ok) l = V.reglas((await q.text()).slice(0, 2e5)); } catch { /* sin reglas */ } reglas.set(u.host, l); } return V.permite(reglas.get(u.host), u.pathname + u.search); }
async function pdf(url) { const u = new URL(url); if (!await deja(u)) return null; await espera(1500); const q = await fetch(u, { headers: { 'User-Agent': AGENTE, Accept: 'application/pdf' }, signal: AbortSignal.timeout(60000) }); if (!q.ok || Number(q.headers.get('content-length')) > TOPE || !/^https:/.test(q.url)) { if (q.body) await q.body.cancel(); return null; } const b = Buffer.from(await q.arrayBuffer()); return b.length < TOPE && b.subarray(0, 1024).includes('%PDF-') ? b : null; }
async function halla(nombre, dir) {
  for (const [maker, re, enlace] of FAB) { if (!re.test(nombre.toUpperCase())) continue; for (const f of formas(nombre)) {
    const url = enlace(f); let b = null; try { b = await pdf(url); } catch { /* no respondió */ } if (!b) continue; const id = crypto.createHash('sha1').update(url).digest('hex').slice(0, 16), sitio = new URL(url).hostname.replace(/^www\./, ''), db = V.abre(dir), arch = path.join('hojas', sitio, f + '-' + id.slice(0, 6) + '.pdf');
    fs.mkdirSync(path.join(dir, 'hojas', sitio), { recursive: true }); fs.writeFileSync(path.join(dir, arch), b); db.prepare("INSERT INTO hojas(id,url,sitio,archivo,sha256,bytes,estado,veces,fecha,turno) VALUES(?,?,?,?,?,?,'pdf',1,?,-2) ON CONFLICT(id) DO UPDATE SET archivo=excluded.archivo,sha256=excluded.sha256,bytes=excluded.bytes,estado='pdf'").run(id, url, sitio, arch, crypto.createHash('sha256').update(b).digest('hex'), b.length, new Date().toISOString()); db.prepare('INSERT OR IGNORE INTO piezas VALUES(?,?,?,?)').run(id, f, 'Buscada', maker); db.close();
    execFileSync(process.execPath, [R + '/tools/archivo.cjs', 'texto', dir], { stdio: 'ignore', timeout: 3e5 }); let P, z; try { P = T.letras(V.abreTexto(dir, id)); z = P.map(H.piezas); } catch { continue; }
    if (!H.nombra(P, f)) continue; let m = [], v = []; try { m = T.marcas(P, z, [f]); v = T.limpios(T.valores(P, z)); } catch { /* la hoja sirve aunque no se lean sus tablas */ }
    const c = m.find(x => x.pines); return { nombre: f, maker, que: titulo(P, f), pines: c ? c.pines : 0, hoja: url, marcas: [...new Set(m.map(x => x.marca))].slice(0, 12), valores: v.slice(0, 80) };
  } } return null;
}
/* El renglón más grande de la primera hoja que describe la pieza, no su número ni un encabezado */
function titulo(P, f) {
  const R0 = new Map(); for (const i of (P[0] || {}).items || []) if (!i.r && i.s) { const k = Math.round(i.y / 2) + '|' + Math.round(i.h); R0.set(k, { h: i.h, y: i.y, s: ((R0.get(k) || {}).s || '') + ' ' + i.s }); }
  const l = [...R0.values()].map(r => ({ ...r, s: r.s.replace(/\s+/g, ' ').replace(/[®™]/g, '').trim() })).map(r => ({ ...r, s: r.s.split(f).join('').replace(/^[\s,:;–-]+/, '').trim() })).filter(r => r.s.length > 11 && r.s.split(' ').length > 1 && /[a-z]{3}/i.test(r.s) && !/www\.|http|copyright|©|^(product|order|technical|tools|support|sample|check|data ?sheet|features|applications|general|revised|\d)|documentation|(january|february|march|april|may|june|july|august|september|october|november|december) \d/i.test(r.s) && r.y < 330);
  l.sort((x, y) => y.h - x.h || x.y - y.y); return l[0] ? l[0].s.slice(0, 80) : '';
}
module.exports = { formas, halla, FAB };
if (require.main === module) (async () => {
  const [sitio, llave, dir, una] = process.argv.slice(2); if (!dir) { console.error('Uso: node tools/lector/buscador.cjs https://sitio archivo-con-la-clave CARPETA'); process.exit(1); } const base = new URL(sitio); if (base.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(base.hostname)) { console.error('El sitio debe usar https'); process.exit(1); }
  const clave = fs.readFileSync(llave, 'utf8').trim(), habla = async hechos => { const r = await fetch(new URL('/api/lector/piezas', base), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000), headers: { 'X-App': '1', 'Content-Type': 'application/json', Authorization: 'Bearer ' + clave }, body: JSON.stringify({ hechos }) }); if (!r.ok) throw new Error('El sitio respondió ' + r.status); return (await r.json()).faltan; };
  for (;;) { let n = 0; try { const l = await habla([]); for (const p of l) { let x = null; try { x = await halla(p.nombre, dir); } catch (e) { console.log(p.nombre, e.message); } await habla([x || { nombre: p.nombre, nada: true }]); if (x && x.nombre !== p.nombre.toUpperCase()) await habla([{ nombre: p.nombre, nada: true }]); console.log(new Date().toISOString(), p.nombre, x ? '→ ' + x.nombre + ' ' + x.hoja + ' (' + x.valores.length + ' valores)' : 'sin hoja'); n++; } } catch (e) { console.log(new Date().toISOString(), e.message); } if (una) break; await espera(n ? 6e4 : 18e5); }
})();
