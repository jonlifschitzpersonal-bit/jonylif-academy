# Navegadores comerciales y dispositivos físicos (QA-07, parte manual) — guion

**Estado:** preparado en DEV-14, **sin ejecutar**. Lo automático (Chromium, Firefox y WebKit de Playwright, con emulación móvil de Pixel 7 e iPhone 15) corre en `npm run test:e2e:cross`. **Emulación no es dispositivo:** WebKit de Playwright no equivale a Safari comercial ni a un iPhone.

## Combinaciones pendientes
| Navegador / dispositivo | Versión | Quién | Resultado |
|---|---|---|---|
| Safari en macOS | | | NOT RUN |
| Safari en iPhone (iOS) | | | NOT RUN |
| Chrome en Android | | | NOT RUN |

## Entorno
Build local accesible desde la red de la casa: `npm run build` y `node node_modules/next/dist/bin/next start -p 3110 -H 0.0.0.0` para el sitio por defecto, o `node scripts/e2e-capture-server.ts 3120` para el formulario (solo escucha en 127.0.0.1: para el teléfono hace falta un túnel local o cambiar la IP del script en una copia; **no** exponer a internet). Datos ficticios.

## Qué revisar en cada uno
1. Inicio, curso, ayuda y 404: tipografías de la marca, sin desplazamiento horizontal, imágenes nítidas y en su lugar.
2. Rotar el teléfono (vertical y horizontal): nada se corta ni se superpone.
3. Menú móvil: abre, cierra con el botón y vuelve el foco; en el escritorio, Escape.
4. Formulario: el teclado del teléfono es de correo (`@` visible), el campo no queda tapado por el teclado y el error se lee completo.
5. Zoom con los dedos hasta 200 %: el texto se agranda y no se pierde contenido.
6. Atrás, adelante y recarga desde el navegador: la página se mantiene.
7. Red lenta (en Safari: Desarrollo → Condiciones de red; en Chrome Android: DevTools remoto) y modo avión al enviar: aparece el mensaje propio y nunca un éxito falso.
8. **Safari:** activar «Resaltar cada elemento al pulsar Tab» (Ajustes → Avanzado) o usar Option+Tab, y repetir el salto al contenido y el recorrido con teclado. Las pruebas automáticas de WebKit no pueden hacerlo (ver `tests/e2e/helpers.ts`, `LINKS_NOT_TABBABLE`).

Registrar versión, dispositivo, resultado por punto y capturas sin datos personales.
