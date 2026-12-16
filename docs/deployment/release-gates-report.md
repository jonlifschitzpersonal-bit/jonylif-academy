# Informe de gates de lanzamiento y matriz ST/RL/RS (DEV-16, RL-01)

**Fuente:** handoff `specs/release-gates.md`, S05_P05 §9 y §12, y los informes de DEV-05 a DEV-21. **Fecha:** 2026-12-16. **Candidata:** `main` + rama `feat/DEV-16-respaldos`.

**Conclusión: producción NO está lista para abrir.**
- Ningún gate de función está completo.
- La aprobación A4 (RL-09) no se pidió, porque sin gates cerrados no corresponde pedirla.
- Staging privado está listo y funcionando.

Estados: PASS · FAIL · BLOCKED (depende de un permiso, una persona o un recurso ausente) · NOT RUN · NA (con motivo). Una prueba automática no reemplaza a un lector de pantalla, a un dispositivo físico, a usuarios ni a la revisión legal.

## 1. Gates transversales

| Gate | Estado | Qué falta | De quién depende |
|---|---|---|---|
| **Visual** | Pendiente | Que el propietario vea DEV-19, DEV-20 y DEV-21 en staging, con el retrato real. El logo y las fuentes están verificados en DEV-04 | Propietario |
| **Accesibilidad** | Pendiente | Automático: PASS (QA-01 a QA-06, contraste, teclado, foco, reflow y movimiento reducido). **QA-11, lector de pantalla: BLOCKED** | Una persona con lector de pantalla (guion en `docs/qa/`) |
| **Compatibilidad** | Pendiente | 3 motores y emulación: PASS. **QA-07, Safari comercial, iPhone y Android físicos: NOT RUN** | Propietario, con sus dispositivos |
| **UX** | Pendiente | **QA-15, sesiones con usuarios: BLOCKED** por decisión del propietario | Propietario: hacerlas o aceptar el riesgo por escrito |
| **Curso** | Pendiente | El texto no promete fechas, precio ni cupos (ADR-0007). Falta que el propietario apruebe programa, alcance y condiciones para producción | Propietario |
| **Legal y privacidad** | Pendiente | Privacidad y términos responden 404 hasta tener texto aprobado. Faltan el contacto real, los proveedores (Supabase, Resend y Cloudflare), la conservación de datos (incluidos los 28 días de copias, ADR-0021) y el tratamiento | Propietario y quien haga la revisión legal |
| **Infraestructura** | Staging PASS; producción NOT RUN | Copias reales y restauración (etapa 2); producción preparada (etapa 3); `robots.txt` gestionado de Cloudflare | Aprobación de las etapas 2 y 3 |
| **Publicación** | Pendiente | Proyección pública revisada (catálogo vacío: PASS); rollback ensayado en staging (etapa 2); autorización A4 | Propietario |

## 2. Gates por función

| Función | Gates que necesita | Estado | Por defecto hasta aprobar |
|---|---|---|---|
| **Inicio y curso informativos** | Visual, UX, accesibilidad, compatibilidad, curso, legal e infraestructura | Pendiente (todos los de §1) | No se publica. Los CTA no simulan altas |
| **Lista de espera** | Lo anterior, más captación, verificación, correo, copias y consentimientos | Captación: pruebas BE en PASS (DEV-09 y DEV-10) y alta con correo real en staging (DEV-15). **Copias y restauración reales: NOT RUN. Legal: pendiente** | OFF (`CAPTURE_ENABLED=false`) |
| **Roadmap R00** | Lo anterior, más licencia, ejercicio y lectores probados, PDF/HTML y entrega protegida | R00 en borrador; manifiesto de entrega vacío | OFF |
| **Novedades (marketing)** | Consentimiento separado, baja con correo real, política y permiso de uso | Mecanismo y pruebas en PASS (DEV-12); baja con correo real: NOT RUN; legal: pendiente | OFF (`MARKETING_ENABLED=false`) |
| **Analítica** | Gates AN, aviso de privacidad y conservación aprobados | AN en PASS (DEV-13); legal: pendiente | OFF (`ANALYTICS_ENABLED=false`) |
| **Biblioteca y kits** | Proyección pública y aprobación de cada recurso (DEV-17) | Ningún recurso aprobado | Catálogo vacío |
| **Indexación** | Lanzamiento y dominio aprobados | — | OFF (`INDEXING_ENABLED=false`) |

La lista de espera puede abrir aunque R00 no esté listo. Un sitio informativo solo puede mostrarse si no sugiere funciones cerradas. Hoy, con la captación apagada, la lista de espera muestra un estado informativo en lugar del formulario, y el CTA del header está apagado en `site-nav.ts` (ADR-0011).

## 3. Matriz de 26 controles

| ID | Estado | Evidencia o motivo |
|---|---|---|
| ST-01 a ST-12 | PASS (ST-04 con observación) | [plan-staging §7](plan-staging.md). ST-04: el snapshot de Hostinger no lo confirmó el propietario |
| RL-01 | PASS | Este informe: inventario de gates por función y transversales, con estado y responsable |
| RL-02 | NOT RUN | Etapa 1 en PASS con datos sintéticos: ida y vuelta en la base de prueba, y ensayo de punta a punta con los comandos reales, 6 de 6 controles ([backup-restore](backup-restore.md)). Falta copiar staging a R2 y restaurar esa copia (etapa 2) |
| RL-03 | NOT RUN | Hay vuelta atrás automática si la versión nueva no arranca: ocurrió de verdad el 2026-12-16 (release `7ac5615328e9`). Mantenimiento probado en el build (`smoke:maintenance`, 11 de 11). Falta el ensayo completo en staging (runbook §7) |
| RL-04 | PASS (staging) · NOT RUN (producción) | Dominio verificado, SPF, DKIM y DMARC en PASS, confirmación probada (plan-staging §11). Producción: falta su clave propia |
| RL-05 | NOT RUN | Señales y umbrales definidos ([operations](operations.md)). Faltan los avisos por Telegram (etapa 2) |
| RL-06 | BLOCKED | Presupuesto de USD 0 y cuotas revisadas ([operations §5](operations.md)). Falta que el propietario confirme la renovación del VPS (28/12/2026) y borre el proyecto de `us-west-2`, condición para el de producción |
| RL-07 | PASS | Flags apagados por defecto y validados en el servidor (env, API, procesador y sitemap). Producción no admite correo `fake` con captación. Modo mantenimiento nuevo, con smoke |
| RL-08 | PASS (staging) · NOT RUN (producción) | Staging: `noindex` y todo detrás de Access. Producción: falta apagar el `robots.txt` gestionado de Cloudflare para ese hostname y comprobar `canonical` y sitemap |
| RL-09 | BLOCKED | No hay aprobación A4. Se pide por versión y por función cuando cierren los gates de §1 y §2 |
| RL-10 | NOT RUN | No hay producción |
| RS-01 | NA | Ningún recurso para publicar (DEV-17) |
| RS-02 | PASS | Catálogo público vacío; escaneo de cada release con 53 marcadores del catálogo privado: 0 hallazgos |
| RS-03 | NA | R00 en borrador y entrega apagada (DEV-17) |
| RS-04 | NOT RUN | El informe de recursos es de DEV-17 |

**Resumen:**
- Staging listo.
- Candidata de producción: no hay (etapas 2 y 3).
- Producción publicada: no.
- Recursos habilitados: ninguno.

## 4. Qué destraba la apertura, en orden

1. **Etapa 2** (con aprobación): copias reales y restauración (RL-02), ensayo de vuelta atrás (RL-03) y avisos (RL-05).
2. **Propietario:** confirmar la renovación del VPS y borrar el proyecto de `us-west-2` (RL-06).
3. **Etapa 3** (con aprobación): producción preparada y cerrada; staging se muda de hostname (RL-04 y RL-08 de producción).
4. **Gates de §1:** visual, curso y legal dependen del propietario. Accesibilidad (lector de pantalla), compatibilidad (dispositivos físicos) y UX (usuarios) dependen de personas o equipos que hoy no están.
5. **A4:** aprobación por versión y por función. La primera apertura posible es inicio y curso informativos, con todo lo demás apagado; después, la lista de espera.
