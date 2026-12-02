# Arquitectura

## Monorepo

| Ruta | Responsabilidad |
| --- | --- |
| `apps/client` | Vite, TypeScript, Three.js y configuración Capacitor. |
| `apps/server` | Sala de Colyseus y simulación Rapier a 30 Hz. |
| `packages/config` | Datos históricos y parámetros de partida en JSON. |
| `assets/source`, `scripts` | Fuentes de arte y pipeline reproducible. |
| `tests` | Verificación de renderizado, interacción y WebSocket. |

El visor E00 renderiza una cámara ortográfica con encuadre adaptable, iluminación hemisférica y direccional y un cuarto de giro por pulsación. Limita la densidad de píxeles y redibuja ante cambios de cámara o tamaño. La sala técnica simula un cuerpo rígido que cae sobre suelo fijo. El cliente de prueba solicita una instantánea y verifica que la altura procede de la simulación del servidor.

## Partida prevista

El objetivo es una partida de 50 participantes, entre 8 y 12 humanos y bots hasta completar el cupo, con duración de 10 a 12 minutos. La sesión autoritativa validará comandos y resolverá posturas de pie, agachado y tumbado, conos de visión variables, sigilo, combate de ficción, inventario, saqueo y reducción de zona. Los bots compartirán las reglas de movimiento y visibilidad del jugador. Los clientes enviarán intenciones y recibirán instantáneas filtradas según pertinencia y visibilidad.

La configuración de época definirá mapas, activos, reglas y parámetros. E00 incluye una configuración inicial. Versionar el esquema y validarlo al arrancar antes de admitir catálogos externos o varias épocas. El límite actual de la sala técnica se obtiene del JSON.

## Arte y compatibilidad

- Usar unidades métricas y exportación glTF 2.0 con eje vertical Y. Mantener pivotes, UV y materiales PBR coherentes.
- Blender genera un GLB maestro. glTF Transform comprime la textura como WebP y la geometría con Meshopt. Three.js carga el derivado con GLTFLoader y MeshoptDecoder. Conservar el maestro con PNG para evaluar importadores de Unity y usar las fuentes de Blender para regenerarlo.
- El futuro esqueleto universal tendrá una jerarquía versionada, pose de referencia estable y nombres consistentes. Verificar retargeting y escalas entre Blender, glTF y el importador elegido de Unity cuando haya un personaje animado.
- Medir tamaño descargado, draw calls, memoria, sombreado y estabilidad térmica en dispositivos reales antes de fijar presupuestos de producción. Evaluar KTX2 cuando el perfil de memoria lo justifique. El WebP de E00 reduce transferencia y se descomprime para su uso en GPU.

## Empaquetado móvil

Capacitor usa el directorio `apps/client/dist`. Los proyectos nativos, sus SDK y la firma se validarán en ejecutores cloud adecuados. El navegador móvil permite verificar el visor antes de generar binarios nativos.
