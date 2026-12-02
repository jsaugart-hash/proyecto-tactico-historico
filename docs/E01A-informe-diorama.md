# E01A · Barranco de la Encina

Aldea fortificada original en una parcela de 60 × 60 m. La puerta meridional deja paso hacia el pozo y el mercado, y una calle lateral lleva a la torre del noroeste. Las diez edificaciones combinan mampostería, superficies encaladas, adobe, madera, teja y pizarra. La distribución, las texturas y las piezas se pueden regenerar desde `scripts/e01a/`. El archivo maestro Blender incluye las colecciones, el personaje y los atlas empaquetados.

En `/e01a.html` se puede recorrer la aldea con teclado o joystick, cambiar de postura, correr y alternar entre el seguimiento y el desplazamiento libre. La cámara oculta el grupo visual de un edificio si su caja corta la línea de visión al personaje durante el seguimiento cercano. El personaje exporta siete clips de locomoción y los sockets `Socket_RightHand`, `Socket_LeftHand`, `Socket_Back` y `Socket_Head`. Las colisiones se cargan desde un GLB separado en el controlador local Rapier. La sala autoritativa de Colyseus de E00 conserva sus pruebas.

## Activos que carga el navegador

| Recurso | Bytes | Triángulos en el archivo | Texturas KTX2 |
| --- | ---: | ---: | ---: |
| `aldea.glb` | 5 008 748 | 169 482 | 2 |
| `vegetacion.glb` | 518 788 | 11 150 | 1 |
| `personaje.glb` | 346 492 | 1 484 | 1 |
| `colision.glb` | 190 244 | 8 304 | 0 |

Los cuatro GLB suman **6 064 272 bytes**. El total excluye el JSON de distribución, la biblioteca de autoría y el código, incluidos los binarios WASM de Rapier y Basis. Los triángulos de vegetación de la tabla cuentan los prototipos de los dos LOD. El contador de renderizado incluye las instancias visibles y puede superar esa cifra. El visor usa cuatro texturas KTX2, incluida una copia del atlas en cada paquete modular que lo requiere, y una textura procedural para la sombra de contacto del personaje. El informe de métricas distingue las texturas referenciadas de las que el renderer ha subido a la GPU.

## Validación y mediciones

Chromium headless 156.0.8078.79 con SwiftShader en Debian 13.7 de Codex Cloud (AMD EPYC 9V45, cuota de 2 vCPU). Viewport de escritorio de 1280 × 900 y perfil móvil iPhone 13 de Playwright de 390 × 664 píxeles CSS. Cada valor es una observación local de la primera ventana de FPS posterior al arranque. La carga se mide desde la ejecución del módulo hasta la primera imagen. Los tiempos dependen de la caché y del renderizador por software.

| Vista | Perfil | Draw calls | Triángulos por fotograma | Carga (ms) | FPS observados |
| --- | --- | ---: | ---: | ---: | ---: |
| Escritorio  vista general | Baja | 210 | 280 888 | 583 | 3.2 |
| Móvil emulado  zona inicial | Baja | 61 | 92 928 | 530 | 6 |
| Móvil emulado  zona inicial | Media | 61 | 92 928 | 590 | 4.2 |
| Móvil emulado  zona inicial | Alta | 61 | 92 928 | 490 | 3.8 |

Los datos originales están en [escritorio](capturas/e01a/metricas-escritorio.json) y [móvil emulado](capturas/e01a/metricas-movil.json). Estos resultados corresponden a rasterización por software. El objetivo de 30–60 FPS en móviles queda por verificar en dispositivos físicos.

Playwright registró **7 pruebas aprobadas y 1 omitida**. La omisión evita duplicar la prueba de servidor de E00 en el perfil móvil. La batería verificó carga GLB y KTX2, teclado, joystick, pinch, arrastre, rotación, posturas y perfiles. En el ejecutor por software, capturar con el bucle animado en Alta agotó el tiempo de Playwright. La captura final usa un fotograma del mismo renderer y los tiempos se toman en una ejecución continua separada.

## Calidad gráfica

- **Baja** limita el render a 30 FPS, reduce la densidad de píxeles, usa la malla de vegetación lejana y conserva el sombreado de contacto precalculado.
- **Media** limita el render a 60 FPS, incorpora un mapa estático de sombras de 1024 px y activa el LOD cercano con zoom.
- **Alta** amplía el mapa estático a 2048 px, el alcance del LOD cercano y el límite de densidad de píxeles.

## Capturas

[Isométrica general](capturas/e01a/general.png) · [Plaza y mercado](capturas/e01a/plaza.png) · [Fachada](capturas/e01a/fachada.png) · [Vegetación y terreno](capturas/e01a/vegetacion.png) · [Personaje](capturas/e01a/personaje.png) · [Juego táctil](capturas/e01a/tactil.png) · [Comparativa E00/E01A](capturas/e01a/comparativa.png)

Para regenerar las capturas, ejecuta `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium E01A_CAPTURES=1 npm test -- --workers=1`. La composición se obtiene con `python3 scripts/e01a/compare.py` en Codex Cloud con Pillow disponible.

## Incidencias y alcance

- Se corrigió la escritura de los UV en Blender, que inicialmente asignaba el atlas completo a cada cara. Se aplicó la transformación de cuantización de los prototipos al crear cada instancia de vegetación.
- El terreno usa un mapa de color continuo con contacto precalculado en muros, fachadas y pozo. Los tres perfiles comparten las mismas texturas. La calidad modifica resolución, sombras y distancia de detalle. La ropa y las juntas del personaje usan pesos rígidos por pieza y las animaciones de locomoción se generaron mediante claves. La oclusión de edificios usa cajas y ocultación discreta.
- La auditoría dejó **0 avisos de ejecución** y **4 moderados de desarrollo** en la cadena de glTF Transform. Se fijó `tar` 8.0.5 solo para Capacitor, eliminando el aviso alto. Se verificaron instalación limpia, exportación GLB y `cap add` y `cap sync` para Android e iOS. npm propone retroceder glTF Transform a 3.5.1 para la cadena moderada. Se mantiene la versión validada de Meshopt y KTX2 para el pipeline con archivos propios.
- Los perfiles y mediciones son provisionales. Quedan pendientes el rendimiento, la lectura de la escena y la estabilidad térmica en dispositivos físicos, además de la compilación nativa.

[Inventario y licencias](E01A-inventario-activos.md)
