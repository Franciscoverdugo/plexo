/* Nombres comunes de las fallas, por tipo de placa. Así «no prende», «muerta» y «no arranca» quedan como una sola. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  /* T teléfonos y tabletas, C computadoras, K consolas, A automotriz, I industrial, M embebidos. Cada una: nombre, dónde sale primero, otras formas de decirlo */
  const L = [
    ['No enciende', 'TCKAIM', 'no prende|no arranca|muerta|muerto|esta muerta|esta muerto|sin encender|no da señales de vida|no power|dead'],
    ['Se apaga sola', 'TCKAIM', 'se apaga solo|se apaga|enciende y se apaga|prende y se apaga'],
    ['Se reinicia', 'TCKAIM', 'se reinicia sola|se reinicia solo|reinicios|bootloop'],
    ['Se calienta', 'TCKAIM', 'calentamiento|sobrecalentamiento|se sobrecalienta|muy caliente'],
    ['No pasa del logo', 'TCK', 'se queda en el logo|se queda en la manzana|no carga el sistema|no inicia el sistema'],
    ['Sin imagen', 'TCK', 'no da imagen|no da video|sin video|pantalla negra|no hay imagen|no display'],
    ['Imagen con fallas', 'TCK', 'rayas en la pantalla|lineas en la pantalla|parpadea la pantalla|colores mal|manchas en la pantalla'],
    ['Sin luz de pantalla', 'TC', 'sin backlight|sin luz de fondo|pantalla oscura|sin brillo'],
    ['No carga', 'TC', 'no carga la bateria|no detecta el cargador|no entra carga'],
    ['Carga lento', 'TC', 'carga lenta|tarda en cargar'],
    ['La batería dura poco', 'TC', 'se descarga rapido|consume bateria|se baja la bateria'],
    ['Sin sonido', 'TCK', 'sin audio|no se oye|no suena|bocina no suena'],
    ['Micrófono no funciona', 'T', 'no me escuchan|sin microfono'],
    ['Táctil no responde', 'T', 'touch no responde|no funciona el touch|tactil muerto|no responde la pantalla|sin touch'],
    ['Sin cámara', 'T', 'no abre la camara|camara negra|no funciona la camara'],
    ['Sin señal', 'T', 'sin servicio|sin red|no agarra señal|sin linea|no lee la sim'],
    ['Sin wifi', 'TCKM', 'no conecta a wifi|sin wi fi|no hay wifi|no detecta redes'],
    ['Sin Bluetooth', 'TCK', 'no conecta bluetooth'],
    ['No lee USB', 'CKM', 'usb no funciona|no detecta usb|puerto usb muerto'],
    ['Teclado no responde', 'C', 'no funciona el teclado|no funciona el trackpad'],
    ['No detecta el disco', 'CK', 'no lee el disco duro|no detecta ssd|sin disco'],
    ['No lee el juego', 'K', 'no lee discos|no lee el cartucho|no lee cartuchos'],
    ['Botones no responden', 'TKM', 'boton no funciona|no sirven los botones|control no responde'],
    ['Ventilador no gira', 'CKI', 'no gira el ventilador|ventilador parado'],
    ['Quema el fusible', 'AI', 'bota el fusible|funde el fusible|se quema el fusible'],
    ['Consume demasiado', 'TCAIM', 'consumo alto|corto en la entrada|entra en corto|exceso de consumo'],
    ['No comunica', 'AIM', 'sin comunicacion|no conecta con el escaner|falla de can|no responde al escaner'],
    ['No se puede programar', 'AM', 'no graba|no flashea|no carga el programa|no acepta firmware'],
    ['Una salida no activa', 'AIM', 'relevador no activa|no activa el relay|no inyecta|sin chispa|salida muerta'],
    ['Lectura de sensor incorrecta', 'AIM', 'sensor no lee|lectura equivocada|mide mal|valores incorrectos'],
    ['Voltaje de salida incorrecto', 'AI', 'voltaje bajo|voltaje alto|sin voltaje de salida|no entrega voltaje'],
    ['Se dispara la protección', 'I', 'entra en proteccion|se protege|alarma de sobrecorriente'],
    ['Motor no gira', 'I', 'no mueve el motor|motor parado'],
    ['Motor vibra o gira mal', 'I', 'motor brinca|motor a tirones|pierde pasos'],
    ['Falla a ratos', 'TCKAIM', 'intermitente|a veces funciona|falla intermitente']
  ];
  const AREA = { 'Teléfonos y tabletas': 'T', Computadoras: 'C', Consolas: 'K', Automotriz: 'A', Industrial: 'I', 'Embebidos y MCU': 'M' };
  const PRIMERO = { T: ['No enciende', 'No carga', 'Sin imagen', 'Táctil no responde', 'Sin señal', 'Sin sonido', 'Sin cámara', 'Se calienta'], C: ['No enciende', 'No carga', 'Sin imagen', 'Se apaga sola', 'Se calienta', 'No lee USB', 'Sin wifi', 'Sin luz de pantalla'], K: ['No enciende', 'Sin imagen', 'Se apaga sola', 'No lee el juego', 'Se calienta', 'Sin sonido', 'No lee USB', 'Sin wifi'], A: ['No enciende', 'No comunica', 'Una salida no activa', 'Lectura de sensor incorrecta', 'Quema el fusible', 'Se calienta', 'Se reinicia'], I: ['No enciende', 'Voltaje de salida incorrecto', 'Se dispara la protección', 'Motor no gira', 'Quema el fusible', 'Se calienta', 'No comunica'], M: ['No enciende', 'No lee USB', 'No se puede programar', 'No comunica', 'Se reinicia', 'Se calienta', 'Una salida no activa'] };
  const norma = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), HUECAS = new Set('el la los las un una de del en al a y o me mi se que esta este su con'.split(' '));
  const D = L.map(([n, a, s]) => ({ n, a, f: [n, ...s.split('|')].map(norma) })), palabras = s => norma(s).split(' ').filter(w => w && !HUECAS.has(w)), corta = s => palabras(s).join(' '), sola = w => w.length > 4 ? w.replace(/(es|as|os|a|o|s)$/, '') : w;
  D.forEach(d => { d.c = d.f.map(corta); });
  /* El nombre común de lo que escribieron, solo si es claramente lo mismo */
  const exacta = t => { const c = corta(t), r = c && D.find(d => d.c.includes(c)); return r ? r.n : ''; };
  /* La falla dentro de una frase: «no prende, se mojó» → No enciende */
  const dentro = t => { const c = ' ' + corta(t) + ' '; const r = exacta(t) || (D.map(d => ({ n: d.n, l: Math.max(0, ...d.c.filter(x => x.length > 4 && c.includes(' ' + x + ' ')).map(x => x.length)) })).sort((a, b) => b.l - a.l).find(x => x.l) || {}).n; return r || ''; };
  /* Parecidas a lo escrito, de más a menos. «area» desempata */
  const busca = (t, area) => {
    const w = palabras(t).filter(x => x !== 'no' && x !== 'sin').map(sola), k = AREA[area]; if (!w.length) return [];
    return D.map(d => ({ n: d.n, v: Math.max(...d.c.map((c, i) => { const p = c.split(' ').map(sola); return w.filter(x => p.some(y => y.startsWith(x) || (x.length > 4 && y.length > 3 && x.startsWith(y)))).length / w.length + (i ? 0 : .05); })) + (k && d.a.includes(k) ? .1 : 0) })).filter(x => x.v >= .5).sort((a, b) => b.v - a.v).slice(0, 5).map(x => x.n);
  };
  const deArea = area => PRIMERO[AREA[area]] || ['No enciende', 'Se apaga sola', 'Se reinicia', 'Se calienta', 'Quema el fusible', 'No comunica', 'Falla a ratos'];
  /* Lo nuevo tiene que decir algo que otro pueda reconocer en su placa */
  const VAGA = /^((ya )?no (sirve|funciona|jala|trabaja|responde)( nada| bien)?|falla(s|ndo)?|fallo|error|(esta )?(mala|malo|mal|danad[ao]|rot[ao]|descompuest[ao])|otra|otro|nada|prueba|test|no se|x+)$/;
  const revisa = t => { const s = String(t || '').trim(), n = norma(s); if (n.length < 5 || (!n.includes(' ') && !VAGA.test(n))) return 'Descríbela con unas palabras más.'; if (VAGA.test(n)) return 'Di qué hace o qué deja de hacer. Por ejemplo: «se reinicia al cargar».'; if (/(.)\1{3}/.test(n) || !/[aeiou]/.test(n) || n.split(' ').some(w => w.length > 22 || (w.length > 6 && !/[aeiouy]/.test(w)))) return 'No se entiende. Escríbela como se la contarías a otro técnico.'; return ''; };
  /* Misma forma para todas: primera letra mayúscula, sin gritar y sin punto final */
  const limpia = t => { let s = String(t || '').replace(/\s+/g, ' ').trim().replace(/[.!¡?¿,;]+$/g, '').replace(/^[¡¿]+/, ''); if (s === s.toUpperCase()) s = s.toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  root.Sintomas = { todas: D.map(d => d.n), exacta, dentro, busca, deArea, revisa, limpia, norma };
  if (typeof module !== 'undefined') module.exports = root.Sintomas;
})(typeof window !== 'undefined' ? window : globalThis);
