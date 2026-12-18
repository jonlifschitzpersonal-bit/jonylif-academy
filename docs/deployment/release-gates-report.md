# Informe de gates de lanzamiento y matriz ST/RL/RS (DEV-16, RL-01)

**Fuente:** handoff `specs/release-gates.md`, S05_P05 §9 y §12, y los informes de DEV-05 a DEV-21. **Fecha:** 2026-12-16. **Candidata:** `main` en `82ab4b33d46c` (la misma release en staging y en producción cerrada). **Actualizado:** 2026-12-16, al cerrar la etapa 3. **Actualización 2026-12-17 (etapa 4a):** la candidata pasa a ser `e61f28c9316a`, la que está en staging; producción cerrada pasó a `e61f28c9316a` el 2026-12-17, con el OK del propietario («Si»), y sigue cerrada. Gate Visual en PASS. Plan de la primera apertura (inicio y curso informativos): [apertura-informativa.md](apertura-informativa.md).

**Conclusión: producción NO está lista para abrir.**
- Ningún gate de función está completo. Visual ya está en PASS; los demás gates transversales siguen pendientes.
- La aprobación A4 (RL-09) no se pidió, porque sin gates cerrados no corresponde pedirla.
- Staging privado está listo y funcionando en `staging-academia.jonathanlif.com.ar`.
- Producción está preparada y **cerrada** en `academia.jonathanlif.com.ar`: Access solo para el propietario, mantenimiento prendido y todas las funciones apagadas (etapa 3).

Estados: PASS · FAIL · BLOCKED (depende de un permiso, una persona o un recurso ausente) · NOT RUN · NA (con motivo). Una prueba automática no reemplaza a un lector de pantalla, a un dispositivo físico, a usuarios ni a la revisión legal.

## 1. Gates transversales

| Gate | Estado | Qué falta | De quién depende |
|---|---|---|---|
| **Visual** | **PASS** (2026-12-17) | Nada. El propietario recorrió en staging la release `e61f28c9316a` (DEV-19, DEV-20, DEV-21 y DEV-23, con el retrato real): «está perfecto». El logo y las fuentes están verificados en DEV-04 | — |
| **Accesibilidad** | Riesgo aceptado para el sitio informativo (2026-12-17) · pendiente para la lista de espera | Automático: PASS (QA-01 a QA-06, contraste, teclado, foco, reflow y movimiento reducido). **QA-11, lector de pantalla: BLOCKED**; requisito de la etapa 4b | Una persona con lector de pantalla (guion en `docs/qa/`) |
| **Compatibilidad** | Pendiente | 3 motores y emulación: PASS. **QA-07, Safari comercial, iPhone y Android físicos: NOT RUN** | Propietario, con sus dispositivos |
| **UX** | Riesgo aceptado para el sitio informativo (2026-12-17) · pendiente para la lista de espera | **QA-15, sesiones con usuarios: BLOCKED**; requisito de la etapa 4b | Propietario |
| **Curso** | **PASS** (2026-12-17) | El propietario aprobó la hoja del curso ([apertura-informativa §2](apertura-informativa.md)) | — |
| **Legal y privacidad** | v1 para el sitio informativo (2026-12-17) · pendiente para la lista de espera | Privacidad y términos v1 con el contacto real y los proveedores del sitio informativo (Cloudflare y Hostinger); la v1 de privacidad declara que cubre solo el sitio, así que no habilita formularios ni analítica (ADR-0026). Para la 4b falta la v2: Supabase y Resend, la conservación de datos (incluidos los 28 días de copias, ADR-0021), el borrado y la supresión | Propietario; revisión de un abogado opcional, no hecha |
| **Infraestructura** | Staging PASS; producción cerrada PASS (etapa 3: base, servicio, copias, vigía y ensayos) | Al abrir (A4): comprobar el `robots.txt` combinado de Cloudflare y la app (decisión del propietario: queda prendido); D3 ya corregido | Desarrollo, en la publicación |
| **Publicación** | Pendiente | Proyección pública revisada (catálogo vacío: PASS); rollback ensayado en staging y en producción cerrada (PASS); autorización A4 | Propietario |

## 2. Gates por función

| Función | Gates que necesita | Estado | Por defecto hasta aprobar |
|---|---|---|---|
| **Inicio y curso informativos** | Visual, UX, accesibilidad, compatibilidad, curso, legal e infraestructura | Pendiente (todos los de §1) | No se publica. Los CTA no simulan altas |
| **Lista de espera** | Lo anterior, más captación, verificación, correo, copias y consentimientos | Captación: pruebas BE en PASS (DEV-09 y DEV-10) y alta con correo real en staging (DEV-15). Copias y restauración reales: PASS en staging (etapa 2). **Legal: pendiente** | OFF (`CAPTURE_ENABLED=false`) |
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
| RL-02 | PASS (staging y producción cerrada) | Copia diaria del VPS a R2 por un Worker que solo escribe, con un token por entorno. Staging: una copia real (180 filas sintéticas) restaurada con 6 de 6 controles en 10,2 s ([backup-restore §5](backup-restore.md)). Producción: la primera copia (base vacía) restaurada con 6 de 6 controles en 9,8 s ([backup-restore §6](backup-restore.md)) |
| RL-03 | PASS (staging y producción cerrada) | Staging: N → N-1 → N en 2,3 s y 2,0 s; mantenimiento prendido y apagado en 1,9 s; cambio y vuelta de configuración con comparación byte a byte. Producción: N → N-1 → N en 2,3 s y 1,9 s. 24 sitios iguales antes y después en las dos etapas ([runbook §7](runbook-release-rollback.md)) |
| RL-04 | PASS (staging) · parcial (producción) | Dominio verificado, SPF, DKIM y DMARC en PASS, confirmación probada (plan-staging §11). Producción: clave propia `academia-produccion`, solo de envío, instalada; el envío real se prueba al prender la captación (A4) |
| RL-05 | PASS (staging y producción cerrada) | Producción tiene su propio vigía (sitio en `127.0.0.1:3001`, estado operativo y copias), con los mensajes marcados «producción». Staging: vigía cada 5 min con aviso a Telegram: sitio, estado operativo y copias. Ensayado con la base inaccesible y con un correo rechazado. Los ensayos encontraron dos defectos y se corrigieron ([ADR-0021, actualización](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-etapa-2-en-staging)) |
| RL-06 | BLOCKED | Presupuesto de USD 0 y cuotas revisadas ([operations §5](operations.md)). El lugar del proyecto de producción se liberó el 2026-12-16 (el proyecto viejo de `us-west-2` está pausado y el propietario borró otro proyecto suyo). Falta que confirme la renovación del VPS (28/12/2026) |
| RL-07 | PASS | Flags apagados por defecto y validados en el servidor (env, API, procesador y sitemap). Producción no admite correo `fake` con captación. Modo mantenimiento nuevo, con smoke |
| RL-08 | PASS (staging) · FAIL para abrir (producción) | Staging y producción cerrada: `noindex` y todo detrás de Access, salvo el `robots.txt` gestionado de Cloudflare, que se sirve antes de Access. Producción: (1) ese `robots.txt` es una opción de toda la zona `jonathanlif.com.ar`; el propietario decidió dejarlo prendido y revisarlo al abrir (ADR-0021); (2) ~~defecto D3~~ corregido el 2026-12-16: la indexación se decide al arrancar el servidor y `smoke:indexing` lo prueba con la indexación apagada y prendida (el límite de las fichas de recursos se cerró en DEV-17: ahora se arman al pedirlas, ADR-0022). `canonical`: correcto (`https://academia.jonathanlif.com.ar/...`) |
| RL-09 | BLOCKED | No hay aprobación A4. Se pide por versión y por función cuando cierren los gates de §1 y §2 |
| RL-10 | NOT RUN | Producción existe pero está cerrada: no hay nada publicado que revisar |
| RS-01 | NA (hoy) · BLOCKED por recurso | Ningún recurso para publicar. Los 7 tienen licencia y pruebas reales pendientes; la revisión de alumno queda solo para R00 (ADR-0022, 2026-12-17) ([informe de recursos](recursos-informe.md)) |
| RS-02 | PASS | Catálogo público vacío; escaneo de cada release con 53 marcadores del catálogo privado: 0 hallazgos. DEV-17: aprobación de descarga atada al SHA-256 de cada archivo y descarga solo de lo aprobado, con canario de borrador en 404 (ADR-0022) |
| RS-03 | PASS (mecanismo, local) · NA (publicación) | R00 solo por entrega protegida; kits sin correo; retiro de versión probado en local (ADR-0022). R00 sigue en borrador y la entrega apagada |
| RS-04 | PASS | [Informe de recursos](recursos-informe.md): 0 publicados, 7 pendientes con sus gates |

**Resumen:**
- Staging listo.
- Producción: preparada y cerrada, con la misma release que staging.
- Producción publicada: no.
- Recursos habilitados: ninguno.

## 4. Qué destraba la apertura, en orden

1. ~~Etapa 2~~: hecha el 2026-12-16 (RL-02, RL-03 y RL-05 en PASS en staging).
2. **Propietario:** guardar la clave privada de copias en su gestor de contraseñas y confirmar la renovación del VPS (RL-06).
3. ~~Etapa 3~~: hecha el 2026-12-16. Producción preparada y cerrada, y staging mudado a `staging-academia.jonathanlif.com.ar`.
4. ~~**Antes de A4:** corregir D3 y decidir el `robots.txt` gestionado de Cloudflare~~ (hechos el 2026-12-16: queda prendido y se comprueba al abrir).
5. **Gates de §1:** visual, curso y legal dependen del propietario. Accesibilidad (lector de pantalla), compatibilidad (dispositivos físicos) y UX (usuarios) dependen de personas o equipos que hoy no están.
6. **A4:** aprobación por versión y por función. La primera apertura posible es inicio y curso informativos, con todo lo demás apagado; después, la lista de espera.
7. **Etapa 4a (aprobada el 2026-12-17):** primero el sitio informativo; la lista de espera queda para la etapa 4b. Gates, hoja del curso, QA-07 corto, aceptación de riesgo de QA-11 y QA-15, y checklist de la A4 en [apertura-informativa.md](apertura-informativa.md). Borradores legales en `docs/legal/`.
