/* Envío de correo por SMTP con TLS directo (puerto 465), sin dependencias.
   Se activa con SMTP_HOST, SMTP_USER, SMTP_PASS y CORREO_DE. */
const tls = require('tls'), crypto = require('crypto');
const E = process.env, HOST = E.SMTP_HOST || '', PORT = Number(E.SMTP_PORT || 465), USER = E.SMTP_USER || '', PASS = E.SMTP_PASS || '', DE = E.CORREO_DE || USER, NOMBRE = 'Plexo Electronics';
const DIR = /^[^\s@<>"',;:\\()[\]]+@[^\s@<>"',;:\\()[\]]+\.[a-z0-9-]{2,}$/i, listo = !!(HOST && USER && PASS && DIR.test(DE));
const b64 = s => Buffer.from(s, 'utf8').toString('base64'), PRUEBA = E.NODE_ENV === 'test' ? { rejectUnauthorized: false } : {};
function mensaje(para, asunto, texto) {
  return [`From: ${NOMBRE} <${DE}>`, `To: <${para}>`, `Subject: =?UTF-8?B?${b64(asunto)}?=`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomUUID()}@${DE.split('@')[1]}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', 'Auto-Submitted: auto-generated', '', b64(texto).replace(/(.{76})/g, '$1\r\n')].join('\r\n');
}
function envia(para, asunto, texto) {
  if (!listo) return Promise.reject(new Error('El correo no está configurado')); if (!DIR.test(para)) return Promise.reject(new Error('Correo no válido'));
  return new Promise((ok, no) => {
    const pasos = [[220, null], [250, 'EHLO plexo'], [334, 'AUTH LOGIN'], [334, b64(USER)], [235, b64(PASS)], [250, `MAIL FROM:<${DE}>`], [250, `RCPT TO:<${para}>`], [354, 'DATA'], [250, mensaje(para, asunto, texto) + '\r\n.'], [221, 'QUIT']];
    let i = 0, buf = '', fin = false; const s = tls.connect({ host: HOST, port: PORT, servername: HOST, ...PRUEBA }), acaba = e => { if (fin) return; fin = true; s.destroy(); if (e) no(e); else ok(); };
    s.setTimeout(15000, () => acaba(new Error('El servidor de correo no respondió'))); s.on('error', acaba); s.on('close', () => acaba(i >= 9 ? null : new Error('El servidor de correo cerró la conexión')));
    s.on('data', d => {
      buf += d.toString('latin1'); if (buf.length > 65536) return acaba(new Error('Respuesta de correo no válida')); let m;
      while (!fin && (m = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\n/.exec(buf))) { buf = buf.slice(m[0].length); if (Number(m[1]) !== pasos[i][0]) return i === 9 ? acaba() : acaba(new Error('El servidor de correo respondió ' + m[1] + ' en el paso ' + i)); i++; if (i === pasos.length) return acaba(); s.write(pasos[i][1] + '\r\n'); }
    });
  });
}
module.exports = { listo, envia };
