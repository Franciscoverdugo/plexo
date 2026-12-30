/* Qué hace una pieza en la placa: su tipo y a qué parte del circuito pertenece. Sale de su categoría en el catálogo o, si no hay, de su descripción. */
(function (g) {
  'use strict';
  /* [tipo, bloque, categoría del catálogo, palabras de la descripción] */
  const L = [
    ['MOSFET', 'Potencia', /^Transistor_FET|^Transistor_Power/, /mosfet|n-?channel|p-?channel|\b[np]mos\b|canal [np]\b/i], ['IGBT', 'Potencia', /^Transistor_IGBT/, /\bigbt\b/i],
    ['Cargador de batería', 'Potencia', /^Battery_Management/, /charger|cargador|battery (charge|manag)|fuel gauge/i], ['Regulador conmutado', 'Potencia', /^Regulator_(Switching|Controller|SwitchedCapacitor)|^Converter/, /buck|boost|step-?(down|up)|switching reg|synchronous|conmutad[oa]\b|(controlador|controller) de voltaje|voltage controller|dc[\/-]dc|pwm control|fuente de/i],
    ['Regulador lineal', 'Potencia', /^Regulator_Linear/, /\bldo\b|linear reg|low.?dropout|regulador lineal|positive .*regulator/i], ['Referencia de voltaje', 'Analógico', /^Reference/, /voltage reference|referencia de voltaje/i], ['Controlador de compuerta', 'Potencia', /^Driver_FET/, /gate driver|half.?bridge driver|controlador de compuerta/i],
    ['Protección', 'Protección', /^Power_Protection|^Diode_TVS/, /\besd\b|\btvs\b|surge|overvoltage|transient|protecci[oó]n/i], ['Manejo de energía', 'Potencia', /^Power_(Management|Supervisor)/, /power (switch|manag|mux|path)|load switch|ideal diode|or-?ing|pmic|supervisor|manejo de energ/i],
    ['Memoria', 'Memoria', /^Memory/, /\bflash\b|eeprom|\bs?dram\b|\bddr|memory|memoria|\bfram\b|\bnand\b/i], ['Procesador o microcontrolador', 'Digital', /^(MCU|CPU|DSP|FPGA|CPLD)/, /microcontrol|\bmcu\b|processor|procesador|\bfpga\b|chipset|\bpch\b|\bgpu\b|\bcpu\b|\bsoc\b/i],
    ['Radio', 'Radio', /^RF/, /radio|\brf\b|wi-?fi|bluetooth|transceiver.*ghz|baseband|m[oó]dem/i], ['Audio', 'Audio', /^(Audio|Amplifier_Audio)/, /audio|codec|speaker|bocina/i], ['Interfaz', 'Comunicación', /^Interface/, /\busb\b|\buart\b|hdmi|ethernet|\bcan\b|rs-?(232|485)|\blvds\b|thunderbolt|retimer|displayport|i2c|interfa/i],
    ['Amplificador o comparador', 'Analógico', /^(Amplifier|Comparator)/, /op-?amp|operational|comparator|amplifier|amplificador|comparador/i], ['Convertidor A/D o D/A', 'Analógico', /^(Analog_(ADC|DAC)|Analog)/, /\badc\b|\bdac\b|analog.to.digital/i], ['Sensor', 'Sensores', /^Sensor/, /sensor|accelerom|gyro|temperat|\bhall\b/i],
    ['Lógica', 'Digital', /^(74|4xxx|Logic)/, /logic|gate\b|buffer|level (shift|transl)|flip-?flop|l[oó]gica/i], ['Reloj', 'Digital', /^(Oscillator|Timer|Crystal)/, /oscillator|crystal|clock|cristal|\brtc\b|\btimer\b/i], ['Controlador', 'Potencia', /^Driver/, /driver/i], ['Aislador', 'Protección', /^(Isolator|Relay)/, /optocoupl|isolator|optoacop|relay/i],
    ['Transistor', 'Potencia', /^Transistor/, /\bnpn\b|\bpnp\b|transistor/i], ['Diodo', 'Potencia', /^(Diode|LED)/, /diode|schottky|zener|rectif|diodo/i], ['Conector', 'Conexiones', /^Conn/, /connector|conector/i], ['Capacitor', 'Pasivos', /^$^/, /capacitor/i], ['Bobina', 'Pasivos', /^$^/, /inductor|bobina|ferrite/i], ['Resistencia', 'Pasivos', /^$^/, /resistor|resistencia/i]
  ];
  const de = (lib, desc) => { const x = lib && L.find(l => l[2].test(lib)) || desc && L.find(l => l[3].test(desc)); return x ? { tipo: x[0], bloque: x[1] } : { tipo: '', bloque: '' }; };
  g.Bloque = { de, tipos: [...new Set(L.map(l => l[0]))] }; if (typeof module !== 'undefined') module.exports = g.Bloque;
})(typeof window !== 'undefined' ? window : {});
