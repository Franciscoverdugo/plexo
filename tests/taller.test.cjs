const test = require('node:test'), assert = require('node:assert'), T = require('../js/taller.js');
test('tensión nominal por el nombre de la red, sin adivinar', () => {
  const ok = { '+3V3': 3.3, '/+5V': 5, '+3.3V': 3.3, '12V': 12, '-12V': -12, PP3V42_G3H: 3.42, PP1V05_S0: 1.05, PP5V_S5: 5, PP_1V8_LDO15: 1.8, PN5V7_LCM_MESON_AVDDN: -5.7, PP0V675_S0_DDRVTT: 0.675 };
  for (const [n, v] of Object.entries(ok)) assert.equal(T.nominal(n), v, n);
  for (const n of ['GND', 'VCC', 'PP18V5_DCIN_FUSE', 'PP20V_USBC_XA_VBUS', 'PP3V3_2V7_NAND_VCC', 'PP1V5R1V35_S0GPU', 'PPBUS_G3H', '5V_EN', 'PP5V_S3_EN', 'SMC_RESET_L', '', null]) assert.equal(T.nominal(n), null, String(n));
});
test('una lectura con el chip desoldado no es referencia de una placa normal', () => {
  const a = { value: .3 }, d = { value: 1.4, cond: 'BBPMU_DESOLDERED' };
  assert.equal(T.better(a, d), a); assert.equal(T.better(d, a), a); assert.ok(T.altered(d) && !T.altered({ cond: 'Con Bateria' }));
});
test('dictamen: rango del fabricante, referencia y tensiones que varían', () => {
  const v = (m, e, x, n) => T.verdict(m, e, typeof x === 'number' ? { value: x, text: '' } : { value: null, text: x }, n).level;
  assert.equal(v('V', { min: 4.75, max: 5.25 }, 5.02), 'bien'); assert.equal(v('V', { min: 4.75, max: 5.25 }, 0), 'fuera');
  assert.equal(v('V', { value: 3.4 }, 3.38, 'SMC_RESET_L'), 'bien'); assert.equal(v('V', { value: 3.4 }, .1, 'SMC_RESET_L'), 'fuera');
  assert.equal(v('V', { value: 11.1 }, 12.3, 'PPVBAT_G3H_CONN'), 'compara'); assert.equal(v('V', { value: 11.1 }, 0, 'PPVBAT_G3H_CONN'), 'fuera');
  assert.equal(v('diodo', { value: .46 }, .002, 'PP5V1_CHGR_VDD'), 'fuera'); assert.equal(v('diodo', { text: 'OL' }, 'OL'), 'bien'); assert.equal(v('diodo', null, .4), 'compara');
});

test('dos voces del mismo taller no bastan', () => { const c = { id: 'a', by: 'u1', org: 'o1', value: 5, text: '' }, v = (by, org) => ({ by, org, ok: true }); assert.equal(T.standing(c, [], [v('u2', 'o1'), v('u3', 'o1')], null, 'V').status, 'revision'); assert.equal(T.standing(c, [], [v('u2', 'o1'), v('u3', 'o2')], null, 'V').status, 'publicado'); assert.equal(T.standing(c, [], [v('u2', 'o1')], { value: 5 }, 'V').status, 'publicado'); });
