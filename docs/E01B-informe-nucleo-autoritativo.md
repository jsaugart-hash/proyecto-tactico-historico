# E01B · Núcleo multijugador autoritativo de Madrid, 1180

El trabajo parte de `90d55d81ebd6eee611c05e24048c2edc777a2256`, la cabecera de `main` al iniciar el hito. El modo multijugador usa una sala de la Plaza de los Oficios y conserva el modo local en la URL raíz. Los clientes usan el Viajero de E01A.7.1, el aro distingue al jugador local y el mercader permanece en la plaza como figura ambiental.

## Especificación y simulación

El roadmap pide 50 entidades sin fijar la composición. Para la prueba se adoptó la composición de la fase 1 del PDF maestro, con 10 participantes de red y 40 bots. Dos participantes ejecutan el cliente Three.js en Chromium y ocho simulan sus entradas mediante el SDK. Los bots del ensayo siguen direcciones y cambios de postura deterministas.

| Postura | Identificador | Altura de colisión | Velocidad base |
| --- | ---: | ---: | ---: |
| De pie | 0 | 1,80 m | 4,5 m/s |
| Agachado | 1 | 1,10 m | 2,9 m/s |
| Tumbado | 2 | 0,40 m | 1,6 m/s |

Las velocidades son las del documento maestro. La magnitud del joystick ajusta la velocidad base de forma proporcional. En multijugador se alcanza el máximo de pie con la entrada completa. El control de carrera del prototipo local se conserva para ese modo.

Node.js 24 ejecuta una sala Colyseus 0.18 y Rapier 0.21 WASM consulta los obstáculos extraídos de los dos GLB de colisión. Las reglas compartidas resuelven apoyo del terreno, límite del recinto, deslizamiento lateral y peldaños de hasta 27 cm. Rapier comprueba el volumen cilíndrico según la postura pedida. Si falta espacio se conserva la postura vigente. Se usan obstáculos estáticos y esta sala permite que los jugadores se crucen entre sí.

## Protocolo 1

La sesión fija se crea al iniciar el servidor en loopback. Vite sirve HTTP y WebSocket del juego por el mismo origen con el prefijo `/e01b`. Colyseus admite la entrada por el identificador de esa sala. Al cerrar el cliente se retira su entidad. Al abrir otra sesión se crea un identificador nuevo.

El cliente envía `intent { seq, x, z, stance }`. Las componentes representan una dirección de movimiento sobre el plano XZ limitada al círculo unitario. El servidor valida el formato exacto, el rango y la secuencia creciente. Colyseus limita los mensajes a 45 por segundo y el transporte limita cada carga a 512 bytes. Cada actor consume como máximo un comando por paso. Se guardan hasta ocho comandos por jugador y, cuando se desborda la cola, se descarta el más antiguo. Un tick sin entrada deja al personaje quieto.

La sala usa un paso fijo de 50 ms según el reloj monotónico. Recupera hasta cuatro pasos por llamada y contabiliza retrasos mayores como pasos omitidos. Los diffs de Colyseus se envían a intervalos de 50 ms e incluyen tick, posiciones, giro, postura, movimiento y último número de comando aplicado. La versión 1 comparte solo los campos necesarios para el movimiento de este hito.

## Cliente Three.js

El cliente ejecuta una predicción de cada intención local con las reglas compartidas. Al llegar un estado autoritativo, vuelve a esa posición y reproduce los comandos pendientes a partir del último confirmado. La cámara sigue esa posición predicha. Para jugadores remotos, interpola posición y giro con un búfer objetivo de tres ticks. Si se agotan las muestras, sostiene la pose más reciente. La escena dibuja hasta 13 jugadores remotos elegidos por cercanía a la cámara, además del jugador local y el mercader.

Las posturas remotas y los clips parten del estado autoritativo. De pie se usan `Idle_Stand` y `Run`. Agachado se reduce la altura visual del modelo y se reutiliza `Walk` para avanzar. Tumbado se inclina el modelo hasta la horizontal manteniendo la raíz a la altura de los pies. Agachado y tumbado son representaciones provisionales. Quedan pendientes `Crouch_Idle`, `Crouch_Walk`, `Prone_Idle`, `Prone_Crawl` y el ajuste visual del torso y las piernas al arrastrarse por pendientes.

## Comprobaciones de red y colisión

Las pruebas unitarias comprueban los límites del protocolo, el orden de las entradas, las tres velocidades, el espacio necesario para ponerse de pie, el muro, los peldaños y los límites del recinto. Una conexión real por WebSocket confirmó que la postura inválida, la secuencia repetida y la posición inyectada dejaron intacto el estado del jugador. [Pruebas unitarias](evidence/E01B/unitarias.txt) · [Prueba por WebSocket](evidence/E01B/protocolo.json)

En dos contextos independientes de Chromium con WebGL 2, A y B observaron el movimiento y las tres posturas del otro. A se movió con teclado y B con el joystick táctil emulado. El actor A subió hasta 1,02 m y B vio esa altura aplicada al modelo. El obstáculo del mercado detuvo a B al intentar atravesarlo. Al cerrar B, A dejó de recibirlo y dibujarlo. La nueva sesión de B apareció una sola vez con otro identificador. [Capturas de las tres posturas en A y B](evidence/E01B/posturas-dos-clientes.jpg) · [Registro de los clientes](evidence/E01B/dos-clientes.json) · [Escalones](evidence/E01B/A-escalones.png) · [Muro](evidence/E01B/B-muro.png) · [Desconexión](evidence/E01B/A-tras-desconexion.png) · [Reentrada](evidence/E01B/A-tras-reentrada.png)

## Carga de 50 entidades

Durante 59,969 s se observaron 1.200 ticks con las 50 entidades conectadas y desplazamiento en cada una de ellas. El servidor ejecutó **19,994 Hz efectivos** con Node.js 24.22.3 en AMD EPYC 9V74.

| Métrica del servidor | Resultado |
| --- | ---: |
| Simulación por tick, media | 3,60 ms |
| Simulación por tick, percentil 95 | 9,00 ms |
| Simulación por tick, máximo | 48,88 ms |
| Ticks por encima de 50 ms | 0 |
| Pasos omitidos durante la muestra | 0 |

El tiempo de simulación incluye movimiento y actualización del estado de los 50 actores. La frecuencia se calcula sobre el tiempo de pared entre el primer y último tick de la ventana y refleja también la carga de red y del entorno. Colyseus emite sus diffs fuera del cronómetro de simulación. Los clientes Chromium 156 midieron por separado 1,74 y 1,73 FPS en calidad Baja, con WebGL 2 sobre ANGLE Vulkan y SwiftShader por software. El lienzo fue de 576 × 324 en un viewport de 800 × 450. [Métricas completas de servidor y clientes](evidence/E01B/carga-50.json)

Pasó `npm run verify:e01a` en Chromium con WebGL 2. La regresión cubrió el modo local, el teclado, los controles táctiles emulados, los clips, el seguimiento de cámara, la cubierta de la posada y las colisiones. [Regresión del modo local](evidence/E01B/regresion-e01a.json)

## Latencia y comprobaciones pendientes

Con 180 ms de ida y vuelta simulados en el transporte de Colyseus, se enviaron doce intenciones, seis en cada sentido. La primera posición predicha se registró a 486 ms del inicio de la secuencia y la primera confirmación a 1.985 ms. Tras confirmar las entradas, la posición predicha coincidió con la del servidor y el otro cliente llegó a menos de 1,5 cm de esa posición. La prueba comprobó la interpolación de un punto medio entre dos estados recibidos con movimiento. Los tiempos incluyen la cadencia de ejecución de Chromium sobre SwiftShader. Esta secuencia produjo cero correcciones de posición superiores a 1 mm. [Traza de latencia e interpolación](evidence/E01B/latencia.json) · [Cliente A](evidence/E01B/latencia-A.png) · [Cliente B](evidence/E01B/latencia-B.png)

Queda por medir la respuesta visual en un dispositivo móvil físico y sustituir las posturas provisionales por las animaciones indicadas. Tampoco se midió una recuperación tras pérdida de conectividad prolongada. La prueba de bajas y reentradas cubrió el cierre de un contexto y la apertura de otro.
