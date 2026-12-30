/* Arma CREDITOS.md con las fotos y placas que trae el proyecto: node tools/creditos.cjs
   Falla si una foto no tiene autor, licencia y página de origen. */
'use strict';
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), lee = f => fs.readFileSync(path.join(R, f), 'utf8');
const fotos = new Map(), ve = x => { if (Array.isArray(x)) return x.forEach(ve); if (!x || typeof x !== 'object') return; if (x.archivo && x.licencia) fotos.set(x.archivo, x); Object.values(x).forEach(ve); };
for (const f of ['fotos.json', 'fotos-mac.json']) ve(JSON.parse(lee('fuentes/fotos/' + f)));
const hay = fs.readdirSync(path.join(R, 'fuentes/fotos')).filter(f => f.endsWith('.jpg')).sort(), mal = hay.filter(f => { const x = fotos.get(f); return !x || !x.autor || !x.pagina; });
if (mal.length) { console.error('Fotos sin crédito completo: ' + mal.join(', ')); process.exit(1); }
const t = s => String(s).replace(/<[^>]*>/g, '').replace(/([|[\]])/g, '\\$1').replace(/\s+/g, ' ').trim(), liga = (a, u) => u ? `[${t(a)}](${String(u).replace(/\(/g, '%28').replace(/\)/g, '%29')})` : t(a);
const placas = JSON.parse(lee('fuentes/placas.json')).map(p => { const o = lee(`fuentes/${p.dir}/ORIGEN.txt`).split('\n'); return `| ${t(p.part)} | ${t(p.credit)} | ${liga(p.source.replace('https://github.com/', ''), p.source)} | \`${(o.find(l => l.startsWith('commit ')) || '').slice(7, 19)}\` | ${t(p.license)} |`; });
const filas = hay.map(f => { const x = fotos.get(f); return `| \`${f}\` | ${liga(x.titulo || f, x.pagina)} | ${t(x.autor)} | ${liga(x.licencia, x.licenciaUrl)} | ${t(x.cambio || '')} |`; });
fs.writeFileSync(path.join(R, 'CREDITOS.md'), lee('tools/creditos-base.md').replace('{{PLACAS}}', () => placas.join('\n')).replace('{{FOTOS}}', () => filas.join('\n')).replace('{{N}}', hay.length));
console.log(`${hay.length} fotos y ${placas.length} placas con crédito`);
