const crypto = require('crypto'), { promisify } = require('util'), db = require('./db.cjs');
const scrypt = promisify(crypto.scrypt), OPT = { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 }, DAYS = 14;
const uid = () => crypto.randomBytes(12).toString('hex'), sha = s => crypto.createHash('sha256').update(s).digest('hex');
class Fail extends Error { constructor(code, msg, extra) { super(msg); this.code = code; this.extra = extra; } }
async function hash(p) { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + (await scrypt(p.normalize('NFKC'), salt, 32, OPT)).toString('hex'); }
async function check(p, stored) { const [s, h] = stored.split(':'), want = Buffer.from(h, 'hex'), got = await scrypt(p.normalize('NFKC'), Buffer.from(s, 'hex'), 32, OPT); return want.length === 32 && crypto.timingSafeEqual(got, want); }
const DUMMY = hash(uid());
const mail = e => { const m = String(e || '').trim().toLowerCase(); if (m.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) throw new Fail(400, 'Escribe un correo válido'); return m; };
const password = p => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) throw new Fail(400, 'La contraseña debe tener entre 10 y 200 caracteres'); return p; };
const word = (v, label, max = 80) => { const s = String(v || '').trim(); if (s.length < 2 || s.length > max) throw new Fail(400, `${label}: escribe entre 2 y ${max} caracteres`); return s; };

/* Límite de intentos en memoria: por correo y por IP */
const tries = new Map();
function limit(k, max, ms) { const n = Date.now(), t = tries.get(k); if (!t || t.until < n) { tries.set(k, { c: 1, until: n + ms }); return; } if (++t.c > max) throw new Fail(429, 'Demasiados intentos. Espera unos minutos.'); }
setInterval(() => { const n = Date.now(); for (const [k, t] of tries) if (t.until < n) tries.delete(k); db.run('DELETE FROM sessions WHERE expires<?', n); }, 6e5).unref();

function session(user) { const t = crypto.randomBytes(32).toString('base64url'); db.run('INSERT INTO sessions VALUES(?,?,?)', sha(t), user, Date.now() + DAYS * 864e5); return t; }
async function login(email, pass, ip) {
  const m = String(email || '').trim().toLowerCase().slice(0, 200);
  limit('ip:' + ip, 40, 9e5); limit('m:' + m + '|' + ip, 8, 9e5); limit('m:' + m, 80, 9e5); /* equivocarse a propósito con el correo de otra persona no la deja fuera */
  const u = db.get('SELECT * FROM users WHERE email=?', m), ok = await check(String(pass || '').slice(0, 200), u ? u.pass : await DUMMY);
  if (!u || !ok) throw new Fail(401, 'Correo o contraseña incorrectos'); if (u.disabled) throw new Fail(401, require('./moderacion.cjs').porque(u.id));
  tries.delete('m:' + m + '|' + ip); return session(u.id);
}
const invitado = code => db.get('SELECT * FROM invites WHERE code=? AND used IS NULL AND expires>?', sha(String(code || '').trim().toUpperCase()), Date.now());
async function register(b, ip) { limit('reg:' + ip, 15, 9e5); return session(await alta(b)); }
/* Cuenta nueva sin invitación: solo para quien ya comprobó su correo con Google. Estrena su propio taller. */
async function libre(b, luego) {
  const email = mail(b.email), name = word(b.name, 'Nombre'), h = await hash(password(b.password));
  return db.tx(() => {
    const n = Date.now(), org = uid(), id = uid(); if (db.get('SELECT 1 FROM users WHERE email=?', email)) throw new Fail(400, 'No se pudo crear la cuenta con ese correo');
    db.run('INSERT INTO orgs(id,name,created) VALUES(?,?,?)', org, ('Taller de ' + name).slice(0, 80), n); db.run('INSERT INTO users(id,org,name,email,pass,role,org_role,credits,created) VALUES(?,?,?,?,?,?,?,?,?)', id, org, name, email, h, 'usuario', 'dueño', 20, n); if (luego) luego(id); return id;
  });
}
/* Crea la cuenta con su invitación. luego(id) corre en la misma transacción. */
async function alta(b, luego) {
  const email = mail(b.email), name = word(b.name, 'Nombre'), h = await hash(password(b.password));
  return db.tx(() => {
    const n = Date.now(), i = invitado(b.invite);
    if (!i) throw new Fail(400, 'La invitación no es válida o ya venció');
    if (db.get('SELECT 1 FROM users WHERE email=?', email)) throw new Fail(400, 'No se pudo crear la cuenta con ese correo');
    const org = i.org || uid(), id = uid();
    if (!i.org) db.run('INSERT INTO orgs(id,name,created) VALUES(?,?,?)', org, i.org_name, n);
    db.run('INSERT INTO users(id,org,name,email,pass,role,org_role,credits,created) VALUES(?,?,?,?,?,?,?,?,?)', id, org, name, email, h, i.role, i.org_role, 20, n);
    db.run('UPDATE invites SET used=? WHERE code=?', n, i.code); if (luego) luego(id); return id;
  });
}
function invite(by, { org = null, orgName = null, role = 'usuario', orgRole = 'miembro' }) {
  const code = crypto.randomBytes(10).toString('hex').toUpperCase(), expires = Date.now() + 7 * 864e5;
  db.run('INSERT INTO invites VALUES(?,?,?,?,?,?,?,NULL)', sha(code), org, orgName, role, orgRole, by, expires); return { code, expires };
}
/* Cambiar de taller con lo propio: placas, proyectos, casos y planos van con su dueño */
const muda = (de, a, solo) => ['boards', 'units', 'cases', 'planos'].forEach(t => solo ? db.run(`UPDATE ${t} SET org=? WHERE org=? AND by_user=?`, a, de, solo) : db.run(`UPDATE ${t} SET org=? WHERE org=?`, a, de));
/* Quien ya tiene cuenta entra al taller de un colega con su invitación. ver: solo dice a cuál, para confirmar antes. */
function unirse(u, code, ver) {
  limit('unir:' + u.id, 30, 36e5); return db.tx(() => {
    const i = invitado(code); if (!i || !i.org) throw new Fail(400, 'La invitación no es válida o ya venció'); if (i.org === u.org) throw new Fail(400, 'Ya estás en ese taller');
    if (db.get('SELECT count(*) AS n FROM users WHERE org=?', u.org).n > 1) throw new Fail(400, 'Ya trabajas con otras personas en tu taller. Sal primero de él.'); const taller = db.get('SELECT name FROM orgs WHERE id=?', i.org).name; if (ver) return { taller, placas: db.get('SELECT count(*) AS n FROM boards WHERE org=? AND public=0 AND id NOT IN (SELECT board FROM tarjetas)', u.org).n };
    muda(u.org, i.org); db.run("UPDATE users SET org=?,org_role='miembro' WHERE id=?", i.org, u.id); db.run('UPDATE invites SET used=? WHERE code=?', Date.now(), i.code); return { taller };
  });
}
/* Salir, o que el dueño saque a alguien: estrena taller propio y se lleva solo lo suyo */
function salir(u, id) {
  return db.tx(() => {
    const x = db.get('SELECT * FROM users WHERE id=? AND org=?', String(id || ''), u.org); if (!x) throw new Fail(404, 'No se encontró'); if (x.id !== u.id && u.org_role !== 'dueño') throw new Fail(403, 'Solo el dueño del taller puede sacar a alguien'); if (x.org_role === 'dueño') throw new Fail(400, 'El dueño del taller no puede salir de él');
    const org = uid(); db.run('INSERT INTO orgs(id,name,created) VALUES(?,?,?)', org, ('Taller de ' + x.name).slice(0, 80), Date.now()); muda(u.org, org, x.id); db.run("UPDATE users SET org=?,org_role='dueño' WHERE id=?", org, x.id);
    db.run("UPDATE units SET body=json_remove(body,'$.asignado') WHERE (org=? AND json_extract(body,'$.asignado')=?) OR (org=? AND json_extract(body,'$.asignado')<>?)", u.org, x.id, org, x.id); return { ok: true };
  });
}
const who = t => t ? db.get('SELECT u.*,o.name AS org_name FROM sessions s JOIN users u ON u.id=s.user JOIN orgs o ON o.id=u.org WHERE s.token=? AND s.expires>? AND u.disabled=0', sha(t), Date.now()) : null;
async function change(u, cur, next, token) {
  limit('pw:' + u.id, 8, 9e5);
  if (!await check(String(cur || '').slice(0, 200), u.pass)) throw new Fail(400, 'La contraseña actual no es correcta');
  const h = await hash(password(next));
  db.tx(() => { db.run('UPDATE users SET pass=?,temporary=0 WHERE id=?', h, u.id); db.run('DELETE FROM sessions WHERE user=? AND token<>?', u.id, sha(token)); db.run('DELETE FROM claves WHERE user=?', u.id); });
}
const logout = t => t && db.run('DELETE FROM sessions WHERE token=?', sha(t));
module.exports = { Fail, uid, hash, mail, word, password, login, register, alta, libre, unirse, salir, invitado, session, invite, who, change, logout, limit, DAYS };
