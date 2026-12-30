/* Conectores estándar: el orden de sus contactos es igual en todas las placas. Se hacen una vez y sirven en todas. */
(function (root) {
  'use strict';
  const HDMI = ['D2+', 'GND', 'D2−', 'D1+', 'GND', 'D1−', 'D0+', 'GND', 'D0−', 'CLK+', 'GND', 'CLK−', 'CEC', 'Utility/ARC', 'SCL', 'SDA', 'GND', '+5V', 'HPD'];
  const GH = { 2: 'Malla del par 2', 5: 'Malla del par 1', 8: 'Malla del par 0', 11: 'Malla del reloj', 17: 'Tierra de CEC y de los datos de pantalla' };
  /* USB-C: la hilera B repite a la A al revés, por eso entra de los dos lados */
  const USBC = { A1: ['GND', 'Tierra'], A2: ['TX1+', 'Datos rápidos que salen, par 1'], A3: ['TX1−', 'Datos rápidos que salen, par 1'], A4: ['VBUS', 'Alimentación: 5 V, o más si se negocia'], A5: ['CC1', 'Detecta el cable y su posición, y negocia la carga'], A6: ['D+', 'Datos USB 2.0'], A7: ['D−', 'Datos USB 2.0'], A8: ['SBU1', 'Señal auxiliar, como video o audio'], A9: ['VBUS', 'Alimentación: 5 V, o más si se negocia'], A10: ['RX2−', 'Datos rápidos que entran, par 2'], A11: ['RX2+', 'Datos rápidos que entran, par 2'], A12: ['GND', 'Tierra'],
    B1: ['GND', 'Tierra'], B2: ['TX2+', 'Datos rápidos que salen, par 2'], B3: ['TX2−', 'Datos rápidos que salen, par 2'], B4: ['VBUS', 'Alimentación: 5 V, o más si se negocia'], B5: ['CC2', 'Detecta el cable y su posición, y negocia la carga'], B6: ['D+', 'Datos USB 2.0, unido con A6'], B7: ['D−', 'Datos USB 2.0, unido con A7'], B8: ['SBU2', 'Señal auxiliar, como video o audio'], B9: ['VBUS', 'Alimentación: 5 V, o más si se negocia'], B10: ['RX1−', 'Datos rápidos que entran, par 1'], B11: ['RX1+', 'Datos rápidos que entran, par 1'], B12: ['GND', 'Tierra'] };
  const fila = (n, i) => n === 1 ? 0 : -.42 + .84 * i / (n - 1);
  const L = {
    'hdmi-a': { k: 'hdmi-a', t: 'HDMI tipo A', what: 'Conector HDMI normal, 19 contactos', nota: 'Es el orden de los contactos, no la vista del frente. El mini y el micro HDMI llevan otro orden.', pins: HDMI.map((name, i) => ({ pin: String(i + 1), name, que: GH[i + 1] || '', x: fila(19, i), y: .45 })) },
    'usb-c': { k: 'usb-c', t: 'USB-C', what: 'Conector USB-C hembra, 24 contactos', nota: 'Es el orden de los contactos, no la vista del frente. Los conectores de carga o de solo USB 2.0 traen menos.', pins: Object.entries(USBC).map(([pin, [name, que]]) => { const n = Number(pin.slice(1)) - 1; return { pin, name, que, x: pin[0] === 'A' ? -.45 : .45, y: fila(12, pin[0] === 'A' ? n : 11 - n) }; }) }
  };
  /* Solo cuando el texto habla del conector, no de un chip que maneja esa señal */
  function de(...txt) {
    const s = txt.filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (/controlador|retimer|redriver|transmisor|receptor|\bchip\b|\bic\b|interruptor|proteccion|filtro|diodo|capacitor|resistencia|regulador|mosfet|cargador|\bmini|micro/i.test(s)) return null;
    if (/\bhdmi\b/i.test(s)) return L['hdmi-a']; return /\busb[ -]?c\b|\btipo[ -]c\b|\btype[ -]c\b/i.test(s) ? L['usb-c'] : null;
  }
  const geo = p => ({ pins: p.pins.map(x => [x.pin, x.x, x.y, x.name]), rot: 0 });
  const buscar = q => { const s = String(q || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return s.length < 3 ? [] : Object.values(L).filter(p => (p.k + p.t).toLowerCase().replace(/[^a-z0-9]/g, '').includes(s) || (s.includes('hdmi') && p.k === 'hdmi-a') || (/usbc|tipoc|typec/.test(s) && p.k === 'usb-c')); };
  root.Plantillas = { de, geo, buscar, get: k => L[k] || null, todas: Object.values(L) };
  if (typeof module !== 'undefined') module.exports = root.Plantillas;
})(typeof window !== 'undefined' ? window : globalThis);
