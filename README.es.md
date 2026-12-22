# Joypad para Eden

[English](README.md) · [Pruebas antes de publicar](PRUEBAS.md) · [Guía de Astris](JUGAR.md)

Usa hasta cuatro celulares como mandos de Nintendo Switch en Eden. El navegador envía los controles por WebSocket al PC. El servidor local los entrega a Eden mediante DSU. Cada jugador tiene dos palancas analógicas, cruceta, botones y gatillos. El diseño de Eden es el mando clásico.

| Plataforma | Estado |
|---|---|
| CachyOS Linux y Eden 0.2.1 | Conexión y controles probados con Android e iOS |
| Windows | Soporte preliminar. Falta validar una partida en Windows real |
| Cuatro jugadores y GIRO | Cuatro puestos implementados. Falta la prueba simultánea con cuatro celulares y sensores |

## Inicio rápido

Instala [Node.js 24 con npm](https://nodejs.org/) y Eden. Abre Eden una vez para generar su configuración y ciérralo. Descarga el proyecto y descomprime el ZIP o clona el repositorio. Conecta el PC y los celulares a la misma red privada. El PC puede usar Ethernet.

**El primer arranque modifica los controles globales P1–P4 de Eden** y guarda un respaldo. El lanzador instala las dependencias con `npm ci --omit=optional` si faltan. Necesitarás Internet para descargarlas. El celular solo necesita el navegador.

### Windows

1. Abre la carpeta del proyecto y haz doble clic en `start.bat`. Desde PowerShell puedes usar `.\start.bat`.
2. Si Windows solicita permiso de red para Node.js, permite únicamente la red privada de confianza.
3. Si el sistema no encuentra Node.js, vuelve a abrir la terminal después de instalarlo. En PowerShell puedes usar `npm.cmd` en los comandos de esta guía.

### Linux

Desde la carpeta del proyecto ejecuta `./start.sh`. Si el ZIP no conserva permisos de ejecución, usa `sh start.sh`.

### Conectar y jugar

1. Espera el mensaje de asignación de P1–P4 y abre Eden. Deja la terminal abierta.
2. Escanea el QR que coincida con la IP local del PC. Si hay varios, elige Wi-Fi o Ethernet. También puedes escribir esa URL en Chrome o Safari.
3. Gira el celular y selecciona un puesto libre. En Eden, P1, P2, P3 y P4 corresponden a **UDP Controller 0, 1, 2 y 3**. Los cuatro mandos siguen visibles al desconectar un teléfono.
4. Prueba A y ambas palancas en los controles de Eden. Para terminar pulsa Ctrl+C en la terminal.

El servidor escucha en las interfaces IPv4 del PC y no exige contraseña. Úsalo solo en redes de confianza. El puerto web comienza en TCP 3001 y puede cambiar si está ocupado. DSU usa exclusivamente `127.0.0.1:26760` en el PC. No abras puertos del router.

## Configuración y restauración

El servidor busca `~/.config/eden/qt-config.ini` en Linux (respeta `XDG_CONFIG_HOME`). En Windows prueba `%APPDATA%\eden\config\qt-config.ini` y `%APPDATA%\eden\qt-config.ini`. Si hay dos archivos o usas Eden portátil, indica el archivo exacto antes de arrancar. Ejemplo en PowerShell:

```powershell
$env:EDEN_CONFIG = 'D:\Mis juegos\Eden\user\config\qt-config.ini'
.\start.bat
```

El primer cambio guarda `qt-config.ini.joypad-backup` junto al archivo. Los cambios persisten al salir. Para recuperar los controles y el servidor UDP originales, cierra Eden y Joypad y ejecuta `npm run eden:restore` con la misma ruta. El resto de los ajustes actuales se conserva. Si vuelves a iniciar Joypad se aplicarán de nuevo los controles UDP.

Para omitir la configuración automática usa `EDEN_AUTO_CONFIG=0 ./start.sh` en Linux o define `$env:EDEN_AUTO_CONFIG = '0'` antes de lanzar el BAT en PowerShell. En Eden activa **Enable UDP controllers**, agrega el servidor local y asigna un Pro Controller por jugador.

## Diagnóstico

| Síntoma | Qué comprobar |
|---|---|
| El QR no abre | Usa la URL de la interfaz correcta. Revisa el firewall y evita redes de invitados con aislamiento. |
| IP no privada | Prueba el QR de la red local en lugar del de Tailscale. Solo si identificaste el teléfono, agrega su IPv4 exacta a `EDEN_PHONE_IPS`. Separa varios teléfonos con comas. |
| Aparece Keyboard | Cierra Eden y reinicia el servidor. Comprueba la ruta del INI y el mensaje de asignación. |
| Puerto UDP ocupado | Cierra el otro servidor DSU o define `DSU_PORT` antes de iniciar. |
| Tirones o desconexiones | Abre `/status` en la URL del QR. Revisa `players`, `rttMs`, `heldButtons`, `axes` y `dsu.subscribers`. Tras 1,5 s sin respuesta los controles vuelven a reposo. Tras 5 s se cierra la conexión y el navegador reintenta. |
| GIRO no funciona | Requiere permiso de sensores y HTTPS de confianza para la IP del PC. Define `TLS_KEY_FILE`, `TLS_CERT_FILE` y `TLS_CA_FILE` antes de iniciar. Esta última ruta debe apuntar solo al certificado público de la CA. |

## Desarrollo

`npm ci --omit=optional` instala el servidor de Eden. `npm run eden` lo inicia. Ejecuta `npm run test:eden` para las pruebas sin red y `npm run test:eden:live` para la prueba local HTTP, WebSocket y DSU. Esta última usa una configuración temporal. GitHub Actions ejecuta ambas en Windows y Linux si está habilitado.

## Otros modos del proyecto original

El proyecto conserva la integración de Astris en macOS con Expo Go y los perfiles de cinco juegos. Sigue [JUGAR.md](JUGAR.md) y utiliza `npm ci --include=optional` para instalar también el teclado nativo.

## Ryujinx y otros clientes

Se conserva el adaptador original para **Ryujinx**, además de los modos web y
DSU para Dolphin/Cemu. No son el flujo que inicia `Iniciar.command` en esta copia.
El setup de Ryujinx se ejecuta con `npm run ryujinx:setup`; verifica su
configuración con `npm run ryujinx:check`. Para el motion con Ryujinx consulta
[README.md](README.md) y `tools/ryujinx-build/`.

## Mapa del repositorio

- `start.sh`, `start.bat` y `server/eden.js` inician el servidor de Eden y mantienen cuatro mandos.
- `server/eden-config.js` y `tools/eden-restore.mjs` gestionan la configuración y su respaldo.
- `.github/workflows/eden.yml` y `PRUEBAS.md` cubren las pruebas automáticas y manuales.
- `Iniciar.command`: lanzador de macOS (Astris + servidor + Expo).
- `JUGAR.md`: pasos de juego y controles de los cinco juegos disponibles.
- `app/`: cliente nativo Expo que corre en los teléfonos.
- `server/`: servidor Node, conexión de clientes, mapeos y protocolo DSU.
- `public/`: cliente web/PWA y panel `/setup`.
- `scripts/`: configuración de Astris y QR para Expo.
- `tools/`: adaptadores y utilidades, incluido setup/build de Ryujinx.
- `tests/`: pruebas automatizadas de controles, perfiles y servidor.
- `juegos/`: archivos locales del usuario; están excluidos de Git, no subirlos.
- `.runtime/` y `.cache/`: datos temporales locales excluidos de Git.
- `install.sh`, `mandos.command`: instalador y lanzador heredados; no los usa
  `Iniciar.command`.
- `README.md` / `README.es.md`: guías general en inglés y en español.

## Créditos y licencia

Basado en [Moonke7/joypad-switch](https://github.com/Moonke7/joypad-switch) · [mindavidev/joypad-air](https://github.com/mindavidev/joypad-air) · [MIT](LICENSE)
