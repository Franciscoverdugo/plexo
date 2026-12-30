/* Contenido de ejemplo. El circuito es real (DropBear, Speeduino); las fallas y lecturas son ilustrativas. */
(function () {
  'use strict';
  const DAY = 864e5;
  const S = (title, ref, pin, tool, expected, found, text) => ({ title, ref, pin, tool, expected, found, text, side: 0 });

  function cases(now) {
    const base = { boardId: 'dropbear', vehicle: 'ECU programable DropBear V2', author: 'Plexo Electronics', mine: false, sample: true, status: 'publicado', area: 'Automotriz', version: 1, history: [] };
    return [
      Object.assign({}, base, {
        id: 'sensores-5v', title: 'Enciende, pero todos los sensores leen mal', system: 'Sensores', difficulty: 'Básica', minutes: 25, price: 5, free: 2, created: now - 6 * DAY,
        symptom: 'La ECU enciende y se comunica, pero temperatura, acelerador y presión marcan valores fijos o absurdos al mismo tiempo.',
        steps: [
          S('Entrada protegida de 12 V', 'D40', '1', 'Multímetro, volts CD', 'Un poco menos que la fuente (cerca de 11.5 V con 12 V)', '11.6 V', 'Alimenta en banco con límite de corriente. Punta negra a tierra y roja al cátodo de D40. Si hay voltaje, la entrada y el diodo están conduciendo.'),
          S('Salida del regulador de 5 V', 'U15', '3', 'Multímetro, volts CD', '4.8 a 5.2 V', '5.02 V', 'Mide la salida de U15. Si está correcta, el regulador no es el problema y la falla queda después de él.'),
          S('Alimentación de sensores (VDDA)', 'F2', '2', 'Multímetro, volts CD', 'Casi igual que la entrada de F2', '0.3 V', 'Mide la salida del fusible rearmable F2. Entran 5 V y casi no sale nada: F2 está abierto o protegiendo contra un corto. El LED D43, que depende de esta línea, debe verse apagado.'),
          S('¿Hay corto en la línea de sensores?', 'J2', 'A3', 'Multímetro, ohms, sin alimentación', 'Sin corto franco a tierra', '1.8 Ω', 'Desconecta la alimentación y espera la descarga. Mide VDDA contra tierra con el arnés conectado y luego sin él. Si el corto desaparece al desconectarlo, está fuera de la placa.'),
          S('Recuperación del fusible', 'F2', '1', 'Multímetro, ohms, sin alimentación', 'Resistencia baja entre los dos extremos', 'Baja después de enfriar', 'Con el corto retirado, deja enfriar F2 y mide entre sus extremos. Si sigue alta, el fusible quedó dañado.')
        ],
        cause: 'Corto a tierra en el cable de 5 V de un sensor. F2 limita la corriente y deja sin referencia a todos los sensores a la vez.',
        solution: 'Localiza y repara el cable o sensor en corto desconectándolos uno por uno. Cambia F2 solo si no recupera una resistencia baja en frío. No lo puentees con JP5: perderías la protección y un nuevo corto llegaría a la línea principal de 5 V.',
        verify: 'Con el arnés conectado, VDDA se mantiene cerca de 5 V, D43 enciende y cada sensor cambia al moverlo o calentarlo.'
      }),
      Object.assign({}, base, {
        id: 'entrada-en-corto', title: 'No enciende y la fuente entra en protección', system: 'Alimentación', difficulty: 'Media', minutes: 40, price: 6, free: 1, created: now - 3 * DAY,
        symptom: 'Al conectar los 12 V la fuente de banco cae al límite de corriente. No enciende ningún LED de la placa.',
        steps: [
          S('Resistencia en la entrada', 'D40', '2', 'Multímetro, ohms, sin alimentación', 'Sin corto franco a tierra', 'Depende de la polaridad de las puntas', 'Mide 12V-SW contra tierra en ambos sentidos. D40 está en serie, así que una sola lectura no descarta un corto detrás de él.'),
          S('Resistencia después del diodo', 'D40', '1', 'Multímetro, ohms, sin alimentación', 'Sube mientras cargan los capacitores', '0.9 Ω fijo', 'Mide 12V-PROT contra tierra. Una lectura fija y muy baja confirma un corto en esta línea: los sospechosos son D39, C36, C37, C38, C39 y U15.'),
          S('Supresor de voltaje D39', 'D39', '1', 'Multímetro, prueba de diodo', 'No conduce en sentido inverso', 'En corto en ambos sentidos', 'Dentro del circuito la lectura no distingue cuál pieza falló. Desolda D39 y mídelo fuera de la placa.'),
          S('Confirma que el corto desapareció', 'U15', '1', 'Multímetro, ohms, sin alimentación', 'Sin corto franco', 'Normal sin D39', 'Repite la medición sin D39. Si el corto sigue, continúa con los capacitores y al final con U15.')
        ],
        cause: 'D39 quedó en corto, por ejemplo después de un pico de voltaje sostenido en la alimentación.',
        solution: 'Reemplaza D39 por uno equivalente respetando su polaridad. Antes de entregar, revisa la carga del alternador y las conexiones de batería: si el pico se repite, la pieza nueva fallará igual. No entregues la placa sin D39.',
        verify: 'Alimenta con límite de corriente bajo y súbelo poco a poco. Deben encender D41, D42 y D43, y U15 debe entregar cerca de 5 V sin calentarse de más.'
      }),
      Object.assign({}, base, {
        id: 'encendido-cil-1', title: 'Un solo cilindro sin chispa', system: 'Encendido', difficulty: 'Alta', minutes: 50, price: 8, free: 1, created: now - DAY,
        symptom: 'Falla constante en el canal 1. La bobina ya se probó en otro cilindro y funciona; los demás canales disparan bien.',
        steps: [
          S('Pulso en el conector', 'J1', 'B1', 'Osciloscopio', 'Pulso de 0 V al voltaje elegido en SW4', 'Sin pulso, fijo en 0 V', 'Activa la prueba de salida del canal 1 con la bobina desconectada. Mide IGN1 en el conector.'),
          S('Alimentación del controlador', 'U5', '6', 'Multímetro, volts CD', '5 V o 12 V según SW4', '5.0 V', 'Mide IGN_V+ en U5. Esta línea también alimenta los otros canales; si ellos funcionan, debería estar bien, pero confirma en el propio pin.'),
          S('Señal que llega al controlador', 'U5', '4', 'Osciloscopio', 'Pulso al activar el canal 1', 'Pulso presente', 'Mide la entrada B de U5, que viene de U7. Si hay pulso aquí y no en la salida, la falla está en U5 o en lo que carga su salida.'),
          S('Corto en la salida', 'U5', '5', 'Multímetro, ohms, sin alimentación', 'Similar al canal 2 (pin 7)', 'Mucho menor que el pin 7', 'Compara IGN1 contra IGN2, que usa el mismo chip. Con el arnés desconectado, una diferencia grande apunta a la salida B de U5.')
        ],
        cause: 'Salida B de U5 (TC4424A) dañada. Recibe la orden, pero no mueve la línea IGN1.',
        solution: 'Reemplaza U5 respetando el pin 1. Antes de reconectar, confirma que la bobina sea del tipo con módulo integrado: esta salida entrega una señal lógica y no debe manejar directamente el primario de una bobina.',
        verify: 'IGN1 e IGN2 muestran pulsos de la misma amplitud, primero sin carga y después con las bobinas conectadas.'
      })
    ];
  }

  async function fill() {
    const now = Date.now();
    await Store.put('boards', {
      id: 'dropbear', name: 'DropBear V2', part: 'DropBear V2', maker: 'Speeduino', vehicle: 'ECU programable', rev: 'V2', tags: ['hardware abierto', 'ejemplo'],
      kind: 'kicad', builtin: 'dropbear', origin: 'abierta', license: 'CERN-OHL-S-2.0', source: 'https://github.com/speeduino/Hardware', evidence: 'Licencia declarada en el README del repositorio.', declared: false,
      area: 'Automotriz', public: true,
      points: [
        ['p1', 'Entrada de 12 V protegida', 'D40', '1', 'V', 'Con 12 V en banco'], ['p2', 'Salida del regulador', 'U15', '3', 'V', 'Con 12 V en banco'],
        ['p3', 'Alimentación de sensores', 'F2', '2', 'V', 'Con 12 V, sin arnés'], ['p4', 'VDDA a tierra', 'J2', 'A3', 'ohm', 'Sin alimentación ni arnés'],
        ['p5', 'Entrada protegida a tierra', 'D39', '1', 'ohm', 'Sin alimentación'], ['p6', 'Salida de encendido 1', 'J1', 'B1', 'onda', 'Prueba de salida del canal 1']
      ].map(([id, name, ref, pin, mode, condition]) => ({ id, name, ref, pin, side: 0, mode, condition })),
      docs: [], versions: [{ n: 1, date: now, note: 'Importada del repositorio oficial', file: 'DropBear.kicad_pcb' }], created: now
    });
    for (const c of cases(now)) await Store.put('cases', c);
    await Store.put('requests', { id: 'req-ejemplo', part: 'Escribe aquí el número de parte', vehicle: 'Ejemplo de solicitud', need: 'Un taller describe la falla que no pudo resolver y ofrece una recompensa por un caso comprobado.', reward: 40, votes: 0, sample: true, created: now });
    await Store.put('kv', { id: 'wallet', credits: 20 });
    await Store.put('kv', { id: 'unlocked', ids: [] });
    await Store.put('kv', { id: 'seeded', v: 1 });
  }
  window.Seed = {
    async ensure() { if (!Store.get('kv', 'seeded')) await fill(); },
    async reset() { for (const t of ['boards', 'cases', 'sales', 'requests', 'reports', 'feedback', 'contribs', 'kv']) for (const r of Store.all(t)) await Store.del(t, r.id); await fill(); }
  };
})();
