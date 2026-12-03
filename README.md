# Proyecto Táctico Histórico

Nombre técnico provisional. Workspace independiente de STREEKO y Madrid 1180. El PDF `docs/Documento_Maestro_Proyecto_Tactico_Historico.pdf` es la especificación de referencia.

## E01B · sesión multijugador

Desde la terminal del repositorio en Codex Web, con Node.js 24:

```bash
npm ci
npm run server:e01b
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

Para simular 180 ms de ida y vuelta, inicia el servidor con `E01B_LATENCY_MS=180 npm run server:e01b` y ejecuta `npm run verify:latency:e01b` con el cliente activo.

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
