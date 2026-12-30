/* Copia consistente de la base y los archivos: node server/respaldo.cjs [carpeta] */
const fs = require('fs'), path = require('path'), { backup } = require('node:sqlite'), db = require('./db.cjs');
const out = path.join(path.resolve(process.argv[2] || path.join(__dirname, '../respaldos')), new Date().toISOString().replace(/[:.]/g, '-')); fs.mkdirSync(out, { recursive: true, mode: 0o700 });
backup(db.raw, path.join(out, 'placalab.db')).then(() => { fs.cpSync(path.join(db.DIR, 'archivos'), path.join(out, 'archivos'), { recursive: true }); console.log('Respaldo en ' + out); }).catch(e => { console.error(e.message); process.exit(1); });
