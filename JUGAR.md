# Mandos para Astris con Expo Go

Para usar Eden con el navegador consulta [la guía de Eden](README.es.md). Este documento cubre Astris en macOS.

Esta copia parte de [mindavidev/joypad-air](https://github.com/mindavidev/joypad-air) (MIT) y adapta su app de React Native a cinco juegos instalados, con hasta cuatro celulares y controles específicos por juego. El cliente web también ofrece selector de juego y cuatro jugadores.

## Iniciar

1. Abre `Iniciar.command` en el Mac. Deja esa Terminal abierta.
2. Instala o actualiza **Expo Go** en los celulares y conecta todos a la misma Wi-Fi del Mac.
3. Escanea el QR de la Terminal en cada celular. Elige un juego de la biblioteca, un jugador distinto (**P1–P4**) y **Adaptado** o **Switch clásico**. Un jugador ocupado pide confirmación antes de reemplazar su mando. Cambiar juego aquí no inicia ni detecta automáticamente el juego cargado en Astris.
4. Carga el juego desde la biblioteca de Astris. El botón **INICIAR L + R** sirve para pasar su pantalla inicial.

El lanzador configura las asignaciones de Astris si está cerrado. Si ya está abierto, comprueba que coincidan antes de continuar; si pide cerrarlo, usa Cmd+Q y ejecuta el lanzador otra vez. Conserva una copia de sus preferencias en `.runtime/` antes de modificarlas. Terminal debe tener Accesibilidad para enviar las teclas. Al actualizar desde dos jugadores, detén también la Terminal anterior con Ctrl+C para no reutilizar un servidor antiguo.

P1–P4 tienen teclas independientes para botones, cruceta y ambos sticks. El mando clásico muestra A/B/X/Y, hombros, cruceta y sticks; el adaptado usa iconos monocromos de acción con la letra del botón físico debajo. El teclado convierte los sticks a ocho direcciones, no a una palanca analógica real. **La aceptación de cuatro mandos y de todas las teclas en Astris debe comprobarse con los teléfonos reales**; las pruebas de servidor no garantizan esa compatibilidad.

Expo Go puede pedir permiso de movimiento y acceso a la red local. En iPhone, si Expo Go pide iniciar sesión con la misma cuenta de Expo del servidor, inicia sesión en Expo Go y ejecuta `npx expo login` desde `app/` en la Terminal del Mac con esa misma cuenta. Esta copia usa **SDK 58**; no necesita compilar una APK ni una aplicación iOS propia.

## Mario Kart

- **Toda la mitad izquierda**, debajo de la barra: toca cualquier punto y desliza. El contacto inicial es el centro; al levantar ese dedo, el joystick se suelta. Otro dedo no mueve el centro.
- Los pictogramas muestran **bandera · A/Y** para acelerar, **freno · B**, **ojo · X**, **regalo · L** para objeto y **volante · R** para derrapar; debajo de cada icono aparece la letra que se envía. Los botones son independientes del joystick. Mantener A durante dos segundos fija el acelerador; B lo libera.
- **Agitar**: tres impulsos alternados usan el objeto, con una pausa de 1,2 segundos.
- **Pantalla plana**, como sobre una mesa: mantiene R para derrapar. Al levantar la pantalla hacia ti, lo suelta. Hay un margen entre activar y soltar para evitar cambios rápidos cerca del límite.
- **GIRO**: convierte el giro de volante en dirección del stick. Conserva la sensibilidad de la web. **Centrar** recalibra en la posición actual. Un dedo en el joystick tiene prioridad; al soltarlo vuelve GIRO.
- **Agitar y derrapar por inclinación funcionan con GIRO encendido o apagado.** Se pueden desactivar por perfil en ⚙.
- Al salir de la app, desconectar o abrir ajustes se sueltan los controles. Si los sensores dejan de emitir, el derrape se libera automáticamente.

El QR lleva la opción de SDK 58 que desactiva el menú de desarrollo, para que las sacudidas no lo abran. Vuelve a escanear el QR si abriste una URL antigua sin esa opción.

## Super Smash

- **Izquierda:** joystick flotante de movimiento.
- **Derecha:** cinco bloques grandes ocupan todo el ancho disponible. La fila superior (35% del área de acciones) contiene **Agarre · L** y **Escudo · ZR**; la inferior (65%) contiene **Destello · B**, **Karate · A**, **Flecha arriba · X**, de izquierda a derecha. Cada pictograma tiene debajo la letra del mando real. Todo el bloque responde al toque, no solo el icono. Se ajustan a la pantalla, sin depender de la escala de botones guardada.
- **Arriba:** **✋ Agarre · L**, **⬡ Escudo · ZR**, pausa y **INICIAR L + R**.
- Los iconos describen las asignaciones predeterminadas de Smash. Si cambias los controles dentro del juego, vuelve a los predeterminados para que coincidan.
- No se activan giro, agitar, derrape por inclinación ni acelerador fijo. Golpe y Especial pueden mantenerse simultáneamente; soltar uno no cancela el otro.
- El intercambio A/B·X/Y solo se aplica a Kart; en Smash se conservan las acciones que muestran las etiquetas.

## Super Mario Party Jamboree

- El adaptado ofrece dirección, dado/confirmar, volver/saltar y accesos a mapa/libro/cámara. Cada pictograma muestra debajo su letra física; también se puede cambiar al mando clásico desde la barra superior.
- Algunos minijuegos requieren Joy-Con físico y controles de movimiento; este mando de pantalla no puede sustituirlos. El GIRO existente solo se ofrece en Mario Kart.

## Hello Kitty Party Land y Sanrio Party Land

- Ambas ediciones usan el mismo perfil de acciones: stick para movimiento, A para interactuar/confirmar, B para saltar/volver, X para panel, Y para mapa/libro, L para cambiar cámara y R para cámara. Los iconos adaptados muestran debajo cada letra correspondiente.
- Los botones clásicos conservan la disposición y las letras de Switch. La edición Sanrio detectada es japonesa.

## Procesos y puertos

El Mac ejecuta Astris, el servidor de controles en **3003** y Expo/Metro en **8081**. La app se ejecuta en cada teléfono. La app nativa usa HTTP/WebSocket en la red local; no requiere instalar el certificado de la versión web. El servidor solo admite direcciones privadas.

El lanzador usa el modo sin vigilancia de archivos de Metro para evitar el límite de observadores de macOS durante el juego. Si modificas el código, reinicia el lanzador para servir la versión nueva. El QR también se guarda en `.runtime/Expo-QR.png`.

Si estás recibiendo una versión antigua, detén el lanzador con Ctrl+C y ejecuta `bash Iniciar.command --clear` desde la raíz para limpiar la caché de Expo.

Los sensores son opcionales. En Android, GIRO lee los sensores directamente y no necesita un permiso de **Actividad física**; Expo Go no incluye ese permiso y no hace falta para el giro. En iOS, si el sistema deniega el movimiento, toca el aviso para solicitarlo o abrir Ajustes. El área de juego usa una única superficie multitáctil: cada dedo mantiene su dirección o botón sin cancelar al otro, y las pulsaciones se ven por el cambio inmediato de color.

Los juegos NSP se guardan localmente en `juegos/mario-kart/`, excluidos de Git. Astris está instalado en `/Applications/Astris.app`. Para jugar usa únicamente el `Iniciar.command` de la raíz; Ctrl+C detiene Expo y el servidor que abrió el lanzador.

## Desarrollo y comprobaciones

Se mantiene el origen Git y las licencias del proyecto. Este fork conserva el adaptador de Ryujinx y documenta Astris como su flujo principal.

```sh
# Desde la raíz:
npm run test:controls
npm test

# Desde app/; genera paquetes JS/Hermes, no APK/IPA:
npx expo install --check
npx expo export --platform android --platform ios --output-dir ../.runtime/export
```

Las pruebas verifican centro flotante, propiedad del dedo, multitáctil, prioridad entre giro y joystick, liberación de botones, distribución de Smash, generación de perfiles de Astris sin escribir preferencias y separación de teclas de los cuatro jugadores. El smoke test conecta cuatro clientes a la vez. Las sensaciones de giro/agitado, las teclas de navegación/teclado numérico de P3/P4 y las partidas de cuatro jugadores aún deben comprobarse en Astris con los teléfonos reales.
