# Sistema de calidad: corregir sin crear una fila de revisión

Investigación del 25 de diciembre de 2026. «Corregir» y la muestra de 60 datos ya están construidos.

## Conclusión

Lo que hunde a estos sistemas es la fila de revisión, más que la falta de reglas. Por eso:

1. El dato se ve desde el inicio, con su estado escrito: **Sin confirmar**, **Confirmado** o **En disputa**.
2. Lo confirman personas con una placa o una prueba. El administrador solo ve disputas y reportes.
3. Se mide la calidad con una muestra al azar. Si sale mal, se deja de cargar contenido hasta corregir la causa.

## Qué enseñan otras comunidades

| Comunidad | Qué pasó | Qué tomamos |
|---|---|---|
| Wikipedia, revisión previa (FlaggedRevs) | Bajó el vandalismo visible, pero las filas llegaron a ser «irrecuperables» en muchos wikis. El 5 % más lento esperaba más de 4,000 horas en albanés y ucraniano; en alemán, 24 [1] | No esconder todo hasta que alguien lo apruebe |
| Wikipedia, IA (ORES) | Un filtro puede reducir 90 % lo que se revisa. En un ajuste real, quitaba 88 % del trabajo y detectaba 75 % de los daños, pero solo 21.5 % de lo marcado era malo. También desconfiaba de más de los nuevos [2] | La IA ordena la fila; no rechaza |
| MusicBrainz | Un cambio se aplica a los 7 días si no hay más votos en contra, o antes con 3 votos unánimes. Votar exige 2 semanas de cuenta y 10 cambios aceptados. Piden un enlace de prueba [3][4] | El silencio aprueba, pero solo lo de bajo riesgo |
| iNaturalist | Con al menos 2 personas y más de 2/3 de acuerdo, 97 % correcto; sin ese acuerdo, 79 %. En especies raras baja mucho [5] | Dos confirmaciones sirven; lo raro necesita más cuidado |
| Stack Overflow | Al bajar de 5 a 3 votos se cerró más, pero los cierres sin acuerdo en el motivo pasaron de 49 a 560 [6] | Contar votos no basta: deben coincidir en el valor |
| iFixit | La reputación permite editar directo; los demás esperan revisión. Todo queda en el historial [7][8] | Permisos ganados y botón de regresar |
| OpenStreetMap | Los validadores automáticos también marcan datos correctos [9] | Una alerta nunca corrige sola |

## El diseño: un solo mecanismo

Todo cambio es una **propuesta**: valor anterior, valor nuevo, prueba y autor. Se usa igual para nombres, fotos, piezas y mediciones. Solo cambia cuánto pide:

| Riesgo | Ejemplos | Se aplica cuando |
|---|---|---|
| Bajo | Nombre, modelo, ortografía | 1 persona confirma, o pasan 7 días sin objeción |
| Medio | Número de placa, foto principal, pieza | 2 confirman, una de otro taller |
| Alto | Voltaje, tierra, polaridad | 2 personas distintas del autor obtienen un valor que coincide, una de otro taller. Nunca por silencio ni por IA |

- **Primero mides, luego comparas.** En riesgo alto no basta tocar «Confirmar»: la persona escribe su lectura antes de ver la otra. Así no se confirma por inercia.
- **Disputa:** si los valores no coinciden, se muestran los dos con sus condiciones. No se promedian: puede ser otra revisión de la placa.
- **Todo se puede regresar.** Se guarda quién, cuándo y el valor anterior.
- **Las correcciones se guardan aparte del catálogo** para que una carga nueva no las borre.
- **Al autor se le explica el motivo**, sin mensajes automáticos secos.

## Freno de crecimiento

- **Antes de publicar un lote:** revisar 60 datos al azar contra su fuente. Si hay 0 errores, la tasa real probablemente es menor a 5 % (95 % de confianza).
- **1 o 2 errores:** corregir la causa en todo el lote y sacar otra muestra. **3 o más, o uno que pueda dañar una placa:** no se publica.
- **Cada mes:** otra muestra de 60 datos ya confirmados.

Los cortes de 60, 1–2 y 3 son nuestros, no de las fuentes. Se ajustan con la experiencia.

## Qué se vigila

1. Errores en la muestra mensual.
2. Días que lleva esperando la propuesta más vieja.
3. Aportes confirmados, de todos los recibidos. No se registra qué placa ve cada persona, así que no se separa por las más vistas.
4. Cambios revertidos.

## Mantenimiento

- **Automático:** valores imposibles, duplicados, plazos y avisos.
- **Administrador:** disputas, reportes, derechos de fotos y la muestra mensual.
- **Permisos por reputación:** después. Con 3 cuentas no hay a quién dárselos.
- **IA:** solo si hay más de 50 propuestas con más de 7 días de espera, dos semanas seguidas. Entonces ordena la fila y se compara contra decisiones humanas antes de confiar en ella.

## Qué ya existe

| Pieza | Estado |
|---|---|
| Lecturas: 2 voces además del autor, una de otro taller, con tolerancia | Ya funciona; el valor de la fuente cuenta hoy como una voz |
| Foto principal: 2 votos, un revisor la aplica, se puede regresar | Ya funciona |
| Bloqueo de lecturas imposibles al cargar contenido | Ya funciona |
| Corregir nombre, marca, equipo y número, en fichas y catálogo, con historial y regreso | Ya funciona |
| Estado «En disputa» en las correcciones | Ya funciona |
| «En disputa» en mediciones y medir antes de ver | Falta |
| Aplicar a los 7 días lo de bajo riesgo sin oposición | Ya funciona |
| Página Calidad: muestra de 60 e indicadores (Mi taller → Calidad) | Ya funciona |

## Orden de construcción

1. Hecho: «Corregir» con historial y regreso.
2. Hecho: muestra de 60 e indicadores. Falta que una persona haga la primera.
3. Medir antes de ver y «En disputa».
4. Permisos por reputación e IA, solo cuando la fila lo pida.

## Límites de esta investigación

- Ninguna de estas comunidades trata de electrónica con riesgo de daño, salvo iFixit en parte. Las reglas de riesgo alto son criterio nuestro.
- Las cifras de iNaturalist vienen del resumen del buscador: su página rechazó la lectura directa. Tampoco se pudo leer la guía de votación de Discogs, así que no se usó.
- El sistema de confirmaciones no se ha probado con usuarios reales: hoy hay 3 cuentas y 0 votos.

## Fuentes

1. https://arxiv.org/html/2402.17880v1
2. https://arxiv.org/pdf/1909.05189
3. https://musicbrainz.org/doc/Introduction_to_Voting
4. https://musicbrainz.org/doc/How_to_Write_Edit_Notes
5. https://www.inaturalist.org/blog/90263
6. https://dev.to/stackoverflow/experiment-results-testing-close-reopen-thresholds-on-stack-overflow-5a35
7. https://www.ifixit.com/Info/Patrolling
8. https://www.ifixit.com/Info/content-quality
9. https://wiki.openstreetmap.org/wiki/Quality_assurance
