/* Enlaces cortos para mandar por mensaje: /h/<hilo> y /f/<ficha>. Llevan título, texto y foto para la vista previa de WhatsApp y otras
   aplicaciones, y luego abren la conversación. De una placa que no es pública no se dice nada: solo se abre y ahí se pide la sesión. */
const fs = require('fs'), path = require('path'), db = require('./db.cjs'), frentePrimero = require('./frente.cjs');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), KIND = { falla: 'Falla', pide: 'Piden una medición', duda: 'Pregunta' };
function busca(tipo, code) {
  if (tipo === 'f') { const b = db.get('SELECT * FROM boards WHERE id=?', code); return b && { b, t: null }; }
  const l = db.all('SELECT * FROM temas WHERE substr(id,1,?)=? LIMIT 2', code.length, code); return l.length === 1 ? { t: l[0], b: db.get('SELECT * FROM boards WHERE id=?', l[0].board) } : null;
}
const abierta = b => !!(b && b.public && !b.confidential), portada = b => frentePrimero(db.all("SELECT * FROM docs WHERE board=? AND public=1 AND chip IS NULL AND type LIKE 'image/%' ORDER BY created", b.id)).find(d => !/"zona"/.test(d.credit || ''));
function pagina(tipo, code, msg, host) {
  const r = busca(tipo, code), b = r && r.b, t = r && r.t, x = abierta(b) && (!t || t.created >= (JSON.parse(b.body).publicada || 0)) ? JSON.parse(b.body) : null, e = encodeURIComponent, base = /^[\w.-]+(:\d+)?$/.test(host || '') ? (process.env.NODE_ENV === 'production' ? 'https://' : 'http://') + host : '';
  const ir = !r ? '/#/comunidad' : t ? '/#/comunidad/hilo/' + e(t.id) + (msg ? '/' + e(msg) : '') : '/#/ficha/' + e(b.id), n = x ? x.name || x.part : '', titulo = !x ? 'Plexo Electronics' : t ? t.title : n, texto = !x ? 'Abre el enlace con tu cuenta.' : t ? KIND[t.kind] + ' en ' + n + '. Entra y responde.' : 'Foto, componentes y mediciones de esta placa.', img = x && base && portada(b) ? base + '/' + tipo + '/' + e(code) + '/foto' : '';
  const m = (p, v) => v ? `<meta property="${p}" content="${esc(v)}">` : '';
  return Buffer.from(`<!DOCTYPE html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(titulo)}</title><meta name="robots" content="noindex"><meta name="description" content="${esc(texto)}">${m('og:site_name', 'Plexo Electronics')}${m('og:type', 'article')}${m('og:title', titulo)}${m('og:description', texto)}${m('og:image', img)}<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}"><meta http-equiv="refresh" content="0;url=${esc(ir)}"></head><body><p><a href="${esc(ir)}">Abrir en Plexo Electronics</a></p></body></html>`);
}
function foto(tipo, code) {
  const r = busca(tipo, code); if (!r || !abierta(r.b)) return null; const d = portada(r.b); if (!d) return null; const A = path.join(db.DIR, 'archivos');
  try { return { buf: fs.readFileSync(path.join(A, 'sistema/mini', path.basename(d.id) + '.jpg')), type: 'image/jpeg' }; } catch { try { return { buf: fs.readFileSync(path.join(A, d.file)), type: d.type }; } catch { return null; } }
}
module.exports = { pagina, foto };
