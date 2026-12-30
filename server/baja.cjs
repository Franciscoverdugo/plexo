/* Borrar la propia cuenta: se va lo privado y los datos personales. Lo publicado se queda sin nombre. */
const crypto = require('crypto'), db = require('./db.cjs'), P = require('./app.cjs'), RE = require('./reconocer.cjs'), U = require('./diario.cjs'), { Fail, hash } = require('./auth.cjs'), { drop, log } = P.util;
async function baja(u, x) {
  if (String(x.confirma || '').trim().toUpperCase() !== 'BORRAR') throw new Fail(400, 'Escribe BORRAR para confirmar');
  if (u.role === 'admin' && !db.get("SELECT 1 FROM users WHERE role='admin' AND disabled=0 AND id<>?", u.id)) throw new Fail(400, 'Eres la única persona que administra la página. Nombra a otra antes de borrar tu cuenta.');
  const pass = await hash(crypto.randomBytes(24).toString('hex')), files = [];
  db.all('SELECT id FROM units WHERE by_user=?', u.id).forEach(r => U.remove(u, r.id));
  const otros = db.all('SELECT id,org_role FROM users WHERE org=? AND id<>? AND disabled=0 ORDER BY created', u.org, u.id);
  /* Un caso ya enviado no deja borrar su placa: se retira antes */
  if (!otros.length) db.all('SELECT id FROM boards WHERE org=? AND public=0', u.org).forEach(b => { db.run('DELETE FROM earnings WHERE sale IN(SELECT s.id FROM sales s JOIN cases c ON c.id=s.case_id WHERE c.board=?)', b.id); ['sales', 'unlocks', 'feedback', 'reports'].forEach(t => db.run(`DELETE FROM ${t} WHERE case_id IN(SELECT id FROM cases WHERE board=?)`, b.id)); db.run('DELETE FROM cases WHERE board=?', b.id); P.boards.remove(Object.assign({}, u, { org_role: 'dueño' }), b.id, true); });
  db.tx(() => {
    db.all('SELECT file FROM notas WHERE by_user=? AND file IS NOT NULL', u.id).forEach(n => files.push(n.file)); db.run('DELETE FROM notas WHERE by_user=?', u.id); db.run('DELETE FROM carpetas WHERE by_user=?', u.id);
    db.all("SELECT id,file FROM planos WHERE by_user=? AND status='privado' AND board IN(SELECT id FROM boards WHERE public=1)", u.id).forEach(p => { files.push(p.file); db.run('DELETE FROM planos WHERE id=?', p.id); });
    db.run("UPDATE planos SET info=json_set(info,'$.credit','Cuenta eliminada') WHERE by_user=? AND json_extract(info,'$.credit') IS NOT NULL", u.id);
    db.run("DELETE FROM contribs WHERE by_user=? AND status IN('privado','devuelto') AND board IN(SELECT id FROM boards WHERE public=1)", u.id);
    db.run("UPDATE opiniones SET user=NULL,contacto='' WHERE user=?", u.id); for (const t of ['sessions', 'google', 'claves', 'uso', 'follows', 'tema_visto', 'enviados']) db.run(`DELETE FROM ${t} WHERE user=?`, u.id);
    RE.olvida(u.id); require('./fallos.cjs').olvida(u.id); files.push(...require('./muestras.cjs').olvida(u.id));
    if (!otros.length) db.run("UPDATE orgs SET name='Taller eliminado' WHERE id=?", u.org); else if (u.org_role === 'dueño' && !otros.some(o => o.org_role === 'dueño')) db.run("UPDATE users SET org_role='dueño' WHERE id=?", otros[0].id);
    db.run("UPDATE users SET name='Cuenta eliminada',email=?,pass=?,role='usuario',disabled=1,temporary=0 WHERE id=?", u.id + '@cuenta.eliminada', pass, u.id); log(null, 'cuenta-eliminada', u.id);
  });
  files.forEach(drop); return { ok: true };
}
module.exports = baja;
