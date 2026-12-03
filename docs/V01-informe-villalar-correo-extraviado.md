# V01 · Villalar, 1521

El prototipo parte de `2dc461ad4d4a59908164933b3abb92f04bd858b8`. Villalar usa una sala de Colyseus y un escenario Three.js propios. El cliente conserva la cámara táctica, el esquema de movimiento, el rig animado y la visibilidad por observador ensayados en Madrid. El selector de escenario está en el cliente y las dos salas se levantan en el mismo proceso.

## Lectura del plano V2

El terreno usa coordenadas locales en metros, 2.000 de este a oeste y 3.000 de sur a norte. El acceso a Villalar está al sur, el Hornija limita el corredor occidental y el arroyo de los Molinos divide el sector norte. Las polilíneas reproducen el trazado del esquema aportado. El relieve, el caserío, los vados del Hornija y los obstáculos son provisionales. El Puente del Fierro representa el paso común del V2. La posición histórica exacta de cauces, edificios y puente queda pendiente de georreferenciar.

El puente está en (1.150, 2.050) y los cierres A y B en (1.150, 2.250) y (1.195, 2.250). Ambos quedan señalados desde el inicio y están unidos por 45 m transitables en la orilla norte. El cauce impide atravesarlo fuera del paso en el corredor de misión. Dos vados provisionales conectan el terreno al oeste del Hornija. Las superficies de agua tienen colisión de movimiento y los edificios y muretes participan además en los rayos de oclusión.

Los comuneros llevan un paño granate asimétrico. Los realistas llevan un manto azul claro sobre ambos hombros. Las dos apariencias son provisionales y usan el mismo esqueleto y las transiciones de E02.1. El servidor aplica las velocidades de 4,5 m/s, 2,9 m/s y 1,6 m/s para pie, agachado y tumbado. La cámara y el zoom son locales. El atlas dibuja únicamente las entidades que el servidor envía a ese cliente.

## Recorridos medidos

Se recorrieron los tramos completos con el movimiento de pie del servidor, Rapier y pasos de 50 ms, a escala real. Estos tiempos se obtuvieron avanzando la simulación sin espera de pared ni tiempo de interacción. Los valores del esquema se redondean al segundo.

| Tramo | Comuneros | Realistas |
| --- | ---: | ---: |
| Salida → carta | 748,47 m · 2:46,35 | 733,48 m · 2:43,00 |
| Carta → entrega | 348,99 m · 1:18,65 | 345,54 m · 1:16,90 |
| Entrega → cierre A | 731,84 m · 2:42,70 | 703,55 m · 2:36,40 |
| Tramo A → B | 45 m · 0:10,00 | 45 m · 0:10,00 |
| Total a A | 6:47,70 | 6:36,30 |
| Total a B | 6:57,70 | 6:46,30 |

Las rutas directas se unen en el acceso sur, 150 m antes del puente. A cadencia de pie llegan al tramo común con unos 11,4 s de separación desde la salida. El tramo delimitado del puente tomó 4,45 s por bando, con 0 s de espera por geometría. La capacidad del cruce bajo disputa humana sigue pendiente. Si concentra los encuentros demasiado pronto, el siguiente paso de diseño sería ensayar un vado del arroyo al este, cerca de (1.500, 2.100), y medir su desvío y exposición desde ambas entregas. [Plano medido](evidence/V01/plano-recorridos.png) · [Tiempos, rutas y cálculo de márgenes](evidence/V01/recorridos.json)

## Carta, elección y victoria

El servidor mantiene una sola carta con tres estados, en tierra, portada o entregada. Aplica en orden de llegada las recogidas válidas de un mismo tick. Al caer o desconectarse el portador, la carta se deposita en su última posición transitable, con la ubicación inicial como reserva. Si los dos bandos siguen en juego, cualquiera puede recuperarla. El aviso público comparte el estado de la misión. Las coordenadas de la carta solo se envían mientras está en tierra y la posesión se comunica al portador.

La primera entrega válida cambia el estado común y concede una cura individual a cada aliado vivo. Cura hasta 30 puntos sobre un máximo de 100 y consume el uso al aplicarse. La elección A/B es única para el bando que entrega antes de fijarse el destino. Si llega el toque sin entrega o vence el plazo de elección, se anuncia un destino automático. El alternador A/B depende del número de ronda y permite repetir las pruebas. Una entrega tardía puede conceder la cura mientras la carta siga pendiente y el destino ya fijado sigue activo.

La ronda termina al faltar jugadores vivos en un bando. Dos eliminaciones definitivas en el mismo tick producen empate. El cierre reduce progresivamente el radio y consume resistencia fuera del área. La última reducción elimina todo el suelo seguro, incluso en el centro seleccionado. El resultado depende del agotamiento o de la eliminación de los actores. El botón de encuentro aplica una interacción ficticia de alcance corto y el servidor resuelve sus efectos en el mismo tick que el cierre. En este prototipo los actores comparten espacio y la resistencia gastada se conserva al volver al área.

El perfil normal avisa del toque a los 300 s de partida y da 30 s para responder a una elección abierta. Los siete radios sucesivos son 1.550, 1.000, 560, 260, 100, 30 y 0 m. Para cada centro se midió el peor trayecto entre el área vigente y un punto transitable de la siguiente con una malla de 50 m, pasos explícitos por los vados y puente, y obstáculos expandidos por el radio del actor. Los márgenes usan el peor de A/B, un 25 % adicional y 22 s de aviso. La última reducción tiene 15 s de aviso. Ese cálculo da 319, 306, 323, 139, 130, 47 y 15 s en el perfil normal. Conviene estudiar esos márgenes conservadores con participantes humanos antes del arte definitivo.

## Rondas verificadas en Chromium

Se usaron dos contextos independientes con WebGL 2. El perfil de ensayo acerca los puntos de entrada y entrega a la carta. Conserva velocidades, alturas, alcance de interacción y filtrado. La prueba sin carta utilizó el mismo perfil con toque adelantado a 36 s. Pasar desde cada salida real a la carta y el puente se midió por separado con la simulación del mapa completo.

| Caso | Misión | Desenlace |
| --- | --- | --- |
| Primera entrega comunera | Elección A y cura de 60 a 90 HP | Victoria comunera por encuentro antes del toque |
| Primera entrega realista | Elección B y cura de 60 a 90 HP | Victoria realista por encuentro antes del toque |
| Nadie recoge la carta | Destino automático, carta en tierra | Empate por agotamiento en el mismo tick |

Al pulsar la cura por segunda vez, la salud siguió en 90 y la resistencia quedó intacta. Las pruebas unitarias verificaron la concesión a los aliados vivos, el tope de 100 HP y la recogida tras la caída del portador cuando ambos bandos siguen en juego. En Chromium, la recogida desde dos clientes produjo un solo portador y su desconexión dejó la carta en suelo transitable. [Ronda comunera](evidence/V01/ronda-comuneros.jpg) · [Ronda realista](evidence/V01/ronda-realistas.jpg) · [Ronda sin carta](evidence/V01/ronda-sin-carta.jpg) · [Recogida y desconexión](evidence/V01/carrera.json) · [Pruebas de simulación](evidence/V01/unitarias.txt)

Durante el cierre acelerado se midieron 118 ticks en 5,87 s con **19,94 Hz efectivos**, un **P95 de 0,60 ms**, cero ticks por encima de 50 ms y cero pasos omitidos. Los FPS se midieron aparte en Chromium 156 con ANGLE Vulkan sobre SwiftShader por software. Las dos sesiones de escritorio registraron 5,25 y 5,93 FPS en la muestra de esa ronda. [Traza y métricas de cierre](evidence/V01/sin-carta.json)

La caída del portador también se reprodujo entre dos navegadores. La carta quedó en la posición del realista derrotado y los comuneros ganaron antes del toque con la misión sin entregar. La prueba de visibilidad dejó al portador comunero fuera de la vista realista. Ese cliente recibió el estado «portada» y solo su actor. [Caída antes del toque](evidence/V01/caida.json) · [Traza del portador oculto y de los cambios de cámara](evidence/V01/arte.json)

A 16 m se compararon el paño granate y el manto azul de pie, desde un giro posterior y durante el reptado. Un cliente usó el teclado y el otro arrastró el joystick con emulación táctil de Chromium en paisaje. Ambos rigs reprodujeron `Prone_Crawl` boca abajo y volvieron a `Prone_Idle` al soltar el control. En la muestra de reptado, los clientes registraron 42 y 51 draw calls, 23.154 y 22.894 triángulos por cuadro y 25,6 y 23,2 MB de heap JavaScript, respectivamente. [Vistas de ambos bandos](evidence/V01/aspectos-bandos.jpg) · [Traza del reptado](evidence/V01/reptado.json)

## Antes de producir las diez skins

Quedan por ensayar el tráfico de jugadores humanos en el puente, la ventaja de llegada de 11,4 s, la necesidad de un vado alternativo en el arroyo y el ritmo de los siete márgenes en una ronda a escala completa. La calzada, los muretes y el relieve del terreno deberán revisarse tras georreferenciar el plano. Falta validar en móviles físicos el manejo táctil, los FPS y la lectura de los distintivos sobre el terreno definitivo. Las mediciones táctiles de esta entrega son emuladas.

## Compatibilidad con Madrid

El arranque con el perfil normal conectó una sesión de Madrid y dos de Villalar por WebSocket al mismo proceso. Villalar devolvió los puntos de salida del V2 y la carta en tierra, con un conjunto de entidades propio por cliente. [Comprobación de arranque a escala real](evidence/V01/arranque-escala-real.json)

Las regresiones se ejecutaron con Chromium y WebGL 2. E01A pasó el arranque y los controles de la Plaza de los Oficios. E01B pasó el intercambio de movimiento y posturas, muro, escalones, desconexión y reentrada, además de la interpolación y convergencia con 180 ms de latencia simulada. La prueba de protocolo rechazó posturas inválidas, secuencias repetidas y posiciones aportadas por el cliente. E02.1 reprodujo la pérdida de visibilidad tras el muro, el reptado oculto y la reaparición con el estado más reciente, además de la invariancia del filtrado ante cambios de cámara. [E01A](evidence/V01/regresiones/e01a.json) · [E01B, dos clientes](evidence/V01/regresiones/e01b/dos-clientes.json) · [E01B, latencia](evidence/V01/regresiones/e01b/latencia.json) · [E01B, protocolo](evidence/V01/regresiones/e01b-protocolo.json) · [E02.1](evidence/V01/regresiones/e021/traza-observadores.json)

`npm run build`, `npm run test:v01`, `npm run test:e01b` y `npm run test:e021` terminaron correctamente. Las pruebas de simulación y visibilidad se guardaron junto a las trazas. [V01](evidence/V01/unitarias.txt) · [E01B](evidence/V01/regresiones/e01b-unitarias.txt) · [E02.1](evidence/V01/regresiones/e021-unitarias.txt)
