# Runbook: publicar y retirar un recurso (DEV-17)

**Fuente:** S05_P05 §11 y RS-01 a RS-04; ADR-0005, ADR-0013 y ADR-0022. **Fecha:** 2026-12-16.

**Estado:** el mecanismo existe (etapa 1). R03 1.0.0 es el primer recurso aprobado (2026-12-18). Este runbook no autoriza publicar nada: cada recurso lleva la aprobación del propietario por **ID, versión y checksum** (A5), y una release propia.

## 1. Reglas

- Se publica **de a un recurso** y por una versión exacta. Nunca toda la biblioteca, nunca un recurso por venir dentro de un paquete, y nunca se aprueba solo un cambio de versión.
- El catálogo de referencia del handoff es de solo lectura. Las versiones nuevas (por ejemplo, 1.0.0 con su licencia) se arman en la **carpeta privada de recursos**, fuera del repo, con su propio catálogo privado (`PRIVATE_CATALOG_PATH`) y sus portadas (`PRIVATE_ASSETS_DIR`).
- Nada de borradores, QA, catálogos internos ni ZIP en el repo, en `public/` ni en la release. A `public/` llegan solo las portadas de lo publicado, y las copia `catalog:project`.
- R00 nunca tiene descarga directa: su guía completa sale solo por la entrega protegida (ADR-0013), que tiene sus propios gates (captación, correo y gate Legal).
- Los kits libres se descargan sin correo.

## 2. Requisitos de cada recurso (RS-01)

Cada uno de estos puntos lleva su evidencia en el registro privado (§6). Si falta alguno, el recurso queda **BLOCKED**.

| Requisito | Qué se comprueba | Quién |
|---|---|---|
| Licencia | Texto elegido y aprobado. S03_P08 §8: no poner MIT ni CC por defecto. El ZIP lleva `LICENSE` en lugar de `LICENSE-PENDING.md` | Propietario, con asesoramiento si hace falta |
| Derechos | Fuentes, imágenes, logo y material de terceros con permiso; sin datos personales, claves, material de clientes ni instrucciones peligrosas | Claude Code revisa; el propietario aprueba |
| Contenido del ZIP | Paths seguros (sin absolutos ni `..`), tamaño razonable, README, requisitos y compatibilidad | Claude Code |
| Pruebas reales | R02 a R06: Claude Code autenticado en un entorno aislado, con lo que pide el kit (permisos efectivos, SO real, calidad y consumo de tokens). R09: E2E en navegadores reales, responsive y accesibilidad. R00: el ejercicio probado en Claude Code, lectores, enlaces y PDF/HTML. **Los checks del ZIP y las pruebas sintéticas no cuentan como validación real** | Claude Code, con cuota aprobada por el propietario |
| ~~Revisión de alumno~~ | **No se pide para los kits** desde el 2026-12-17 (decisión del propietario, [ADR-0022](../decisions/ADR-0022-publicacion-recursos.md#actualización-del-2026-12-17-sin-revisión-de-alumno-para-los-kits)). R00 la conserva | — |
| Versión y checksum | Versión nueva (S03: 1.0.0 en el primer release aprobado), con SHA-256 de cada archivo | Claude Code |
| Aprobación | El propietario aprueba ese ID, esa versión y esos checksums, por escrito | Propietario |

**Antes del primer recurso:** el defecto D1 de DEV-17 (cuelgue de WebKit al salir de un 404 armado al pedirlo) quedó cerrado el 2026-12-17 ([informe](../progress/S05_DEV17_resultados_mecanismo.md#defectos)). Con un recurso publicado, las fichas inexistentes pasan a ese tipo de 404. En el smoke de staging hay que recorrer una ficha inventada y salir por «Conocer la formación».

## 3. Publicar (por recurso)

1. **Armar la versión** en la carpeta privada de recursos: licencia, versión y los archivos con su SHA-256. En su catálogo privado, para esa versión: `status: "approved"`, `publishable: true`, la licencia, `release_gates_pending: []` y los metadatos completos.
2. **Registrar la evidencia** en el registro privado (§6) y pedir la aprobación del propietario con: ID, versión, archivos con SHA-256, licencia y evidencia de cada requisito.
3. **Rama y aprobación en el repo.** En `src/content/approvals.json`:

   ```json
   {
     "id": "R03",
     "version": "1.0.0",
     "scopes": ["listing", "download"],
     "files": [{ "file": "<nombre>.zip", "sha256": "<64 hex>" }],
     "approved_by": "propietario",
     "approved_at": "AAAA-MM-DD"
   }
   ```

   Va **sin** correos ni datos personales: el repo es público.
4. **Proyectar:** `npm run catalog:project`. Toma solo la carpeta privada de recursos (`scripts/lib/private-paths.ts`); `PRIVATE_CATALOG_PATH` y `PRIVATE_ASSETS_DIR` la reemplazan. Antes, mirar la portada: las del handoff dicen «Edición en revisión». Revisar el diff de `catalog.public.json` (solo campos del allowlist) y de `public/covers/`. Correr `catalog:check`.
5. **Ajustar las pruebas que fijan lo publicado** (`tests/catalog/public-catalog.test.ts`: PUB-01, `tests/e2e/prod/recursos.spec.ts` y `scripts/smoke-http.ts`) para que reflejen la aprobación nueva. Esto refleja una publicación aprobada; no oculta un fallo.
6. **`npm run check`** completo. `check:artifacts` con el catálogo privado disponible: los demás recursos siguen como marcadores y tienen que dar 0 hallazgos.
7. **PR y merge** con CI verde.
8. **Archivos en el servidor**, primero en staging: copiar cada archivo a `<DELIVERY_FILES_DIR>/<id>/<versión>/<archivo>` (dueño `root`, legible por el usuario del servicio, sin escritura para él) y comprobar el SHA-256 **en el VPS**.
9. **Flag:** `STORAGE_MODE=filesystem`, `DELIVERY_FILES_DIR` absoluto y `DOWNLOADS_ENABLED=true` en el env del entorno. Release con el [runbook de release](runbook-release-rollback.md).
10. **Smoke en staging:**
    - la ficha muestra «Descargar»;
    - la descarga trae los bytes con el SHA-256 aprobado;
    - una versión u otro archivo inventados dan 404;
    - los borradores siguen en 404 (ficha y `/descargas`);
    - el sitemap incluye la ficha solo con la indexación prendida.
11. **Producción:** solo con A4 (producción abierta) y la aprobación A5 de ese recurso. Repetir los pasos 8 a 10, con el smoke **desde internet**: la descarga pasa por Cloudflare, y una regla del dominio puede bloquearla aunque el servidor responda bien (pasó con R03). `/descargas/` ya tiene su excepción para la academia.
12. **Informe:** actualizar el [informe de recursos](recursos-informe.md) (RS-04) y el registro privado con la release y la fecha.

## 4. Retirar una versión (RS-03)

1. Quitar su aprobación de `approvals.json`, o reemplazarla por la de la versión nueva. Proyectar, `npm run check`, PR y merge.
2. Release. Desde ese momento la ficha y su descarga dan 404 aunque el archivo siga en el servidor. También salen del sitemap, de la biblioteca, de los relacionados y de las portadas. Las respuestas son `private, no-cache`, así que no queda copia en Cloudflare y no hace falta purgar.
3. Sacar el archivo de la carpeta privada del VPS y guardarlo en el histórico privado de recursos, **no** en el repo.
4. Registrar el retiro (motivo, release y fecha) en el registro privado y en el informe.
5. Si el archivo tenía un problema de seguridad o de derechos: un archivo ya descargado no se puede recuperar. No se promete borrar copias de terceros.

## 5. Problemas

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| La ficha dice «todavía no están disponibles» con el recurso aprobado | Flag apagado, falta el archivo en la carpeta o el tamaño no coincide | Revisar el env y el archivo; comprobar el SHA-256 en el VPS |
| La descarga vuelve a la ficha con «No pudimos entregar el archivo» | El checksum no coincide, el archivo no se puede leer o desapareció | El registro dice `download.file_error` con `code`. Volver a copiar el archivo aprobado; no regenerarlo con la misma versión |
| La descarga da 403 desde internet y 200 dentro del VPS | Una regla de seguridad de Cloudflare bloquea la ruta o la extensión | Apagar `DOWNLOADS_ENABLED`. Cambiar la regla solo con el OK del propietario, con la excepción más chica posible y guardando antes la regla completa |
| `catalog:project` excluye el recurso por «archivos no coinciden» | El ZIP cambió después de aprobarse | Una versión nueva y una aprobación nueva. Nunca editar el checksum aprobado para que coincida |
| El build falla con «distintos de los aprobados» | Alguien editó a mano `catalog.public.json` o el manifiesto | Volver a proyectar desde el catálogo privado |

## 6. Registro privado de cada publicación (plantilla)

Vive en la carpeta de operaciones privada, **no en el repo**. Una entrada por versión:

```text
Recurso: Rxx · versión: x.y.z · estado: aprobado | retirado
Archivos: <nombre> · <bytes> · <SHA-256>
Licencia: <texto o referencia> · aprobada por / fecha
Derechos y contenido revisados: <fecha · hallazgos>
Pruebas reales: <entorno · versión de Claude Code o navegador · resultado · evidencia>
Revisión de alumno: no se pide para los kits (ADR-0022, 2026-12-17); solo R00
Aprobación A5: propietario · fecha · alcance (listing / download) · release
Publicado en: staging <release · fecha> · producción <release · fecha>
Retiro: <motivo · release · fecha>
```
