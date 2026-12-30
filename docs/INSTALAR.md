# Instalar en un servidor

Hace falta Docker. Los datos quedan en un volumen aparte del código.

## Servidor vacío

`compose.yml` incluye Caddy, que obtiene el certificado HTTPS. Apunta tu dominio al servidor y corre:

`DOMINIO=placas.ejemplo.com docker compose up -d --build`

## Servidor que ya tiene nginx

`compose.nginx.yml` deja la aplicación en `127.0.0.1:4173`, para que nginx le pase el dominio. Debes definir `URL_PUBLICA`.

`docker compose -f compose.nginx.yml up -d --build`

## Ajustes

Con `compose.nginx.yml` van en un archivo `.env` junto a él, solo en el servidor. **Nunca lo subas a Git**; ya está en `.gitignore`.

| Variable | Para qué |
|---|---|
| `URL_PUBLICA` | Dirección completa, por ejemplo `https://placas.ejemplo.com` |
| `REGISTRO` | `invitacion` para empezar cerrado; después se cambia en Usuarios |
| `GOOGLE_CLIENT_ID` y, opcional, `GOOGLE_CLIENT_SECRET` | Entrar con Google |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CORREO_DE` | Recuperar la contraseña por correo |
| `ORG_QUOTA_MB`, `DISCO_LIBRE_MB` | Límite por taller y espacio libre mínimo |
| `TZ` | Zona horaria |

Sin Google o sin correo la página funciona igual.

## Primera vez

Con `compose.yml`, quita `-f compose.nginx.yml` de estos comandos.

1. Placas abiertas: `docker compose -f compose.nginx.yml exec app node server/contenido.cjs`
2. Tu cuenta: `docker compose -f compose.nginx.yml exec app node server/cuentas.cjs crear tu@correo.com "Tu nombre" "Tu taller" admin`

## Si publicas tu propia versión

- Cambia el dominio en `index.html`, `server/legal.cjs` y `server/legal-en.cjs`. Los textos legales son de Plexo Electronics: revísalos para tu caso.
- Usa otro nombre, para que nadie la confunda con el sitio original.
- La AGPL pide que ofrezcas a tus usuarios el código de tu versión.

## Respaldos

`docker compose -f compose.nginx.yml exec app node server/respaldo.cjs /datos/respaldos`

Copia el resultado **fuera del servidor** y prueba restaurarlo antes de confiar en él. Los archivos no están cifrados.
