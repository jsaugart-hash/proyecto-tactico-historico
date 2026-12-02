# Incorporación de arte externo

Depositar los paquetes suministrados en `inbox/`. Conservar por separado el archivo original y sus mapas. Registrar en `manifest.json` un objeto por modelo con los campos `file`, `source`, `author`, `license`, `commercialUse`, `redistribution`, `sha256` y `changes`. La revisión humana debe comprobar que la licencia cubre explotación comercial y la redistribución del GLB y del HTML autónomo. Conservar atribuciones y avisos que exija la licencia. Las texturas adjuntas requieren comprobación de procedencia y licencia propia. La revisión inicial no ha incorporado arte externo.

```bash
blender -b --factory-startup --python-exit-code 1 \
  --python assets-blender/scripts/import_external.py -- nombre.fbx /tmp/modelo-revisado.glb
```

El script admite GLB/glTF, FBX y OBJ. Verificar metros, eje vertical, normales, UV, dependencias de imágenes y pivote en Blender. Corregir el material de origen antes de exportar si OBJ o FBX pierde enlaces a mapas. Usar sRGB para color base y datos lineales para normal, rugosidad, metalicidad y AO. El GLB intermedio se importa en un archivo de trabajo separado. Para integrarlo en la muestra, ajustar escala y pivote, elaborar una colisión simple y medir materiales, triángulos y tamaño. Mantener el original y el registro de licencia. Incorporar en la distribución únicamente los archivos ya revisados.

Para aportar arte profesional a esta muestra, priorizar un kit modular de muro de mampostería, una fachada de adobe parcialmente revocada, dinteles y carpintería medievales, un módulo de cubierta con teja curva, un olivo mediterráneo con al menos dos LOD y un conjunto de utilería de fragua y mercado. Añadir mapas tileables de piedra caliza, revoco, madera envejecida, suelo de tierra y pavimento: color base, normal tangente, rugosidad y AO cuando proceda, preferiblemente 1K o 2K, con escala métrica. Formatos GLB, FBX u OBJ con mapas PNG/TIFF separados. Adjuntar las licencias y atribuciones.
