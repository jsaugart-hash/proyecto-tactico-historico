# Proyecto Táctico Histórico

Nombre técnico provisional. Workspace independiente de STREEKO y Madrid 1180. El PDF `docs/Documento_Maestro_Proyecto_Tactico_Historico.pdf` es la especificación de referencia.

## V01 · Villalar, 1521

[V01.4.1: árbol, LOD y tránsito lateral](docs/V01.4.1-informe-vegetacion.md)

[V01.4: acceso sur, comparativas y recorrido](docs/V01.4-informe-acceso-sur.md)

El Puente del Fierro cuenta con un tramo artístico de 150 × 150 m. El perfil de revisión permite empezar en el puente con un personaje de cada bando. [Abrir el tramo y ver la comparativa](docs/V01.1-informe-puente-del-fierro.md)

Con Node.js 24, inicia las dos salas en una terminal de Codex Web.

```bash
npm ci
E01B_PORT=3145 npm run server:v01
```

En otra terminal, inicia el cliente.

```bash
E01B_PORT=3145 npm run dev -- --port 3144
```

Abre `http://127.0.0.1:3144/?scenario=villalar` en dos pestañas del navegador de Codex Web y elige un bando distinto en cada una. La ruta raíz abre Madrid. En Villalar usa WASD, las flechas o el joystick. Las teclas **1**, **2** y **3** cambian la postura. **F** recoge o entrega la carta, **H** usa la cura y **Espacio** resuelve el encuentro ficticio a corta distancia. También hay botones táctiles. La elección A/B aparece al entregar y el atlas muestra los dos cierres desde el inicio. Tras el desenlace, ambos clientes vuelven a la entrada antes de elegir otro bando.

Para ensayar las tres rondas en poco tiempo, detén el servidor de ese puerto e inícialo con el perfil de verificación. Usa una sala libre y deja el cliente abierto en el mismo puerto.

```bash
E01B_PORT=3145 V01_PROFILE=fixture npm run server:v01
```

En una tercera terminal, ejecuta cada caso. Playwright abre dos contextos Chromium y los cierra al terminar cada ronda.

```bash
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- comuneros
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- realistas
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- sin-carta
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- carrera
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- caida
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- arte
V01_URL=http://127.0.0.1:3144/ npm run verify:v01 -- reptado
npm run test:v01
npm run measure:v01
python3 tools/v01-atlas.py
```

El perfil `fixture` acerca los puntos de entrada y entrega a la carta y acelera los avisos y el cierre. `V01_PROFILE=fast` acelera el cierre en el mapa a escala real. `V01_BELL_SECONDS`, `V01_CHOICE_SECONDS` y `V01_WARNINGS_SECONDS` permiten ajustar el toque, el plazo de elección y los siete márgenes entre reducciones. El último recibe siete números separados por comas.

- [Informe de V01](docs/V01-informe-villalar-correo-extraviado.md)
- [Plano con recorridos medidos](docs/evidence/V01/plano-recorridos.png)
- [Capturas, trazas y métricas de Villalar](docs/evidence/V01/)

## E02.1 · sigilo y visibilidad

En la terminal de Codex Web, instala las dependencias con Node.js 24 e inicia el escenario de la esquina de la plaza.

```bash
npm ci
E01B_PORT=3111 E02_SCENARIO=cover npm run server:e01b
```

En una segunda terminal inicia el cliente.

```bash
E01B_PORT=3111 npm run dev -- --port 3110
```

En una tercera terminal ejecuta la secuencia completa. Playwright abre dos contextos independientes de Chromium con WebGL 2, mueve al Viajero por las escaleras junto al muro, comprueba los datos que ve cada cliente y guarda las capturas. Deja libre la sala para que estos dos clientes ocupen los puntos de entrada del escenario.

```bash
npm run test:e021
E02_URL=http://127.0.0.1:3110/ npm run verify:e021
```

Para recorrerlo a mano, abre `http://127.0.0.1:3110/?mode=multi` primero en la pestaña A y luego en la B. A empieza frente a la esquina. Con B, mantén **W y D** para subir en el encuadre inicial y corrige con **A** o **D** para permanecer en el centro de la escalera. Sube dos o tres peldaños hasta que A deje de verte. Continúa por el tramo cubierto y vuelve a bajar hasta que A te vea de nuevo. La secuencia automatizada usa los puntos exactos y registra el cruce en ambos sentidos. Las teclas **1**, **2** y **3** cambian la postura. En **3**, el movimiento se hace reptando y soltar el control deja al Viajero tumbado.

Para comprobar el refugio bajo y la animación en terreno llano, inicia los otros escenarios en terminales separadas.

```bash
E01B_PORT=3113 E02_SCENARIO=low npm run server:e01b
E01B_PORT=3113 npm run dev -- --port 3112 --bypass-lock
E02_URL=http://127.0.0.1:3112/ npm run verify:low:e021

E01B_PORT=3123 E02_SCENARIO=pose npm run server:e01b
E01B_PORT=3123 npm run dev -- --port 3122 --bypass-lock
E02_URL=http://127.0.0.1:3122/ npm run verify:prone:e021
```

En una sala normal con 40 bots, el comando de carga de E01B mide automáticamente E02.1 con la visibilidad activada. Los ensayos históricos de E01B que requieren visibilidad global se ejecutan contra un servidor local iniciado con `E02_VISIBILITY=0`. La conexión multijugador habitual usa visibilidad autoritativa.

- [Informe de E02.1](docs/E02.1-informe-sigilo-visibilidad.md)
- [Capturas, trazas y métricas](docs/evidence/E02.1/)

## E01B · sesión multijugador

Desde la terminal del repositorio en Codex Web, con Node.js 24:

```bash
npm ci
E02_VISIBILITY=0 npm run server:e01b
```

En una segunda terminal del mismo entorno:

```bash
npm run dev -- --port 3080
```

Abre `http://127.0.0.1:3080/?mode=multi` en dos pestañas del navegador del entorno. Las dos entran en la misma sala y tienen identificadores distintos. Usa WASD, las flechas o el joystick para moverte. Cambia de postura con 1, 2 y 3 o con los botones. La URL sin parámetros abre el modo local.

Con el servidor y el cliente activos, puedes reproducir las comprobaciones en Chromium:

```bash
npm run test:e01b
npm run verify:protocol:e01b
npm run verify:e01b
CHROMIUM_BIN=/usr/bin/chromium E01A_SWIFTSHADER=1 E01A_URL=http://127.0.0.1:3080/ npm run verify:e01a
```

Para simular 180 ms de ida y vuelta, inicia el servidor con `E02_VISIBILITY=0 E01B_LATENCY_MS=180 npm run server:e01b` y ejecuta `npm run verify:latency:e01b` con el cliente activo.

Para medir 50 entidades en una sala limpia, inicia el servidor de carga en otro puerto:

```bash
E01B_PORT=3087 E01B_BOTS=40 npm run server:e01b
```

En otra terminal, inicia el cliente que conecta con ese servidor y, en una tercera, la prueba. El comando usa dos contextos Chromium y ocho clientes de red automatizados. El servidor mueve 40 bots.

```bash
E01B_PORT=3087 npm run dev -- --port 3086 --bypass-lock
E01B_SERVER=http://127.0.0.1:3087 E01B_URL=http://127.0.0.1:3086/ npm run bench:e01b
```

- [Informe de E01B](docs/E01B-informe-nucleo-autoritativo.md)
- [Evidencias de E01B](docs/evidence/E01B/)
- [ZIP portátil de E01A.7.1](entregas/E01A.7.1/Madrid-1180-E01A.7.1.zip) · [Capturas de E01A.7.1](docs/evidence/E01A.7.1/)

## Prototipo E01A.7

- [Descargar el ZIP portátil](entregas/E01A.7/Madrid-1180-E01A.7.zip)
- [Ver la comparativa de 16 m](docs/evidence/E01A.7/comparativa-16m.png)
- [Ver al Viajero y al mercader a 12 m](docs/evidence/E01A.7/04-viajero-y-mercader-12m.png)
- [Consultar el informe de rediseño](docs/E01A.7-informe-rediseño-personajes.md)

## Prototipo E01A.6

- [Descargar el ZIP portátil](entregas/E01A.6/Madrid-1180-E01A.6.zip)
- [Ver la comparativa de 16 m](docs/evidence/E01A.6/comparativa-16m.png)
- [Consultar el informe de legibilidad táctica](docs/E01A.6-informe-legibilidad-tactica.md)

## Prototipo E01A.5

El repositorio incluye la Plaza de los Oficios, las escenas editables de Blender, los originales CC0 y las evidencias del hito. La revisión artística está pendiente.

- [Descargar el prototipo portátil y las evidencias](entregas/E01A.5/)
- [Consultar el informe de integración](docs/E01A.5-informe-integracion-profesional.md)
- [Ver las comparativas y capturas](docs/evidence/E01A.5/)

Para trabajar con el código, abre `proyecto-tactico-historico.code-workspace` en Visual Studio Code. Con Node.js 24, ejecuta `npm ci` y luego `npm run dev`. Vite muestra la dirección local en la terminal.

## Referencias
- `AGENTS.md`: reglas persistentes de desarrollo.
- `docs/roadmap.md`: etapas y criterios de aceptación propuestos.
- `docs/E00-prompt-codex.md`: encargo inicial.

### V01.5 · Personajes de Villalar

[Informe y comandos de reproducción](docs/V01.5-informe-personajes.md) · [Comparativa a 16 m](docs/evidence/V01.5/comparativa-16m.jpg) · [Lámina de personajes](docs/evidence/V01.5/lamina-personajes.jpg) · [Recorrido de juego](docs/evidence/V01.5/cruce.mp4). Los dos GLB se cargan en el flujo habitual de Villalar; los editables y la procedencia están en `assets-blender/characters/`.

### V01.5.1 · Anatomía y confección

[Informe y reproducción](docs/V01.5.1-informe-personajes.md) · [Comparativa a 16 m](docs/evidence/V01.5.1/comparativa-16m.jpg) · [Lámina](docs/evidence/V01.5.1/comparativa-lamina.jpg) · [Recorrido](docs/evidence/V01.5.1/cruce.mp4). Los editables son `assets-blender/characters/{comuneros,realistas}-v0151.blend`; se cargan los GLB habituales de Villalar.

### V01.6 · Personajes Tripo

[Informe y reproducción](docs/V01.6-informe-integracion-tripo.md) · [Comparativa a 16 m](docs/evidence/V01.6/comparativa-16m.jpg) · [Recorrido](docs/evidence/V01.6/cruce.mp4).
