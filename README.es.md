# 🎮 El Control Super Pro Max

Esta copia convierte celulares en mandos para jugar en **Astris** en macOS. El
flujo principal usa la app nativa de **Expo Go**: abre `Iniciar.command`, escanea
su QR y el servidor envía las teclas a Astris. Incluye una biblioteca de Mario
Kart 8 Deluxe, Smash Ultimate, Jamboree y las ediciones Hello Kitty/Sanrio Party
Land, hasta cuatro jugadores y mando adaptado o Switch clásico. Consulta
[JUGAR.md](JUGAR.md) para las instrucciones completas.

> English: [README.md](README.md)

## Requisitos y uso actual

- Mac con **Astris** instalado en `/Applications/Astris.app`.
- **Node.js** y **Expo Go** instalado en cada teléfono (iPhone o Android).
- Mac y teléfonos en la misma Wi-Fi; evita redes de invitados que aíslen los dispositivos.

1. Abre `Iniciar.command` desde la raíz del repositorio y deja la Terminal abierta.
2. Si macOS lo solicita, concede **Accesibilidad** a Terminal. Astris debe haberse
   abierto al menos una vez para crear sus preferencias.
3. Escanea el QR de la Terminal con Expo Go en cada teléfono. Elige juego, un
   slot distinto (P1–P4) y mando adaptado o clásico.
4. Carga el juego en Astris. Para apagar el servidor y Expo, usa Ctrl+C en esa Terminal.

El lanzador configura o comprueba los perfiles de Astris, levanta el servidor en
`:3003` y Expo/Metro en `:8081`. Guarda copias de preferencias y el QR en
`.runtime/`. Si cambias el código, reinicia el lanzador; si Expo muestra una
versión antigua, ejecuta `bash Iniciar.command --clear`. Más detalles y controles:
[JUGAR.md](JUGAR.md).

## Ryujinx y otros clientes

Se conserva el adaptador original para **Ryujinx**, además de los modos web y
DSU para Dolphin/Cemu. No son el flujo que inicia `Iniciar.command` en esta copia.
El setup de Ryujinx se ejecuta con `npm run ryujinx:setup`; verifica su
configuración con `npm run ryujinx:check`. Para el motion con Ryujinx consulta
[README.md](README.md) y `tools/ryujinx-build/`.

## Mapa del repositorio

- `Iniciar.command`: lanzador principal de esta copia (Astris + servidor + Expo).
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

## Desarrollo y pruebas

```bash
npm run test:controls
npm test
```

Para cambiar las asignaciones que usa Astris, revisa `server/mappings.js` y
`scripts/configure-astris.py`. La aceptación de cuatro mandos debe comprobarse
con teléfonos reales. Licencia MIT; se conserva el adaptador de Ryujinx.
