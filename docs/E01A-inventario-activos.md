# E01A · Inventario y licencias

Todos los modelos, materiales, texturas y clips de E01A se generaron para este proyecto. Se conserva la autoría del repositorio. La aldea es una interpretación original de una población fortificada ibérica del siglo XII. Caliza, adobe, madera, arcilla y pizarra diferencian los edificios. Los muros, la torre, el pozo y las cubiertas usan formas constructivas plausibles para la ambientación.

| Elemento | Archivo o colección | Procedencia |
| --- | --- | --- |
| Horno, casa del patio, vivienda alta, taller, concejo, almacén, mercado, establo, casa del arriero y casa del puente | `assets/library/e01a/arquitectura.glb` | Blender y `scripts/e01a/village.py`. Incluye los muros, torres y puerta. |
| Puertas, ventanas, balcones, dinteles, elementos de madera y peldaños | `assets/library/e01a/aberturas.glb` | Blender y `scripts/e01a/village.py`. |
| Cubiertas de teja y pizarra, remates y cobertizos | `assets/library/e01a/cubiertas.glb` | Blender y `scripts/e01a/village.py`. |
| Pozo, puestos, carros, barriles, cestas, sacos, herramientas, empedrado, cercas y escalinata | `assets/library/e01a/mobiliario.glb` | Blender y `scripts/e01a/details.py`. |
| Terreno sectorizado, desniveles, caminos y textura de suelo | `assets/library/e01a/terreno.glb` | Blender, `village.py` y `ground.py`. |
| Olivos, cipreses, retamas, hierba y roca | `apps/client/public/e01a/vegetacion.glb` | Blender y `details.py`. Dos variantes por prototipo. |
| Viajero, rig, sockets y animaciones de locomoción | `apps/client/public/e01a/personaje.glb` | Blender y `character.py`. Altura de 1,82 m en reposo incluida la cofia. |
| Terreno navegable, edificios, fortificación y cobertura | `apps/client/public/e01a/colision.glb` | Proxies geométricos de Blender para Rapier. |
| Escenario visual consolidado | `apps/client/public/e01a/aldea.glb` | Exportación conjunta de las cinco colecciones de escenario. |
| Maestro Blender | `assets/source/e01a/Barranco.blend` | Colecciones nombradas, atlas empaquetados, rig, acciones NLA y distribución de instancias. |

Las colecciones de arquitectura, mobiliario, terreno y cubiertas mantienen posiciones de la misión. Para reutilizar una pieza, importa su GLB por colección y normaliza el origen de la pieza elegida en la nueva misión. Los prototipos de vegetación y el personaje se exportan cerca del origen con escala métrica. Los clips están disponibles en el editor de acciones de Blender y en el GLB del personaje.

Los recursos externos se limitan a dependencias de software. Three.js y Meshoptimizer usan MIT, KTX-Software usa Apache-2.0 y sus componentes conservan sus propios avisos. El transcodificador Basis Universal llega con la distribución fijada de Three.js. El lockfile registra las dependencias, incluidas las de compilación. No se incorporaron modelos, imágenes, fuentes tipográficas ni animaciones de terceros.
