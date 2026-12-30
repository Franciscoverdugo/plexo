/* Lo que la comunidad sabe de cada número de parte: encapsulado, pines, rangos y hoja de datos del fabricante.
   Va por número de parte, no por placa: se completa una vez y sirve en todas. Cada pin se valida por separado. */
const db = require('./db.cjs'), A = require('./auth.cjs'), T = require('../js/taller.js'), E = require('../js/encapsulado.js'), M = require('../js/simbolo.js'), { Fail } = A;
db.raw.exec(`CREATE TABLE IF NOT EXISTS pn(key TEXT PRIMARY KEY, name TEXT NOT NULL, maker TEXT NOT NULL DEFAULT '', fam TEXT NOT NULL DEFAULT '', num INTEGER NOT NULL DEFAULT 0, sheet TEXT NOT NULL DEFAULT '', by_user TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS pn_pins(pn TEXT NOT NULL REFERENCES pn(key) ON DELETE CASCADE, pin TEXT NOT NULL, name TEXT NOT NULL, min REAL, max REAL, by_user TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(pn,pin)) STRICT;
CREATE TABLE IF NOT EXISTS pn_votes(pn TEXT NOT NULL REFERENCES pn(key) ON DELETE CASCADE, pin TEXT NOT NULL, user TEXT NOT NULL, ok INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(pn,pin,user)) STRICT;
CREATE TABLE IF NOT EXISTS pn_log(id INTEGER PRIMARY KEY, pn TEXT NOT NULL, name TEXT NOT NULL, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, user TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS pn_log_board ON pn_log(board,created);`);
/* Para qué sirve cada pin: documentación, aparte de las mediciones */
if (!db.all('PRAGMA table_info(pn_pins)').some(c => c.name === 'que')) db.raw.exec("ALTER TABLE pn_pins ADD COLUMN que TEXT NOT NULL DEFAULT ''");
/* abierta: alguien la publicó en el catálogo o la guardó desde una placa pública. Solo esas se listan: una pieza vista nada más en placas privadas no se anuncia. */
{ const c = db.all('PRAGMA table_info(pn)').map(x => x.name); if (!c.includes('what')) db.raw.exec("ALTER TABLE pn ADD COLUMN what TEXT NOT NULL DEFAULT ''"); if (!c.includes('abierta')) db.raw.exec('ALTER TABLE pn ADD COLUMN abierta INTEGER NOT NULL DEFAULT 0'); /* canal: N o P de cada transistor, en orden */ if (!c.includes('canal')) db.raw.exec("ALTER TABLE pn ADD COLUMN canal TEXT NOT NULL DEFAULT ''"); if (!c.includes('datos')) db.raw.exec("ALTER TABLE pn ADD COLUMN datos TEXT NOT NULL DEFAULT ''"); }
const bad = m => { throw new Fail(400, m); }, str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '', key = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
const GENERICO = /^(capacitor|resistencia|bobina|diodo|transistor|chip|conector|punto|otro|tierra)\s*\d*$/i, reviewer = u => ['revisor', 'admin'].includes(u.role), org = id => (db.get('SELECT org FROM users WHERE id=?', id) || {}).org;
/* Un pin vacío representa el encapsulado y la hoja de datos */
const standing = (k, pin, by) => { const v = db.all('SELECT v.user,v.ok,u.org FROM pn_votes v JOIN users u ON u.id=v.user WHERE v.pn=? AND v.pin=?', k, pin).map(x => ({ by: x.user, org: x.org, ok: !!x.ok })); return { v, s: T.standing({ by, org: org(by) }, [], v, null, 'V') }; };
const who = id => (db.get('SELECT name FROM users WHERE id=?', id) || {}).name || 'Cuenta eliminada';
const mark = (k, pin, by, u) => { const { v, s } = standing(k, pin, by), my = v.find(x => x.by === u.id); return { byName: who(by), mine: by === u.id, si: s.yes, no: s.no, faltan: s.missing, estado: s.status, mio: my ? my.ok : null }; };
const de = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
function view(k, u) {
  const r = db.get('SELECT * FROM pn WHERE key=?', k); if (!r) return null;
  const f = /^f:/.test(r.fam) ? require('./componentes.cjs').forma(r.fam.slice(2)) : null;
  return { key: k, forma: f ? { l: f.l, s: f.s, nums: [...new Set(f.p.map(p => p[0]))].slice(0, 200) } : null, name: r.name, canal: r.canal, datos: M.datos(r.datos), what: r.what, maker: r.maker, fam: r.fam, num: r.num, sheet: r.sheet ? { url: r.sheet, de: de(r.sheet) } : null, voz: mark(k, '', r.by_user, u), pins: db.all('SELECT * FROM pn_pins WHERE pn=?', k).sort((a, b) => a.pin.localeCompare(b.pin, 'en', { numeric: true })).map(p => ({ pin: p.pin, name: p.name, que: p.que, min: p.min, max: p.max, voz: mark(k, p.pin, p.by_user, u) })) };
}
/* Solo los pines ya confirmados: son los que pueden calificar una medición */
function confirmed(name) {
  const k = key(name), out = {}; if (k.length < 4) return out;
  for (const p of db.all('SELECT * FROM pn_pins WHERE pn=? AND min IS NOT NULL', k)) if (standing(k, p.pin, p.by_user).s.status === 'publicado') out[p.pin] = { name: p.name, min: p.min, max: p.max, nota: 'Rango confirmado por la comunidad' }; return out;
}
const v = x => x === null || x === undefined || x === '' ? null : typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1500 ? x : bad('Uno de los rangos no es un número válido');
function save(u, x, board, abierta) {
  A.limit('pn:' + u.id, 240, 36e5); const name = str(x.name, 60), k = key(name); if (k.length < 4 || !/\d/.test(k) || GENERICO.test(name)) bad('Escribe el número de parte que trae impreso el componente');
  const sheet = str(x.sheet, 500); if (sheet) { let h; try { h = new URL(sheet); } catch { bad('El enlace de la hoja de datos no es válido'); } if (h.protocol !== 'https:' || h.username || !/\.[a-z]{2,}$/i.test(h.hostname)) bad('Usa el enlace https de la página del fabricante'); }
  const fam = Object.hasOwn(E.FAMILIAS, String(x.fam)) || (/^f:.{3,120}$/.test(x.fam || '') && require('./componentes.cjs').esForma(x.fam.slice(2))) ? x.fam : '', num = Number.isInteger(x.num) && x.num >= 0 && x.num <= 2000 ? x.num : 0, seen = new Set();
  const pins = (Array.isArray(x.pins) ? x.pins : []).slice(0, 401).map(p => { const n = str(String((p || {}).pin || ''), 8); if (!/^[\w.]{1,8}$/.test(n) || /^P\d+$/.test(n)) bad('Uno de los números de pin no es válido'); if (seen.has(n)) bad('El pin ' + n + ' está repetido'); seen.add(n); const q = { pin: n, name: str(p.name, 40), que: p.que === undefined ? null : str(p.que, 160), min: v(p.min), max: v(p.max), rango: p.min !== undefined || p.max !== undefined }; if ((q.min === null) !== (q.max === null)) { if (q.min === null) q.min = q.max; else q.max = q.min; } if (q.min !== null && q.min > q.max) bad('En el pin ' + n + ' el mínimo es mayor que el máximo'); return q; }).filter(p => p.name); if (pins.length > 400) bad('Son demasiados pines');
  return db.tx(() => {
    const n = Date.now(), old = db.get('SELECT * FROM pn WHERE key=?', k), next = { maker: str(x.maker, 40), fam, num, sheet, canal: M.limpia(x.canal), datos: (d => d ? JSON.stringify(d) : '')(M.datos(x.datos)) }, what = str(x.what, 60); let changed = 0, kept = 0, head = false;
    if (!old) { db.run('INSERT INTO pn(key,name,maker,fam,num,sheet,canal,datos,by_user,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)', k, name, next.maker, fam, num, sheet, next.canal, next.datos, u.id, n, n); head = !!(sheet || fam); }
    else {
      for (const f of ['maker', 'fam', 'sheet', 'canal', 'datos']) if (!next[f]) next[f] = old[f]; if (!fam) next.num = old.num;
      if (['maker', 'fam', 'num', 'sheet', 'canal', 'datos'].some(f => next[f] !== old[f])) { if (standing(k, '', old.by_user).s.status === 'publicado' && !reviewer(u)) kept++; else { db.run('UPDATE pn SET maker=?,fam=?,num=?,sheet=?,canal=?,datos=?,by_user=?,updated=? WHERE key=?', next.maker, next.fam, next.num, next.sheet, next.canal, next.datos, u.id, n, k); db.run("DELETE FROM pn_votes WHERE pn=? AND pin=''", k); head = true; } }
    }
    if (what && (!old || !old.what || old.by_user === u.id || reviewer(u))) db.run('UPDATE pn SET what=? WHERE key=?', what, k); if (abierta) db.run('UPDATE pn SET abierta=1 WHERE key=?', k);
    for (const p of pins) {
      const o = db.get('SELECT * FROM pn_pins WHERE pn=? AND pin=?', k, p.pin); if (o && !p.rango && o.name === p.name) { p.min = o.min; p.max = o.max; } if (p.que === null) p.que = o ? o.que : ''; if (o && o.name === p.name && o.min === p.min && o.max === p.max && o.que === p.que) continue;
      if (o && standing(k, p.pin, o.by_user).s.status === 'publicado' && !reviewer(u)) { kept++; continue; }
      db.run('INSERT INTO pn_pins(pn,pin,name,min,max,by_user,updated,que) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(pn,pin) DO UPDATE SET que=excluded.que,name=excluded.name,min=excluded.min,max=excluded.max,by_user=excluded.by_user,updated=excluded.updated', k, p.pin, p.name, p.min, p.max, u.id, n, p.que); db.run('DELETE FROM pn_votes WHERE pn=? AND pin=?', k, p.pin); changed++;
    }
    for (const o of db.all('SELECT * FROM pn_pins WHERE pn=? AND by_user=?', k, u.id)) if (!seen.has(o.pin) && standing(k, o.pin, o.by_user).s.status !== 'publicado') { db.run('DELETE FROM pn_pins WHERE pn=? AND pin=?', k, o.pin); db.run('DELETE FROM pn_votes WHERE pn=? AND pin=?', k, o.pin); }
    if ((changed || head) && board) {
      db.run('DELETE FROM pn_log WHERE pn=? AND board=? AND user=? AND created>?', k, board, u.id, n - 6e5); const total = db.get('SELECT count(*) AS n FROM pn_pins WHERE pn=?', k).n;
      db.run('INSERT INTO pn_log(pn,name,board,user,text,created) VALUES(?,?,?,?,?,?)', k, name, board, u.id, [total ? total + (total === 1 ? ' pin con nombre' : ' pines con nombre') : '', next.sheet ? 'hoja de datos de ' + de(next.sheet) : ''].filter(Boolean).join(' y ') || 'su encapsulado', n);
    }
    return Object.assign(view(k, u), { changed, kept });
  });
}
/* pins: lista de pines revisados; '' es la hoja y el encapsulado. ok: true, false o null para retirar */
function vote(u, k, x) {
  A.limit('voto:' + u.id, 600, 36e5); const r = db.get('SELECT * FROM pn WHERE key=?', k); if (!r) throw new Fail(404, 'No se encontró'); if (![true, false, null].includes(x.ok)) bad('Confirma o rechaza'); const l = Array.isArray(x.pins) ? [...new Set(x.pins.slice(0, 401).map(String))] : []; if (!l.length) bad('Elige al menos un pin');
  return db.tx(() => { let n = 0; for (const pin of l) { const by = pin === '' ? r.by_user : (db.get('SELECT by_user FROM pn_pins WHERE pn=? AND pin=?', k, pin) || {}).by_user; if (!by || by === u.id) continue; if (x.ok === null) db.run('DELETE FROM pn_votes WHERE pn=? AND pin=? AND user=?', k, pin, u.id); else db.run('INSERT INTO pn_votes VALUES(?,?,?,?,?) ON CONFLICT(pn,pin,user) DO UPDATE SET ok=excluded.ok,created=excluded.created', k, pin, u.id, x.ok ? 1 : 0, Date.now()); n++; } if (!n) throw new Fail(403, 'No puedes validar lo que tú mismo escribiste'); return view(k, u); });
}
/* Catálogo de la comunidad: solo lo publicado */
const fila = (r, u) => { const l = db.all('SELECT pin,by_user FROM pn_pins WHERE pn=?', r.key); return { key: r.key, name: r.name, what: r.what, maker: r.maker, mine: r.by_user === u.id, byName: who(r.by_user), total: l.length, ok: l.filter(p => standing(r.key, p.pin, p.by_user).s.status === 'publicado').length }; };
/* Visible para cualquiera: abierta, o de una pieza señalada en una placa pública */
const PUBLICA = `(abierta=1 OR EXISTS(SELECT 1 FROM contribs c JOIN boards b ON b.id=c.board WHERE c.kind='componente' AND c.status IN ('publicado','revision') AND b.public=1 AND b.confidential=0 AND upper(json_extract(c.body,'$.payload.t'))=upper(pn.name)))`, publica = k => !!db.get(`SELECT 1 FROM pn WHERE key=? AND ${PUBLICA}`, k);
function list(u, q) {
  const t = str(q, 60), k = key(t); if (!t) return { items: db.all('SELECT * FROM pn WHERE abierta=1 ORDER BY updated DESC LIMIT 40').map(r => fila(r, u)) }; const like = '%' + t.replace(/[\\%_]/g, '\\$&') + '%';
  return { items: db.all("SELECT * FROM pn WHERE abierta=1 AND ((?<>'' AND key LIKE ?||'%') OR name LIKE ? ESCAPE '\\' OR what LIKE ? ESCAPE '\\' OR maker LIKE ? ESCAPE '\\') ORDER BY key=? DESC,updated DESC LIMIT 20", k, k, like, like, like, k).map(r => fila(r, u)) };
}
/* Rótulos de las fotos de cerca ("Siliconix R460") y el número de parte completo que les toca */
const FOTO = (() => { try { return new Map(Object.entries(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../fuentes/chips-fotos.json'), 'utf8'))).map(([a, b]) => [key(a), key(b)])); } catch { return new Map(); } })(), deFoto = t => FOTO.get(key(t)) || key(t);
const abierta = n => (db.get('SELECT key FROM pn WHERE key=? AND abierta=1', key(n)) || {}).key || null, votos = k => db.get('SELECT count(*) AS n FROM pn_votes WHERE pn=?', k).n;
function get(u, k) { const r = db.get('SELECT abierta,by_user FROM pn WHERE key=?', k); if (!r || (!r.abierta && r.by_user !== u.id)) throw new Fail(404, 'No se encontró el componente'); return Object.assign(view(k, u), { votos: votos(k) }); }
/* Se quita mientras nadie más haya trabajado en él. Después solo un revisor. */
function remove(u, k) { get(u, k); const r = db.get('SELECT by_user FROM pn WHERE key=?', k), otros = db.get('SELECT count(*) AS n FROM pn_pins WHERE pn=? AND by_user<>?', k, u.id).n; if (!reviewer(u) && (r.by_user !== u.id || otros || votos(k))) throw new Fail(403, 'Otras personas ya trabajaron en este componente'); db.run('DELETE FROM pn WHERE key=?', k); return { ok: true }; }
/* Chips leídos de la hoja del fabricante. Entran sin confirmar, y nunca encima de algo que ya existe: lo que hizo la comunidad manda. */
function siembra(l) {
  let n = 0; const t = Date.now();
  for (const x of l) { const k = key(x.name), ya = db.get('SELECT by_user,sheet,canal,datos FROM pn WHERE key=?', k); /* A lo que se sembró antes solo se le suma lo que le faltaba */ if (ya) { if (ya.by_user === 'sistema' && ya.sheet === x.sheet && !ya.canal && !ya.datos && (x.canal || x.datos)) db.run('UPDATE pn SET canal=?,datos=? WHERE key=?', M.limpia(x.canal), x.datos ? JSON.stringify(M.datos(x.datos)) : '', k); continue; } db.run('INSERT INTO pn(key,name,maker,fam,num,sheet,by_user,created,updated,what,canal,datos,abierta) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)', k, x.name, x.maker, x.fam, x.num, x.sheet, 'sistema', t, t, x.what, M.limpia(x.canal), x.datos ? JSON.stringify(M.datos(x.datos)) : ''); for (const [pin, name, que] of x.pins) db.run('INSERT INTO pn_pins(pn,pin,name,by_user,updated,que) VALUES(?,?,?,?,?,?)', k, pin, name, 'sistema', t, que); n++; }
  return n;
}
const log = (board, nm) => db.all('SELECT * FROM pn_log WHERE board=? ORDER BY created DESC LIMIT 100', board).reverse().map(r => ({ id: 'pn' + r.id, name: r.name, text: r.text, created: r.created, by: r.user, byName: nm.get(r.user) || 'Cuenta eliminada' }));
module.exports = { PUBLICA, publica, deFoto, siembra, abierta, list, get, remove, view, save, vote, confirmed, log, key, GENERICO };
