/* Base de datos. Todo el SQL de conexión vive aquí para poder cambiar de motor más adelante. */
const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), path = require('path');
const DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'datos'));
fs.mkdirSync(path.join(DIR, 'archivos'), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(DIR, 'placalab.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS orgs(id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES orgs(id), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, pass TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'usuario' CHECK(role IN('usuario','revisor','admin')), org_role TEXT NOT NULL DEFAULT 'miembro', credits INTEGER NOT NULL DEFAULT 0 CHECK(credits>=0),
  disabled INTEGER NOT NULL DEFAULT 0, temporary INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY, org TEXT REFERENCES orgs(id), org_name TEXT, role TEXT NOT NULL, org_role TEXT NOT NULL, by_user TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER) STRICT;
CREATE TABLE IF NOT EXISTS boards(id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES orgs(id), by_user TEXT NOT NULL, pn TEXT NOT NULL, public INTEGER NOT NULL DEFAULT 0, confidential INTEGER NOT NULL DEFAULT 0, file TEXT, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS un_pn ON boards(pn) WHERE public=1;
CREATE INDEX IF NOT EXISTS board_org ON boards(org);
CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, by_user TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, file TEXT NOT NULL, public INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS doc_board ON docs(board);
CREATE TABLE IF NOT EXISTS contribs(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, by_user TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS contrib_board ON contribs(board,status);
CREATE INDEX IF NOT EXISTS contrib_point ON contribs(board,json_extract(body,'$.payload.pointId')) WHERE kind='lectura';
CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id), org TEXT NOT NULL, by_user TEXT NOT NULL, status TEXT NOT NULL, price INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS unlocks(user TEXT NOT NULL, case_id TEXT NOT NULL REFERENCES cases(id), sale TEXT NOT NULL, PRIMARY KEY(user,case_id)) STRICT;
CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id), buyer TEXT NOT NULL, price INTEGER NOT NULL, platform INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS earnings(sale TEXT NOT NULL REFERENCES sales(id), user TEXT NOT NULL, cents INTEGER NOT NULL, PRIMARY KEY(sale,user)) STRICT;
CREATE TABLE IF NOT EXISTS feedback(user TEXT NOT NULL, case_id TEXT NOT NULL REFERENCES cases(id), version INTEGER NOT NULL, worked INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user,case_id)) STRICT;
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id), by_user TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, by_user TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS votes(request TEXT NOT NULL REFERENCES requests(id), user TEXT NOT NULL, PRIMARY KEY(request,user)) STRICT;
CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, point TEXT, parent TEXT REFERENCES comments(id) ON DELETE CASCADE, by_user TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS comment_board ON comments(board,created);
CREATE TABLE IF NOT EXISTS follows(user TEXT NOT NULL, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, seen INTEGER NOT NULL, PRIMARY KEY(user,board)) STRICT;
CREATE TABLE IF NOT EXISTS units(id TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES orgs(id), by_user TEXT NOT NULL REFERENCES users(id), board TEXT REFERENCES boards(id) ON DELETE SET NULL, shared INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS unit_org ON units(org);
CREATE TABLE IF NOT EXISTS readings(id TEXT PRIMARY KEY, unit TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE, by_user TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS reading_unit ON readings(unit);
CREATE TABLE IF NOT EXISTS verdicts(contrib TEXT NOT NULL REFERENCES contribs(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id), ok INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, PRIMARY KEY(contrib,user)) STRICT;
CREATE TABLE IF NOT EXISTS temas(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, by_user TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, comp TEXT, solved INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, solucion TEXT) STRICT;
CREATE INDEX IF NOT EXISTS tema_board ON temas(board);
CREATE TABLE IF NOT EXISTS tema_visto(user TEXT NOT NULL, tema TEXT NOT NULL REFERENCES temas(id) ON DELETE CASCADE, seen INTEGER NOT NULL, PRIMARY KEY(user,tema)) STRICT;
CREATE TABLE IF NOT EXISTS eventos(id INTEGER PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, user TEXT NOT NULL, verb TEXT NOT NULL, name TEXT NOT NULL, ref TEXT, created INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS evento_board ON eventos(board,created);
CREATE TABLE IF NOT EXISTS reacciones(target TEXT NOT NULL, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, user TEXT NOT NULL, e TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(target,user)) STRICT;
CREATE INDEX IF NOT EXISTS reaccion_board ON reacciones(board);
CREATE TABLE IF NOT EXISTS correcciones(id TEXT PRIMARY KEY, de TEXT NOT NULL CHECK(de IN('ficha','catalogo')), target TEXT NOT NULL, campo TEXT NOT NULL, antes TEXT NOT NULL, despues TEXT NOT NULL, tipo TEXT NOT NULL, prueba TEXT NOT NULL DEFAULT '', foto TEXT, by_user TEXT NOT NULL REFERENCES users(id), status TEXT NOT NULL, created INTEGER NOT NULL, decided INTEGER, como TEXT, por TEXT, nota TEXT NOT NULL DEFAULT '') STRICT;
CREATE INDEX IF NOT EXISTS correccion_target ON correcciones(de,target,campo);
CREATE INDEX IF NOT EXISTS correccion_status ON correcciones(status,created);
CREATE TABLE IF NOT EXISTS correccion_votos(correccion TEXT NOT NULL REFERENCES correcciones(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id), ok INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, PRIMARY KEY(correccion,user)) STRICT;
CREATE TABLE IF NOT EXISTS carpetas(id TEXT PRIMARY KEY, by_user TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS notas(id TEXT PRIMARY KEY, unit TEXT REFERENCES units(id) ON DELETE CASCADE, by_user TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, text TEXT NOT NULL, file TEXT, name TEXT, type TEXT, size INTEGER, pub TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS nota_unit ON notas(unit);
CREATE TABLE IF NOT EXISTS nota_zona(nota TEXT PRIMARY KEY REFERENCES notas(id) ON DELETE CASCADE, zona TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS tema_extra(tema TEXT PRIMARY KEY REFERENCES temas(id) ON DELETE CASCADE, unit TEXT REFERENCES units(id) ON DELETE SET NULL, modos TEXT) STRICT;
CREATE INDEX IF NOT EXISTS extra_unit ON tema_extra(unit);
CREATE TABLE IF NOT EXISTS averias(id TEXT PRIMARY KEY, board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, by_user TEXT NOT NULL, falla TEXT NOT NULL, fk TEXT NOT NULL, clave TEXT NOT NULL, pieza TEXT NOT NULL, defecto TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, fuera INTEGER NOT NULL DEFAULT 0, revisa INTEGER NOT NULL DEFAULT 0, UNIQUE(board,fk,clave)) STRICT;
CREATE TABLE IF NOT EXISTS averia_votos(averia TEXT NOT NULL REFERENCES averias(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id), ok INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(averia,user)) STRICT;
CREATE TABLE IF NOT EXISTS tarjetas(board TEXT PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE, unit TEXT NOT NULL UNIQUE REFERENCES units(id) ON DELETE CASCADE) STRICT;
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, user TEXT, action TEXT NOT NULL, target TEXT, at INTEGER NOT NULL) STRICT;`);
for (const k of ['credit', 'chip', 'zona']) if (!db.prepare('PRAGMA table_info(docs)').all().some(c => c.name === k)) db.exec(`ALTER TABLE docs ADD COLUMN ${k} TEXT`);
{ const has = db.prepare('PRAGMA table_info(comments)').all().map(c => c.name); if (!has.includes('tema')) db.exec('ALTER TABLE comments ADD COLUMN tema TEXT REFERENCES temas(id) ON DELETE CASCADE'); if (!has.includes('lectura')) db.exec('ALTER TABLE comments ADD COLUMN lectura TEXT'); if (!has.includes('foto')) db.exec('ALTER TABLE comments ADD COLUMN foto TEXT'); if (!has.includes('cita')) db.exec('ALTER TABLE comments ADD COLUMN cita TEXT'); if (!has.includes('editado')) db.exec('ALTER TABLE comments ADD COLUMN editado INTEGER'); if (!db.prepare('PRAGMA table_info(temas)').all().some(c => c.name === 'solucion')) db.exec('ALTER TABLE temas ADD COLUMN solucion TEXT'); db.exec('CREATE INDEX IF NOT EXISTS comment_tema ON comments(tema,created)'); }
if (!db.prepare('PRAGMA table_info(orgs)').all().some(c => c.name === 'plan')) db.exec("ALTER TABLE orgs ADD COLUMN plan TEXT NOT NULL DEFAULT 'gratis'");
/* Hilos publicados desde un proyecto antes de que se guardara de cuál */
db.exec('INSERT OR IGNORE INTO tema_extra(tema,unit) SELECT n.pub, n.unit FROM notas n JOIN temas t ON t.id=n.pub AND t.by_user=n.by_user WHERE n.unit IS NOT NULL');
try { fs.chmodSync(path.join(DIR, 'placalab.db'), 0o600); } catch {}
const cache = new Map(), st = s => { if (!cache.has(s)) cache.set(s, db.prepare(s)); return cache.get(s); };
let depth = 0;
module.exports = {
  DIR, raw: db, get: (s, ...a) => st(s).get(...a), all: (s, ...a) => st(s).all(...a), run: (s, ...a) => st(s).run(...a),
  tx(fn) { if (depth) return fn(); db.exec('BEGIN IMMEDIATE'); depth = 1; try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth = 0; } }
};
