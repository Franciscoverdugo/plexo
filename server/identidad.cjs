/* Quién es una pieza: por familia («mosfet») cuando no se le lee nada, o por su número de parte. Todo sale del catálogo y de las fichas de la comunidad. */
'use strict';
const X = require('./componentes.cjs'), sin = s => String(s || '').replace(/~\{([^}]*)\}/g, '$1').trim();
/* [clave, nombre, tipo, categorías del catálogo, otras maneras de decirle] */
const FAM = [
  ['mosfet', 'MOSFET', 'transistor', /^Transistor_FET/, 'fet nmos pmos canal n p transistor de potencia'], ['bjt', 'Transistor bipolar', 'transistor', /^Transistor_BJT/, 'bjt npn pnp transistor'], ['igbt', 'IGBT', 'transistor', /^Transistor_IGBT/, 'transistor'],
  ['regulador', 'Regulador lineal', 'chip', /^Regulator_Linear/, 'ldo regulador de voltaje'], ['buck', 'Regulador conmutado', 'chip', /^(Regulator_(Switching|Controller|SwitchedCapacitor)|Converter_DCDC$)/, 'buck boost dc dc pwm fuente controlador reductor elevador'], ['cargador', 'Cargador o batería', 'chip', /^Battery_Management/, 'carga bateria charger'], ['pmic', 'Manejo de energía', 'chip', /^Power_(Management|Protection|Supervisor)/, 'pmic power proteccion supervisor'],
  ['memoria', 'Memoria', 'chip', /^Memory_/, 'flash eeprom bios ram spi'], ['micro', 'Microcontrolador', 'chip', /^MCU_/, 'mcu micro procesador ec'], ['logica', 'Compuerta lógica', 'chip', /^(74x|74xG|4xxx|Logic_)/, 'logica buffer nivel translator'], ['switch', 'Interruptor analógico', 'chip', /^Analog_Switch/, 'mux switch multiplexor'],
  ['opamp', 'Amplificador operacional', 'chip', /^(Amplifier_(Operational|Instrumentation|Difference|Current)|Comparator)/, 'opamp operacional comparador'], ['audio', 'Audio', 'chip', /^(Audio|Amplifier_Audio)/, 'codec bocina amplificador de audio'], ['interfaz', 'Interfaz', 'chip', /^Interface/, 'usb uart hdmi ethernet can lan rs232 retimer'], ['driver', 'Controlador de compuerta o motor', 'chip', /^Driver_/, 'driver led motor gate'], ['sensor', 'Sensor', 'chip', /^Sensor/, 'temperatura corriente hall'], ['opto', 'Optoacoplador', 'chip', /^Isolator/, 'optoacoplador aislador'], ['reloj', 'Oscilador o reloj', 'chip', /^(Oscillator|Timer)/, 'cristal clock rtc timer'], ['puente', 'Puente de diodos', 'chip', /^Diode_Bridge/, 'rectificador']
];
let L = null;
function todas() {
  if (L) return L; const l = X.nombres(); L = FAM.map(([k, n, tipo, re, alias]) => {
    const p = l.filter(x => re.test(x.lib)), c = new Map(); p.forEach(x => { if (x.form && X.esForma(x.form)) c.set(x.form, (c.get(x.form) || 0) + 1); });
    return { k, n, tipo, alias, total: p.length, formas: [...c].sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]), p };
  }).filter(f => f.total); return L;
}
const familias = () => ({ items: todas().map(({ p, ...f }) => f) });
/* Cómo van los pines de esa familia en ese encapsulado. Casi nunca hay un solo acomodo: se enseñan los que existen, con cuántas piezas usan cada uno, y escoge la persona. */
function usual(k, forma) {
  const f = todas().find(x => x.k === k), l = f ? f.p.filter(x => x.form === forma) : [], g = new Map();
  l.forEach(x => { const pines = X.pinesDe(x.id).map(p => [String(p[0]), sin(p[1]).slice(0, 40)]).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })); if (pines.length > 16 || !pines.some(p => p[1] && !/^\d+$/.test(p[1]))) return; const s = JSON.stringify(pines).toUpperCase(), e = g.get(s) || { n: 0, pines }; e.n++; g.set(s, e); });
  const m = [...g.values()].filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 3); return { total: l.length, opciones: l.length && m.reduce((a, x) => a + x.n, 0) / l.length >= .6 ? m : [] };
}
/* Lo que sabe la comunidad de un número de parte: hoja, encapsulado y nombres de pines */
function ficha(u, name) {
  const PN = require('./partes.cjs'), k = PN.key(name); if (k.length < 4) return { pn: null };
  if (!PN.publica(k)) { const x = require('./fabricante.cjs').extra(name); return { pn: x && { name: x.nombre, maker: x.maker, what: x.que, sheet: { url: x.url, de: new URL(x.url).hostname.replace(/^www\./, '') }, forma: '', pins: [] } }; }
  const v = PN.view(k, u), x = v && !v.sheet && require('./fabricante.cjs').extra(name); return { pn: v && { name: v.name, maker: v.maker || (x ? x.maker : ''), what: v.what || (x ? x.que : ''), sheet: v.sheet || (x ? { url: x.url, de: new URL(x.url).hostname.replace(/^www\./, '') } : null), forma: /^f:/.test(v.fam || '') ? v.fam.slice(2) : '', pins: v.pins.map(x => ({ pin: x.pin, name: x.name, que: x.que })) } };
}
/* ¿Ya tenemos su hoja de datos? */
const conocida = name => { const f = require('./fabricante.cjs').extra(name); if (f) return true; const R = require('./rotulo.cjs'), k = R.llave(name); return require('./reconocer.cjs').indice().lista.some(p => p.hoja && R.llave(p.name) === k); };
module.exports = { familias, usual, ficha, conocida };
