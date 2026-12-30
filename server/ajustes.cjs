/* Ajustes que cambia la administración desde la página */
const db = require('./db.cjs');
db.raw.exec('CREATE TABLE IF NOT EXISTS ajustes(k TEXT PRIMARY KEY, v TEXT NOT NULL) STRICT');
const lee = (k, def = '') => { const r = db.get('SELECT v FROM ajustes WHERE k=?', k); return r ? r.v : def; };
const pon = (k, v) => db.run('INSERT INTO ajustes VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v));
/* Registro abierto: cualquiera crea su cuenta con Google, que ya comprobó su correo. Cerrado: solo con invitación. */
const abierto = () => lee('registro', process.env.REGISTRO === 'invitacion' ? 'invitacion' : 'abierto') === 'abierto';
module.exports = { lee, pon, abierto };
