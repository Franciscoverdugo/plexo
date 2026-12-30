# Plexo Electronics

Herramienta libre para reparar tarjetas electrónicas: qué debe medir cada punto, dónde se mide y qué encontraron otros técnicos. Funciona en [plexoconsulting.com](https://plexoconsulting.com), en español e inglés.

*Free and open tool for electronics repair: board photos with measuring points, expected readings, component pinouts and guided diagnosis. The site is available in English; issues and pull requests are welcome in either language.*

- **Placas:** fotos con sus componentes, mediciones de referencia y circuitos interactivos de hardware abierto.
- **Componentes:** encapsulado, terminales, valores y enlace a la hoja del fabricante.
- **Proyectos:** la mesa de trabajo privada de cada técnico, con mediciones paso a paso y reporte.
- **Comunidad:** preguntas, correcciones y confirmaciones entre técnicos.

## Empezar

Requiere [Node.js](https://nodejs.org) 24 o más nuevo. No hay que instalar paquetes ni compilar.

```
npm run contenido
npm start
```

Abre http://localhost:4173. `npm run contenido` carga las placas abiertas; se puede repetir sin duplicar.

Para crear una cuenta de administrador, que recibe una contraseña al azar:

`node server/cuentas.cjs crear tu@correo.com "Tu nombre" "Tu taller" admin`

Pruebas: `npm test`. Para publicarlo en un servidor: [docs/INSTALAR.md](docs/INSTALAR.md).

## Cómo está hecho

JavaScript sin dependencias por instalar, con SQLite en el servidor.

| Carpeta | Contenido |
|---|---|
| `index.html`, `css/`, `js/` | La página. `js/en.js` tiene los textos en inglés |
| `server/` | Servidor, cuentas, permisos y base de datos |
| `fuentes/` | Datos, fotos y placas abiertas, cada uno con su licencia |
| `tools/` | Programas que preparan los datos |
| `tests/` | Pruebas |
| `docs/` | [Proyectos](docs/PROYECTOS.md), [calidad de los datos](docs/SISTEMA-DE-CALIDAD.md) y [contenido](docs/CONTENIDO.md) |

Las cuentas, los proyectos y los archivos de los usuarios viven en `datos/`, que nunca se sube a Git.

## Colaborar

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Para una falla de seguridad, [SECURITY.md](SECURITY.md).

## Licencia

El código es [AGPL-3.0-or-later](LICENSE): puedes usarlo, cambiarlo y compartirlo. Si ofreces una versión modificada por internet, debes dar su código a quienes la usan.

Las fotos, los datos y las placas abiertas conservan la licencia de sus autores: [CREDITOS.md](CREDITOS.md).

## Aviso

Las mediciones son una referencia, no una garantía. Algunas no están confirmadas y la página lo indica. Trabajar con equipos conectados a la corriente es peligroso: hazlo solo si sabes cómo.
