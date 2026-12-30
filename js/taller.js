/* Taller: qué debe dar una red o una terminal y qué decir de lo que mediste. Sin DOM, con pruebas. */
(function (root) {
  'use strict';
  const D = typeof module !== 'undefined' && module.exports ? require('./diario.js') : root.Diario;
  /* Lecturas tomadas con la placa alterada: sirven como dato, no como referencia de una placa normal */
  const ALTERED = /desold|remov|without|burnt|problem|no start|unplugged|-off\b|driver off/i;
  /* Tensión que dice el propio nombre: +3V3, +5V, 12V, PP3V3_S5, PP1V05_S0, PP_1V8_LDO15. null si el nombre no basta. */
  function nominal(net) {
    const n = String(net || '').replace(/^\//, ''); let m;
    if ((m = /^([+-]?)(\d{1,2})V(\d{0,2})$/i.exec(n)) || (m = /^([+-]?)(\d{1,2}\.\d{1,2})V()$/i.exec(n))) return (m[1] === '-' ? -1 : 1) * Number(m[3] ? m[2] + '.' + m[3] : m[2]);
    /* El adaptador, USB-C y las redes con dos tensiones en el nombre cambian según el equipo */
    if (/DCIN|VBUS|ISOL|_SW(_|$)|_LX|_EN(_|$)|_FB(_|$)|_SS$|SENSE|ISNS|PWRGD|PGOOD|_LL$|\dV\d*[_R]\d+V/i.test(n)) return null;
    m = /^P([PN])_?(\d{1,2})V(\d{0,3})(?=_|$)/.exec(n); return m ? (m[1] === 'N' ? -1 : 1) * Number(m[3] ? m[2] + '.' + m[3] : m[2]) : null;
  }
  /* Tensiones que cambian con la carga, la batería o el trabajo del convertidor: no se califican, se comparan */
  const VARIES = /VCORE|VBAT|_AXG|CPUIMVP_(ISNS|VSWG)|GATE|PHASE|VCOMP|ICOMP|_SW(_|$)|_LX\d*$|_LL$|_PH\d|DCIN|PPBUS|CSO_|VCC_MAIN|BATT/i;
  const varies = net => VARIES.test(String(net || ''));
  /* De varias lecturas de la misma red, la que mejor representa una placa normal */
  const rank = n => (ALTERED.test(String(n.cond || '')) ? 4 : n.cond ? 1 : 0) + (Number.isFinite(n.value) ? 0 : 2);
  const better = (a, b) => !a || rank(b) <= rank(a) ? b : a;
  const altered = n => !!n && ALTERED.test(String(n.cond || ''));
  /* exp: {value} o {min,max} o {text:'OL'}; got: {value,text}. level: bien, duda, fuera, compara */
  function verdict(mode, exp, got, net) {
    if (!got) return null;
    if (!exp) return { level: 'compara', why: 'Sin valor de referencia: se guarda tal cual' };
    if (Number.isFinite(exp.min)) {
      if (!Number.isFinite(got.value)) return { level: 'fuera', why: 'Sin lectura en esta terminal' };
      if (got.value >= exp.min && got.value <= exp.max) return { level: 'bien', why: 'Dentro del rango del fabricante' };
      return { level: 'fuera', why: got.value < exp.min * .1 ? 'Falta esta tensión: revisa de dónde viene' : got.value < exp.min ? 'Más baja que el mínimo del fabricante' : 'Más alta que el máximo del fabricante' };
    }
    const j = D.judge(mode, got, { value: Number.isFinite(exp.value) ? exp.value : null, text: exp.text || '' });
    if (j.level === 'manual') return { level: 'compara', why: 'Compárala a ojo con la referencia' };
    const why = j.why.replace('en la placa con falla', 'aquí').replace('La placa buena', 'La referencia').replace('que en la buena', 'que la referencia').replace('en las dos', 'igual que la referencia');
    if (j.level === 'igual') return { level: 'bien', why: 'Igual a la referencia, dentro del margen' };
    if (mode === 'V' && varies(net) && !/^Falta/.test(why)) return { level: 'compara', why: 'Esta tensión cambia con la carga o la batería: compárala con una placa buena' };
    return { level: j.level === 'dudosa' ? 'duda' : 'fuera', why };
  }
  /* La lectura que representa a cada red y tipo; todos confirman la misma */
  const canon = nets => { const m = new Map(); nets.forEach(n => { if (n && n.mode !== 'nota') { const k = n.net + '|' + n.mode; m.set(k, better(m.get(k), n)); } }); return m; };
  const pid = (net, mode, cond) => `n:${net}|${mode}|${cond || ''}`.slice(0, 160);

  /* ----- Validación entre usuarios ----- */
  const NEED = 2, REASONS = { valor: 'A mí me da otro valor', condicion: 'Se midió en otra condición', punto: 'No corresponde a este punto', otro: 'Otro motivo' }, MARK_REASONS = { numero: 'Ese no es el número', lugar: 'Está mal ubicado', terminales: 'Las terminales no van así', otro: 'Otro motivo' };
  /* ¿Dos lecturas dicen lo mismo? Hasta 10% en volts y diodo, 25% en resistencia */
  function agree(mode, a, b) {
    if (!a || !b) return false; if (Number.isFinite(b.min)) return Number.isFinite(a.value) && a.value >= b.min && a.value <= b.max;
    return ['igual', 'dudosa'].includes(D.judge(mode, a, b).level);
  }
  /* c: lectura {id,by,org,value,text}; all: lecturas vigentes del mismo punto y estado; votes: [{by,org,ok}]; ref: valor de la fuente o null.
     Cada persona vale una voz: su voto explícito manda sobre la coincidencia de su lectura. El autor no cuenta. */
  function standing(c, all, votes, ref, mode) {
    const voice = new Map(); all.forEach(o => { if (o.by !== c.by && agree(mode, o, c)) voice.set(o.by, { ok: true, org: o.org }); });
    votes.forEach(v => { if (v.by !== c.by) voice.set(v.by, { ok: !!v.ok, org: v.org }); });
    const l = [...voice.values()], yes = l.filter(v => v.ok), no = l.length - yes.length, src = agree(mode, c, ref), support = yes.length + (src ? 1 : 0);
    /* Al menos una confirmación debe venir de fuera del taller del autor */
    const outside = src || yes.some(v => v.org !== c.org);
    const status = no >= NEED && no > support ? 'devuelto' : support >= NEED && support > no && outside ? 'publicado' : 'revision';
    return { yes: yes.length, no, src, support, status, missing: status === 'publicado' ? 0 : Math.max(NEED - support, outside ? 0 : 1, no - support + 1, 0), outside };
  }
  /* Tierra: qué punta va ahí según la medición, y qué nombres de red o terminal lo son */
  const TIERRA = /^[/]?(?:[ADPS]?GND(?:[ADPS_].*)?|VSS[ADQ]?\d*|GNDREF|EARTH|TIERRA)$/i, esTierra = n => TIERRA.test(String(n || '').replace(/^.* · /, '').trim());
  const puntas = mode => mode === 'F' || mode === 'Fs' || mode === 'cont' ? 'Una punta en cada lado de la pieza' : mode === 'A' || mode === 'Aca' ? 'En serie, con el circuito abierto' : mode === 'C' ? 'Termopar sobre la pieza' : mode === 'diodo' ? 'Punta roja a tierra, punta negra al punto' : mode === 'ohm' ? 'Una punta a tierra, la otra al punto' : 'Punta negra a tierra, punta roja al punto';
  const WORD = { bien: 'Bien', duda: 'Dudosa', fuera: 'Fuera', compara: 'Compara' };
  root.Taller = { esTierra, puntas, nominal, varies, better, altered, verdict, WORD, canon, pid, agree, standing, NEED, REASONS, MARK_REASONS };
  if (typeof module !== 'undefined') module.exports = root.Taller;
})(typeof window !== 'undefined' ? window : globalThis);
