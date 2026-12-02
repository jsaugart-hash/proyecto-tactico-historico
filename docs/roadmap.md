# Roadmap de desarrollo

El documento maestro establece cinco fases. Los hitos E00 y E01A son subdivisiones propuestas para reducir riesgo; no sustituyen el GDD.

| Hito | Alcance | Criterio de aceptación |
|---|---|---|
| E00 | Auditoría del workspace, Node, npm, Git, Blender y herramientas | Informe con versiones detectadas, rutas locales, compatibilidades y bloqueos; ningún otro proyecto modificado |
| E01A | Muestra visual isométrica de 60 × 60 m (propuesta: recinto medieval) | Cámara ortográfica, personaje provisional animado, obstáculos, controles básicos y métricas; estética pendiente de aprobación |
| E01B | Núcleo autoritativo | Dos clientes reales sincronizados; movimiento y tres posturas validados por servidor; pruebas de 50 entidades, tick objetivo 20 Hz |
| E02 | Sigilo, combate ficticio y loot | Visibilidad y oclusión consistentes, datos privados filtrados; inventario y acciones validados; pruebas de transición |
| E03 | IA y cierre de mapa | Cinco fases del GDD, bots y fin de partida; pruebas reproducibles de carga y casos extremos |
| E04 | MVP móvil y épocas | Android e iOS probados en dispositivos reales cuando disponibles; 2–3 épocas; controles táctiles; presupuesto de rendimiento medido |
| E05 | Evaluación Unity | Prueba del contrato de red y activos GLB; decisión basada en perfilado, coste y compatibilidad |

## Decisiones pendientes
- Nombre comercial; época y estética inicial (medieval como propuesta por experiencia previa, no decisión cerrada).
- Modalidad individual/equipos, victoria y desempates, desconexión/reconexión, accesibilidad y diseño HUD.
- El radio inicial de 500 m del GDD implica una extensión amplia; el diorama E01A solo valida dirección artística y no sustituye el mapa final.
- La ocultación de entidades y su información por cliente debe definirse y probarse. Un servidor autoritativo reduce trampas, no las elimina.
- iOS requiere validar disponibilidad de macOS/Xcode, firma y dispositivo; no prometer compilación sin ellos.
