/* Aviso de privacidad, términos y el contacto que se muestra en ellos. Son páginas normales: se leen sin cuenta y sin JavaScript. */
const AJ = require('./ajustes.cjs'), { Fail, mail } = require('./auth.cjs'), FECHA = '26 de diciembre de 2026';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const contacto = () => ({ responsable: AJ.lee('responsable'), correo: AJ.lee('contacto') });
function guarda(u, x) {
  if (u.role !== 'admin') throw new Fail(403, 'No tienes permiso para hacer esto'); const c = String(x.correo || '').trim();
  AJ.pon('contacto', c ? mail(c) : ''); AJ.pon('responsable', String(x.responsable || '').trim().slice(0, 160)); return contacto();
}
const escribe = c => (c.correo ? `Escribe a <a href="mailto:${esc(c.correo)}">${esc(c.correo)}</a> o usa` : 'Usa') + ' la página de <a href="/#/comentarios">comentarios</a>; funciona también sin cuenta. Si quieres respuesta, deja cómo contactarte.';
const P = {
  privacidad: ['Aviso de privacidad', c => `
<p class="lead">Qué guardamos, para qué, y cómo borrarlo.</p>
<h2>Quién responde por tus datos</h2><p>${esc(c.responsable || 'Plexo Electronics')}, en plexoconsulting.com. ${escribe(c)}</p>
<h2>Qué guardamos</h2><ul>
<li><b>Tu cuenta:</b> nombre y correo. Si entras con Google, Google nos da tu nombre, tu correo y un identificador; nunca tu contraseña. Si usas contraseña, guardamos una huella que no permite leerla.</li>
<li><b>Lo que creas:</b> placas, fotos, archivos, mediciones, mensajes y proyectos.</li>
<li><b>Reconocer piezas:</b> si lo dejas activado, qué dice impreso cada pieza que identificas en un proyecto y cuál es, sin tus fotos, mediciones, notas ni cliente. Si buscas un componente con una foto y dejas marcado guardarla, guardamos ese recorte. Lo apagas en cada proyecto o al buscar, y se borra con tu cuenta. Si avisas que el buscador falló y dices cuál era la pieza, guardamos lo impreso, la pieza, su encapsulado y el enlace a su hoja; al aprobarse sirve a todos, sin tu nombre. También contamos los números de parte que se buscan y no tenemos, sin guardar quién los buscó.</li>
<li><b>Uso de la página:</b> qué pantallas y pasos usas y qué fallas ocurren, sin lo que escribes, buscas o mides. Se borra a los 180 días.</li>
<li><b>Visitas:</b> se cuentan con una huella que cambia cada día. No guardamos tu dirección IP en esa cuenta.</li>
<li><b>Registros del servidor:</b> como casi cualquier sitio, el servidor anota por unos días la dirección IP y la página pedida, para encontrar fallas y abusos.</li>
<li><b>Comentarios:</b> lo que nos escribes y, si lo dejas, cómo contactarte.</li></ul>
<h2>Para qué</h2><p>Para darte tu cuenta, mostrar lo que publicas, reconocer mejor los componentes, guardar tu trabajo, cuidar la seguridad y corregir la página. No vendemos tus datos ni ponemos publicidad con ellos.</p>
<h2>Qué ven los demás</h2><p>Lo que publicas se ve con tu nombre, incluso sin cuenta. Tu correo solo lo ves tú y quien administra la página. Tus proyectos son privados, salvo que los compartas con tu taller; las placas privadas las ve tu taller. Quien administra el servidor puede acceder a los archivos cuando hace falta para mantenerlo o atender un reporte. Los archivos no están cifrados: no subas material confidencial de una empresa.</p>
<h2>Con quién se comparten</h2><ul><li><b>Hostinger</b> aloja el servidor y sus copias de respaldo.</li><li><b>Google</b> interviene en la pantalla de entrada: su botón se carga desde Google.</li><li>Una autoridad, si la ley nos obliga.</li></ul><p>Estos servicios pueden guardar datos fuera de tu país.</p>
<h2>Cookies</h2><p>Usamos solo las necesarias: una mantiene tu sesión hasta 14 días y otra, de pocos minutos, protege la entrada con Google. Google puede poner las suyas en la pantalla de entrada. Tu navegador guarda además tus preferencias, lo último que viste y, si te quedas sin internet, las mediciones y notas que esperan enviarse.</p>
<h2>Cuánto tiempo y cómo borrarlo</h2><p>Guardamos tu cuenta mientras la uses. En <a href="/#/taller">Mi taller</a> puedes borrar tu cuenta y, si el taller es tuyo, descargar tus datos. Al borrarla se eliminan tu nombre, tu correo, tus proyectos, notas y placas privadas. Lo que ya publicaste se queda, sin tu nombre, porque otras personas dependen de esos datos. Si formas parte de un taller con más personas, las placas del taller se quedan con ellas. Las copias de respaldo pueden conservar lo borrado hasta que se reemplazan.</p>
<h2>Tus derechos</h2><p>Puedes pedir acceso, corrección o eliminación de tus datos, u oponerte a su uso. ${escribe(c)} Si no quedas conforme, puedes acudir a la autoridad de protección de datos de tu país.</p>
<h2>Menores</h2><p>La página es para personas adultas. Si sabes que una persona menor creó una cuenta, avísanos y la borramos.</p>
<h2>Cambios</h2><p>Si cambia algo importante lo avisaremos en la página antes de aplicarlo.</p>`],
  terminos: ['Términos de uso', c => `
<p class="lead">Las reglas para usar Plexo Electronics. Al crear una cuenta las aceptas.</p>
<h2>Qué es</h2><p>Una herramienta gratuita para ver placas electrónicas, medirlas y compartir mediciones. Está en prueba: puede cambiar, fallar o dejar de estar disponible. Guarda aparte lo que no puedas perder.</p>
<h2>Mide con cuidado</h2><p>Las mediciones son referencias hechas por otras personas, no especificaciones del fabricante, y pueden estar mal. Confírmalas antes de reparar. Trabajar con equipos conectados a la corriente, fuentes o baterías puede causar daño o la muerte: hazlo solo si tienes la preparación y el equipo adecuados.</p>
<h2>Tu cuenta</h2><p>Debes ser mayor de edad. Eres responsable de lo que se haga con tu cuenta. No crees cuentas para inflar votos ni para evitar un bloqueo.</p>
<h2>Lo que publicas</h2><ul>
<li>Sigue siendo tuyo. Nos permites guardarlo, mostrarlo y adaptarlo de tamaño o formato para que la página funcione.</li>
<li>Las mediciones y los datos de componentes que publicas quedan abiertos con licencia <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a>: cualquiera puede usarlos si da crédito y comparte igual.</li>
<li>Las fotos y los archivos ajenos conservan la licencia que se indica junto a cada uno.</li>
<li>Publica solo lo que hiciste tú o lo que tienes permiso de compartir.</li></ul>
<h2>Lo que no se permite</h2><ul>
<li>Esquemáticos, archivos o fotos filtrados, confidenciales o de tu empleador sin su permiso.</li>
<li>Datos falsos a propósito, publicidad, insultos o acoso.</li>
<li>Instrucciones para robar equipos, saltar bloqueos antirrobo o hacer daño.</li>
<li>Atacar la página, saturarla o entrar a cuentas y datos de otras personas. Si encuentras un hueco de seguridad, cuéntanoslo antes de publicarlo.</li></ul>
<h2>Si algo es tuyo y no debería estar aquí</h2><p>Dinos qué es, dónde está y por qué te pertenece, y cómo contactarte. Lo revisamos y, si corresponde, lo retiramos. ${escribe(c)}</p>
<h2>Moderación</h2><p>Podemos retirar contenido, pausar o bloquear cuentas que rompan estas reglas. Si crees que fue un error, escríbenos.</p>
<h2>Responsabilidad</h2><p>La página se ofrece como está, sin garantías. Hasta donde la ley lo permita, no respondemos por daños en equipos, pérdida de datos o decisiones tomadas con la información publicada.</p>
<h2>Marcas</h2><p>Los nombres y marcas de los fabricantes son de sus dueños. Se usan para identificar las placas; no hay relación con ellos.</p>
<h2>Cambios</h2><p>Si cambia algo importante lo avisaremos en la página. Consulta también el <a href="/privacidad">aviso de privacidad</a>.</p>`]
};
function pagina(k, en) {
  const E = require('./legal-en.cjs'), [t, f] = (en ? E.P : P)[k], c = contacto(), otra = k === 'terminos' ? 'privacidad' : 'terminos', ruta = (x, i) => i ? { privacidad: '/privacy', terminos: '/terms' }[x] : '/' + x;
  return Buffer.from(`<!DOCTYPE html><html lang="${en ? 'en' : 'es-MX'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>${t} · Plexo Electronics</title><meta name="description" content="${t} · Plexo Electronics"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><script src="/js/theme.js"></script><link rel="stylesheet" href="/css/fuentes.css"><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/plano.css"></head><body class="legal"><header class="top"><a class="brand" href="/"><span class="mark"></span>Plexo Electronics</a></header><main class="page"><h1>${t}</h1>${f(c, esc)}<p class="hint">${en ? 'Last updated: ' + E.FECHA : 'Última actualización: ' + FECHA}. <a href="${ruta(otra, en)}">${(en ? E.P : P)[otra][0]}</a> · <a href="${ruta(k, !en)}" lang="${en ? 'es' : 'en'}">${en ? 'Español' : 'English'}</a></p></main></body></html>`);
}
module.exports = { pagina, contacto, guarda };
