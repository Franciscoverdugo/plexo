/* Carga el contenido abierto de fuentes/ como fichas públicas. Se puede repetir: actualiza sin duplicar.
   node server/contenido.cjs [--solo-ver] */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../fuentes'), K = require('../js/kicad.js'), F = require('../js/ficha.js'), M = require('../js/model.js'), DRY = process.argv.includes('--solo-ver');
/* Algunas condiciones vienen codificadas dos o tres veces */
const dec = s => { let t = s; for (let i = 0; i < 4; i++) { const p = t.replace(/\+/g, ' '); try { t = decodeURIComponent(p); } catch { t = p; } if (t === p) break; } return t.trim(); };
const num = (s, mode) => { let v = String(s).trim(); if (/^(-+|NA|N\/A)$/i.test(v)) return null; if (mode !== 'r') v = v.replace(/^(-?\d*),(\d+)$/, '$1.$2'); if (/^(OL|O\.L\.?)$/i.test(v)) return { text: 'OL' }; /* «0v46» es 0.46; «47R5» es 47.5; «2,100R» son 2100 */ v = mode === 'r' ? v.replace(/^(\d{1,3}(?:,\d{3})+)R?$/i, x => x.replace(/[,R]/gi, '')).replace(/^(\d+)R(\d+)$/i, '$1.$2') : v.replace(/^(-?\d+)v(\d+)$/i, '$1.$2'); const m = /^(-?\d*\.?\d+)\s*([kKmMrR]?)$/.exec(v); return m ? { value: Number(m[1]) * ({ k: 1e3, K: 1e3, M: 1e6, m: 1e-3 }[m[2]] || 1) } : v ? { text: v.slice(0, 80) } : null; };
const MODE = { d: 'diodo', v: 'V', r: 'ohm' };

/* Lecturas de la fuente que no pueden ser referencia de una placa buena. Se retiran; no se inventa el valor correcto.
   Diodo: una caída negativa o de más de 3.2 V no la da esa prueba. Volts: un riel cuyo nombre dice su tensión (PP5V_S0) y mide otra cosa. */
const retiradas = [], SOSPECHA = new Set(['P0V8SLPDDR_SW0 1.8']);
function dudosa(r) {
  if (r.value === undefined) return false; if (r.mode === 'diodo') return r.value < 0 || r.value > 3.2; if (r.mode !== 'V' || r.cond) return false; if (SOSPECHA.has(r.net + ' ' + r.value)) return true;
  const m = /^P([PN])(\d{1,2})V(\d*)(?=_|$)/.exec(r.net); if (!m || /_(EN|FB|PGOOD|VMON|SENSE)/.test(r.net)) return false; const n = Number(m[2] + '.' + (m[3] || 0)) * (m[1] === 'N' ? -1 : 1); return n !== 0 && Math.abs(n) <= 6 && Math.abs(r.value - n) > Math.abs(n) * .2;
}
function obd(txt) {
  const lines = txt.split(/\r?\n/), out = { nets: [], parts: [], guides: [] }, seen = new Set(); let sec = '', head = {}, section = '', g = null;
  for (const l of lines) {
    let m; if ((m = /^(HEADER|DIAGNOSIS|COMPONENTS|NETS)_DATA_(START|END)/.exec(l))) { sec = m[2] === 'START' ? m[1] : ''; continue; }
    if (sec === 'HEADER') { m = /^(\w+)\s+(.*)$/.exec(l); if (m) head[m[1]] = m[2].trim(); }
    if (sec === 'DIAGNOSIS') {
      if ((m = /^SECT_START\s*(.*)/.exec(l))) section = m[1]; else if ((m = /^NOTE_START\s*(.*)/.exec(l))) g = { section, title: m[1], text: '' };
      else if (/^NOTE_END/.test(l)) { if (g && g.text.trim().length > 40 && !/^new title$/i.test(g.title)) { g.text = g.text.trim(); out.guides.push(g); } g = null; } else if (g) g.text += l + '\n';
    }
    if (/^(###|\s*$)/.test(l)) continue;
    if (sec === 'NETS' && (m = /^([^\s/]+)\/(\S+)\s+([dvrt])\s+(\S*)\s*'(.*)'$/.exec(l))) {
      const cond = dec(m[2]), note = dec(m[5]).replace(/^\+$/, ''), n = m[3] === 't' ? null : num(m[4], m[3]); if (m[3] === 't' ? !dec(m[4]) : !n) continue;
      const row = m[3] === 't' ? { net: dec(m[1]), mode: 'nota', text: dec(m[4]).slice(0, 400) } : Object.assign({ net: dec(m[1]), mode: MODE[m[3]] }, n); if (cond && cond !== 'Default') row.cond = cond; if (note) row.note = note.slice(0, 400);
      if (dudosa(row)) { retiradas.push([head.BOARDPATH, row.net, row.mode, row.value]); continue; }
      const k = JSON.stringify(row); if (!seen.has(k)) { seen.add(k); out.nets.push(row); }
    }
    if (sec === 'COMPONENTS' && (m = /^(\S+)\s+([vpr])\s+(.+)$/.exec(l))) out.parts.push([m[1], m[2], m[3].trim().slice(0, 120)]);
  }
  return Object.assign(out, { head });
}
const PHONE = { ip4: 'iPhone 4', ip4s: 'iPhone 4s', ip5: 'iPhone 5', ip5c: 'iPhone 5c', ip5s: 'iPhone 5s', ip6: 'iPhone 6', ip6p: 'iPhone 6 Plus', ip6s: 'iPhone 6s', ip6sp: 'iPhone 6s Plus', ip7: 'iPhone 7', ip7p_intel: 'iPhone 7 Plus (Intel)', ip7p_qualcomm: 'iPhone 7 Plus (Qualcomm)', ip8_qualcomm: 'iPhone 8 (Qualcomm)', iphone8_intel: 'iPhone 8 (Intel)', iphone8_qualcomm: 'iPhone 8 (Qualcomm)', ip8p: 'iPhone 8 Plus', ip8p_intel: 'iPhone 8 Plus (Intel)', ip8p_qualcomm: 'iPhone 8 Plus (Qualcomm)', ipx_intel: 'iPhone X (Intel)', ipx_qualcomm: 'iPhone X (Qualcomm)', ipse_820_00282: 'iPhone SE (820-00282)', ipse: 'iPhone SE', iphone15promax: 'iPhone 15 Pro Max', iphone16promax: 'iPhone 16 Pro Max', ipad2: 'iPad 2', ipad4: 'iPad 4', ipad_air: 'iPad Air', ipad_mini: 'iPad mini' };

function sources() {
  const items = [], skipped = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'openboarddata')).filter(f => f.endsWith('.txt')).sort()) {
    const t = fs.readFileSync(path.join(ROOT, 'openboarddata', f), 'utf8'), d = obd(t), [cat, brand, ...rest] = d.head.BOARDPATH.split('/'), id = rest.join('/'), good = d.nets.filter(n => n.mode !== 'nota').length;
    if (!/opendatacommons\.org\/licenses\/odbl/.test(t)) { skipped.push([f, 'sin licencia']); continue; } if (good < 20) { skipped.push([f, good + ' mediciones']); continue; }
    const kind = { laptops: 'MacBook', desktops: 'iMac o Mac de escritorio', consoles: 'Consola', phones: 'iPhone o iPad' }[cat], name = PHONE[id] || (cat === 'consoles' ? 'Xbox, placa ' + id : kind + ' ' + id);
    items.push({ id: 'obd-' + F.key(d.head.BOARDPATH).toLowerCase().slice(0, 34), part: cat === 'phones' ? name : id, name, maker: brand === 'apple' ? 'Apple' : 'Microsoft', vehicle: kind, area: cat === 'phones' ? 'Teléfonos y tabletas' : cat === 'consoles' ? 'Consolas' : 'Computadoras', license: 'ODbL-1.0', source: 'https://openboarddata.org/?a=showboardsolutions&bpath=' + d.head.BOARDPATH, credit: 'OpenBoardData y sus colaboradores', lang: 'en',
      tags: ['mediciones', ...(d.guides.length ? ['guía de diagnóstico'] : [])], score: good, file: { kind: 'datos', nets: d.nets, parts: d.parts, guides: d.guides } });
  }
  const C = path.join(ROOT, 'consolas'), cat = JSON.parse(fs.readFileSync(path.join(C, 'catalog.json'), 'utf8')), HD = ['', 'D2+', 'GND', 'D2−', 'D1+', 'GND', 'D1−', 'D0+', 'GND', 'D0−', 'CLK+', 'GND', 'CLK−', 'CEC', 'Utility/ARC', 'SCL', 'SDA', 'GND', '+5V', 'HPD'];
  for (const c of cat.consoles) for (const b of c.boards) {
    const d = JSON.parse(fs.readFileSync(path.join(C, path.basename(b.file)), 'utf8')), nets = [];
    for (const k of d.connectors) for (const p of (k.measurement && k.measurement.pins) || []) { const n = num(p.value ?? ''), pin = p.num ?? p.ball; if (n && pin != null) nets.push(Object.assign({ net: `${k.type || k.id} pin ${pin}` + (k.id === 'hdmi' ? ' · ' + HD[p.num] : ''), mode: 'diodo' }, n, p.note ? { note: String(p.note).slice(0, 500) } : {})); }
    if (nets.length < 15) { skipped.push([b.file, nets.length + ' mediciones']); continue; }
    /* «Xbox One S» con revisión «S» no se repite */
    const rev = b.revision === 'Unconfirmed' ? ', revisión sin confirmar' : c.name.endsWith(' ' + b.revision) ? '' : ' ' + b.revision, que = d.connectors.filter(k => ((k.measurement || {}).pins || []).length).map(k => k.id === 'hdmi' ? 'puerto HDMI' : 'memoria ' + (k.type || k.id)).join(' y ');
    items.push({ id: 'con-' + F.key(c.id + b.id).toLowerCase(), part: c.name + rev, name: `${c.name}${rev}: ${que}`, maker: c.brand, vehicle: c.name, area: 'Consolas', license: 'CC-BY-SA-4.0', source: 'https://github.com/koznov/console-diode-readings', credit: 'Console Diode Readings (koznov y colaboradores)', lang: 'en', tags: ['HDMI', 'mediciones'], score: nets.length, file: { kind: 'datos', nets, parts: [], guides: (d.notes || []).length ? [{ section: 'Notas', title: 'Notas de la medición', text: d.notes.join('\n') }] : [], how: 'Modo diodo, punta roja a tierra y punta negra en el pin.' } });
  }
  for (const x of JSON.parse(fs.readFileSync(path.join(ROOT, 'placas.json'), 'utf8'))) {
    const dir = path.join(ROOT, x.dir), lic = fs.readdirSync(dir).find(f => /^licen|^cern|^copying|^readme/i.test(f)); if (!lic) { skipped.push([x.dir, 'sin archivo de licencia']); continue; }
    let data; try { data = K.parseBoard(fs.readFileSync(path.join(dir, x.file), 'utf8')); } catch (e) { skipped.push([x.dir, e.message]); continue; }
    const real = data.parts.filter(p => p.pads.length); if (real.length < 25 || data.tracks.length < 100) { skipped.push([x.dir, 'placa muy simple']); continue; }
    items.push(Object.assign({ tags: ['placa interactiva', 'hardware abierto'], score: real.length }, x, { file: { kind: 'kicad', data }, points: rails(data) }));
  }
  fotos().filter(f => !f.board).forEach(f => items.push({ id: f.id, part: f.part, name: f.name, maker: f.maker, vehicle: f.vehicle, area: f.area, license: f.fotos[0].licencia, source: f.fotos[0].pagina, credit: f.fotos[0].autor, tags: ['fotos', ...(f.fotos.some(x => x.chip) ? ['chips identificados'] : [])], score: f.fotos.length, photos: f.fotos, file: { kind: 'foto' } }));
  return { items, skipped };
}
/* Regla de calidad: de base solo entra la placa completa, de frente y nítida. En ángulo o de cerca no cuenta; lo revisado y rechazado está en fotos/descartadas.json. */
/* Fotos libres con autor y licencia. Las que empiezan con "=" van a una ficha que ya existe */
const LINK = { 'foto-iphone6': 'obd-phonesappleip6', 'foto-iphone6s': 'obd-phonesappleip6s', 'foto-iphone7': 'obd-phonesappleip7', 'foto-xboxone': 'con-xboxonexboneorig', 'foto-xboxonex': 'con-xboxonexxbonex', 'foto-ps5edm010': 'con-ps5edm010', 'foto-a1278': 'obd-laptopsapple8202936' };
/* Chips ubicados sobre una foto: fuentes/mapas/*.json, comprobados a mano contra su marcado */
const MAPAS = {}; for (const f of fs.readdirSync(path.join(ROOT, 'mapas')).filter(f => f.endsWith('.json'))) { const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'mapas', f), 'utf8')); MAPAS[m.board] = m.photos.map(p => ({ doc: p.doc, label: p.label, marks: p.marks.map(([t, maker, what, x, y, w, h, mas]) => ({ ...(mas && mas.terms ? { terms: mas.terms } : {}), ...(mas && mas.todas ? { nets: mas.terms.map(q => q[3]) } : {}), ...(mas && mas.tierra ? { tierra: true } : {}), t, maker, what, at: [x, y].map(v => Math.round(v * p.scale)), w: Math.round(w * p.scale), h: Math.round(h * p.scale) })) })); }
function fotos() {
  const D = path.join(ROOT, 'fotos'), read = f => fs.existsSync(path.join(D, f)) ? JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')) : [], no = new Set(read('descartadas.json'));
  return [...read('fotos.json'), ...read('fotos-mac.json')].map(x => Object.assign(x, { board: LINK[x.id], fotos: x.fotos.filter(p => !no.has(p.archivo) && (!p.ref || p.chip) && /^(CC0|CC BY(-SA)? \d\.\d|Public domain)$/.test(p.licencia) && fs.existsSync(path.join(D, p.archivo))).sort((a, c) => (a.ref ? 1 : 0) - (c.ref ? 1 : 0)) })).filter(x => x.fotos.length);
}
/* Propone un punto por riel de alimentación: el capacitor más grande conectado a él. No inventa lecturas. */
function rails(b) {
  const best = new Map();
  for (const p of b.parts) for (const q of p.pads) { const n = b.nets[q.net] || ''; if (!/^\/?[+]?(\d+(\.\d+)?V\d*|\d+V\d+|VBUS|VCC|VDD\w*|VBAT\w*|VIN|VSYS|BATT?\+?|DCDC\w*|PVDD|VMOT\w*|3V3\w*|5V\w*|12V\w*)(_\w+)?$/i.test(n) || p.ref.includes('*')) continue; const s = (/^C\d/.test(p.ref) ? 1e3 : /^TP/.test(p.ref) ? 2e3 : 0) + q.s[0] * q.s[1]; if (!best.has(n) || best.get(n).s < s) best.set(n, { s, p, q }); }
  return [...best].slice(0, 16).map(([n, { p, q }], i) => ({ id: 'riel' + (i + 1), name: 'Alimentación ' + n.replace(/^\//, ''), ref: p.ref, pin: q.n, side: q.l === 1 ? 1 : 0, mode: 'V', condition: 'Placa alimentada, medido contra tierra' }));
}
const { items, skipped } = sources(), rank = {}; items.forEach(i => { rank[i.area] = (rank[i.area] || 0) + 1; });
for (const i of items) { const r = M.rights({ origin: 'abierta', license: i.license === 'Public domain' ? 'Dominio público' : i.license, source: i.source }); if (!r.ok) throw new Error(i.id + ': ' + r.why); }
const keys = new Map(); for (const i of items) { const k = F.key(i.part); if (keys.has(k)) throw new Error(`Número repetido: ${i.part} (${i.id}, ${keys.get(k)})`); keys.set(k, i.id); }
console.log('Fichas por área:', rank, '\nMediciones:', items.reduce((a, i) => a + (i.file.nets ? i.file.nets.filter(n => n.mode !== 'nota').length : 0), 0), 'Guías:', items.reduce((a, i) => a + (i.file.guides ? i.file.guides.length : 0), 0), 'Omitidas:', skipped.length, 'Lecturas retiradas por imposibles:', retiradas.length);
if (DRY) { retiradas.forEach(r => console.log('retirada', ...r)); console.log(skipped.filter(s => !s[0].endsWith('.txt'))); items.filter(i => i.file.kind === 'kicad').forEach(i => console.log(i.part, i.score, i.points.map(p => p.name.slice(13)).join(','))); process.exit(0); }
/* Cada chip ubicado recibe las redes medidas que llevan su nombre y las terminales de su hoja de datos */
const CH = JSON.parse(fs.readFileSync(path.join(ROOT, 'mediciones-chips.json'), 'utf8'));
for (const i of items) if (MAPAS[i.id]) { const names = [...new Set((i.file.nets || []).filter(n => n.mode !== 'nota').map(n => n.net))], R = CH.redes[i.id] || {}; MAPAS[i.id].forEach(p => p.marks.forEach(m => { const re = R[m.t] && new RegExp(R[m.t]), s = CH.hojas[m.t]; if (re) { const nets = names.filter(n => re.test(n)); if (!nets.length) throw new Error('Sin redes para ' + m.t); m.nets = nets.slice(0, 200); } if (s) { m.pins = s.pines; m.sheet = { url: s.url, de: s.de }; } })); }
const PNS = JSON.parse(fs.readFileSync(path.join(ROOT, 'pn-placas.json'), 'utf8'));
const HOJAS = JSON.parse(fs.readFileSync(path.join(ROOT, 'chips-hojas.json'), 'utf8'));
const db = require('./db.cjs');
Promise.resolve(require('./semilla.cjs')()).then(() => {
  const dir = path.join(db.DIR, 'archivos/sistema'), now = Date.now(); let added = 0, updated = 0, taken = 0;
  db.tx(() => {
    for (const i of items) {
      const { id, file, photos, dir: _d, file: _f, ...b } = i, old = db.get('SELECT * FROM boards WHERE id=?', id), was = old ? JSON.parse(old.body) : null, fijos = (was && was.fijos) || {}, k = F.key(fijos.part || i.part); if (db.get('SELECT 1 FROM boards WHERE pn=? AND public=1 AND id<>?', k, id)) { taken++; continue; }
      const disk = photos ? 'sistema/' + photos[0].archivo : 'sistema/' + id + '.json'; if (!photos) fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(file));
      if (MAPAS[id]) b.map = MAPAS[id]; if (PNS[id]) b.pns = PNS[id]; const body = Object.assign({ rev: '', origin: 'abierta', declared: false, evidence: 'Licencia comprobada en la fuente el 24 de diciembre de 2026.', points: [] }, b, { kind: file.kind, versions: [{ n: 1, date: now, note: 'Importada de ' + (b.credit || b.source), file: '' }] }); if (was) { body.points = was.points && was.points.length ? was.points : body.points; body.versions = was.versions; if (was.bases) body.bases = was.bases; if (was.fijos) Object.assign(body, was.fijos, { fijos: was.fijos }); /* lo que corrigió la comunidad manda sobre la fuente */ }
      if (old) { db.run('UPDATE boards SET pn=?,body=?,file=? WHERE id=?', k, JSON.stringify(body), disk, id); updated++; } else { db.run('INSERT INTO boards VALUES(?,?,?,?,1,0,?,?,?)', id, 'sistema', 'sistema', k, disk, JSON.stringify(body), now); added++; }
    }
    const keep = [];
    for (const f of fotos()) for (const [n, p] of f.fotos.entries()) {
      const board = f.board || f.id; if (!db.get("SELECT 1 FROM boards WHERE id=? AND org='sistema'", board)) continue; const id = p.archivo.replace(/\.\w+$/, ''); fs.copyFileSync(path.join(ROOT, 'fotos', p.archivo), path.join(dir, p.archivo)); const mini = path.join(ROOT, 'fotos/mini', id + '.jpg'); if (fs.existsSync(mini)) { fs.mkdirSync(path.join(dir, 'mini'), { recursive: true }); fs.copyFileSync(mini, path.join(dir, 'mini', id + '.jpg')); } keep.push(id);
      db.run('INSERT INTO docs(id,board,by_user,name,type,file,public,created,credit,chip) VALUES(?,?,?,?,?,?,1,?,?,?) ON CONFLICT(id) DO UPDATE SET board=excluded.board,name=excluded.name,credit=excluded.credit,chip=excluded.chip', id, board, 'sistema', p.titulo, p.archivo.endsWith('.png') ? 'image/png' : 'image/jpeg', 'sistema/' + p.archivo, now + n, JSON.stringify({ author: p.autor, license: p.licencia, licenseUrl: p.licenciaUrl, page: p.pagina, label: p.etiqueta || (/\b(top|front)\b/i.test(p.titulo) ? 'Frente' : /\b(bottom|back|rear)\b/i.test(p.titulo) ? 'Reverso' : undefined), mod: p.cambio, ref: p.ref }), p.chip || null);
    }
    for (const d of db.all("SELECT id FROM docs WHERE by_user='sistema'")) if (!keep.includes(d.id)) db.run('DELETE FROM docs WHERE id=?', d.id);
    /* Una ficha de fotos que se quedó sin ninguna buena se retira, salvo que alguien ya haya aportado en ella */
    const vigentes = new Set(items.map(i => i.id)), USO = ['contribs', 'cases', 'comments', 'follows', 'units', 'pn_log', 'temas', 'planos', 'averias'];
    for (const b of db.all("SELECT id FROM boards WHERE org='sistema' AND id LIKE 'foto-%'")) if (!vigentes.has(b.id) && !db.get('SELECT 1 FROM docs WHERE board=?', b.id)) { if (USO.some(t => db.get('SELECT 1 FROM ' + t + ' WHERE board=?', b.id)) || db.get("SELECT 1 FROM correcciones WHERE de='ficha' AND target=?", b.id)) console.log('Sin foto, con aportes:', b.id); else { db.run('DELETE FROM boards WHERE id=?', b.id); console.log('Retirada:', b.id); } }
    console.log('Fotos:', keep.length);
    for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, 'buscadas.json'), 'utf8'))) db.run('INSERT OR IGNORE INTO requests VALUES(?,?,?,?)', 'busca-' + F.key(r.part).toLowerCase(), 'sistema', JSON.stringify(Object.assign({ reward: 0, suggested: true }, r)), now);
    console.log('Chips con hoja leída, por validar:', require('./partes.cjs').siembra(HOJAS));
  });
  console.log({ agregadas: added, actualizadas: updated, yaExistian: taken }); db.raw.close();
}).catch(e => { console.error(e); process.exit(1); });
