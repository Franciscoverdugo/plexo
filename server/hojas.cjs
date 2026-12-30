/* Baja la hoja de datos de un enlace para leerla en el navegador. No se guarda: solo se quedan los nombres de los pines que confirme la persona.
   El servidor nunca se conecta a direcciones internas: se revisa la dirección ya resuelta, en cada salto. */
const https = require('https'), dns = require('dns'), net = require('net'), A = require('./auth.cjs'), { Fail } = A;
const MAX = 25e6, bad = (m, c = 400) => { throw new Fail(c, m); }, L = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]].forEach(([a, n]) => L.addSubnet(a, n));
/* En IPv6 solo se aceptan direcciones públicas normales (2000::/3), sin túneles que escondan una IPv4 */
const G = new net.BlockList(), T6 = new net.BlockList(); G.addSubnet('2000::', 3, 'ipv6'); T6.addSubnet('2002::', 16, 'ipv6'); T6.addSubnet('2001::', 23, 'ipv6'); T6.addSubnet('2001:db8::', 32, 'ipv6');
const publica = ip => net.isIPv4(ip) ? !L.check(ip) : net.isIPv6(ip) && G.check(ip, 'ipv6') && !T6.check(ip, 'ipv6');
function enlace(s, base) { let u; try { u = new URL(String(s || '').trim().slice(0, 1000), base); } catch { bad('El enlace no es válido'); } if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || net.isIP(u.hostname.replace(/[[\]]/g, '')) || !/\.[a-z]{2,}$/i.test(u.hostname)) bad('Usa un enlace https al PDF del fabricante'); return u; }
const lookup = (host, o, cb) => dns.lookup(host, { all: true }, (e, l) => { if (e) return cb(e); const ok = l.filter(x => publica(x.address)); if (!ok.length || ok.length < l.length) return cb(Object.assign(new Error('interna'), { code: 'EINTERNA' })); if (o && o.all) cb(null, ok); else cb(null, ok[0].address, ok[0].family); });
function pedir(u, fin) {
  return new Promise((ok, no) => {
    const r = https.get(u, { lookup, agent: false, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', Accept: 'application/pdf,*/*;q=0.5' } }, res => {
      const c = res.statusCode; if (c >= 300 && c < 400 && res.headers.location) { res.destroy(); return ok({ a: res.headers.location }); } if (c !== 200) { res.destroy(); return no(new Fail(422, 'Esa página no dejó bajar el PDF. Descárgalo y súbelo aquí.')); }
      if (Number(res.headers['content-length']) > MAX) { res.destroy(); return no(new Fail(413, 'Ese PDF pesa más de 25 MB. Súbelo recortado o copia la lista.')); }
      let n = 0; const p = []; res.on('data', d => { n += d.length; if (p.length === 0 && d.length > 1024 && !d.subarray(0, 1024).includes('%PDF-')) { res.destroy(); return no(new Fail(422, 'Ese enlace abre una página, no el PDF. Copia el enlace del PDF o súbelo aquí.')); } if (n > MAX) { res.destroy(); return no(new Fail(413, 'Ese PDF pesa más de 25 MB.')); } p.push(d); }); res.on('end', () => ok({ buf: Buffer.concat(p) })); res.on('error', no);
    });
    r.setTimeout(15000, () => r.destroy(new Error('tiempo'))); const t = setTimeout(() => r.destroy(new Error('tiempo')), Math.max(1, fin - Date.now())); r.on('close', () => clearTimeout(t)); r.on('error', no);
  });
}
let activos = 0;
async function bajar(user, x) {
  A.limit('hoja:' + user.id, 40, 36e5); let u = enlace(x.url); if (activos >= 4) bad('Hay varias hojas bajando. Intenta en un momento.', 503); activos++;
  try {
    const fin = Date.now() + 45000;
    for (let i = 0; i < 6; i++) { const r = await pedir(u, fin); if (r.a) { u = enlace(r.a, u); continue; } if (!r.buf.subarray(0, 1024).includes('%PDF-')) bad('Ese enlace abre una página, no el PDF. Copia el enlace del PDF o súbelo aquí.', 422); return r.buf; } bad('Ese enlace da demasiadas vueltas. Descarga el PDF y súbelo aquí.', 422);
  } catch (e) { if (e instanceof Fail) throw e; bad('No se pudo abrir ese enlace. Descarga el PDF y súbelo aquí.', 422); } finally { activos--; }
}
module.exports = { bajar, publica, enlace };
