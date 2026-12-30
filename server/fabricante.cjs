/* Lo que dicen las hojas de datos de los fabricantes: qué marca corta lleva cada pieza y sus valores, con la página de donde salieron.
   De solo lectura; se arma con tools/datos-hojas.cjs. Una marca corta se repite entre piezas: siempre se propone, nunca se asegura. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { DatabaseSync } = require('node:sqlite'), FILE = path.join(__dirname, '../fuentes/fabricante/datos.db'), abre = () => { const d = new DatabaseSync(FILE, { readOnly: true }); d.prepare('SELECT fab FROM marcas LIMIT 1').get(); return d; };
/* Sin la base, o con una de otra versión, el sitio sigue igual que antes */
let db = null; try { if (fs.existsSync(FILE)) db = abre(); } catch { console.error('fuentes/fabricante/datos.db no se pudo abrir'); }
const clave = u => crypto.createHash('sha1').update(String(u).trim().replace(/^http:/, 'https:')).digest('hex').slice(0, 16), llave = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const S = db && { marca: db.prepare('SELECT m.marca,m.pieza,m.orden,m.pines,m.pag,h.url FROM marcas m JOIN hojas h ON h.id=m.hoja WHERE m.k=? OR (m.k=? AND m.fab=1) LIMIT 60'), hoja: db.prepare('SELECT url,piezas,n,valores FROM hojas WHERE clave=?'), cuantas: db.prepare('SELECT DISTINCT marca FROM marcas WHERE hoja=(SELECT id FROM hojas WHERE clave=?) AND pieza=? LIMIT 12') };
/* pines: si se sabe cuántas patas tiene, se quitan las que no caben. Una pieza sale una sola vez. */
function marcas(texto, pines) {
  const k = llave(texto); if (!db || k.length < 2 || k.length > 12) return []; const out = new Map();
  for (const r of S.marca.all(k, k.slice(1))) { if (pines && r.pines && Math.abs(r.pines - pines) > 1) continue; const n = r.pieza || r.orden.replace(/(?<=[A-Z])(TR?|R)(G4|E4|G3)?$/, ''), e = out.get(n); if (!e || (!e.pines && r.pines)) out.set(n, { name: n, enCatalogo: !!r.pieza, marca: r.marca, orden: r.orden, pines: r.pines, pag: r.pag, url: r.url }); }
  return [...out.values()].sort((a, b) => (pines ? (b.pines === pines) - (a.pines === pines) : 0) || b.enCatalogo - a.enCatalogo || a.name.localeCompare(b.name));
}
/* Todo lo que se leyó de una hoja. piezas: cuántas del catálogo la comparten */
function valores(url, name) {
  const r = db && /^https?:/.test(url || '') ? S.hoja.get(clave(url)) : null; if (!r) return url ? require('./hallazgos.cjs').valores(url) : null; const l = r.valores ? JSON.parse(zlib.inflateRawSync(r.valores)) : [];
  return { url: r.url, piezas: r.piezas, marcas: name ? S.cuantas.all(clave(url), name).map(x => x.marca) : [], items: l.map(([t, n, s, c, min, typ, max, u, pag]) => ({ t, n, s, c, min, typ, max, u, pag })) };
}
/* Piezas de taller que no trae el catálogo. «TPS51125ARGER» es la TPS51125A: sobran las letras del encapsulado. */
let EX = null; const extras = () => { if (EX) return EX; try { EX = db ? db.prepare('SELECT * FROM extra').all() : []; } catch { EX = []; } return EX; };
function extra(name) { const k = llave(name), l = extras(); let x = l.find(e => e.k === k); for (let i = 1; !x && i <= 6 && k.length - i >= 6 && !/\d/.test(k.slice(-i)); i++) x = l.find(e => e.k === k.slice(0, -i)); if (x) return x; const m = k.length > 4 && require('./hallazgos.cjs').todas().find(e => e.k === k); return m ? { k, nombre: m.name, maker: m.maker, que: m.desc, pines: m.pins, url: m.url } : null; }
/* Todas las marcas en memoria, para buscar por un pedazo */
let TM = null; const IG = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };
const todas = () => TM || (TM = db ? db.prepare('SELECT m.k,m.marca,m.pieza,m.orden,m.pines,m.fab,h.url FROM marcas m JOIN hojas h ON h.id=m.hoja').all().map(r => ({ k: r.k, g: r.k.replace(/[OQDILSBZG]/g, c => IG[c]), marca: r.marca, name: r.pieza || r.orden.replace(/(?<=[A-Z])(TR?|R)(G4|E4|G3)?$/, ''), pines: r.pines, fab: r.fab, url: r.url })) : []);
module.exports = { todas, extras, extra, clave, marcas, valores };
