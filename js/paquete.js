/* Los encapsulados como los ve un técnico: pocas formas fáciles de distinguir, cada una con los nombres que usan los fabricantes. */
(function (g) {
  'use strict';
  /* [clave, nombre, ejemplos, qué huellas entran, patas posibles] */
  const F = [
    ['dos', 'Dos terminales', 'SMA, SOD-123, 0402', /^(D|SOD|DO|SM[ABCF]|MELF|MiniMELF|C|R|L|CP|LED|CFP[23])$/, n => n === 2],
    ['sot', 'SOT-23 o más chico', 'SOT-23, SC-70, SOT-563', /^(T?SOT|SC|TSOP|SuperSOT)$/, n => n >= 3 && n <= 8],
    ['pot', 'De potencia, con metal grande', 'DPAK, SOT-223, PowerPAK 5×6', /^(TO|DPAK|D2PAK|TDSON|TSDSON|LFPAK|PowerPAK|DirectFET|HSOF|PQFN|HVSON|VSONP|SOT|DFN|QFN|WPAK|Power)$/, n => n >= 3 && n <= 9],
    ['so', 'Patas en dos lados', 'SOIC, TSSOP, MSOP', /^(SOI?C?|SOP|T?S?SOP|[HVMTQL]*SSOP|MSOP|HMSOP|QSOP|HTS?S?OP|SOJ|TSOP|PSOP|HSOP|SOIC)$/, n => n >= 6 && n % 2 === 0],
    ['qfn', 'Sin patas, contactos abajo', 'QFN, DFN, SON', /^([A-Z]{0,3}QFN|[A-Z]{0,2}DFN|[A-Z]{0,3}SON|LFCSP|MLF|MLP|MLPQ?|LGA|HUSON)$/, n => n >= 4],
    ['qfp', 'Patas en cuatro lados', 'LQFP, TQFP, PLCC', /^([A-Z]{0,3}QFP|PLCC)$/, n => n >= 20],
    ['bga', 'Bolitas abajo', 'BGA, WLCSP', /^([A-Z]{0,3}BGA|[A-Z]{0,3}CSP|DSBGA|Texas_DSBGA)$/, n => n >= 4],
    ['largas', 'Patas que atraviesan la placa', 'DIP, TO-220, TO-247', /^(DIP|PDIP|CERDIP|SDIP|TO|SIP|eSIP|ZIP|SMDIP)$/, n => n >= 2]
  ];
  const cabeza = c => (/^[A-Za-z0-9]*?(?=[-_ ]|\d|$)/.exec(String(c || '')) || [''])[0], thru = /_THT|Package_DIP|Package_SIP/;
  /* forma: huella del catálogo («Package_SO:SOIC-8_3.9x4.9mm»); codigo: su nombre corto («SOIC-8») */
  function de(forma, codigo) {
    const c = cabeza(codigo), out = F.filter(([k, , , re]) => re.test(c) && !(thru.test(forma) ? k !== 'largas' && k !== 'bga' : k === 'largas')).map(f => f[0]);
    if (c === 'SOT') return /^SOT-?(223|89|404|428|669|1210)/.test(codigo) ? ['pot'] : out.filter(k => k !== 'pot'); if (c === 'DFN' || c === 'QFN') return out.filter(k => k !== 'pot' || /5x6|6x5|3\.3x3\.3|Power/i.test(forma)); return out;
  }
  const cabe = (k, n) => { const f = F.find(x => x[0] === k); return !f || !n || f[4](n); };
  g.Paquete = { lista: F.map(([k, n, ej]) => ({ k, n, ej })), de, cabe, hay: k => F.some(f => f[0] === k) }; if (typeof module !== 'undefined') module.exports = g.Paquete;
})(typeof window !== 'undefined' ? window : {});
