/* Lo que la gente cuenta que falló o que le falta. Se puede escribir sin cuenta; lo lee solo la administración. */
const db = require('./db.cjs'), A = require('./auth.cjs'), { Fail, uid } = A, TOPE = 5000;
db.raw.exec('CREATE TABLE IF NOT EXISTS opiniones(id TEXT PRIMARY KEY, user TEXT, texto TEXT NOT NULL, contacto TEXT NOT NULL, pantalla TEXT NOT NULL, equipo TEXT NOT NULL, created INTEGER NOT NULL, cerrada INTEGER) STRICT');
const jefe = u => { if (u.role !== 'admin') throw new Fail(403, 'No tienes permiso para hacer esto'); }, equipo = ua => (/ipad|tablet/i.test(ua) ? 'Tableta' : /mobi|iphone|android/i.test(ua) ? 'Teléfono' : 'Computadora') + (/iphone|ipad/i.test(ua) ? ' · iOS' : /android/i.test(ua) ? ' · Android' : /windows/i.test(ua) ? ' · Windows' : /mac os/i.test(ua) ? ' · Mac' : '');
function crear(u, x, ip, ua, pantallas) {
  const texto = String(x.texto || '').trim().slice(0, 3000), contacto = u ? '' : String(x.contacto || '').trim().slice(0, 160); if (texto.length < 5) throw new Fail(400, 'Cuéntanos un poco más'); A.limit('opi:' + (u ? u.id : ip), 10, 36e5);
  if (db.get('SELECT count(*) AS n FROM opiniones WHERE cerrada IS NULL').n >= TOPE) throw new Fail(503, 'Por ahora no podemos recibir más comentarios. Intenta mañana.');
  db.run('INSERT INTO opiniones VALUES(?,?,?,?,?,?,?,NULL)', uid(), u ? u.id : null, texto, contacto, pantallas.includes(x.pantalla) ? x.pantalla : '', equipo(String(ua || '')), Date.now()); return { ok: true };
}
const lista = u => { jefe(u); return { abiertas: db.all('SELECT o.id,o.texto,o.contacto,o.pantalla,o.equipo,o.created,u.name AS nombre,u.email AS correo FROM opiniones o LEFT JOIN users u ON u.id=o.user WHERE o.cerrada IS NULL ORDER BY o.created DESC LIMIT 100'), total: db.get('SELECT count(*) AS n FROM opiniones WHERE cerrada IS NULL').n }; };
const cerrar = (u, id) => { jefe(u); if (!db.run('UPDATE opiniones SET cerrada=? WHERE id=? AND cerrada IS NULL', Date.now(), id).changes) throw new Fail(404, 'No se encontró'); return { ok: true }; };
module.exports = { crear, lista, cerrar };
