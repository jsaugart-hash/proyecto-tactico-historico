# Instrucciones de trabajo

- Trabaja desde Codex Web con terminal y automatización headless. Usa este repositorio y preserva los cambios existentes.
- Mantén Android e iOS como objetivos principales. Verifica los cambios de interfaz con un viewport móvil y prioriza presupuestos medidos en dispositivos físicos cuando haya acceso.
- Conserva las versiones exactas en los manifiestos y el lockfile. Usa `npm ci` para reproducir el entorno.
- Separa renderizado e interacción de cliente, simulación autoritativa de servidor y configuración histórica compartida.
- Crea los modelos y escenarios originales en Blender mediante fuentes versionadas. Exporta glTF 2.0 binario y verifica los derivados en Three.js.
- Mantén escala métrica, pivotes coherentes y materiales PBR. Conserva una exportación maestra para herramientas como Unity.
- Ejecuta el pipeline, el chequeo de tipos, la compilación y las pruebas pertinentes. Registra el entorno, los resultados y las limitaciones observadas.
- Entrega los cambios mediante una rama y un pull request. E01 requiere validación explícita de E00.
