# Informe de recursos: publicados y pendientes (RS-04, DEV-17)

**Fecha:** 2026-12-16 · **Fuente:** catálogo privado del handoff, leído con `npm run catalog:project` (0 publicados, 7 excluidos) · **Runbook:** [recursos-runbook.md](recursos-runbook.md)

## Resumen

| | Staging | Producción |
|---|---|---|
| Recursos publicados | 0 | 0 |
| Descarga directa (`DOWNLOADS_ENABLED`) | Apagada | Apagada |
| Entrega protegida de R00 (`ROADMAP_DELIVERY_ENABLED`) | Apagada | Apagada |
| Biblioteca (`/recursos`) | 404: sin recursos publicados no hay biblioteca | 404 |

Nada se publica de forma implícita. El catálogo público y `approvals.json` están vacíos, y ningún archivo de recursos está en el servidor.

## Por recurso

Todos están en borrador (`status: draft`, `publishable: false`), con la licencia sin definir: los ZIP traen `LICENSE-PENDING.md`. Ninguno tiene aprobación del propietario. En la etapa 2, cada uno necesita una versión nueva con su licencia (S03: 1.0.0 en el primer release aprobado), con sus propios checksums.

| ID | Tipo | Versión en el catálogo | Entrega | Gates pendientes | Estado |
|---|---|---|---|---|---|
| R00 | Roadmap (guía PDF + HTML) | `2027-draft` | Protegida por correo (ADR-0013); el mapa esencial es libre | licencia, revisión de alumno, infraestructura de publicación, ejercicio probado en Claude Code, fuentes de marca, logo, enlaces finales | BLOCKED |
| R02 | Starter kit de Claude Code (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, compatibilidad en SO reales, permisos efectivos | BLOCKED |
| R03 | Plantilla de agentes (ZIP) | 1.0.0 en preparación (catálogo privado nuevo, 2026-12-17); 0.1.0 en el del handoff | Directa | fecha de publicación y aprobación A5 (términos aprobados el 2026-12-17, ADR-0023). Claude Code autenticado: PASS el 2026-12-17 (2.1.351, tres casos) | BLOCKED |
| R04 | Kit de equipos de agentes (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, calidad y consumo de tokens reales | BLOCKED |
| R05 | Kit de contexto y tokens (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, calidad y consumo de tokens reales | BLOCKED |
| R06 | Kit de agente Critic (ZIP) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado | BLOCKED |
| R09 | Starter kit de aplicaciones (ZIP + demo HTML) | 0.1.0 | Directa | licencia, infraestructura de publicación, Claude Code autenticado, E2E en navegadores, responsive y accesibilidad | BLOCKED |

**Infraestructura de publicación:** desde DEV-17 etapa 1, el mecanismo existe y está probado en local con archivos sintéticos (ADR-0022). Se cierra por recurso cuando sus archivos estén en la carpeta privada del entorno y el smoke de staging pase (runbook §3, pasos 8 a 10).

**Pruebas que ya existen:** el catálogo registra pruebas locales del 2026-12-14 (entre 10 y 21 por kit, en Linux). Son pruebas sintéticas del kit y **no** reemplazan las pruebas reales (S05_P05 §11). La revisión de alumno ya no se pide para los kits (decisión del propietario, 2026-12-17, ADR-0022); R00 la conserva.

## Controles RS

| ID | Estado | Evidencia |
|---|---|---|
| RS-01 | NA (hoy) · BLOCKED para cada recurso | Ningún recurso para publicar; cada uno tiene los gates de la tabla |
| RS-02 | PASS | Las aprobaciones de descarga llevan el nombre y el SHA-256 de cada archivo. Un archivo distinto deja el recurso afuera y rompe el build si se edita a mano. Se descarga solo lo que está en el catálogo verificado. Pruebas: un borrador canario con su archivo en la carpeta da 404, y un archivo alterado no se entrega. Catálogo vacío y escaneo de artefactos limpio |
| RS-03 | PASS (mecanismo, local) · NA (publicación) | R00 nunca tiene descarga directa (prueba). Kits sin correo. Retiro de una versión: la misma URL da 404 aunque el archivo siga en la carpeta (prueba). Respuestas `private, no-cache`, sin caché compartida |
| RS-04 | PASS | Este informe |
