/* node tools/convertir.cjs entrada.kicad_pcb salida.js NOMBRE_GLOBAL */
const fs = require('fs'), { parseBoard } = require('../js/kicad.js');
const [, , src, out, name] = process.argv;
const b = parseBoard(fs.readFileSync(src, 'utf8'));
fs.writeFileSync(out, `/* Derivado de ${src.split('/').slice(-2).join('/')}. Mismos términos que el original: ver fuentes/. */\nwindow.${name}=${JSON.stringify(b)};\n`);
console.log({ capas: b.layers, partes: b.parts.length, redes: b.nets.length - 1, pistas: b.tracks.length, vias: b.vias.length, zonas: b.zones.map(z => b.nets[z[0]] + '@' + z[1]).join(' '), bounds: b.bounds });
