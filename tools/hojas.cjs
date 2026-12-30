/* Prueba de calidad del catálogo: compara, pin por pin, cada componente con la hoja de su fabricante, y guarda lo comprobado en fuentes/hojas-revisadas.json.
   node tools/hojas.cjs baja CARPETA    baja las hojas del catálogo (una a la vez por sitio, con pausa) y guarda solo su texto. Sigue donde se quedó.
   node tools/hojas.cjs compara CARPETA  compara y escribe el resultado.
   Solo se da por comprobado lo que coincide en todos sus pines, en una hoja que dice el número completo de la pieza. */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.join(__dirname, '..'), H = require(R + '/js/hoja-pines.js'), D = require(R + '/js/hoja-datos.js'), S = require(R + '/js/simbolo.js');
/* Vistos a mano en el PDF. OTRA: el enlace del catálogo abre la hoja de otra pieza. ORDEN: la hoja muestra otro orden de pines que el catálogo. */
const OTRA = /^(Si824[14][BC]B|LTC4060E(DHC|FE)|LT1791xN8|LTC2857xDD-2|REF102[A-C][UP]|FFB3946|BC240)$/, ORDEN = /^UCC3808N$/;
/* Datos del catálogo que la hoja contradice */
const CORRIGE = { '2N7000': { t: '0.2A Id, 60V Vds, N-Channel MOSFET, TO-92', d: { vds: [60], vth: [[.8, 3]] } } };
const { DatabaseSync } = require('node:sqlite'), id = u => crypto.createHash('sha1').update(u).digest('hex').slice(0, 16), U = u => u.replace(/^http:/, 'https:');
const plano = n => String(n || '').replace(/~\{([^}]*)\}/g, '$1');
/* Mismo nombre con otra escritura: sin signos, sin adornos, y los sinónimos que usan los fabricantes */
const SIN = [['V+', 'VCC', 'VDD', 'VS', 'VIN', 'VS+', 'IN', 'VI', 'VCC+', 'VDD+', 'INPUT'], ['V-', 'GND', 'VSS', 'VEE', 'VCC-', 'AGND', 'PGND', 'VS-', 'GROUND', 'COM', 'EP', 'SGND', 'DGND', 'VSSA'], ['OUT', 'VOUT', 'VO', 'OUTPUT', 'Q'], ['FB', 'VFB', 'ADJ', 'SENSE', 'VSENSE', 'ADJUST', 'VADJ'], ['EN', 'ENABLE', 'CE', 'SHDN', 'ONOFF', 'STBY', 'SD', 'RUN', 'EN/UVLO', 'INH'], ['SW', 'LX', 'PH', 'PHASE', 'SWITCH', 'VSW'], ['BST', 'BOOT', 'CB', 'VBST', 'BOOST', 'BS', 'CBOOT'], ['NC', 'N/C', 'DNC', 'NIC', 'NU', 'RSVD', 'NO CONNECT'], ['G', 'GATE'], ['S', 'SOURCE', 'K'], ['D', 'DRAIN'], ['B', 'BASE'], ['C', 'COLLECTOR'], ['E', 'EMITTER'], ['CS', 'CE', 'SS', 'S'], ['SCK', 'CLK', 'SCL', 'SCLK', 'C'], ['SI', 'DI', 'MOSI', 'D', 'SDI', 'DIN'], ['SO', 'DO', 'MISO', 'Q', 'SDO', 'DOUT'], ['WP', 'W'], ['HOLD', 'RESET', 'IO3'], ['PG', 'PGOOD', 'POK', 'PWRGD'], ['BP', 'BYP', 'BYPASS', 'NR']];
const norm = s => plano(s).toUpperCase().replace(/[\u2212\u2013]/g, '-').replace(/INPUT/g, 'IN').replace(/OUTPUT/g, 'OUT').replace(/GROUND/g, 'GND').replace(/[\s_()#*~.]+/g, ''), sola = s => s.replace(/[^A-Z0-9]/g, '');
const igual = (a, b) => { a = norm(a); b = norm(b); const sg = s => /^(NON-?INV|NONINV)/.test(s) ? '+' : /^INV/.test(s) ? '-' : /^[+-]$/.test(s) ? s : (/([+-])(IN|SENSE)?[A-D1-4]?$/.exec(s) || /^([+-])IN/.exec(s) || /^IN[A-D1-4]?([+-])/.exec(s) || /IN([PN])$/.exec(s) || [])[1]; if (/^[+-]$/.test(a)) { const q = { P: '+', N: '-' }[sg(b)] || sg(b); if (q) return q === a ? 2 : 0; } if (a === b || (sola(a) && sola(a) === sola(b))) return 2; const A = a.split(/[/:,]/).map(sola).filter(Boolean), B = b.split(/[/:,]/).map(sola).filter(Boolean); if (A.some(x => B.includes(x))) return 2; const o = s => [...s.replace(/[^A-Z0-9+-]/g, '')].sort().join(''); if (o(a) === o(b)) return 2;
  const z = s => s.replace(/\d+$/, ''); if (SIN.some(g => (g.includes(a) || g.includes(z(a))) && (g.includes(b) || g.includes(z(b))))) return 1; if (a.length > 1 && b.length > 1 && (a.includes(b) || b.includes(a))) return 1; return 0; };
const catalogo = () => new DatabaseSync(R + '/fuentes/componentes/componentes.db', { readOnly: true }).prepare("SELECT p.id,p.name,p.lib,p.desc,p.sheet,p.pins AS pid,n.body FROM parts p JOIN pins n ON n.id=p.pins WHERE p.sheet LIKE 'http%' ORDER BY p.id").all();
/* La lista de la hoja que mejor coincide con los pines del catálogo */
function mejor(P, cat) {
  const con = cat.filter(p => p.name && p.name !== '~'); let m = null;
  for (const o of H.leer(P, { n: cat.length })) {
    const q = new Map(o.pins.map(p => [p.pin, p.name])), en = con.filter(p => q.get(p.pin)), pts = en.map(p => igual(p.name, q.get(p.pin))), ok = pts.filter(Boolean).length; if (en.length < con.length * .75 || en.length < 2) continue;
    const v = { ok, de: en.length, ex: pts.filter(p => p === 2).length, o, mal: en.filter((p, i) => !pts[i]).map(p => p.pin + ' ' + p.name + ' ≠ ' + q.get(p.pin)) }; if (!m || v.ok / v.de > m.ok / m.de || (v.ok / v.de === m.ok / m.de && v.ex > m.ex)) m = v;
  }
  if (!m) return null; const fin = con.at(-1), pad = m.de === con.length - 1 && m.de > 2 && !m.o.pins.some(p => p.pin === fin.pin) && /^(D|EP|PAD|GND|V-|VSS|VEE)$/.test(fin.name);
  return Object.assign(m, { todo: m.ok === m.de && (m.de === con.length || pad) && m.ex >= m.de * .5 });
}
function compara(dir) {
  const G = new Map(), piezas = {}, n = { total: 0, comprobado: 0, 'casi igual': 0, distinto: 0, 'pines no leídos': 0, 'la hoja no nombra la pieza': 0, 'hoja no disponible': 0 }, dudas = []; for (const r of catalogo()) { if (!G.has(r.sheet)) G.set(r.sheet, []); G.get(r.sheet).push(r); }
  let canal = [0, 0], vds = [0, 0];
  for (const [u, l] of G) {
    const f = path.join(dir, id(U(u)) + '.json'); if (!fs.existsSync(f)) continue; const P = JSON.parse(fs.readFileSync(f)); n.total += l.length; if (P.err) { n['hoja no disponible'] += l.length; if ([404, 410].includes(P.err)) l.forEach(r => { piezas[r.name] = { a: 'quitada' }; }); continue; } const z = P.map(H.piezas), visto = new Map(), dice = new Map();
    for (const r of l) {
      if (OTRA.test(r.name)) { piezas[r.name] = { a: 'otra' }; n['la hoja no nombra la pieza']++; continue; }
      if (!H.nombra(P, r.name)) { n['la hoja no nombra la pieza']++; continue; } const cat = JSON.parse(r.body).map(p => ({ pin: String(p[0]), name: plano(p[1]) })), x = {}; if (!visto.has(r.pid)) visto.set(r.pid, mejor(P, cat)); const m = visto.get(r.pid);
      if (!m) n['pines no leídos']++; else if (m.todo) { n.comprobado++; x.p = m.o.pag; } else { n[m.ok / m.de >= .8 ? 'casi igual' : 'distinto']++; dudas.push({ name: r.name, id: r.id, sheet: r.sheet, pag: m.o.pag, mal: m.mal }); }
      const T = S.de(cat); if (T.length) { const desc = S.deTexto(r.desc, T.length), hoja = S.canales(z, T), c = desc || hoja; if (desc && hoja) canal[desc === hoja ? 0 : 1]++; if (c && !desc) x.c = c; const d = c && D.fet(z, T, c), v = Number((/(\d+)\s?V\s*Vds/.exec(r.desc) || /(\d+)\s?V\b/.exec(r.desc) || [])[1]);
        /* Si la hoja cubre varias piezas con voltajes distintos, manda que coincida con el catálogo */
        if (d && d.vds && v) vds[d.vds.includes(v) ? 0 : 1]++; if (d && (!v || !d.vds || d.vds.includes(v)) && (v || l.length < 3)) x.d = d; }
      if (ORDEN.test(r.name)) x.a = 'orden'; Object.assign(x, CORRIGE[r.name]);
      if (Object.keys(x).length) piezas[r.name] = Object.assign(piezas[r.name] || {}, x);
    }
  }
  fs.writeFileSync(R + '/fuentes/hojas-revisadas.json', '{"nota":"Lo que se comprobó contra la hoja del fabricante. Se arma con tools/hojas.cjs. p: página con los mismos pines; c: canal; d: límites; a: aviso; t: descripción corregida.","piezas":{\n' + Object.entries(piezas).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}}\n');
  fs.writeFileSync(path.join(dir, '..', 'dudas.json'), JSON.stringify(dudas, null, 1)); console.log(n, 'canal igual/distinto', canal, 'Vds igual/distinto', vds, 'con datos', Object.values(piezas).filter(x => x.d).length);
}
/* Todas las hojas de MOSFET y hasta 45 de cada familia que se ve en reparación */
const LIBS = /^(Transistor_FET|Transistor_Power_Module|Transistor_BJT|Regulator_Linear|Regulator_Switching|Regulator_Controller|Battery_Management|Power_Management|Power_Protection|Power_Supervisor|Driver_FET|Amplifier_Operational|Amplifier_Audio|Amplifier_Current|Interface_USB|Interface_HDMI|Interface_Expansion|Memory_\w+|Analog_Switch|Comparator|Audio|Driver_LED|Driver_Motor|Logic_LevelTranslator|Sensor_Temperature|Reference_Voltage|Timer\w*|Interface_UART)$/;
function elige() { const ya = new Set(), G = {}, out = []; for (const r of catalogo()) { const n = JSON.parse(r.body).length, u = U(r.sheet); if (!LIBS.test(r.lib) || n < 3 || n > 80 || ya.has(u)) continue; ya.add(u); (G[r.lib] = G[r.lib] || []).push(u); } for (const [l, v] of Object.entries(G)) for (let i = 0, paso = l === 'Transistor_FET' ? 1 : Math.max(1, v.length / 45); i < v.length; i += paso) out.push(v[Math.floor(i)]); return [...new Set(out)]; }
async function baja(dir) {
  const L = await import(R + '/js/pdf-6.5.438/pdf.min.mjs'), wait = ms => new Promise(r => setTimeout(r, ms)), G = new Map(); L.GlobalWorkerOptions.workerSrc = 'file://' + R + '/js/pdf-6.5.438/pdf.worker.min.mjs'; fs.mkdirSync(dir, { recursive: true }); process.on('unhandledRejection', () => {});
  for (const u of elige()) { const h = new URL(u).host; if (!G.has(h)) G.set(h, []); G.get(h).push(u); }
  const texto = async b => { const pdf = await L.getDocument({ data: b, isEvalSupported: false, verbosity: 0, disableFontFace: true }).promise, out = []; for (let i = 1; i <= Math.min(24, pdf.numPages); i++) { const p = await pdf.getPage(i), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(); out.push({ n: i, w: v.width, h: v.height, items: t.items.filter(x => x.str && x.str.trim()).map(x => { const m = L.Util.transform(v.transform, x.transform); return { s: x.str, x: +m[4].toFixed(2), y: +m[5].toFixed(2), w: +x.width.toFixed(2), h: +(x.height || Math.hypot(m[2], m[3])).toFixed(2), r: Math.abs(m[1]) > Math.abs(m[0]) ? 1 : 0 }; }) }); } return out; };
  /* Un pedido a la vez por sitio. Si un sitio dice que no cuatro veces seguidas, ya no se insiste. */
  await Promise.all([...G.values()].map(async l => { let no = 0; for (const u of l) { const f = path.join(dir, id(u) + '.json'); if (no > 3) return; if (fs.existsSync(f)) continue; let r; try { const q = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/pdf,*/*;q=0.5' }, signal: AbortSignal.timeout(40000) }), b = q.ok ? new Uint8Array(await q.arrayBuffer()) : null; r = !b ? { err: q.status } : b.length > 25e6 ? { err: 'pesa más de 25 MB' } : !Buffer.from(b.subarray(0, 1024)).includes('%PDF-') ? { err: 'no es PDF' } : await texto(b); } catch (e) { r = { err: e.name }; } if ([401, 403, 429, 'TimeoutError', 'TypeError'].includes(r.err)) no++; else no = 0; if (!['TimeoutError', 'TypeError'].includes(r.err)) fs.writeFileSync(f, JSON.stringify(r)); await wait(1300); } })); process.exit(0);
}
module.exports = { igual, mejor };
if (require.main === module) { const [, , q, dir] = process.argv; if (!dir || !['baja', 'compara'].includes(q)) { console.error('node tools/hojas.cjs baja|compara CARPETA'); process.exit(1); } if (q === 'baja') baja(dir); else compara(dir); }
