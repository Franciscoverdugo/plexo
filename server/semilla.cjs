/* Carga la ficha y los casos de ejemplo la primera vez. */
const fs = require('fs'), path = require('path'), db = require('./db.cjs'), F = require('../js/ficha.js'), K = require('../js/kicad.js');
module.exports = () => {
  /* El proyecto cambió de nombre: lo ya guardado se pone al día */
  db.run("UPDATE orgs SET name='Plexo Electronics' WHERE id='sistema' AND name='PlacaLab'"); db.run("UPDATE users SET name='Plexo Electronics (ejemplo)' WHERE id='sistema' AND name='PlacaLab (ejemplo)'");
  if (db.get('SELECT 1 FROM boards WHERE id=?', 'dropbear')) return;
  const out = [], code = fs.readFileSync(path.join(__dirname, '../js/seed.js'), 'utf8'), w = {};
  new Function('window', 'Store', code)(w, { get: () => null, put: (t, r) => { out.push([t, r]); return Promise.resolve(); } });
  return w.Seed.ensure().then(() => db.tx(() => {
    const n = Date.now(); db.run('INSERT OR IGNORE INTO orgs(id,name,created) VALUES(?,?,?)', 'sistema', 'Plexo Electronics', n);
    db.run("INSERT OR IGNORE INTO users(id,org,name,email,pass,disabled,created) VALUES('sistema','sistema','Plexo Electronics (ejemplo)','sistema@placalab.invalid','-:-',1,?)", n);
    const dir = path.join(db.DIR, 'archivos/sistema'); fs.mkdirSync(dir, { recursive: true });
    const data = K.parseBoard(fs.readFileSync(path.join(__dirname, '../fuentes/speeduino-dropbear/DropBear.kicad_pcb'), 'utf8')); fs.writeFileSync(path.join(dir, 'dropbear.json'), JSON.stringify({ kind: 'kicad', data }));
    for (const [t, r] of out) {
      const { id, created, ...b } = r;
      if (t === 'boards') { ['public', 'builtin', 'docs'].forEach(k => delete b[k]); b.sample = true; db.run('INSERT INTO boards VALUES(?,?,?,?,1,0,?,?,?)', id, 'sistema', 'sistema', F.key(b.part), 'sistema/dropbear.json', JSON.stringify(b), created); }
      if (t === 'cases') { const { boardId, price, status, mine, author, ...x } = b; db.run('INSERT INTO cases VALUES(?,?,?,?,?,?,?,?)', id, boardId, 'sistema', 'sistema', status, price, JSON.stringify(x), created); }
    }
  }));
};
