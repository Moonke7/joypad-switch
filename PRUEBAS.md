# Validación de Joypad para Eden

Anota la versión del sistema, Eden, Node.js, navegador y celular. Registra cada resultado como aprobado, fallido o pendiente. Para informar errores, elimina IP, códigos QR y rutas personales de las capturas.

## Pruebas automáticas

Desde una copia limpia del proyecto, ejecuta los siguientes comandos según tu sistema. El primer comando instala las dependencias de Eden si faltan y ejecuta las pruebas sin red. La segunda prueba necesita los puertos locales TCP 39481 y UDP 39482 libres. Usa un archivo temporal e imita cuatro mandos con botones distintos. No requiere juegos ni una instalación de Eden.

| Sistema | Pruebas sin red tras la instalación | Prueba local con sockets |
|---|---|---|
| Windows PowerShell | `.\start.bat --check` | `npm.cmd run test:eden:live` |
| Linux | `sh start.sh --check` | `npm run test:eden:live` |

En GitHub, revisa **Actions → Eden** y comprueba los resultados de ambos sistemas. Si falla la apertura de un puerto, revisa si otra instancia lo está usando o si el entorno impide abrir sockets.

## Prueba manual de Windows y Linux

- [ ] Abre Eden una vez y ciérralo. Guarda una copia independiente de tu configuración si tienes perfiles personalizados.
- [ ] Inicia el lanzador desde una carpeta con espacios. Verifica el respaldo, la asignación de P1–P4 y la aparición del QR.
- [ ] Abre Eden. Comprueba los cuatro mandos UDP antes de conectar celulares.
- [ ] Conecta Android y iPhone por la misma red privada. Verifica cruceta, botones, gatillos, ambas palancas y entradas simultáneas.
- [ ] Usa cuatro celulares a la vez. Ningún teléfono debe controlar otro puesto ni desplazar al jugador activo.
- [ ] Desconecta un celular manteniendo A. El mando debe quedar en reposo sin afectar a los demás. Reconecta y vuelve a pulsar A.
- [ ] Juega 30 minutos. Registra las desconexiones y la latencia observada en `/status`. Prueba con el PC por Ethernet si está disponible.
- [ ] Con HTTPS y permiso de sensores, activa y desactiva GIRO. Comprueba que el movimiento vuelve a reposo y siguen funcionando los botones.
- [ ] Cierra Eden y detén el servidor. Ejecuta `npm run eden:restore` y comprueba los controles iniciales y los ajustes ajenos a los mandos.
- [ ] Repite con Eden portátil definiendo `EDEN_CONFIG` según el [README](README.es.md).

La integración automática no prueba el firewall del equipo final, la detección gráfica en Eden, el comportamiento táctil del navegador ni el rendimiento de una partida.
