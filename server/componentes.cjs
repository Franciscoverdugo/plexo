/* Catálogo de componentes, de solo lectura. Se arma con tools/componentes.py */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite'), { Fail } = require('./auth.cjs');
const FILE = path.join(__dirname, '../fuentes/componentes/componentes.db'), db = fs.existsSync(FILE) ? new DatabaseSync(FILE, { readOnly: true }) : null, J = JSON.parse;
const q = s => db.prepare(s), COLS = 'p.id,p.name,p.lib,p.maker,p.desc,n.n AS terminales,f.name AS form,p.guess', FROM = 'FROM parts p JOIN pins n ON n.id=p.pins LEFT JOIN forms f ON f.id=p.form';
const S = db && { exact: q(`SELECT ${COLS} ${FROM} WHERE p.key=? LIMIT 10`), prefix: q(`SELECT ${COLS} ${FROM} WHERE p.key>=? AND p.key<? ORDER BY length(p.key),p.name LIMIT ?`), text: q(`SELECT ${COLS} FROM find JOIN parts p ON p.id=find.rowid JOIN pins n ON n.id=p.pins LEFT JOIN forms f ON f.id=p.form WHERE find MATCH ? ORDER BY rank LIMIT ?`), get: q(`SELECT ${COLS},p.sheet,n.body AS pins,f.body AS shape ${FROM} WHERE p.id=?`), info: q('SELECT k,v FROM info'), same: q(`SELECT ${COLS} ${FROM} WHERE p.pins=(SELECT pins FROM parts WHERE id=?) AND p.id<>? ORDER BY p.name LIMIT 12`) };
/* Las descripciones de la fuente están en inglés */
const ES = { regulador: 'regulator', transistor: 'transistor', diodo: 'diode', amplificador: 'amplifier', memoria: 'memory', cargador: 'charger', bateria: 'battery', sensor: 'sensor', corriente: 'current', voltaje: 'voltage', temperatura: 'temperature', compuerta: 'gate', optoacoplador: 'optocoupler', comparador: 'comparator', rele: 'relay', reloj: 'clock', presion: 'pressure', microcontrolador: 'microcontroller', convertidor: 'converter', puente: 'bridge', motor: 'motor', controlador: 'driver', interruptor: 'switch', pantalla: 'display', audio: 'audio', canal: 'channel', referencia: 'reference', aislado: 'isolated', aislador: 'isolator', reductor: 'buck', elevador: 'boost' };
const key = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), next = k => k + '\uffff';
const info = () => db ? Object.fromEntries(S.info.all().map(r => [r.k, r.v])) : { total: '0' };
/* Primero lo escrito tal cual; luego, cada parte de la marca, quitando letras del final (empaque, lote, revisión) */
function search(text, pines) {
  if (!db) return { items: [], otras: [], total: 0 }; const raw = String(text || '').trim().slice(0, 80), out = new Map(), add = (rows, how) => rows.forEach(r => { if (out.size < 40 && !out.has(r.id)) out.set(r.id, Object.assign({ how }, r, Object.hasOwn(REV, r.name) && REV[r.name].t ? { desc: REV[r.name].t } : null)); });
  if (raw.length < 2) return { items: [], otras: [], total: Number(info().total) };
  const some = [key(raw), ...raw.split(/[\s,;/]+/).map(key)], parts = [...some, ...some.map(k => k.replace(/^SN(?=\d)/, ''))].filter((k, i, a) => k.length > 2 && a.indexOf(k) === i);
  parts.forEach(k => add(S.exact.all(k), 'exacto')); parts.filter(k => /\d/.test(k)).forEach(k => add(S.prefix.all(k, next(k), 40), 'empieza'));
  /* Una marca corta («LTA2») dice qué pieza es, según la hoja del fabricante */
  const M = /^[\w ./+-]{2,12}$/.test(raw) ? require('./fabricante.cjs').marcas(raw, pines).slice(0, 8) : [];
  M.filter(m => m.enCatalogo).forEach(m => { const r = db.prepare(`SELECT ${COLS} ${FROM} WHERE p.name=? LIMIT 3`).all(m.name); r.forEach(x => { x.marca = m.marca; x.pag = m.pag; }); add(r, 'marca'); });
  const words = (raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || []).filter(w => !/^(de|del|con|para|y|el|la)$/i.test(w)).map(w => ES[w.toLowerCase().replace(/(?<=[lnrd])es$|(?<=[aeiou])s$/, '')] || w); if (words.length) try { add(S.text.all(words.map(w => `"${w}"*`).join(' '), 40), 'texto'); } catch {}
  if (!out.size) for (const k of parts.filter(k => /\d/.test(k) && k.length > 4)) for (let n = k.length - 1; n >= Math.max(6, k.length - 4, Math.ceil(k.length * 0.69)) && !out.size; n--) add(S.prefix.all(k.slice(0, n), next(k.slice(0, n)), 12), 'parecido');
  return { items: [...out.values()], otras: M.filter(m => !m.enCatalogo).map(({ name, marca, pines, pag, url }) => ({ name, marca, pines, pag, url })), total: Number(info().total) };
}
/* Lo que se comprobó contra la hoja del fabricante, por nombre: { p: página con los mismos pines, c: canal, d: límites, a: aviso, t: descripción corregida }. Se arma con tools/hojas.cjs */
const S2 = require('../js/simbolo.js'), REV = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../fuentes/hojas-revisadas.json'), 'utf8')).piezas; } catch { return {}; } })();
function revisada(r) {
  const x = Object.hasOwn(REV, r.name) ? REV[r.name] : {}, t = S2.de(r.pins.map(p => ({ pin: p.num, name: String(p.name || '').replace(/~\{([^}]*)\}/g, '$1') }))), canal = S2.limpia(x.c) || S2.deTexto(r.desc, t.length);
  return { canal: canal.length === t.length ? canal : '', datos: S2.datos(x.d, t.length || 1), pagHoja: x.p || 0, aviso: x.a || '', desc: x.t || r.desc };
}
const PIN = ([num, name, type, unit, x, y, angle]) => ({ num, name, type: (type === 'pwr' || type === 'pas') && /^(A|D|P|S|T|E?X?T?_?)?(GND|VSS)/i.test(name) ? 'gnd' : type, unit, x, y, angle });
function get(id) {
  const r = db && S.get.get(Number(id)); if (!r) throw new Fail(404, 'No se encontró el componente'); const i = info();
  r.pins = J(r.pins).map(PIN); r.sheet = String(r.sheet || '').replace(/^http:/, 'https:'); Object.assign(r, revisada(r)); if (['quitada', 'otra'].includes(r.aviso)) r.sheet = ''; return Object.assign(r, { valores: require('./fabricante.cjs').valores(r.sheet, r.name), shape: r.shape ? J(r.shape) : null, same: S.same.all(r.id, r.id), license: i.licencia, credit: i.credito, source: i.fuente });
}
/* Valores que se pueden asegurar: hojas de datos leídas a mano y reguladores de salida fija del catálogo */
const HOJAS = JSON.parse(fs.readFileSync(path.join(__dirname, '../fuentes/mediciones-chips.json'), 'utf8')).hojas;
function fija(r) {
  if (!/^Regulator_(Linear|Switching)$/.test(r.lib)) return null; const d = String(r.desc || '').replace(/−/g, '-'), m = /(-?\d+(?:\.\d+)?) ?V[ -]fixed (?:positive )?output\b/i.exec(d) || /\bfixed (?:positive |negative )?(?:output )?(?:voltage )?(?:of )?(-?\d+(?:\.\d+)?) ?V\b(?! ?(?:to|-))/i.exec(d); if (!m || /±|dual|\bor\b|negative/i.test(d)) return null;
  const v = Number(m[1]), said = /[-_](\d+\.\d+)(?=$|[^\d])/.exec(r.name); if (said && Number(said[1]) !== v) return null; const out = r.pins.filter(p => /^V?_?O(UT)?$/i.test(p.name) && ['pout', 'out'].includes(p.type)); return v > 0 && v <= 60 && out.length === 1 ? { num: out[0].num, value: v } : null;
}
function values(cat, t) {
  const k = key(t), h = Object.keys(HOJAS).find(x => k.startsWith(key(x))), out = { pins: {}, sheet: null }; if (h) { HOJAS[h].pines.forEach(p => { out.pins[p.pin] = { name: p.name, min: p.min, max: p.max, nota: p.nota || '' }; }); out.sheet = { url: HOJAS[h].url, de: HOJAS[h].de }; }
  if (cat) { let r; try { r = get(cat); } catch { return out; } const f = fija(r); if (f && !out.pins[f.num]) out.pins[f.num] = { value: f.value, nota: 'Salida fija de fábrica, con el regulador alimentado' }; if (!out.sheet && /^https?:\/\//.test(r.sheet || '')) out.sheet = { url: r.sheet, de: r.maker || r.name }; }
  return out;
}
/* Fotos públicas donde se lee esa marca, con la placa en la que está */
function seen(app, text) {
  const ks = [key(text), ...String(text || '').split(/[\s,;/]+/).map(key)].filter(k => k.length >= 4 && /\d/.test(k)); if (!ks.length) return [];
  return app.all("SELECT d.id,d.chip,d.board,json_extract(b.body,'$.name') AS name FROM docs d JOIN boards b ON b.id=d.board WHERE d.chip IS NOT NULL AND d.public=1 AND b.public=1 AND b.confidential=0").filter(d => { const all = key(d.chip), t = [all, ...d.chip.split(/[\s()]+/).map(key)]; return ks.some(k => t.some(x => x.length >= 4 && /\d/.test(x) && (x.startsWith(k) || (x.length >= 5 && k.startsWith(x))))); }).slice(0, 12).map(d => ({ chip: d.chip, url: '/api/docs/' + d.id, boardId: d.board, board: d.name }));
}
/* Biblioteca de encapsulados: las huellas reales del catálogo, con cuántas piezas usa cada una */
const E = require('../js/encapsulado.js'); let LIB = null;
function formas() { if (LIB) return LIB; LIB = db ? db.prepare('SELECT f.name,f.body,coalesce(p.n,0) AS n FROM forms f LEFT JOIN (SELECT form,count(*) AS n FROM parts GROUP BY form) p ON p.form=f.id').all().map(f => E.deForma(f.name, J(f.body), f.n)).filter(Boolean).sort((a, b) => b.c - a.c) : []; LIB = [...E.BASICOS, ...LIB]; return LIB; }
const COMUN = /^(SO|TO_SOT_SMD|DFN_QFN|QFP|SON|Diode_SMD|DIP|LCC|DirectFET|Basico|SO_J-Lead|Inductor_SMD|LED_SMD)$/, OTROS = { DPAK: 'TO252', D2PAK: 'TO263', DDPAK: 'TO263', SO: 'SOIC', SOP: 'SOIC', MELF: 'MINIMELF', CAPACITOR: 'BASICO', RESISTENCIA: 'BASICO' };
function encapsulados(q, n) {
  const L = formas(); if (n) return { items: L.filter(f => f.n === String(n)).slice(0, 1) }; const t = String(q || '').trim().slice(0, 60);
  if (!t) { const seen = new Set(); return { items: L.filter(f => COMUN.test(f.g)).filter(f => { const k = [f.g, f.p.length, f.r.toFixed(1), f.l].join('|'); return !seen.has(k) && seen.add(k); }).slice(0, 280), total: L.length }; }
  const words = t.toUpperCase().split(/[\s,]+/).map(w => { const m = /^([A-Z0-9]*[A-Z])-?(\d+)?$/.exec(w); return m && OTROS[m[1]] ? OTROS[m[1]] + (m[2] || '') : key(w); }).filter(Boolean); return { items: L.filter(f => { const k = key(f.n + ' ' + f.l + ' ' + f.s) + '|' + f.p.length + 'PINES'; return words.every(w => k.includes(w)); }).slice(0, 40), total: L.length };
}
/* Por lo que se ve: en cuántos lados tiene patas y cuántas son. cuentas: cuántas opciones hay con cada número. */
let ACO = null;
function porPatas(lados, patas) {
  if (!ACO) { const seen = new Set(); ACO = formas().filter(f => !/^(Conn|USB|Jack|Mounting|TestPoint|Module|RF_Module|Display|Button)/i.test(f.g)).map(f => ({ f, a: E.acomodo(f) })).filter(({ f, a }) => { const k = [a.s.join('.'), a.n, a.centro, f.r.toFixed(1), (f.b[2] - f.b[0]).toFixed(1), f.l].join('|'); return !seen.has(k) && seen.add(k); }); }
  const L = lados === null ? ACO : ACO.filter(x => x.a.lados === lados), cuentas = {}; L.forEach(x => { cuentas[x.a.n] = (cuentas[x.a.n] || 0) + 1; }); const l = patas === null ? L : L.filter(x => x.a.n === patas); return { items: l.slice(0, 300).map(x => x.f), total: l.length, cuentas };
}
const formaDe = l => (formas().find(f => f.l.slice(0, 40) === l) || { n: '' }).n;
const forma = n => formas().find(f => f.n === n) || null, esForma = n => !!forma(n);
/* Para reconocer por lo impreso: solo nombres y lo que se enseña al proponer */
const nombres = () => db ? db.prepare('SELECT p.id,p.name,p.lib,p.maker,p.desc,p.sheet,n.n,f.name AS form FROM parts p JOIN pins n ON n.id=p.pins LEFT JOIN forms f ON f.id=p.form').all() : [];
const pinesDe = id => { const r = db && db.prepare('SELECT n.body FROM parts p JOIN pins n ON n.id=p.pins WHERE p.id=?').get(id); return r ? J(r.body) : []; };
module.exports = { formaDe, pinesDe, nombres, porPatas, seen, search, get, values, encapsulados, forma, esForma };
