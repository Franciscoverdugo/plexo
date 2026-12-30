# Colaborar

Gracias por ayudar. Puedes escribir en español o en inglés.

## Mediciones, fotos y correcciones

Se agregan directo en [plexoconsulting.com](https://plexoconsulting.com), con tu cuenta. No hace falta tocar el código.

## Código

1. Para algo grande, abre primero un *issue* y cuéntanos la idea.
2. Haz tu cambio en una rama y corre `npm test`. Deben pasar todas las pruebas.
3. Si cambias algo que se ve, pruébalo en computadora y teléfono, y agrega una captura.
4. Abre el *pull request* explicando qué cambia y cómo lo probaste.

Reglas del proyecto:

- Simple para quien repara: pocas opciones a la vista y palabras comunes.
- Sin dependencias nuevas, salvo que se acuerde antes.
- Cada texto nuevo de la página lleva su traducción en `js/en.js`.
- Si agregas una función o corriges un error, agrega una prueba.

## Material de otras personas

- Solo contenido con licencia que permita compartirlo, con autor, licencia y enlace. Las fotos se registran en `fuentes/fotos/fotos.json`; después corre `node tools/creditos.cjs`.
- **No subas** esquemáticos, boardviews ni hojas de datos de un fabricante sin su permiso, ni nada confidencial de un cliente o una empresa.
- No inventes lecturas. Si un valor no está comprobado, dilo.

## Nunca en Git

Contraseñas, llaves, archivos de entorno, la carpeta `datos/`, respaldos ni información de usuarios. Si algo así llega a subirse, avisa como indica [SECURITY.md](SECURITY.md) y cambia la clave de inmediato: borrarla del código no basta.

## Licencia de lo que aportas

Tu código se publica con AGPL-3.0-or-later. Tus mediciones y datos, con ODbL 1.0. Al enviarlos confirmas que son tuyos o que tienes permiso para compartirlos. Conservas tus derechos de autor.
