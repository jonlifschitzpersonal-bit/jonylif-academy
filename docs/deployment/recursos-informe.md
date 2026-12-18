# Informe de recursos: publicados y pendientes (RS-04, DEV-17)

**Fecha:** 2026-12-18 · **Fuente:** catálogo de la carpeta privada de recursos, leído con `npm run catalog:project` (1 publicado, 6 excluidos) · **Runbook:** [recursos-runbook.md](recursos-runbook.md)

## Resumen

| | Staging | Producción |
|---|---|---|
| Recursos publicados | 1: R03 1.0.0 (2026-12-18, release `e882cc3f8e9b`) | 0 |
| Descarga directa (`DOWNLOADS_ENABLED`) | Prendida | Apagada |
| Entrega protegida de R00 (`ROADMAP_DELIVERY_ENABLED`) | Apagada | Apagada |
| Biblioteca (`/recursos`) | Publicada, detrás de Access | 404 |

**R03 1.0.0 está aprobado** (A5, propietario, 2026-12-18) y en el catálogo público del repo. La tabla muestra lo que está arriba en cada entorno, y se actualiza con cada release. Nada se publica de forma implícita.

## Por recurso

Salvo R03, todos están en borrador (`status: draft`, `publishable: false`), con la licencia sin aplicar: los ZIP traen `LICENSE-PENDING.md`. Ninguno de los otros tiene aprobación del propietario. En la etapa 2, cada uno necesita una versión nueva con su licencia (S03: 1.0.0 en el primer release aprobado), con sus propios checksums.

| ID | Tipo | Versión en el catálogo | Entrega | Gates pendientes | Estado |
|---|---|---|---|---|---|
| R00 | Roadmap (guía PDF + HTML) | `2027-draft` | Protegida por correo (ADR-0013); el mapa esencial es libre | licencia, revisión de alumno, infraestructura de publicación, ejercicio probado en Claude Code, fuentes de marca, logo, enlaces finales | BLOCKED |
| R02 | Starter kit de Claude Code (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, compatibilidad en SO reales, permisos efectivos | BLOCKED |
| R03 | Plantilla de agentes (ZIP, 17982 bytes) | 1.0.0, SHA-256 `b539ea9d574c32d6bedd4c7fa67fbee5b4ee1afd95c79a1fef77ce6c90500e7b` | Directa | Ninguno. Licencia y términos: ADR-0023. Claude Code autenticado: PASS el 2026-12-17 (2.1.351, tres casos). Producción lleva su OK aparte | APROBADO (A5, 2026-12-18) |
| R04 | Kit de equipos de agentes (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, calidad y consumo de tokens reales | BLOCKED |
| R05 | Kit de contexto y tokens (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, calidad y consumo de tokens reales | BLOCKED |
| R06 | Kit de agente Critic (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado | BLOCKED |
| R09 | Starter kit de aplicaciones (ZIP + demo HTML) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, E2E en navegadores, responsive y accesibilidad | BLOCKED |

**Infraestructura de publicación:** desde DEV-17 etapa 1, el mecanismo existe y está probado en local con archivos sintéticos (ADR-0022). Se cierra por recurso cuando sus archivos estén en la carpeta privada del entorno y el smoke de staging pase (runbook §3, pasos 8 a 10).

**Pruebas que ya existen:** el catálogo registra pruebas locales del 2026-12-14 (entre 10 y 21 por kit, en Linux). Son pruebas sintéticas del kit y **no** reemplazan las pruebas reales (S05_P05 §11). La revisión de alumno ya no se pide para los kits (decisión del propietario, 2026-12-17, ADR-0022); R00 la conserva.

## Staging, 2026-12-18 (R03 1.0.0)

- **Archivo:** en la carpeta privada de staging, dueño `root`. El servicio lo lee y no lo puede escribir. SHA-256 comprobado en el VPS.
- **Smoke en el VPS:** se hizo con la misma release y los mismos archivos, en un proceso temporal, interno y sin secretos, porque staging exige Access. La ficha ofrece la descarga y los bytes traen el SHA-256 aprobado. Otra versión, otro archivo, una ficha inventada, R00 y la lista de espera dan 404. El aviso de privacidad es el 1.1.
- **Staging real:** 403 sin credencial en todas las rutas, también en la descarga. Vigía correcto y sin errores.
- **Sin cambios:** los 24 sitios, el panel, los servicios y producción, que sigue en `80e7312e07de` con `/recursos` en 404.
- **No probado:** la descarga desde un navegador con sesión de Access. La hace el propietario.

## Controles RS

| ID | Estado | Evidencia |
|---|---|---|
| RS-01 | PASS para R03 · BLOCKED para los demás | R03 cumple los requisitos del runbook §2; los demás tienen los gates de la tabla |
| RS-02 | PASS | Las aprobaciones de descarga llevan el nombre y el SHA-256 de cada archivo. Un archivo distinto deja el recurso afuera y rompe el build si se edita a mano. Se descarga solo lo que está en el catálogo verificado. Pruebas: un borrador canario con su archivo en la carpeta da 404, y un archivo alterado no se entrega. Con R03: descarga local con el SHA-256 aprobado, y 404 para otra versión, otro archivo y las fichas en borrador |
| RS-03 | PASS | R00 nunca tiene descarga directa (prueba). Kits sin correo. Retiro de una versión: la misma URL da 404 aunque el archivo siga en la carpeta (prueba). Respuestas `private, no-cache`, sin caché compartida |
| RS-04 | PASS | Este informe |
