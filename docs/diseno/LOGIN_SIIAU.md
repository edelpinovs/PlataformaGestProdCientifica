# Login con SIIAU

Estado: **programado y apagado** (D-313). Mientras no se encienda, se entra con correo y contraseña como siempre. Origen: PR #51 (@layon-king).

## Cómo funciona

En el mismo campo se escribe el correo o el código UDG. Sin arroba, es un código.

1. La plataforma pregunta a `siiau-validate` si el código y la contraseña son correctos.
2. Busca el código en Profesores.
3. Abre la sesión de esa persona. La primera vez crea su cuenta con rol Docente.

La contraseña UDG **no se guarda** ni se registra. Si SIIAU no responde, quien tenga contraseña de la plataforma entra con su correo.

| Caso | Resultado |
| --- | --- |
| SIIAU rechaza | «El código UDG o la contraseña no coinciden.» |
| El código no está en Profesores | No entra; se pide registro a la Coordinación |
| Cuenta de Coordinación o Administración | No entra por SIIAU; usa su correo |
| Perfil desactivado | No entra |

Solo Docente, para que cambiar el código o el correo de un profesor no dé acceso a una cuenta con más permisos.

## Antes de encenderlo

- [ ] TI ofrece `https`, o autoriza por escrito `http` en la red interna: con `http` la contraseña UDG viaja sin cifrar.
- [ ] El servidor llega a SIIAU.
- [ ] Prueba con una cuenta real: la forma de las respuestas solo se ha probado simulada.
- [ ] Los códigos de Profesores son los mismos que usa SIIAU.
- [ ] Decidir si se limitan los intentos fallidos: hoy la plataforma no los limita en este camino.

## Encender en el servidor propio

Solo en el servidor propio, nunca en Vercel. En `/opt/pgpc/app.env` agrega:

- `SIIAU_VALIDATE_URL`: la dirección de `siiau-validate`.
- `SUPABASE_SECRET_KEY`: el valor de `SERVICE_ROLE_KEY` que está en `/opt/pgpc/supabase/.env`.

Después, `sudo pgpc reiniciar-app`. Para apagarlo, quita `SIIAU_VALIDATE_URL` y reinicia.
