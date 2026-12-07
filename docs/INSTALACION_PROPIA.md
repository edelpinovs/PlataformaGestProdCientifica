# Instalación en un servidor propio

Instala la plataforma completa (aplicación, base de datos, usuarios y archivos) en un servidor Linux. El análisis previo está en [migracion-vercel.md](migracion-vercel.md) y el trabajo se sigue en el [#496](https://github.com/edelpinovs/PlataformaGestProdCientifica/issues/496).

El equipo aprobó el cambio (D-312). Producción sigue en Vercel y Supabase hasta el cambio definitivo; instalar o copiar datos no los modifica.

## Requisitos

- Ubuntu o Debian limpio, con acceso `sudo`. Recomendado: 4 núcleos, 8 GB de memoria y 40 GB de disco.
- Puertos 80 y 443 libres.
- Salida a internet (GitHub, Docker Hub, npm, Google Fonts y las fuentes del escaneo).

## Instalar

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/edelpinovs/PlataformaGestProdCientifica.git /opt/pgpc-app
sudo bash /opt/pgpc-app/deploy/instalar.sh
```

El instalador pregunta tres cosas:

| Pregunta | Qué responder |
|---|---|
| Dominio o IP | El nombre con que se entrará, sin `https://`. Sin dominio, la IP del servidor. |
| Certificado | `interno` (sin dominio; el navegador avisa hasta instalar `/opt/pgpc/certs/ca.crt`), `auto` (Let's Encrypt; exige dominio público) o `archivo` (copia antes `cert.pem` y `key.pem` a `/opt/pgpc/certs/`). |
| Correo del primer administrador | Déjalo vacío si vas a copiar los datos actuales. |

Genera claves nuevas en cada servidor. Quedan en `/opt/pgpc/app.env` y `/opt/pgpc/supabase/.env`: guarda una copia en un gestor de contraseñas.

## Copiar los datos actuales

Copia base de datos, usuarios (conservan su contraseña) y archivos. El origen solo se lee.

1. Avisa que no se capture nada mientras dura la copia.
2. Comprueba que el servidor tiene la misma versión que producción: `sudo pgpc actualizar`.
3. Fuera del repositorio, copia la plantilla y llénala:
   ```bash
   sudo cp /opt/pgpc-app/deploy/origen.env.ejemplo /root/origen.env
   sudo nano /root/origen.env
   ```
4. `sudo pgpc migrar-datos /root/origen.env` (con `--reemplazar` si la instalación ya tenía usuarios: los sustituye).
5. Pon en `/opt/pgpc/app.env` la misma `SCOPUS_CLAVE_MAESTRA` que tiene Vercel y las demás claves del escaneo; después, `sudo pgpc reiniciar-app`.
6. Borra el archivo: `sudo rm /root/origen.env`.

Las personas tendrán que iniciar sesión de nuevo. Los enlaces de invitación generados antes dejan de servir.

## Uso diario

| Orden | Qué hace |
|---|---|
| `sudo pgpc estado` | Servicios y versión instalada. |
| `sudo pgpc registros app` | Registros de un servicio. |
| `sudo pgpc actualizar` | Trae `main`, compila, respalda, aplica migraciones y reinicia. |
| `sudo pgpc respaldar` | Copia completa en `/opt/pgpc/respaldos` (se conservan 14). |
| `sudo pgpc restaurar <archivo>` | Vuelve a ese momento, con su versión del código. Es la forma de revertir. |
| `sudo pgpc admin <correo>` | Crea o promueve un administrador. |
| `sudo pgpc invitar <correo> <rol>` | Enlace de acceso. |

- Hay un respaldo automático a las 3:00. **El sitio se detiene un momento** mientras se hace.
- No respaldes ni actualices con un escaneo o una carga en curso.
- **Los respaldos quedan en el mismo servidor y contienen datos y claves.** Cópialos cifrados a otro equipo.

El panel de Supabase solo se abre desde el servidor. Para usarlo: `ssh -L 3001:127.0.0.1:3001 usuario@servidor` y entra a `http://localhost:3001`.

## Mover a otro servidor

En el actual, `sudo pgpc respaldar` y copia el archivo al nuevo. En el nuevo:

```bash
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/edelpinovs/PlataformaGestProdCientifica.git /opt/pgpc-app
sudo env RESPALDO=/root/pgpc-AAAAMMDD-HHMMSS.tar.gz bash /opt/pgpc-app/deploy/instalar.sh
```

El respaldo conserva el dominio anterior: apunta ese nombre al servidor nuevo. Cambiar de dominio o de IP todavía no está automatizado.

## Qué queda fuera

- Envío de correos (SMTP): la plataforma genera enlaces sin enviarlos.
- Vista previa por PR y despliegue automático, que hoy da Vercel.
- Monitoreo, actualizaciones del sistema operativo y cortafuegos del servidor.
- Actualizar Supabase: la versión está fijada en `deploy/comunes.sh` y cambiarla necesita su propia prueba.
