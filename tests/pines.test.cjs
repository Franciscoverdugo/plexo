const test = require('node:test'), assert = require('node:assert'), P = require('../js/pines.js');
test('en HDMI cada señal se explica y los pares no se confunden', () => { assert.match(P.que('HDMI pin 1 · D2+', 'HDMI J7A1'), /par 2.*positivo/); assert.match(P.que('D0−', 'HDMI'), /par 0.*negativo/); assert.match(P.que('HPD', 'HDMI'), /pantalla/); });
test('fuera de HDMI no se inventa el par de datos', () => { assert.equal(P.que('D2+', 'U5'), ''); assert.equal(P.que('XYZ9', 'U5'), ''); assert.equal(P.que('', 'U5'), ''); });
test('tierra y alimentación', () => { assert.match(P.que('GND'), /Tierra/); assert.match(P.que('VCC'), /Alimentación/); assert.equal(P.tipo('chip'), null); });
