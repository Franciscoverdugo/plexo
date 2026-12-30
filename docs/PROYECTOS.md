# Proyectos: la mesa de trabajo del técnico

Un proyecto por cada placa que se repara. Es privado: el técnico decide qué se publica.

## Qué guarda
- Bitácora (notas, fotos, archivos y cambios de etapa, con hora), mediciones, tarjeta (fotos, CAD, esquemáticos, componentes) y datos.
- Organización: etapa de la reparación, cliente con teléfono, fecha de entrega y carpetas libres.

## Revisar punto por punto
`#/ficha/PLACA/revisar/PROYECTO` (`js/ui-revisar.js`). Si el proyecto está ligado a una ficha con valores:
- Muestra la foto de la ficha o la del proyecto, el punto que sigue, cuánto debe dar y de dónde sale ese valor.
- Cada lectura se guarda al momento en el proyecto y se califica: bien, dudosa, fuera o por comparar.
- Primero lo que se mide con la placa apagada y luego encendida; antes lo que ya tiene lugar en la foto.
- Se retoma donde se quedó. La última lectura de cada etapa es la que cuenta.
- Las dos puntas salen sobre la foto: en diodo, roja a tierra y negra al punto; en voltaje, al revés.
- Si falta el punto o la tierra, se pide ahí mismo: se toca en la foto o se arrastra la punta. «Agregar este punto» lo comparte con el nombre de quien lo puso, por validar; si no se agrega, queda solo en el proyecto.
- A quien llegue después se le pregunta si es ahí. Una tierra sirve para todos los puntos de esa foto.
- En una foto propia lo señalado queda privado. Para que sirva a todos, la ficha necesita una foto compartida.
- Si el proyecto no está ligado y su número coincide con una ficha, se ofrece ligarla.
- Las lecturas solo llegan a la comunidad desde «Publicar».

### De la falla a medir

El proyecto nuevo pide solo la placa y la falla; cliente, serie y lo demás van plegados. Si la ficha conoce esa falla, la revisión muestra únicamente los puntos de las piezas donde otros la encontraron (iPhone 6 «Sin imagen»: 21 en vez de 541), los rieles PP primero. «Ver todos los puntos» regresa a la lista completa. Desde la ficha, «Medir la mía» hace lo mismo y pregunta antes si ya hay proyectos abiertos de esa placa. Al terminar, si la pieza salió fuera de rango, se anota dañada con un toque. En `js/ui-revisar.js` es `x.foco`.

## Una medición, dos lados
La placa es de todos; el proyecto es de quien repara. Se mide una vez y la persona decide si se comparte.
- Se mide primero y se configura después. Si no hay un proyecto abierto de esa placa, «Medir» no pregunta: dice «Proyecto nuevo» y lo crea al guardar la primera medición, privado y pendiente de configurar (`pend`). «Agregar datos» pide falla, estado, nombre, cliente y serie; también sale en el proyecto y en la lista.
- Si ya hay proyectos abiertos de esa placa se pregunta cuál, para no mezclar dos equipos. Se recuerda 12 horas y siempre está a la vista, con «Cambiar», donde también está «Solo para la comunidad».
- «Revisar» en una placa sin valores de referencia pasa directo a medir en ese mismo proyecto.
- En un proyecto todo queda registrado y nace privado. «Compartir también con la comunidad» lo manda a los dos lados. El botón dice lo que va a pasar: «Guardar en mi proyecto», «Guardar y compartir» o «Compartir medición».
- Si la placa funciona o tiene falla se toma del proyecto. Solo se pregunta si ahí dice «no sé».
- Lo ya medido pasa al otro lado sin escribirlo de nuevo: `POST units/:id/traer` (de la comunidad al proyecto, solo lecturas propias) y `POST units/:id/contribute` (del proyecto a la placa, con su pieza y su lugar en la foto).
- Cada medición del proyecto dice «Solo tú» o «En la comunidad». Borrarla del proyecto no la quita de la placa.
- La página de la placa muestra tus proyectos de esa placa, con «Seguir midiendo».
- Lo medido sobre una foto propia o en la tarjeta siempre es privado.

## Pedir ayuda y recibirla
- «Pedir ayuda» abre un hilo ligado al proyecto. Solo quien lo abrió ve de qué proyecto viene. Se puede decir qué mediciones hacen falta.
- La página de la placa muestra el pedido. Quien responde llega a la pieza ya enfocada, con lo que falta por medir, y al terminar vuelve al hilo con su respuesta puesta.
- El proyecto avisa «X te respondió». Al resolver el hilo se pregunta si la placa ya quedó.

## Un solo paso siguiente
- Al abrir un proyecto se destaca una sola cosa por hacer: leer una respuesta, revisar punto por punto o, si ya quedó, anotar que está lista y luego entregada.
- El inicio muestra «En tu mesa». Quien no tiene proyectos ve qué puede hacer: reparar, pedir ayuda o ayudar.
- El número de «Comunidad» junta hilos y placas que sigues; una respuesta en tu hilo se cuenta una vez.

## Registro de taller
- **Corregir** (`PUT readings/:id`): quien midió o quien abrió el proyecto. El valor anterior queda en la bitácora. Si la medición está compartida y nadie la ha validado, también cambia en la comunidad; si ya la validó alguien, no.
- **Nombres parecidos** (`Diario.parecido`): «HDMI 1» es «HDMI pin 1 · D2+». Solo cuando el parecido es uno; «U153» nunca es «U15 pin 3».
- **Cómo quedó**: al marcar «Reparada» se pregunta qué falló, qué se cambió y si quedó probada. Se guarda en `cierre`.
- **Iguales**: al abrir un proyecto se avisa si ese equipo (número de serie) ya estuvo o si la misma placa ya se reparó, con lo que falló.
- **Buscar** (`GET units/buscar?q=`): mediciones, notas, piezas, serie y cierre. Solo en lo que la persona puede ver.
- **Quién la sigue**: asignar a un colega comparte el proyecto con el taller, y se avisa antes. Un colega mide, anota y cambia estado, avance, siguiente paso, cierre y técnico. Los datos del cliente, borrar y publicar son de quien lo abrió.
- **Equipo**: quien ya tiene cuenta entra al taller de un colega con la invitación. Al salir, o si el dueño lo saca, se lleva lo que abrió.
- **Reporte** (`#/diario/ID/hoja`): imprimir, PDF o WhatsApp. Lleva la foto de la tablilla con las piezas dañadas en rojo (en verde las ya reparadas), numeradas, y una tabla con qué tenía cada una y sus mediciones de antes y después. Las notas nunca salen; las fotos y mediciones se eligen.
- **Sin internet** (`js/cola.js`): mediciones y notas de texto esperan en el aparato y se envían solas, una sola vez (`envio`) y con su hora. La página debe estar ya abierta; las fotos no esperan.
- Mientras mides, el proyecto está completo junto a la foto: «Medir», «Mediciones» (todo lo guardado; tocar una la enseña en la foto; se edita, borra o comparte ahí) y «Notas» (texto, foto o archivo). «Proyecto» y la flecha regresan a su panel. Es `js/ui-mesa.js`, la misma pieza en Medir y en Revisar.
- **Zoom** (`js/ui-zoom.js`): desde Medir se encierra la parte, se captura con el microscopio en vivo (cualquiera que el navegador vea como cámara: USB, o HDMI con capturadora) o se elige una foto, y se sigue midiendo sobre ella. Queda privado en el proyecto (`nota_zona`, foto `n:ID`); lo medido ahí se ve también en su lugar de la foto grande. Con un microscopio WiFi con su propia aplicación, se elige la foto.
- Pendiente: conectar multímetros.
- Más adelante: gestión completa de un taller de reparación, desde el panel del proyecto. Primero cotizaciones y lista de refacciones necesarias. Sigue fuera de alcance la gestión de laboratorio o planta.

## Wiki de reparación (en prueba, solo administración)
- Una página por placa y falla (`#/wiki`, `js/wiki.js`, `js/ui-wiki.js`, `server/wiki.cjs`): qué suele ser, qué medir primero y los casos. Solo cuentan los comprobados: se sabe la causa y el equipo quedó probado.
- Cada caso es el reporte técnico, siempre en el mismo orden: falla, equipo, mediciones (buena, con la falla, reparada), hallazgos, causa, reparación y prueba final.
- Se arma del proyecto: menú, «Reporte técnico». Se eligen las notas y fotos. Nunca salen nombre del proyecto, cliente, teléfono ni serie, y un texto que los mencione no se deja guardar.
- Es una copia: si el proyecto cambia, se actualiza desde ahí; si se borra, el caso se queda, pero sin sus fotos.
- Los casos de `server/wiki-ejemplos.cjs` son inventados, dicen «Ejemplo» y no están en la base. Se van de una página con su primer caso real.
- Para los demás no existe: ni en la barra, ni en el menú, y el servidor contesta «No se encontró».

## En qué se basa
- Orden del reporte técnico (falla, entorno, causa, solución): [KCS](https://library.serviceinnovation.org/KCS/Knowledge-Centered_Success_Practices_Guide/201-Solve_Loop/Practice_4_Structure/Technique_4.1).

Resúmenes de búsqueda; las páginas no se revisaron a fondo.
- Notas privadas y públicas separadas en una misma orden: [Syncro](https://docs.syncromsp.com/tickets/about-ticket-comments), [RepairDesk](https://repairdesk.co/feature/repair-ticket-management).
- Lecturas, notas y fotos en un mismo registro: [Fluke Connect](https://www.fluke.com/en-us/learn/blog/maintenance-monitoring/getting-started-with-fluke-connect).
- Carpetas antes que etiquetas: [Bergman 2013](https://ideas.repec.org/a/bla/jamist/v64y2013i10p1995-2012.html).
- No capturar dos veces: [Kanza 2017](https://jcheminf.biomedcentral.com/articles/10.1186/s13321-017-0221-3/tables/3).

## Hoja de datos y esquema de una pieza

Al pegar el enlace de la hoja (o subir el PDF) se leen número de parte, fabricante, encapsulado, pines y, en un MOSFET, canal y límites. La persona revisa antes de guardar. El PDF no se guarda, solo el enlace. Lo que no queda claro en la hoja se deja vacío.
Código: `js/hoja-pines.js`, `js/hoja-datos.js` y `js/simbolo.js` (sin DOM, con pruebas); `js/ui-hoja.js`, `js/ui-simbolo.js` y `js/ui-pieza.js` (pantallas).
