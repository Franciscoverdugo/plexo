/* Lee placas y esquemáticos ajenos en un hilo aparte, con tope de memoria y de tiempo. Un archivo hecho para tirar la página
   tira solo a su lector. Devuelve el texto listo para guardar: el servidor principal nunca carga el resultado completo. */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), LEIDO = Symbol('leido'), TIEMPO = 15000, TOPE = 60e6;
function prepara(tipo, textos) {
  const K = require('../js/eagle.js'), Q = require('../js/esquema.js'), S = JSON.stringify, info = {}; let json;
  if (tipo === 'sch') { const d = Q.leer(textos); info.piezas = new Set(d.hojas.flatMap(h => h.partes.map(p => p.ref))).size; info.redes = d.nets.length - 1; info.hojas = d.hojas.length; if (d.faltan.length) info.faltan = d.faltan.slice(0, 40); json = S({ kind: 'sch', data: d }); }
  else { const d = K.parse(textos[0].text); info.partes = d.parts.length; info.piezas = d.parts.filter(p => p.pads.length).length; info.redes = d.nets.filter(Boolean).length; json = S({ kind: 'kicad', data: d }); }
  if (json.length > TOPE) throw new Error('la placa es demasiado grande'); return { json, info };
}
if (!isMainThread) { let r; try { r = { r: prepara(workerData.tipo, workerData.textos) }; } catch (e) { r = { e: String(e && e.message || e).slice(0, 200) }; } parentPort.postMessage(r); }
/* De uno en uno */
let cola = Promise.resolve(), esperan = 0;
function uno(tipo, textos) {
  return new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: { tipo, textos }, resourceLimits: { maxOldGenerationSizeMb: 320, maxYoungGenerationSizeMb: 32 } }); let listo = false; const fin = (f, v) => { if (listo) return; listo = true; clearTimeout(t); w.terminate(); f(v); };
    const t = setTimeout(() => fin(no, new Error('tarda demasiado en leerse')), TIEMPO); w.on('message', m => m.r ? fin(ok, m.r) : fin(no, new Error(m.e))); w.on('error', () => fin(no, new Error('es demasiado grande para leerse'))); w.on('exit', () => fin(no, new Error('no se pudo leer')));
  });
}
function lee(tipo, textos) {
  if (esperan >= 6) return Promise.reject(new Error('hay muchos archivos en espera; intenta en un minuto')); esperan++;
  const p = cola.then(() => uno(tipo, textos)); cola = p.catch(() => {}).then(() => { esperan--; }); return p;
}
module.exports = { lee, prepara, LEIDO };
