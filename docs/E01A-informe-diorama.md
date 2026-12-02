# E01A — Diorama táctico de Madrid, 1180

**Estado:** prototipo entregado para evaluación artística. El recinto es una aproximación visual inspirada en Madrid de finales del siglo XII. E01B queda pendiente.

## Resumen ejecutivo

El cliente ejecuta un recinto medieval de **60 × 60 m** con siete edificios, mercado, fortificaciones y una posada visitable. Se puede dirigir al viajero, seguirlo con una cámara ortográfica, girar y acercar la vista, mostrar el interior de la posada y alternar tres niveles gráficos. La entrega conserva las fuentes editables de Blender, sus generadores en Python y los GLB que usa el cliente.

La escala y las animaciones se comprobaron en la compilación de producción. Chromium en este entorno usa **SwiftShader**, que ejecuta los gráficos por CPU. Las mediciones están separadas de cualquier validación en GPU o teléfono. La calidad artística se somete a valoración con el conjunto de evidencias.

## Ejecutar el prototipo

Desde la raíz, con Node.js 24 LTS:

```bash
npm ci
npm run dev
```

En la misma máquina, abrir `http://127.0.0.1:3000/`. El servidor queda limitado a loopback. Para probar el arte se pueden añadir `?view=overview`, `?view=market`, `?view=alley`, `?view=wall`, `?view=character`, `?view=interior` o `?view=crowd` a la URL. Los GLB están incluidos y permiten arrancar con Node y un navegador WebGL 2.

- **Movimiento:** WASD o flechas. Mantener Mayús para correr. En pantalla táctil, arrastrar el control circular. El movimiento se orienta a la cámara.
- **Cámara:** arrastrar el escenario, pulsar Q/E o usar los botones de giro. Ajustar el zoom con rueda o con −/+. **Táctica** sigue al viajero y **General** encuadra el recinto.
- **Posada:** desde el mercado, buscar el edificio con chimenea y porche situado al este. La entrada practicable da al sur. Al entrar en vista táctica se oculta la cubierta; el botón **Cubierta** o R permite control manual. Volver a **Táctica** restablece el modo automático.
- **Calidad:** Baja usa superficies Lambert con las mismas texturas, escala hasta 0.72× y prescinde de sombras proyectadas. Media usa PBR y mapa de sombras de 1024 a DPR máximo 1. Alta usa PBR y mapa de 2048 a DPR máximo 1.5. **Métricas** muestra FPS, p95 de fotograma, envíos y triángulos.

## Arquitectura

| Pieza | Implementación |
|---|---|
| `assets-blender/scripts/` | Geometría modular, materiales procedurales originales, urbanismo, rig, animaciones, exportador y configuración del render de referencia. Se usa una semilla fija para el aspecto del recinto. |
| `assets-blender/environments/recinto-1180.blend` | Fuente métrica con siete colecciones de edificios marcadas como activos y origen de instancia en cada emplazamiento. La malla de colisión tiene su propia colección. El render de referencia usa la cámara guardada. |
| `assets-blender/characters/viajero.blend` | Malla humana modelada por secciones de contorno, vinculada por pesos a un esqueleto. Incluye indumentaria, rostro, botas, broche, cinturón y bolsa. Conserva los cuatro sockets previstos y tres pistas de animación. |
| `client/public/assets/e01a/` | GLB independientes para recinto visual, recinto de colisión y viajero. El visual y el viajero usan Meshopt. El GLB físico conserva geometría sencilla y carece de texturas. |
| `client/engine/` | Carga de GLB, cámara ortográfica, luces y sombras estáticas, mezcla de clips y movimiento local de muestra. El movimiento emplea las cajas del GLB físico, con pasos subdivididos, deslizamiento lateral y alturas para escaleras. |
| `client/ui/` y `client/main.ts` | Teclado, puntero, tacto, selector de perfil, cubierta, plano construido a partir de colisiones y entrada del cliente. El render y las colisiones quedan desacoplados para una futura autoridad de servidor. |
| `tools/` | Optimización Meshopt y automatización de Chromium para verificación, captura y medición. |

Las mallas se generan en Blender con 1 unidad = 1 m y se exportan como GLB +Y Up. La transformación de coordenadas es `(x, y, z) → (x, z, −y)`. El mapa visual y el físico comparten origen. La prueba web carga ambos y recorre elementos cuya posición depende de esa transformación, como la puerta sur, la posada al este y la escalera al norte de la plaza.

## Inventario y procedencia

| Grupo | Activos |
|---|---|
| Edificios | Curtiduría con cubierta de una vertiente, fragua con chimenea, casa del concejo con galería en voladizo y tejado a cuatro aguas, granero porticado, vivienda de adobe, posada visitable y establo. |
| Fortificación | Cortinas de mampostería, merlones, tres torres exteriores, dos torres de puerta, arco de dovelas y rastrillo elevado. |
| Mercado y recorridos | Cinco puestos, pozo con torno, carros con ruedas radiadas, barriles con aros, cajones, cestas con mercancía, sacos, pavimento, callejones, escalones y terraza. |
| Interior | Suelo entablado, mesas, bancos, cestas, barriles y hogar. La cubierta y el tramo exterior de la chimenea están agrupados para el corte. |
| Vegetación | Olivos, encinas, matorral y hierba seca, con troncos y ramas modelados. |
| Viajero | Rig humano y clips `Idle_Stand`, `Walk` y `Run`. Las posturas bajas se mantienen como trabajo posterior. |
| Materiales | Caliza, mortero, adobe, roble, teja, tierra, vegetación, hierro, latón, cuero, mimbre y tejidos. Texturas de color originales de 256 × 256, con ruido periódico multiescala, poro, veta o trama. El PBR usa rugosidad y metalicidad según el material. |

Los scripts generan la geometría, los mapas y las animaciones para este proyecto. La producción de arte usó recursos propios, sin descargas de texturas, mallas, fuentes o capturas de los juegos citados. Las dependencias de software mantienen sus licencias respectivas.

## Entorno y reproducción

| Componente | Versión comprobada |
|---|---|
| Node.js y npm | 24.22.3 LTS y 11.19.1 |
| Three.js, tipos y TypeScript | 0.187.0, 0.187.0 y 5.9.3 |
| Vite | 8.4.1 |
| Meshoptimizer y glTF Transform | 1.3.0 y 4.5.1 |
| Playwright Core y Chromium | 1.61.1 y 156.0.8078.79 |
| Blender y Python de Blender | 4.3.2 y 3.13.5 |

```bash
# Desde la raíz del proyecto. Los GLB y .blend se pueden regenerar.
export BLENDER_USER_RESOURCES="$(mktemp -d)"
blender -b -t 5 --factory-startup --python-exit-code 1 \
  --python assets-blender/scripts/export_diorama.py -- --render-reference
npm run assets:compress
npm run build
npm run preview
```

En otra terminal, desde la raíz y con Chromium instalado:

```bash
export CHROMIUM_BIN=/usr/bin/chromium
export E01A_URL=http://127.0.0.1:3000/
# En una máquina sin GPU, habilita explícitamente el renderer de software.
export E01A_SWIFTSHADER=1
npm run verify:e01a
npm run capture:e01a
E01A_QUALITY=medium npm run bench:e01a
E01A_QUALITY=low npm run bench:e01a
```

En una máquina con GPU, omitir `E01A_SWIFTSHADER` y comprobar el campo `renderer` de la medición. `E01A_BENCH_SECONDS` cambia la duración, con 60 s por defecto. El benchmark debe correr con la página activa y sin otras pruebas gráficas ejecutándose en paralelo.

## Resultados de verificación

| Comprobación | Resultado |
|---|---|
| Instalación y producción | `npm ci`, `npm run typecheck` y `npm run build` terminaron correctamente. Vite avisó del tamaño del bloque JS principal, ~674 kB sin gzip. El servidor de producción se probó en loopback con Chromium. |
| WebGL 2 | Chromium devolvió `WebGL 2.0 (OpenGL ES 3.0 Chromium)` antes de iniciar el trabajo de render. El dispositivo indicado por ANGLE era SwiftShader. |
| GLB, escala y ejes | Se importaron los tres GLB sin errores. El recinto visual mide exactamente 60 m en X y Z; el suelo de colisión mide 60 × 0.5 × 60 m. Hay 64 volúmenes físicos y un solo rig, con 20 articulaciones y los cuatro sockets. La terraza visual y su colisión coincidieron en la altura de 1.02 m y en el extremo Z ≈ −13.065 m tras aplicar el transform del GLB; el suelo de la posada quedó centrado en X = 16.3 m. |
| Animación y cámara | Se verificaron los tres clips exportados y los cambios de estado reposo → marcha → carrera con teclado. Se verificaron seguimiento, giro, zoom, vistas General/Táctica y tres perfiles de calidad. |
| Recorridos | El actor pudo atravesar la puerta de la posada desde Z = 6.6 m hasta Z = 2.6 m, con suelo a 0.09 m. Un recorrido paralelo encontró la fachada en Z ≈ 5.05 m. La escalera alcanzó Y = 1.02 m. También se verificaron el paso de la puerta fortificada, el límite del terreno y la ocultación manual y automática de la cubierta. |
| Entrada táctil | Una prueba con puntero táctil en Chromium emuló una ventana de 412 × 794 CSS px con DPR 3. El viajero pasó a marcha y volvió a reposo al soltar. El perfil alto limitó la resolución a DPR 1.5. |
| Entrega | Las ocho capturas web y la referencia de Blender tienen 1920 × 1080. Los cambios se limitaron a este checkout. HEAD sigue en `2b7a615`. |

Meshopt redujo el recinto visual de 27.43 MB a **9.70 MB** y el viajero de 1.23 MB a **0.94 MB**. El GLB físico pesa **90 kB**. El recinto contiene 333 568 triángulos en 29 mallas. El viajero contiene 6 728 triángulos. Se agruparon detalles de cada módulo por material, se aplicó culling por malla y cada instancia del viajero comparte su esqueleto entre las primitivas materiales.

## Rendimiento con quince personajes

Se ejecutaron dos ventanas nominales de 60 s después de un calentamiento de 5 s. Se mantuvieron la cámara y la formación de quince personajes, con mezcla de marcha y reposo. Chromium 156 headless usó ANGLE sobre **SwiftShader**, en Linux x64 con AMD EPYC 9V74 y cuatro hilos disponibles para Node. Se comprobó el nombre del renderer y la ausencia de `/dev/dri` en la prueba de entorno.

| Perfil | Resolución efectiva | Ventana / fotogramas | FPS medios | p50 / p95 / p99 | Envíos / triángulos por fotograma | Heap JS |
|---|---|---|---:|---|---|---:|
| Media | 1280 × 720, DPR 1 | 60,81 s / 89 | 1,46 | 666,7 / 799,9 / 816,6 ms | 221 / 391 542 | 42,44 MB |
| Baja | 921 × 518, escala 0,72 | 61,10 s / 235 | 3,85 | 266,6 / 316,7 / 333,4 ms | 221 / 391 542 | 42,72 MB |

Los FPS y percentiles provienen de los intervalos de `requestAnimationFrame`. Los envíos y triángulos son los del último fotograma de cada ensayo según `renderer.info`. El heap es la estimación de Chromium para JavaScript y deja fuera la memoria gráfica y la memoria total del proceso. Después de compartir el esqueleto entre las primitivas de cada personaje, el contador de texturas de la plaza pasó de 165 en el primer ensayo a 45 en el final. El objetivo de 30 FPS quedó sin alcanzar con renderizado por CPU. Su validación en GPU y en dispositivos Android/iOS queda pendiente. [Datos del perfil medio](evidence/E01A/rendimiento-medium.json) · [Datos del perfil bajo](evidence/E01A/rendimiento-low.json)

## Evidencias en 1920 × 1080

| Vista | Evidencia |
|---|---|
| Recinto completo en Three.js | [01-vista-general.png](evidence/E01A/01-vista-general.png) |
| Cámara táctica e interfaz | [02-camara-tactica.png](evidence/E01A/02-camara-tactica.png) |
| Plaza y puestos | [03-plaza-del-mercado.png](evidence/E01A/03-plaza-del-mercado.png) |
| Callejón | [04-callejon-medieval.png](evidence/E01A/04-callejon-medieval.png) |
| Muralla y torre | [05-muralla-y-torre.png](evidence/E01A/05-muralla-y-torre.png) |
| Viajero | [06-viajero.png](evidence/E01A/06-viajero.png) |
| Interior de la posada | [07-interior-posada.png](evidence/E01A/07-interior-posada.png) |
| Plaza con quince viajeros | [08-quince-personajes.png](evidence/E01A/08-quince-personajes.png) |
| Render directo de Blender | [09-blender-referencia.png](evidence/E01A/09-blender-referencia.png) |

### Comparación Blender y Three.js

Las vistas 01 y 09 comparten la cámara ortográfica general, el encuadre y los materiales del mismo generador. Se conservan el perfil de las torres, las tejas, el trazado del mercado y el color relativo de la piedra y el adobe. Blender Cycles aporta rebote de luz y oclusión más suave. Three.js usa luz direccional y hemisférica, fondo distinto, sombras en tiempo real precalculadas al cambiar de vista o cubierta y un viajero en la plaza. Su imagen es más cálida y el terreno tiene menos profundidad en sombra. El Blender de esta máquina carece de OpenImageDenoise; se renderizó con 48 muestras en CPU y se conserva algo de ruido. [Vista Three.js](evidence/E01A/01-vista-general.png) · [Referencia Cycles](evidence/E01A/09-blender-referencia.png)

## Limitaciones y mejora propuesta

- **Arte:** la escala táctica favorece la lectura de puertas, puestos y cubiertas. Al acercarse se distinguen la repetición de tejas, árboles de copa compacta y fachadas procedurales con desgaste genérico. Mejoras propuestas para una segunda pasada artística son más variantes de muro y teja, transiciones de suelo más sutiles y vegetación de silueta más orgánica.
- **Personaje:** es el primer modelo para valorar proporciones y silueta a distancia táctica. La animación es procedural, con ciclos cortos, expresividad facial limitada y sin ajuste de pies al pavimento. La escena de carga reutiliza el rig con variaciones pequeñas de color.
- **Vista de interiores:** el corte actual afecta a la posada. Algunos elementos decorativos pequeños quedan fuera de la colisión, y las torres usan huellas de colisión aproximadas. El GLB físico sirve como referencia para una futura implementación de físicas y autoridad.
- **Móvil:** faltan perfilado en Android/iOS, GPU y memoria nativos, y verificación térmica. Los pasos de optimización a medir son coste de sombras por perfil, agrupación por zonas, LOD del viajero y de las cubiertas, y compresión de texturas KTX2 cuando exista el pipeline. El ensayo de escritorio con emulación táctil verifica eventos y DPR.
- **Herramientas:** Blender avisó de una biblioteca Draco ausente. Se exportó sin Draco y se comprimió después con Meshopt. La UV repetida se mantuvo fuera de la cuantización de UV. Los archivos fuente conservan los mapas empaquetados.
- **Alcance:** E01A deja preparados los recorridos y activos para evaluación. El núcleo autoritativo, las posturas jugables, el combate y el empaquetado nativo siguen pendientes.
