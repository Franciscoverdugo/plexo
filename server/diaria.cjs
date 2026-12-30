/* Una copia sana de la base por día de la semana, dentro de la carpeta de datos. Así el respaldo del servidor completo siempre lleva una base cerrada
   y se puede recuperar solo esta página, sin tocar lo demás. No incluye las fotos: esas ya son archivos sueltos. */
const fs = require('fs'), path = require('path'), { backup } = require('node:sqlite'), db = require('./db.cjs');
let va = false;
async function copia() {
  if (va) return; va = true; const d = path.join(db.DIR, 'respaldos', 'diarios'), f = path.join(d, 'placalab-' + new Date().getDay() + '.db'), t = f + '.tmp';
  try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); let ya = 0; try { ya = fs.statSync(f).mtimeMs; } catch { /* todavía no existe */ } if (Date.now() - ya < 36e5 * 30) return; fs.rmSync(t, { force: true }); await backup(db.raw, t); fs.renameSync(t, f); }
  catch (e) { console.error('copia diaria', e.message); require('./uso.cjs').falla('servidor', 'copia diaria', e.message); } finally { va = false; }
}
module.exports = copia;
