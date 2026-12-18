# ADR-0022 — Publicación de recursos por versión y checksum, descarga directa y retiro (DEV-17)

- **Estado:** etapa 1 (mecanismo, en local) implementada. No hay ningún recurso aprobado: el catálogo sigue vacío y la descarga sigue apagada en todos los entornos.
- **Fecha:** 2026-12-16.
- **Aprobación:** el propietario aprobó la etapa 1 el 2026-12-16 («SI»). La etapa 2, que publica recurso por recurso, necesita su aprobación en cada paso.
- **Contexto:**
  - S05_P05 §11 y la matriz RS-01 a RS-04;
  - `specs/product-scope.md`: un recurso gratuito aprobado se descarga directo, sin cuenta ni alta de marketing, salvo R00;
  - S03_P08 §8: no poner MIT ni Creative Commons por defecto;
  - ADR-0005 (proyección), ADR-0008 §6 (descargas cerradas por código) y ADR-0013 (entrega protegida de R00).
- **Reemplaza en parte a:** ADR-0008 §6. La constante `DOWNLOADS_AVAILABLE` desaparece. Ahora la descarga se habilita con dos condiciones, cada una con su control:
  - una aprobación revisada en el repo;
  - la configuración del servidor.

## Decisiones

1. **La aprobación de descarga queda atada a los archivos exactos.**
   - Con alcance `download`, cada aprobación de `src/content/approvals.json` lleva `files`: el nombre y el SHA-256 de cada archivo.
   - Sin ese alcance, una aprobación no puede llevar archivos.
   - La proyección compara los archivos del catálogo privado con los aprobados: mismos nombres, mismos checksums y ninguno de más. Si no coinciden, el recurso queda **fuera** del catálogo, incluido el listado, hasta que haya una aprobación nueva.
   - El sitio, al cargar, y la verificación del manifiesto de R00 repiten la comparación. Si alguien edita a mano el catálogo público o el manifiesto de entrega, el build falla.
   - Un path inseguro o un archivo sin checksum siguen abortando la proyección (ADR-0005 §4).
2. **Descarga directa de kits libres:** `GET /descargas/<slug>/<versión>/<archivo>` (`src/server/downloads/http.ts`).
   - **Flag:** `DOWNLOADS_ENABLED`, apagado por defecto. Exige `STORAGE_MODE=filesystem` con la misma carpeta privada de R00 (`DELIVERY_FILES_DIR`, con la estructura `<id>/<versión>/<archivo>`). Esa carpeta no puede estar dentro de la app.
   - **Qué se sirve:** solo un archivo que figure tal cual en el catálogo público verificado. Todo lo demás es 404 real, con el mismo aspecto que el flag apagado: borradores, otra versión, otro nombre, traversal y R00.
   - **De dónde sale la ruta física:** del catálogo, nunca del pedido.
   - **Verificación:** antes de enviar un byte se comprueban el tamaño y el SHA-256. Si algo falla, no se envía nada: hay un 303 a la ficha con `?descarga=error`, que muestra un aviso `role="alert"`, y el registro guarda un código sin datos.
   - **Sin correo ni registro**, como pide product-scope.
   - **Cabeceras:**
     - `attachment`, `nosniff` y `noindex`;
     - CSP `default-src 'none'; sandbox`, por si el navegador abre una demo HTML en lugar de guardarla. La CSP general del sitio no se aplica en `/descargas`.
   - **Caché:** `private, no-cache` con `ETag` igual al SHA-256, y 304 si coincide. Cloudflare no guarda la respuesta, así que **retirar una versión surte efecto con la release, sin purgar nada**. Los archivos pesan entre 15 y 31 KB, así que no hace falta CDN.
   - **Medición:** el registro anota `download.served` con el recurso, la versión y el formato. Es evidencia técnica de la respuesta, no de una descarga terminada. El clic se sigue midiendo con `resource_download_click` (DEV-13).
3. **La ficha ofrece la descarga solo si se puede entregar.**
   - `/recursos/<slug>` pasa a armarse al pedirla (`connection()` en la ficha; no `force-dynamic`, que también hacía armar al pedirlo el 404 de los slugs inventados, ver D1). Con eso, `canonical` y la descarga salen de la configuración del servidor, no del armado de la release. Así se cierra el límite de las fichas que quedó anotado en el defecto D3 de DEV-16.
   - Un slug no publicado sigue siendo 404 real: `dynamicParams = false`, así que nunca se arma una ficha por un slug inventado. Mientras no haya recursos, ese 404 se arma de antemano. Con recursos publicados se arma al pedirlo, igual que el de `/recursos`; ver el defecto D1 del informe (WebKit y View Transitions, de DEV-19), cerrado el 2026-12-17 con el ajuste de ADR-0019.
   - El botón aparece solo con el flag abierto y con cada archivo presente en la carpeta privada con el tamaño aprobado. El checksum se comprueba al descargar.
4. **Portadas.**
   - `npm run catalog:project` copia a `public/covers/` solo las portadas de recursos publicados, desde `PRIVATE_ASSETS_DIR` (por defecto, `assets/` del handoff), y borra cualquier otra.
   - `catalog:check` falla si no coinciden.
   - Una prueba de CI comprueba que en `public/covers/` no haya portadas de recursos no publicados.
   - La portada se aprueba junto con el listado, y cualquier cambio queda a la vista en el diff del PR.
5. **Retiro de una versión.**
   - Se quita su aprobación, se vuelve a proyectar y se hace una release.
   - Con eso desaparecen la ficha (404), la descarga (404 aunque el archivo siga en la carpeta), el sitemap, la biblioteca, los relacionados y la portada.
   - El archivo se saca de la carpeta privada del VPS y se guarda en el histórico privado.
   - Pasos detallados en el [runbook de recursos](../deployment/recursos-runbook.md).
6. **Registro privado de cada publicación.** El repo es público (ADR-0004).
   - `approvals.json` guarda solo lo que el sitio necesita verificar: id, versión, alcances, archivos con checksum, quién aprobó y la fecha.
   - Fuera del repo, en la carpeta de operaciones privada, queda el registro de cada publicación: licencia, gates con su evidencia, pruebas reales, revisión del alumno y release. Plantilla en el runbook.
7. **El código no cambia por recurso.** Publicar un kit es un cambio de datos revisado:
   - catálogo privado con la versión nueva;
   - aprobación con checksums;
   - proyección;
   - PR;
   - release.

## Alternativas descartadas

- **Servir los kits como archivos estáticos (`public/` o Nginx):** saltea la verificación del checksum y el 404 de un retiro dependería de borrar a mano. También mezcla archivos aprobados con el artefacto de la app.
- **Caché pública con purga en Cloudflare:** agrega un paso manual al retiro y una credencial más, sin beneficio con archivos de este tamaño.
- **Atar solo la versión, sin checksum:** un ZIP regenerado con la misma versión se publicaría sin que nadie lo apruebe. S05_P05 pide aprobar por ID y checksum.
- **Mantener `DOWNLOADS_AVAILABLE` como constante:** obligaba a armar una release distinta para staging y producción. La aprobación ya es el cambio revisado.

## Consecuencias

- Sin migraciones ni dependencias nuevas.
- **Configuración:** se agrega `DOWNLOADS_ENABLED`, apagado; `.env.example` está actualizado.
- **Pruebas:**
  - `tests/unit/downloads.test.ts`: del catálogo proyectado a la respuesta HTTP, con un kit sintético y un borrador «canario» cuyo archivo está en la carpeta. Cubre el archivo alterado o ausente, el retiro, R00 sin descarga directa y la ficha.
  - Pruebas de proyección y verificación de checksums.
  - El smoke HTTP comprueba que `/descargas` sea 404 en el build.
- **Etapa 2, por recurso:** licencia elegida por el propietario, versión nueva con la licencia, pruebas reales, revisión de un alumno, aprobación, release y, en el servidor, el archivo en la carpeta privada y `DOWNLOADS_ENABLED=true`. Nada de eso está hecho.

## Actualización del 2026-12-17: sin revisión de alumno para los kits

- **Decisión del propietario** (2026-12-17, «para todos los kits»): la revisión de alumno deja de ser un requisito para publicar los kits R02, R03, R04, R05, R06 y R09. Reemplaza ese punto de RS-01 (S05_P05 §11) y de la etapa 2 de este ADR; lo demás sigue igual.
- **Sigue igual:** licencia aprobada, derechos y contenido revisados, pruebas reales (Claude Code autenticado o navegadores, según el kit), versión con SHA-256 y aprobación A5 por ID, versión y checksum.
- **R00 no cambia:** es una guía con entrega protegida, no un kit. Conserva su gate de revisión de alumno hasta que el propietario decida otra cosa.
- **Riesgo aceptado:** nadie del público prueba antes si el kit se entiende sin ayuda. Las pruebas reales comprueban que funciona, no que sea claro. Lo que reporten los primeros usuarios entra como una versión nueva.
- **Aplicado:** se quitó `learner_validation` de los seis kits en el catálogo privado de la carpeta de recursos (el del handoff es de solo lectura y no se toca). El runbook y el informe de recursos están actualizados.

## Actualización del 2026-12-18: primer recurso publicado

- **R03 1.0.0 aprobado** por el propietario (A5, «si apruebo»), por ID, versión y SHA-256. Alcance: ficha y descarga. Producción lleva su OK aparte.
- **Navegación:** «Recursos gratuitos» (encabezado) y «Recursos» (pie) se prenden solos cuando el catálogo público tiene algún recurso, igual que los enlaces legales. Antes era un cambio a mano.
- **Ruta del catálogo privado:** una sola definición (`scripts/lib/private-paths.ts`) para la proyección, los escaneos y las pruebas. Por defecto usa la carpeta privada de recursos, no el handoff, que conserva R03 como borrador 0.1.0.
- **Aviso de privacidad 1.1:** menciona las descargas sin registro. Sigue cubriendo solo el sitio informativo.
- **Producción:** el propietario dio el OK el mismo día («si esta ok»), con la descarga prendida y los Términos 1.1, que remiten a la licencia incluida en cada descarga. No cambia la licencia de R03 (ADR-0023).
