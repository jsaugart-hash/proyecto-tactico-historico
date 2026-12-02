# E00 — Informe de entorno y arquitectura

**Fecha:** 2 de diciembre de 2026  
**Estado:** auditoría y estructura inicial completadas, pendientes de validación del usuario.

## 1. Workspace y alcance

La raíz física y la raíz Git coinciden en `/workspace/proyecto-tactico-historico`. El remoto es `https://github.com/jsaugart-hash/proyecto-tactico-historico.git`. El checkout local estaba en la rama `work`, con HEAD `2b7a615f30df19406aaa9be2ebdee51e2ac4b27f` y un único archivo versionado, el README inicial. El identificador del repositorio y su raíz corresponden al proyecto independiente solicitado.

Se comprobó la integridad del ZIP y se extrajo en un directorio temporal para revisar su contenido. Se leyeron `AGENTS.md`, `README.md`, `docs/roadmap.md`, `docs/E00-prompt-codex.md` y las ocho páginas del GDD + TDD v1.0 con `pdftotext -layout`. Se importaron los 21 archivos de la plantilla al checkout existente, incluido el reemplazo del README inicial por el del ZIP. Los cambios del proyecto se limitan a ese checkout. E00 no instaló dependencias, inició servicios, creó commits ni modificó archivos de otros proyectos.

## 2. Herramientas detectadas y pruebas realizadas

El entorno es Linux x86_64, Debian 13 según Chromium. Las rutas de Node.js, npm y Python están bajo `/opt/codex/runtimes/codex-primary-runtime/dependencies/`.

| Herramienta | Ruta o detección | Resultado |
|---|---|---|
| Node.js y npm | `node/bin/node`, `node/bin/npm` y `node/bin/npx` | Node **24.22.3 LTS Krypton**, npm **11.19.1**. Satisfacen los requisitos de Node declarados para las versiones propuestas abajo. |
| Git | `/usr/local/bin/git` | **2.56.1**. Se verificaron raíz, remoto, estado inicial, HEAD y el diff del README. |
| Python | `python/bin/python3` y `python/bin/python` | **3.12.14** en consola. Blender incluye **3.13.5** para sus scripts `bpy`. |
| Blender | `/usr/bin/blender` | **4.3.2**. Exportación GLB 2.0 comprobada en segundo plano, con sistema métrico, escala 1 y `export_yup=True`. |
| Three.js, Vite y TypeScript | Sin dependencias npm locales. `three` no resolvió y `vite` y `tsc` no aparecieron en PATH. | La integración y la compilación quedan para el hito donde se autorice instalar. |
| Visual Studio Code | Sin `code`, `code-insiders` ni `codium` en PATH. Sin lanzador identificado en las rutas consultadas. | Se conserva `proyecto-tactico-historico.code-workspace`, con un único directorio relativo `.`. Puede abrirse desde un VS Code con acceso al checkout. Su apertura no se probó en esta máquina. |
| Chromium | `/usr/bin/chromium` | **156.0.8078.79**. Disponible para pruebas de navegador de E01A. WebGL 2 y su rendimiento quedan por comprobar. |
| GLB / KTX2 | Exportador glTF integrado en Blender. Sin `gltf-transform`, `gltfpack`, `gltf-validator`, `ktx`, `toktx` ni `basisu` en PATH. | El exportador disponible no mostró propiedades KTX/Basis. Queda por incorporar un validador glTF y, cuando se evalúen texturas comprimidas, un codificador KTX2/Basis y el transcodificador de Three.js. |
| Android | `/usr/bin/java`, OpenJDK **21.0.13**. Sin `javac` en PATH ni en la instalación Java comprobada. Sin `adb`, `sdkmanager`, `avdmanager` ni `gradle` en PATH. | Las rutas de Android SDK consultadas no aportaron SDK. Para compilación local hacen falta JDK completo, SDK requerido, herramientas de plataforma y el wrapper Gradle del proyecto. Las pruebas móviles requieren emulador o dispositivo. |
| iOS | Sin `xcodebuild`, `xcrun`, `xcode-select` ni `swift` detectados. | La compilación nativa requiere un entorno macOS con Xcode compatible. Quedan por confirmar firma, dispositivo y versión de Xcode cuando se prepare el empaquetado. |

### Comandos y resultados reproducibles

- `unzip -Z -l <zip>` enumeró 41 entradas de la plantilla, incluidos directorios. `unzip -tq <zip>` terminó sin errores. `pdfinfo <pdf>` confirmó ocho páginas y `pdftotext -layout <pdf> -` permitió leerlas.
- `git rev-parse --show-toplevel HEAD`, `git remote get-url origin`, `git ls-files` y `git status --porcelain=v1 --untracked-files=all` identificaron el checkout limpio antes de la importación. La comprobación final con `git diff --check` y la comparación de contenido con el ZIP validaron el alcance de los cambios.
- `command -v`, `node --version`, `node -p 'process.release.lts'`, `npm --version`, `python3 --version`, `blender --version`, `git --version`, `chromium --version` y `java -version` dieron los resultados de la tabla. Para Android se inspeccionaron las rutas indicadas por `ANDROID_HOME` y `ANDROID_SDK_ROOT` cuando existían, además de las ubicaciones habituales y el directorio Java de esta máquina.
- `npm ls --depth=0 --json` devolvió `{}`. `node --input-type=module` con `import.meta.resolve("three")` devolvió `ERR_MODULE_NOT_FOUND`. La consulta global con `npm ls --global --depth=0 --json` falló con `ENOENT` porque el prefijo configurado `/home/agent/.local` carece de `lib`. La consulta global quedó inconclusa.
- `blender -b -t 2 --factory-startup --python-exit-code 1 --python <script-temporal>` ejecutó un script `bpy` que creó una malla triangular con vértices Blender `(0,0,0)`, `(1,0,0)` y `(0,0,2)`. Un script de Python leyó la cabecera, el accesor `POSITION` y los tres vértices binarios del GLB v2 (832 bytes). Confirmó `(0,0,0)`, `(1,0,0)` y `(0,2,0)`, lo que verifica que el eje vertical Z de Blender pasa a Y y que se conserva la escala en esta prueba. La conversión completa prevista es `(x,y,z) → (x,z,-y)`; falta probar el signo de Z, giros, animaciones y alineación de colisión.
- Blender avisó inicialmente que la caché de extensiones estaba en una ruta de solo lectura. Se repitió la exportación con `BLENDER_USER_RESOURCES` y `BLENDER_USER_EXTENSIONS` apuntando a directorios temporales. El aviso desapareció. El exportador siguió indicando que no encontraba `libextern_draco.so` en la ruta que consultó. El GLB sin Draco se exportó correctamente. Draco comprime geometría y queda fuera de esta prueba; KTX2 se evaluará aparte para texturas.
- Se consultaron por HTTPS los metadatos publicados en npm con `urllib.request.urlopen` para `/<paquete>/latest` y para `typescript/5.9.3`. También se leyeron las plantillas oficiales de Capacitor en el tag 9.0.0. Estas consultas no ejecutaron ni instalaron paquetes.

## 3. Versiones candidatas

La comprobación cubre requisitos declarados y coherencia de versiones. La resolución del árbol de dependencias, la compilación, el arranque y la interoperabilidad quedan pendientes de sus respectivos hitos.

| Componente | Candidato | Requisito comprobado y validación pendiente |
|---|---|---|
| Three.js | `three@0.187.0` y `@types/three@0.187.0` | Misma línea de tipos. Comprobar `GLTFLoader`, WebGL 2 y carga de clips en E01A. [Paquete oficial](https://registry.npmjs.org/three/0.187.0) |
| Vite | `8.4.1` | Node `^20.19.0 \|\| >=22.12.0`. La versión local satisface el rango. Probar servidor local y compilación de producción en E01A. [Metadatos](https://registry.npmjs.org/vite/8.4.1) |
| TypeScript | `5.9.3` | Node `>=14.17`. Se propone 5.9 como base dentro del rango de Schema para verificar el ejemplo con decoradores del GDD, el modo de compilación y el tipado de Three.js. [Metadatos](https://registry.npmjs.org/typescript/5.9.3) |
| Colyseus | `colyseus@0.18.12`, `@colyseus/sdk@0.18.10` y `@colyseus/schema@5.0.52` | Servidor Node `>=22.x`, SDK de la misma línea 0.18 y Schema dentro del rango `^5.0.8`. Schema declara TypeScript `>=5.0.0`. En E01B se comprobarán los peers efectivos del transporte WebSocket, el esquema y el filtrado por cliente. [Servidor](https://registry.npmjs.org/colyseus/0.18.12) · [SDK](https://registry.npmjs.org/@colyseus%2fsdk/0.18.10) · [Schema](https://registry.npmjs.org/@colyseus%2fschema/5.0.52) |
| Rapier | `@dimforge/rapier3d-compat@0.21.0` | Variante con WASM embebido. Probar la inicialización, los pasos fijos y las colisiones en Node con los GLB simplificados. [Metadatos](https://registry.npmjs.org/@dimforge%2frapier3d-compat/0.21.0) |
| Capacitor | `@capacitor/core`, `cli`, `android` e `ios` en `9.0.0`, para E04 | CLI requiere Node `>=24.0.0`, y las plataformas declaran Core `^9.0.0`. La plantilla Android usa API mínima 26, compilación y destino API 37, AGP 9.4.1, Gradle 9.8.2 y Java 21 en la biblioteca nativa. La plantilla iOS CocoaPods declara destino 16.0. Confirmar la disponibilidad de SDK y compatibilidad de Xcode, WebView, JDK, dispositivos objetivo y requisitos de tiendas al adoptar la versión. [CLI](https://registry.npmjs.org/@capacitor%2fcli/9.0.0) · [Plantillas oficiales](https://github.com/ionic-team/capacitor/tree/9.0.0) |

Se propone conservar Node 24 LTS y npm para un monorepo con dependencias locales. Tras aprobar E01A, fijar el entorno en el manifiesto y versionar un único `package-lock.json`. Una vez generado, `npm ci` servirá para verificar instalaciones reproducibles. Para las primeras pruebas se necesita un navegador WebGL 2. Android, iOS, Redis y Unity tienen sus propias validaciones posteriores.

## 4. Arquitectura preparada

La estructura de directorios del ZIP ya está en el checkout. Las piezas que siguen son interfaces y responsabilidades propuestas para poblarla tras aprobación.

| Ruta | Responsabilidad |
|---|---|
| `shared/schema/`, `shared/data/` | Esquema de red con versión explícita y catálogos JSON por `eraId`. Las cinco épocas del GDD son `prehistory`, `antiquity`, `medieval`, `ww2` y `modern`. Solo se comparten datos autorizados para el cliente. |
| `server/rooms/`, `server/physics/`, `server/ai/` | Salas Colyseus con estado autoritativo, validación de intenciones, simulación Rapier a 20 Hz y proyección del estado por destinatario. Bots y reglas de partida en el servidor. |
| `client/engine/`, `client/network/`, `client/ui/` | Escena Three.js con cámara ortográfica, interpolación y controles. El cliente envía intenciones y puede anticipar visualmente al jugador local bajo reconciliación con el servidor. |
| `assets-blender/` | Fuentes Blender métricas, exportación GLB +Y Up, mallas visual y de colisión separadas. Un mismo origen y convenciones para ambas, con clips y sockets según el GDD. |
| `tests/`, `tools/` | Pruebas unitarias, integración con clientes reales y carga reproducible, validación de activos y scripts de desarrollo. |

### Riesgos y validación propuesta

| Área | Riesgo y comprobación |
|---|---|
| Red y autoridad | Usar reloj y pasos fijos del servidor con secuencias de entradas y confirmación de la última procesada. Validar formato, frecuencia y límites de movimiento, y medir tiempo de tick, tamaño de parches y tráfico por cliente. Separar frecuencia de simulación y de envío de estado. El objetivo de 20 Hz deja 50 ms por tick. |
| Sigilo y privacidad | El GDD da celdas de 50 × 50 m y radios de 150 m para entidades y 40 m para armas en el suelo. Emplearlos para obtener candidatos y aplicar después visibilidad, postura y oclusión. El esquema ilustrativo contiene inventario y munición en `EntityState`; modelar una vista privada por dueño y una pública filtrada. Verificar bytes y estado decodificado en snapshot inicial, cambios de visibilidad, parches y reconexión. Acordar qué revela el HUD cuando una entidad deja de ser visible. |
| Predicción y colisiones | Las discrepancias entre clientes y servidor pueden causar saltos, sobre todo al cambiar de postura o junto a rampas y obstáculos. Partir de interpolación remota y, cuando se introduzca predicción visual local, medir error, correcciones y convergencia con latencia y jitter. Verificar que la malla de colisión coincide en origen, ejes y escala con la visual. |
| Rendimiento móvil | Mantener el objetivo del GDD de 10–15 personajes visibles, memoria inferior a 800 MB, DPR inicial máximo 1.5 y 30 FPS estables como mínimo, con 60 FPS aspiracionales. Medir región y duración de cada captura, CPU/GPU, draw calls, triángulos, memoria, FPS y tiempo por fotograma. Confirmar estabilidad térmica y memoria en dispositivos reales, incluyendo WKWebView y Android WebView. |
| Escalabilidad | Separar clientes conectados, intenciones simuladas y entidades con IA real. Los ensayos de una sala deben registrar coste de simulación, transporte, memoria y porcentaje de ticks que exceden 50 ms. Medir varias salas por proceso antes de incorporar Redis. El radio inicial de 500 m del GDD y sus cinco fases quedan vigentes; el coste de un mapa grande requiere una prueba posterior. |
| Unity | El GDD plantea reutilización del 100 % del servidor y los activos. Tratarlo como objetivo por demostrar mediante compatibilidad del SDK C#, generación y decodificación del esquema, conexión al servidor existente e importación de GLB con materiales, clips, sockets y escalas. Medir el coste del cliente nativo antes de tomar la decisión de migración. |

## 5. Propuesta para aprobación

### E01A — Muestra visual isométrica

- **Alcance.** Diorama de 60 × 60 m, con un recinto medieval como opción artística. Cámara ortográfica, personaje provisional animado, obstáculos, controles básicos y métricas en pantalla o consola. La selección de época para el producto queda pendiente.
- **Archivos propuestos.** `package.json`, `package-lock.json`, `client/index.html`, `client/vite.config.ts`, `client/tsconfig.json`, `client/engine/scene.ts`, `client/engine/camera.ts`, `client/ui/controls.ts`, `assets-blender/scripts/export_diorama.py` y los activos exportados bajo `client/public/assets/`.
- **Aceptación propuesta.** Compilación y chequeo de tipos correctos. En navegador de referencia, arrancar la escena, verificar dimensiones de 60 × 60 m y cámara ortográfica, cargar el GLB y reproducir al menos un clip de reposo y otro de movimiento. Comprobar que los obstáculos coinciden con la geometría de colisión de muestra y que se respeta el límite de DPR. Registrar dispositivo y navegador y perfilar una secuencia repetible de 60 s con 10–15 personajes visibles. Usar 30 FPS como objetivo mínimo de la muestra y reportar las mediciones de escritorio por separado de cualquier resultado móvil.

### E01B — Núcleo autoritativo

- **Alcance.** Sala local por WebSocket, movimiento, colisiones y tres posturas validadas por servidor. Mantener como metas del GDD 50 entidades por sala y, para el escenario inicial, 10 humanos más 40 bots. Las posturas conservan velocidades de referencia de 4.5, 2.9 y 1.6 m/s, con alturas de 1.8, 1.1 y 0.4 m, respectivamente.
- **Archivos propuestos.** `shared/schema/MissionState.ts`, `shared/schema/commands.ts`, `shared/constants.ts`, `server/rooms/MissionRoom.ts`, `server/physics/world.ts`, `client/network/session.ts`, `tests/integration/mission.test.ts` y `tools/load-mission.ts`.
- **Aceptación propuesta.** Conectar dos instancias reales del cliente y comprobar alta de entidades, movimiento y transición de posturas en ambas, incluido bloqueo de una transición sin espacio libre. Probar entradas inválidas y fuera de secuencia. Verificar que un cliente ajeno a la entidad carece de acceso a inventario y munición privados desde el primer snapshot y en parches posteriores. Para convergencia, fijar como umbral inicial una diferencia de posición inferior a 0.10 m a los 500 ms de liberar el control en una prueba con RTT de 100 ms y jitter de hasta 20 ms. En una prueba de 10 minutos con 50 entidades, registrar la composición exacta de clientes reales, generadores de tráfico y bots, CPU, RSS, tráfico y tiempos de tick p50/p95/p99. Proponer p95 inferior a 50 ms sin crecimiento sostenido del retraso de simulación como referencia para el perfil de carga documentado.

## 6. Pendientes de decisión

- Aprobar E00 y el alcance de E01A, incluida la opción de recinto medieval y su dirección artística. Los umbrales de E01A/E01B son propuestas de aceptación.
- Definir plataforma y dispositivo de referencia, rango de móviles y acceso al equipo macOS cuando corresponda.
- Mantener abiertas las decisiones de nombre comercial, primera época definitiva, modalidad, reglas de victoria y desempate, reconexión, accesibilidad y HUD.
- E01A y E01B quedan pendientes de aprobación. Las pruebas funcionales de juego, la compilación móvil y la migración Unity quedan sin ejecutar en E00.
