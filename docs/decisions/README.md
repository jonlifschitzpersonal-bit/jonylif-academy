# Registro de decisiones (ADR)

Append-only: no se borra ni se reescribe una decisión. Si una cambia, se agrega un ADR nuevo que la reemplaza y se anota «Reemplazada por ADR-xxxx» en la original.

| ID | Título | Estado | Fecha |
|---|---|---|---|
| [ADR-0001](ADR-0001-stack-local.md) | Stack de desarrollo local (D-S05-01) | Aprobada | 2026-12-14 |
| [ADR-0002](ADR-0002-ubicacion-repo.md) | Repo `jonylif-academy-app`, separado del paquete de referencias | Aprobada | 2026-12-14 |
| [ADR-0003](ADR-0003-node-24.md) | Node 24 LTS | Aprobada | 2026-12-14 |
| [ADR-0004](ADR-0004-remoto-publico.md) | Remoto GitHub público y push automático | Aprobada (excepción) | 2026-12-14 |
| [ADR-0005](ADR-0005-proyeccion-catalogo.md) | Proyección pública del catálogo, fail closed | Aprobada (PR #2) | 2026-12-14 |
| [ADR-0006](ADR-0006-design-system.md) | Design system, fuentes y laboratorio local | Aprobada (PR #3) | 2026-12-14 |
| [ADR-0007](ADR-0007-inicio-curso.md) | Contenido y comportamiento de inicio y curso | Aprobada (PR #4) | 2026-12-14 |
| [ADR-0008](ADR-0008-biblioteca-fichas-roadmap.md) | Biblioteca, fichas y roadmap | Aprobada (PR #5; temáticas del catálogo) | 2026-12-15 |
| [ADR-0009](ADR-0009-auxiliares-seo.md) | Ayuda, legales, 404, metadata, robots y sitemap | Aprobada (PR #6) | 2026-12-15 |
| [ADR-0010](ADR-0010-modelo-datos.md) | Modelo de datos de captación, migraciones y PostgreSQL local | Aprobada (PR #7) | 2026-12-15 |
| [ADR-0011](ADR-0011-solicitudes.md) | Solicitudes: API, idempotencia, límites y formularios | Aprobada (PR #8); reemplazada en parte por ADR-0012 | 2026-12-15 |
| [ADR-0012](ADR-0012-verificacion-correo.md) | Verificación por correo, recuperación y outbox | Aprobada (PR #9); reemplazada en parte por ADR-0013 | 2026-12-15 |
| [ADR-0013](ADR-0013-entrega-r00.md) | Entrega protegida de R00: derecho, sesión de descarga y archivos verificados | Aprobada (PR #10) | 2026-12-15 |
| [ADR-0014](ADR-0014-novedades-baja.md) | Novedades: confirmación propia, baja y trazabilidad | Aprobada (PR #11) | 2026-12-15 |
| [ADR-0015](ADR-0015-analitica.md) | Analítica propia mínima, UTMs, reporte y observabilidad | Aprobada (PR #12) | 2026-12-15 |
| [ADR-0016](ADR-0016-qa-transversal.md) | QA transversal: motores, política de contenido, seguridad y rendimiento | Implementada, en revisión | 2026-12-15 |
| [ADR-0017](ADR-0017-orden-consentimientos.md) | Orden real del historial de consentimientos (corrige DEV-12) | Implementada, en revisión | 2026-12-15 |
| [ADR-0018](ADR-0018-runtime-hostinger.md) | Runtime y entrada de staging en el VPS: Node 24 + systemd, Cloudflare Tunnel + Access | Aprobada y ejecutada (A2 y A3, 2026-12-16) | 2026-12-15 |
| [ADR-0019](ADR-0019-movimiento.md) | Movimiento en el sitio: principios, prototipo e implementación (DEV-19) | Aprobada e implementada; reglas de scroll y marca reemplazadas en parte por ADR-0020 | 2026-12-16 |
| [ADR-0020](ADR-0020-scroll-portada.md) | Portada animada con el scroll, brillo de cobre y robotitos de agentes (DEV-20) | Aprobada, implementada y en staging | 2026-12-16 |
| [ADR-0021](ADR-0021-respaldos-mantenimiento.md) | Copias de la base, restauración, modo mantenimiento y entrada de producción (DEV-16) | Implementada en local (etapa 1), en revisión | 2026-12-16 |
| [ADR-0022](ADR-0022-publicacion-recursos.md) | Publicación de recursos por versión y checksum, descarga directa y retiro (DEV-17); reemplaza en parte a ADR-0008 | Aprobada; etapa 1 implementada en local, sin recursos publicados | 2026-12-16 |
| [ADR-0023](ADR-0023-licencia-kits.md) | Licencia de los kits gratuitos: MIT para el código de ejemplo y términos propios para guías y plantillas (DEV-17) | Decidida; falta aprobar el texto de los términos | 2026-12-17 |
| [ADR-0024](ADR-0024-motion-v2.md) | Motion Design V2: GSAP, escenas por scroll, demos de resultados y contadores (DEV-22); reemplaza en parte a ADR-0019 y ADR-0020 | No aprobada por el propietario; reemplazada por ADR-0025 | 2026-12-17 |
| [ADR-0025](ADR-0025-landing-skills.md) | Repensar la landing con Taste Skill y UI UX Pro Max (DEV-23): el propietario eligió la dirección A, índice editorial, y renombró niveles y módulos para no repetir «agentes»; reemplaza a ADR-0024 y en parte a ADR-0019 y ADR-0020 | Implementada en la portada; en revisión en el PR | 2026-12-17 |
| [ADR-0026](ADR-0026-apertura-por-etapas.md) | Abrir producción en dos etapas: primero el sitio informativo y después la lista de espera; textos legales v1 en borrador (DEV-16) | Aprobada | 2026-12-17 |
| [ADR-0027](ADR-0027-design-system-v2.md) | Design system nuevo: blanco, negro y un trío cian, amarillo y coral, con Lexend y ventanas oscuras como gráficos (DEV-24); reemplaza en parte a ADR-0006, 0019, 0020 y 0025 | Implementada en la rama; en revisión del propietario | 2026-12-18 |

Heredadas y aún como **propuesta** (S05_P01 V3 §13): D-S05-02 (Supabase sin Auth; la parte de Storage se reemplaza por una carpeta privada del servidor en ADR-0013), D-S05-03 (VPS Hostinger), D-S05-04 (Resend, fake primero; el adaptador existe apagado desde ADR-0012), D-S05-05 (privado por defecto), D-S05-06 (confirmada: token 30 min en ADR-0012 y sesión 15 min en ADR-0013), D-S05-07 (analytics sin PII y desactivado: confirmada en ADR-0015), D-S05-08 (0 USD incrementales; en P04 también «medición propia mínima»: confirmada en ADR-0015). D-S05-09 (semántica correo/archivo) y D-S05-10 (retención, presupuestos y alertas) se resuelven en ADR-0015; D-S05-10 sigue como propuesta hasta el gate Legal. Cada una se confirma en su ticket.
