# Resultado DEV-17, etapa 1: mecanismo de publicación de recursos por versión y checksum

**Fecha:** 2026-12-16. **Rama:** `feat/DEV-17-publicacion-recursos`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida

`main` en `88c5712`. DEV-16 sigue en curso: producción cerrada y gates de función pendientes.

El propietario aprobó el 2026-12-16 («SI») dividir DEV-17 en dos etapas:

- **Etapa 1, el mecanismo en local, sin publicar nada:** es lo que se hizo en esta rama.
- **Etapa 2, recurso por recurso:** licencia, versión nueva, pruebas reales, revisión de alumno y aprobación. Cada paso necesita su aprobación.

No se tocó el VPS, Cloudflare, Supabase, Resend ni DNS. No se publicó ningún recurso y no se copió ningún archivo de la biblioteca al repo ni a `public/`.

## Qué se hizo

El detalle está en [ADR-0022](../decisions/ADR-0022-publicacion-recursos.md).

- **Aprobación atada al checksum.** Con alcance `download`, cada aprobación lleva el nombre y el SHA-256 de cada archivo. Si un archivo cambia sin una aprobación nueva:
  - el recurso queda fuera de la proyección;
  - el sitio y la verificación del manifiesto de R00 hacen fallar el build si alguien edita los JSON a mano.
- **Descarga directa de kits libres** en `/descargas/<slug>/<versión>/<archivo>`.
  - Va con el flag `DOWNLOADS_ENABLED`, apagado, desde la carpeta privada del servidor.
  - Antes de enviar se verifican el tamaño y el SHA-256.
  - Lo que no está aprobado es 404.
  - Si el archivo está alterado o falta, vuelve a la ficha con un aviso.
  - Sin correo. Sin caché compartida, así que el retiro es inmediato.
- **Ficha.** Se arma al pedirla y ofrece «Descargar» solo si el servidor puede entregar el archivo. Un slug no publicado sigue en 404 (`dynamicParams = false`). Muestra un aviso `role="alert"` si la descarga falló. Esto cierra el límite de las fichas que quedó de D3 (DEV-16).
- **Portadas.** `catalog:project` copia a `public/covers/` solo las de recursos publicados y borra las demás. `catalog:check` y una prueba de CI lo controlan.
- **Documentos:**
  - [runbook de recursos](../deployment/recursos-runbook.md): publicar, retirar, problemas y plantilla del registro privado;
  - [informe de recursos](../deployment/recursos-informe.md): RS-04.
- **Actualizados:**
  - el [informe de gates](../deployment/release-gates-report.md), con RS-01 a RS-04 y el límite de RL-08;
  - [copias](../deployment/backup-restore.md), en la fila de archivos de recursos;
  - el ADR-0008, enlazado como reemplazado en parte;
  - `.env.example`.
- **Smoke HTTP:** dos rutas de `/descargas`, con nombres sintéticos, tienen que dar 404 en el build. Además, el 404 de una ficha inexistente tiene que ser el armado de antemano (`x-nextjs-prerender`), por D1.

## Pruebas

| Prueba | Resultado |
|---|---|
| `npm run check` completo (lint, secretos, tipos, unitarias, base, build, artefactos, smokes y E2E), 2026-12-17, con la corrección de D1: 334 unitarias, 117 de base, 4 smokes, 263 E2E y 922 E2E cruzadas (24 omitidas por diseño) | PASS |
| `tests/unit/downloads.test.ts` (nuevo): configuración, archivo aprobado con cabeceras, 304, canario de borrador con su archivo presente → 404, otra versión, otro nombre, traversal, archivo alterado o ausente → 303 sin bytes, R00 sin descarga directa, retiro y disponibilidad en la ficha | PASS |
| Proyección y verificación: aprobación sin archivos, archivos de más, checksum o nombre distintos, R00 con un archivo cambiado y retiro | PASS |
| `npm run catalog:check` con el catálogo privado real: 0 publicados y 7 excluidos; `public/covers/` coincide | PASS |
| Build de producción con un kit **sintético** aprobado de forma temporal (después se volvió al catálogo vacío). Con la configuración prendida: la ficha ofrece la descarga y `canonical`; los bytes coinciden con el SHA-256 aprobado y las cabeceras son las esperadas; otra versión, otro archivo y otro slug dan 404; un archivo alterado da 303 con aviso y el registro `download.file_error` con el código `checksum`; la ficha aparece en el sitemap. El **mismo build** sin configuración: sin descarga, `/descargas` en 404 y `noindex` | PASS |
| Lab E2E: aviso de descarga fallida anunciado sin ocultar la descarga. El 2026-12-17 falló una vez porque el locator encontraba también el anunciador de rutas de Next (`role="alert"`, fuera de `<main>`); se acotó a `<main>`, como las demás pruebas de avisos, y pasó 3 de 3 en todos los navegadores del laboratorio | PASS |
| Revisión del 2026-12-17 (ver D1): build con el catálogo vacío y con el kit sintético. Catálogo vacío: la ficha queda armada de antemano y el 404 de un slug inventado trae `x-nextjs-prerender` (smoke nuevo); prueba de 404 en WebKit escritorio y móvil, 20 de 20. Kit sintético, **mismo build** con y sin configuración: con ella la ficha ofrece «Descargar», el archivo sale con el SHA-256 aprobado, `attachment` y `private, no-cache`, otra versión da 404 y el aviso `?descarga=error` se anuncia; sin ella no hay descarga y `/descargas` da 404. `canonical` no se volvió a probar (exige la indexación abierta) | PASS |
| Pruebas reales de los kits, revisión de alumno y licencias | NOT RUN: etapa 2, dependen del propietario |
| Smoke en staging o producción con un recurso publicado | NOT RUN: no hay recurso aprobado |

## Defectos

- **D1, cerrado el 2026-12-17 (venía de DEV-19, no de este ticket): WebKit se cuelga al salir de un 404 armado al pedirlo.**
  - **Qué pasa:** desde un 404 que el servidor arma en el momento, un clic a otra página hace que la pestaña se cuelgue («Page crashed» en el WebKit de Playwright en Windows).
  - **Dónde ya pasaba antes de esta rama:** en `/recursos` y `/recursos/roadmap`, que hoy son 404 porque no hay recursos.
  - **Dónde no pasa:** con «reducir movimiento», sin View Transitions, en Chromium y en Firefox. La causa es el fundido entre páginas (View Transitions de React, ADR-0019) sobre ese tipo de 404. No se probó en un Safari real.
  - **Cómo lo destapó DEV-17:** la primera versión hacía que todas las fichas inexistentes fueran ese tipo de 404, y la prueba de 404 de WebKit falló (2 de 920 en la suite cruzada). La ficha volvió a `dynamicParams = false`.
  - **Corrección del 2026-12-17:** `dynamicParams = false` no alcanzaba. `dynamic = "force-dynamic"` seguía haciendo armar al pedirlo el 404 de los slugs inventados (sin `x-nextjs-prerender`), y la prueba de 404 de WebKit fallaba de forma intermitente: 2 de 922 en la suite cruzada y 2 de 5 en repetición, contra 10 de 10 en `main`. Se cambió `force-dynamic` por `connection()` dentro de la ficha. Con el catálogo vacío, el 404 vuelve a ser el armado de antemano (20 de 20 en WebKit), y un smoke nuevo lo controla.
  - **Cierre, 2026-12-17:** el cuelgue lo provoca el fundido al salir con un botón del propio 404. Next entrega el 404 armado al pedirlo como documento de error y lo arma en el navegador. Los botones del 404 ahora navegan con carga completa, igual que ya pasaba desde el 404 armado de antemano. Detalle y pruebas en el ajuste de [ADR-0019](../decisions/ADR-0019-movimiento.md). Con un recurso publicado (kit sintético temporal), los botones del 404 de una ficha inventada pasaron 54 de 54. Sigue sin probarse en un Safari real.
- **Corregido antes del commit:** la primera versión del smoke usaba nombres reales de archivos en borrador, que no estaban en el repo público. Se cambiaron por nombres sintéticos.

## Impacto

- Sin migraciones ni dependencias nuevas.
- `DOWNLOADS_ENABLED` queda apagado y no cambia nada en staging ni en producción hasta que se apruebe un recurso.
- `/recursos/<slug>` pasa a armarse al pedirla. Hoy no hay fichas (catálogo vacío), así que no cambia nada visible.

## En staging (2026-12-17)

Pedido del propietario («subi a staging lo de hoy»): lo mergeado el 2026-12-17, PR #41 a #45 (este mecanismo, el cierre de D1 y la documentación de R03 y de la licencia).

- **Release `f1b167c9abcf`** (workflow manual, run 50078380479), con los cuatro smokes sobre el artefacto exacto. Verificada en local: SHA-256 igual al de CI, 2.361 archivos sin diferencias con el manifiesto y 53 marcadores del catálogo privado (el del handoff y el de la carpeta privada de recursos) sin hallazgos en `.next/` y `public/`. El único texto que coincide en todo el paquete es el nombre del roadmap en la plantilla de correo del servidor: no se sirve al navegador y está igual desde DEV-10.
- **Sin migración** y sin cambios de configuración: `DOWNLOADS_ENABLED` sigue apagado (no está en el env de staging), así que `/descargas` responde 404 y las fichas no ofrecen descarga.
- Copia previa de la base de staging (`backup.run`, a R2). Instalada en staging: arrancó en 2 s con 403 sin credencial. Producción siguió en `82ab4b33d46c`, sin reiniciar; quedan en el servidor la release actual de staging, la anterior (`0253e5898df3`) y la de producción.
- Línea base antes y después: mismos códigos en los 24 sitios, el panel, producción y staging (Access pide login); mismos servicios activos y sin unidades fallidas; carga entre 0,4 y 0,5. El procesador de correos corrió bien con la release nueva.
- Smoke con login del propietario, 2026-12-17: PASS. Entró por Access, la ficha inventada `/recursos/no-existe` dio el 404 de la marca y desde ahí «Conocer la formación» y «Volver al inicio» cargaron sin colgarse («anda perfecto»). No quedó registrado en qué navegador: el cierre de D1 en un Safari real sigue sin confirmar.

## Pendiente (etapa 2, por recurso, con aprobación)

**Antes de publicar:** ~~cerrar D1~~ cerrado el 2026-12-17 (ver Defectos).

1. **Licencia, decidida por el propietario el 2026-12-17 ([ADR-0023](../decisions/ADR-0023-licencia-kits.md)):** MIT para el código de ejemplo (scripts, hooks, configuraciones) y términos propios para las guías y plantillas. Los términos permiten usarlas y adaptarlas en proyectos personales y de clientes, pero no redistribuir ni vender el kit. Se descartaron: CC BY 4.0 para todo, MIT + CC BY-NC-SA («no comercial» es ambiguo para trabajos pagos) y términos propios también para el código. Falta: redactar el texto de los términos y que el propietario lo apruebe; se recomienda que lo revise un abogado (S03_P08 §8).
2. **Primer recurso, decidido por el propietario el 2026-12-17:** R03, la plantilla para crear agentes. Es el kit más chico, con 21 archivos y 23 KB. **Corrección:** al recomendarlo se dijo que era un solo archivo y sin código, mirando solo la carpeta suelta del paquete. El ZIP trae dos scripts de Python en `checks/`, así que le tocan las dos licencias de ADR-0023.
3. **Versión nueva** del kit con la licencia, en una carpeta privada fuera del repo, con su catálogo privado. **R03 1.0.0, preparada el 2026-12-17, salvo los pendientes de la licencia:**
   - La carpeta privada de recursos vive junto a la de operaciones, fuera del repo. Tiene:
     - la fuente editable;
     - una copia del catálogo privado del handoff, que no se toca;
     - un registro privado;
     - un armador de ZIP reproducible que falla cerrado.
   - Cambios de la 1.0.0:
     - `LICENSE.md`: MIT para `checks/` y el subagente; la referencia a los términos para el resto;
     - `TERMINOS.md` reemplaza a `LICENSE-PENDING.md`;
     - `resource.json` queda solo con datos estables;
     - el README deja de decir «borrador».
   - Quedan marcados como pendientes, y el armador no arma el ZIP final hasta completarlos:
     - el texto de los términos, que el propietario dejó para más adelante;
     - el titular del copyright de la MIT;
     - la fecha de publicación.
   - Mientras tanto hay un ZIP **candidato**, solo para las pruebas. Es reproducible: dos armados dan el mismo SHA-256. Las 10 pruebas locales del kit pasan desde el ZIP descomprimido, pero no cuentan como validación real.
   - En el catálogo privado, R03 pasa a 1.0.0 con licencia, en borrador y sin archivo. Tiene 3 gates pendientes: texto de los términos, Claude Code autenticado y revisión de alumno. `catalog:check` lo sigue excluyendo por esas razones y `check:artifacts` no encuentra material privado en el build (51 marcadores).
4. **Pruebas reales:** Claude Code autenticado en un entorno aislado (consume cuota) y la revisión de un alumno (una persona).
   - **R03, prueba real: PASS, 2026-12-17.** El propietario autorizó el consumo de cuota.
     - **Entorno:** Claude Code 2.1.351, en modo no interactivo con el prompt literal del README.
     - **Aislamiento:** sin hooks, plugins ni MCP del usuario; con permisos que niegan todo lo no aprobado; una carpeta y una sesión nuevas por caso.
     - **Resultado:** en los tres casos (`missing-time`, `complete`, `unknown`) la sesión delegó de verdad al subagente.
       - El subagente leyó solo el brief, el fixture y el formato.
       - Ningún archivo cambió y no hubo permisos denegados.
       - El validador del kit da OK.
       - La revisión contra la lista de aceptación pasa en los 9 criterios.
     - **Costo:** unos 0,37 USD.
     - **Límite:** no se pudo usar el modo `--bare`, porque exige una clave de API, así que no se puede descartar que se haya cargado el CLAUDE.md global del usuario.
     - **Hallazgo:** en 2 de 3 casos la sesión principal envolvió el JSON en texto o en un bloque de código. Se le sumó al paso 5 del README cómo copiar solo el objeto. Es un cambio de indicaciones que no altera el agente, y el candidato se volvió a armar.
     - La evidencia está en el registro privado. En el catálogo privado, R03 pasa a probado el 2026-12-17 con Claude Code 2.1.351.
   - **R03, revisión de alumno:** no se pide. El propietario la sacó para todos los kits el 2026-12-17 (ADR-0022, actualización).
   - **R03, texto de los términos:** aprobado por el propietario el 2026-12-17 y aplicado en la fuente; sin revisión legal (ADR-0023). Candidato nuevo armado; el validador del kit pasa 10 de 10.
   - **R03, titular de la MIT:** «jonylif academy», decidido por el propietario el 2026-12-17 (ADR-0023).
5. **Aprobación por ID, versión y checksum**, PR, release a staging con el archivo en la carpeta privada y `DOWNLOADS_ENABLED=true`, y smoke.
6. **Producción:** solo con A4 (DEV-16) y A5.
