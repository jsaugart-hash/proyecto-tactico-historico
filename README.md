# Proyecto Táctico Histórico

Videojuego táctico 3D original para Android e iOS. **Barranco de la Encina**, la aldea jugable de E01A, está en `/e01a.html`. **Patio del olivar**, el visor de E00, está en `/`.

## Ejecutar en Codex Web

Selecciona este repositorio en un entorno Linux de Codex Cloud. Usa Node.js y npm en las versiones de `.nvmrc` y `package.json`, Blender 4.3.2 y las bibliotecas de sistema que requiera Chromium.

```bash
./scripts/setup-cloud.sh
npm run build
npm test
```

El pipeline instala KTX-Software 4.4.2 para Linux x86-64 o arm64 en `.cloud/tools` y verifica el SHA-256 del archivo oficial. La primera ejecución requiere acceso a GitHub Releases.

Si el entorno ya proporciona Chromium, ejecuta `export PLAYWRIGHT_CHROMIUM_EXECUTABLE="$(command -v chromium)"` antes de los comandos. Sin esa variable, la preparación instala el Chromium de Playwright en `.cloud/ms-playwright`. Se puede seleccionar otro ejecutable de Blender con `BLENDER_BIN`.

- `npm run assets` regenera el GLB desde Blender y comprime la malla con Meshopt y la textura con KTX2 (Basis Universal ETC1S).
- `npm run assets:e01a` regenera el maestro Blender, la biblioteca modular y los activos de la aldea.
- `E01A_CAPTURES=1 npm test -- --workers=1` genera las capturas y métricas de E01A.
- `npm run server` inicia la sala técnica en el puerto local 2567. El visor se sirve de forma independiente.
- `E00_CAPTURES=1 npm test` escribe las capturas en `docs/capturas/`. Playwright utiliza el puerto local 3100 y puede ejecutarse con la vista previa del puerto 3000 activa.

## Abrir el prototipo en un móvil

1. En la configuración del entorno, comprueba que **HTTP Previews** incluya el puerto **3000**. Si lo añades, aplica la modificación al chat.
2. Compila con `npm run build` y ejecuta `PTH_PREVIEW_HOST=DOMINIO npm run preview`. Sustituye `DOMINIO` por el nombre de host exacto de la URL HTTPS del puerto 3000, sin protocolo ni barra final. Vite escucha en `0.0.0.0:3000`.
3. Abre la URL HTTPS del portal en Safari o Chrome y autentícate con la cuenta propietaria del entorno. Añade `/e01a.html` para entrar en la aldea.
4. Usa el joystick para moverte. Arrastra para desplazar la cámara, pellizca para acercar o alejar y usa los botones para girar o recuperar el seguimiento. En teclado, usa WASD o las flechas, Mayús para correr y C para cambiar de postura.

## Generar los proyectos de Capacitor

Después de compilar el visor, ejecuta desde la raíz:

```bash
cd apps/client
npx --no-install cap add android
npx --no-install cap add ios --packagemanager SPM
npx --no-install cap sync
```

Ejecuta `cap add` una vez por plataforma y `cap sync` después de volver a compilar el visor. La compilación de Android requiere el SDK en un ejecutor cloud. La de iOS requiere un ejecutor macOS con Xcode.

## Documentación

- [Informe E01A](docs/E01A-informe-diorama.md)
- [Inventario y licencias E01A](docs/E01A-inventario-activos.md)
- [Arquitectura](docs/architecture.md)
- [Hoja de ruta](docs/roadmap.md)
- [Informe E00](docs/E00-informe-entorno.md)
- [Captura de escritorio](docs/capturas/e00-escritorio.png)
- [Captura móvil emulada](docs/capturas/e00-movil.png)
