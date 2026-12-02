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
- Blender genera un GLB maestro. glTF Transform comprime la textura como KTX2 (Basis Universal ETC1S) y la geometría con Meshopt. Three.js carga el derivado con GLTFLoader, MeshoptDecoder y KTX2Loader. Vite empaqueta el transcodificador de la misma versión de Three.js y el visor elige el formato según las capacidades detectadas. Conservar el maestro con PNG para evaluar importadores de Unity y usar las fuentes de Blender para regenerarlo.
- El futuro esqueleto universal tendrá una jerarquía versionada, pose de referencia estable y nombres consistentes. Verificar retargeting y escalas entre Blender, glTF y el importador elegido de Unity cuando haya un personaje animado.
- Medir tamaño descargado, draw calls, memoria, sombreado y estabilidad térmica en dispositivos reales antes de fijar presupuestos de producción. El formato GPU que usa el visor depende del dispositivo. La malla de colisión independiente corresponde al mapa jugable. La sala de prueba de E00 usa un collider simple.

## Empaquetado móvil

Capacitor usa el directorio `apps/client/dist`. Los proyectos nativos, sus SDK y la firma se validarán en ejecutores cloud adecuados. El navegador móvil permite verificar el visor antes de generar binarios nativos.

## Exploración local de E01A

`/e01a.html` usa un controlador cinemático Rapier con paso fijo a 60 Hz para el recorrido individual. La simulación se crea y se ejecuta en el navegador en `apps/client/src/e01a/local-movement.ts`. Lee un GLB de colisión separado. El cliente gráfico usa la posición, la postura y la intención de movimiento para actualizar las animaciones y la cámara. `apps/server` sigue ejecutando la sala técnica Colyseus de E00 de forma independiente.

El mapa visual se divide por edificios, elementos y sectores de terreno para el culling por frustum. La vegetación usa lotes espaciales con InstancedMesh y dos variantes de geometría. El atlas PBR reúne los materiales de utilería y el terreno usa su propio mapa continuo con sombras de contacto precalculadas. Media y Alta calculan el mapa de sombras estáticas al configurar el perfil y Baja usa el sombreado precalculado y la sombra de contacto del personaje. Las sombras del personaje se resuelven sin renderizarlo en otro pase.
