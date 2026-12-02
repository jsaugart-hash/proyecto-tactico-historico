# E00 · Informe de entorno y validación

Fecha de ejecución en Codex Cloud: 2 de diciembre de 2026.

| Componente | Versión o resultado observado |
| --- | --- |
| Sistema | Debian 13.7, Linux x86-64. |
| Node.js / npm / Python del sistema | 24.22.3 / 11.19.1 / 3.12.14. |
| Blender | 4.3.2. Se ejecutó Python y se exportó el GLB en segundo plano. |
| TypeScript / Vite / Three.js | 5.9.3 / 7.3.8 / 0.180.0. Chequeo de tipos y compilación completados. |
| Colyseus / transporte WebSocket / Rapier | 0.18.30 / 0.18.5 / 0.19.2. Un cliente se unió a la sala y verificó la caída y colisión de un cuerpo simulado. |
| Capacitor | 8.6.3. La CLI añadió y sincronizó Android e iOS con Swift Package Manager para iOS. |
| Playwright / Chromium | 1.65.2. Validado con Chromium del sistema 156.0.8078.79 y Chrome Headless Shell 159.0.8154.6 instalado por Playwright. La suite comprobó la respuesta GLB, los píxeles renderizados y el giro de cámara. |
| glTF Transform | 4.5.1. El GLB final declara `EXT_meshopt_compression`, `EXT_texture_webp` y `KHR_mesh_quantization`. |

## Evidencias

- Blender exportó un GLB maestro de 474 892 bytes. El derivado mide 81 372 bytes, una reducción del 82,9 %. Su textura WebP de 64 × 64 ocupa 490 bytes.
- Playwright registró tres pruebas correctas. El caso de servidor se ejecuta una vez y se omite deliberadamente en el perfil móvil porque es independiente del viewport.
- [Captura de escritorio](capturas/e00-escritorio.png) y [captura móvil emulada](capturas/e00-movil.png).
- `npm audit --omit=dev` devolvió cero avisos para las dependencias de ejecución en el registro consultado durante la validación. La auditoría completa registró cinco avisos en herramientas de desarrollo (cuatro moderados y uno alto).

## Incidencias y límites

| Observación | Resolución o alternativa cloud |
| --- | --- |
| Git y npm devolvieron errores de conexión con la política de ejecución inicial. | Se habilitó el permiso de red de los comandos al clonar e instalar. Se mantuvo la verificación TLS y la configuración del proxy. |
| Blender intentó escribir caché en una ruta de usuario de solo lectura. | El pipeline asigna los recursos del usuario de Blender a `.cloud/blender`. |
| La instalación de Blender carece de la biblioteca de exportación Draco. | Blender exportó el maestro y glTF Transform aplicó Meshopt en una segunda etapa. El visor cargó el resultado. |
| Vite advierte sobre un bundle minificado de 594,26 kB (152,37 kB gzip). | La compilación terminó. Medir carga y memoria en dispositivos físicos antes de fijar el presupuesto móvil. |
| La auditoría de desarrollo señala dependencias de glTF Transform y `tar` en la CLI de Capacitor. | Los comandos verificados procesan únicamente archivos generados por este repositorio. Revaluar al actualizar las herramientas. |
| npm notificó dependencias transitivas obsoletas y scripts de instalación pendientes de clasificación. Rapier emitió un aviso de inicialización. | El pipeline, la compilación, la carga del WASM y las pruebas funcionan con el lockfile actual. Los avisos quedan registrados para futuras actualizaciones. |
| El entorno tiene Java 21 y carece de SDK Android configurado y Xcode. | Para compilar los proyectos que genera Capacitor, usar un runner Linux de GitHub Actions con SDK Android y un runner macOS con Xcode. La firma y ejecución física siguen pendientes. |
| La captura móvil usa el perfil iPhone 13 con Chrome Headless Shell y SwiftShader. | Validar Safari iOS y Chrome Android en dispositivos físicos mediante el enlace autenticado de Codex Cloud. Las capturas emuladas no miden prestaciones de GPU móvil. |
| El repositorio inicial solo contenía un README. | Se creó la configuración técnica en este repositorio con los binarios presentes en Cloud y paquetes versionados. |

El alcance verificado incluye el visor, el pipeline de activos, la prueba de servidor y la preparación de Capacitor. El prototipo usa una escena estática y una sala técnica separada. El README documenta el acceso móvil. La aceptación de E00 precede a E01.
