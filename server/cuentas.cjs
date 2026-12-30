/* Cuentas desde la terminal:
   node server/cuentas.cjs crear correo "Nombre" "Taller" [admin|revisor|usuario] [--temporal]
   node server/cuentas.cjs clave correo      (genera una contraseña nueva)
   node server/cuentas.cjs lista | desactivar correo                                      */
const crypto = require('crypto'), db = require('./db.cjs'), A = require('./auth.cjs');
const make = () => crypto.randomBytes(12).toString('base64url');
(async () => {
  const [cmd, ...x] = process.argv.slice(2), a = x.filter(v => !v.startsWith('--')), n = Date.now();
  if (cmd === 'crear') {
    const [email, name, org, role = 'usuario'] = a, p = make(), h = await A.hash(p), m = A.mail(email);
    db.tx(() => {
      let o = db.get('SELECT id FROM orgs WHERE name=?', org); const first = !o;
      if (!o) { o = { id: A.uid() }; db.run('INSERT INTO orgs(id,name,created) VALUES(?,?,?)', o.id, A.word(org, 'Taller'), n); }
      db.run('INSERT INTO users(id,org,name,email,pass,role,org_role,credits,temporary,created) VALUES(?,?,?,?,?,?,?,?,?,?)', A.uid(), o.id, A.word(name, 'Nombre'), m, h, role, first ? 'dueño' : 'miembro', 20, x.includes('--temporal') ? 1 : 0, n);
    });
    console.log(`Correo: ${m}\nContraseña: ${p}`);
  } else if (cmd === 'clave') {
    const p = make(), h = await A.hash(p), u = db.get('SELECT id FROM users WHERE email=?', A.mail(a[0])); if (!u) throw new Error('No existe esa cuenta');
    db.run('UPDATE users SET pass=? WHERE id=?', h, u.id); db.run('DELETE FROM sessions WHERE user=?', u.id); console.log('Contraseña nueva: ' + p);
  } else if (cmd === 'desactivar') {
    const u = db.get('SELECT id FROM users WHERE email=?', A.mail(a[0])); if (!u) throw new Error('No existe esa cuenta');
    db.run('UPDATE users SET disabled=1 WHERE id=?', u.id); db.run('DELETE FROM sessions WHERE user=?', u.id); console.log('Cuenta desactivada');
  } else console.table(db.all('SELECT u.email,u.name,o.name AS taller,u.role,u.disabled,u.temporary FROM users u JOIN orgs o ON o.id=u.org'));
})().catch(e => { console.error(e.message); process.exit(1); });
