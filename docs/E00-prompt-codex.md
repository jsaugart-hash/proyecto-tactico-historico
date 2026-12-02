# Encargo E00 — Arranque del workspace

Actúa como arquitecto técnico y desarrollador principal de un videojuego táctico histórico 3D multijugador orientado a Android/iOS.

Trabaja exclusivamente en este nuevo workspace. Lee AGENTS.md, README.md, docs/roadmap.md y docs/Documento_Maestro_Proyecto_Tactico_Historico.pdf. Si el PDF no es legible por las herramientas locales, indícalo expresamente y no inventes su contenido.

1. Identifica la raíz real del workspace y verifica que no es el repositorio de STREEKO ni el de Madrid 1180.
2. Audita sin modificar la infraestructura instalada: Node.js, npm, Git, Blender (incluida ejecución en background si existe), Python, y herramientas Android/iOS si están presentes. Detecta rutas y versiones mediante comandos locales. Comprueba disponibilidad de herramientas para GLB/KTX2 sin instalarlas.
3. Propón las versiones compatibles de Three.js, Vite, TypeScript, Colyseus, Rapier y Capacitor, distinguiendo lo detectado de lo recomendado. Usa documentación oficial si tienes acceso; si no, indica qué falta verificar.
4. Revisa el GDD y detecta riesgos de red, sigilo, predicción, rendimiento móvil, escalabilidad y migración. No cambies sus requisitos silenciosamente.
5. Propón un plan de E01A y E01B con archivos, pruebas y criterios medibles; considera una pequeña muestra medieval como opción, sin fijar la época definitiva.
6. Guarda los resultados en docs/E00-informe-entorno.md, con comandos ejecutados, resultados reales, incidencias y decisiones pendientes.

No instales dependencias, no generes todavía el juego completo, no despliegues ni modifiques otros repositorios. No hagas commits. Al terminar, presenta el informe y la propuesta de siguiente hito para aprobación.
