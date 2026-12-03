# AGENTS.md — Proyecto Táctico Histórico

## Autoridad y alcance
- Leer README, docs/roadmap.md y el documento maestro GDD+TDD. Si no se puede leer el PDF, informar y utilizar los resúmenes sin inventar requisitos.
- No modificar, mover, borrar ni copiar automáticamente archivos de STREEKO, Madrid 1180 u otros proyectos. Reutilizar herramientas instaladas y procedimientos; activos y código solo con autorización y licencias verificadas.
- No publicar, desplegar externamente, instalar globalmente, alterar configuración global, ni iniciar servicios públicos sin aprobación.
- Trabajar por hitos verificables. Documentar decisiones, cambios, pruebas reales, pendientes y riesgos; no afirmar pruebas no realizadas.
- Al completar cada entrega de este proyecto, registrar los cambios en Git y actualizar `jsaugart-hash/proyecto-tactico-historico` en GitHub. El propietario concede autorización permanente para esos commits y envíos.

## Arquitectura
- Monorepo con shared, server, client, assets-blender. Dependencias locales al proyecto; lockfile versionado. Verificar compatibilidad de las versiones antes de fijarlas.
- Servidor Node.js/TypeScript + Colyseus + Rapier autoritativo; simulación objetivo 20 Hz. El cliente Three.js solo envía intenciones, interpola y puede predecir visualmente con reconciliación; nunca decide resultados definitivos.
- Esquema de red compartido y versionado. Evitar exponer inventario privado o entidades ocultas al cliente; validar comandos, frecuencia y límites. No confiar solo en distancia para el sigilo.
- Objetivo de sala: 50 entidades, inicialmente 10 humanos (simulados en pruebas si procede) y 40 bots. Distinguir clientes reales de simulados. Escalado Redis posterior.
- Configuración data-driven por eraId: prehistory, antiquity, medieval, ww2, modern. No codificar épocas dentro del núcleo.
- Android/iOS primero. Cliente Vite + TypeScript + Three.js; Capacitor después. Migración a Unity es opcional, con prueba de interoperabilidad futura, no una garantía de reutilización total.

## Arte y rendimiento
- Blender métrico (1 unidad = 1 m), GLB +Y Up. Mantener malla visual y colisión simplificada separadas. Acordar conversión de coordenadas y probarla.
- Esqueleto universal y sockets Socket_RightHand, Socket_LeftHand, Socket_Back, Socket_Head. Clips: Idle_Stand, Walk, Run, Crouch_Idle, Crouch_Walk, Prone_Idle, Prone_Crawl, Attack_Melee, Attack_Ranged, Death.
- Arte propuesto: diorama histórico estilizado, original, low-poly profesional con materiales y siluetas legibles; no copiar recursos de Commandos.
- Probar presupuestos del PDF: 10–15 personajes visibles, memoria objetivo inferior a 800 MB (no garantía de estabilidad), pixel ratio máximo inicial 1.5, 30 FPS estables como objetivo mínimo y 60 FPS aspiracional.
- Medir CPU/GPU, draw calls, triángulos, memoria, FPS, tiempo de tick y tráfico; diferenciar escritorio de dispositivo real.

## Flujo de trabajo
- Usar scripts Blender reproducibles cuando estén disponibles. Verificar el ejecutable y su versión; no asumir rutas.
- Añadir pruebas unitarias, integración y escenarios de carga por etapas. Registrar instrucciones para reproducir.
- Evitar decisiones de producto irreversibles sin aprobación: nombre comercial, monetización, primera época definitiva, combate por equipos o individual, despliegue y migración Unity.
