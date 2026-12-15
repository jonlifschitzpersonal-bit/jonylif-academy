# Resultado DEV-11: entrega protegida de R00 con sesión de descarga

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-11-entrega-r00`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `0ade0ae`, con DEV-10 ya mergeado (PR #9).

El propietario aprobó el plan con cuatro recomendaciones:
1. carpeta privada en el servidor (no Storage de Supabase);
2. guía HTML aislada, aunque el progreso del checklist no se guarde;
3. una sola sesión vigente por persona;
4. el evento `roadmap_delivery_success` queda para DEV-13.

No hay migraciones ni dependencias nuevas: el esquema de DEV-08 ya tenía `resource_access` y `access_sessions`.

## Qué se implementó
El detalle está en ADR-0013.

- **Manifiesto privado de entrega** (`src/server/delivery/manifest.json`):
  - lo genera `npm run catalog:project` solo para R00 aprobado con alcance `download` en esa versión;
  - exige un PDF y un HTML con tamaño y SHA-256;
  - se verifica al cargar contra la proyección y las aprobaciones;
  - **hoy está vacío**.
- **Gate de entrega**, evaluado en cada petición: flag, almacenamiento privado, base de datos y manifiesto.
  - La captación del roadmap ahora también lo exige.
  - Cerrado, las tres rutas dan 404.
- **Confirmación del roadmap:** en la misma transacción se crean el derecho (uno por versión) y una sesión de 15 min.
  - La credencial va solo en una cookie `HttpOnly`, con `SameSite=Strict`, `Path=/recursos/roadmap`, y `Secure` + `__Secure-` en HTTPS.
  - La recuperación reutiliza el derecho y revoca la sesión anterior.
  - Un derecho revocado no se reabre.
- **`/recursos/roadmap/guia` y `/descarga`:** revalidan en cada pedido sesión, derecho, versión, y tamaño y SHA-256 del archivo. Recién entonces envían los bytes.
  - Sin acceso o con un archivo fallido, redirigen (303) a `/gracias`, nunca a un archivo.
  - La guía va con CSP `sandbox` sin mismo origen y scripts permitidos por hash.
- **`/recursos/roadmap/gracias`** (vista `resultado-roadmap`) muestra el estado real de la base: lista, sin acceso, no disponible, error del servicio y archivo no entregado.
- **`/confirmar` (roadmap):**
  - con acceso, muestra «Preparando tu guía…» y pasa a `/gracias`;
  - sin acceso, dice que la guía no está disponible.
- **Textos:**
  - la FAQ del roadmap describe la entrega solo si está abierta;
  - el correo del roadmap menciona el acceso temporal (sigue siendo BORRADOR).
- **Configuración:**
  - `STORAGE_MODE=disabled|filesystem`, `DELIVERY_FILES_DIR` y `ACCESS_SESSION_TTL_MINUTES` (tope 60);
  - `ROADMAP_DELIVERY_ENABLED` sin almacenamiento es una configuración inválida.
- **Laboratorio:** `/laboratorio/flujos/entrega?estado=…` y dos escenarios nuevos en `/laboratorio/flujos/confirmar?p=roadmap`.
- **Fixtures sintéticos:** `tests/fixtures/delivery/R00/0.0.0-fixture/` (guía y PDF). Llevan el marcador `FIXTURE-ENTREGA-R00-NO-PUBLICAR`, que ahora también busca `check:artifacts`.

### Arreglos de la CI y de las pruebas (en la misma rama)
- **El CI de `main` del merge de DEV-10 falló dos veces por causas ajenas al código**, y quedó verde en el tercer intento.
  - **1.ª falla:** el repositorio apt de Microsoft respondió 403 al instalar Chromium. El workflow ahora lo quita antes de instalar: no lo usamos.
  - **2.ª falla:** un E2E de DEV-10 falló de forma intermitente («el correo fake no recibió el mensaje»).
    - Causa: `deliver()` contaba los correos *después* de la solicitud. Con las pruebas en paralelo, otro procesador podía haber enviado ya ese correo, y la espera no terminaba nunca.
    - Arreglo: ahora cuenta los correos ya leídos por dirección.
    - Además, el correo fake escribe cada JSON de forma atómica (temporal y rename).
- **El servidor E2E de captación** ahora configura un almacenamiento vacío junto con `ROADMAP_DELIVERY_ENABLED`, porque la configuración nueva lo exige. El roadmap sigue cerrado, porque no hay entrega aprobada.

## Pruebas

| Comprobación | Resultado |
|---|---|
| `npm run check` completo (lint, typecheck, test, test:db, build, check:artifacts, smoke, test:e2e) | **PASS** (3 min 5 s) |
| Unitarias (vitest) | **PASS** 195/195 (eran 168).<br>Nuevas:<br>- almacenamiento verificado (checksum, tamaño, ausente, path traversal, carpeta dentro de la app);<br>- CSP de la guía;<br>- cookie;<br>- configuración;<br>- gate y sesión del handler;<br>- manifiesto de entrega;<br>- proyección de R00 |
| Integración SQL (PostgreSQL 17 embebido, rol de aplicación) | **PASS** 80/80 (71 de antes y 9 nuevas).<br>Recorrido real: alta → procesador → correo fake → `POST /api/confirm` → cookie → archivo con SHA-256 correcto (BE-14).<br>Replay y 4 confirmaciones simultáneas: un solo derecho y una sola sesión (BE-07).<br>Recuperación sobre el mismo derecho con la sesión anterior revocada.<br>Sesión vencida, credencial inventada, otra versión, derecho revocado y gate cerrado: denegados (BE-13).<br>Archivo alterado o ausente: aviso sin bytes (BE-14).<br>Curso y roadmap independientes.<br>La base rechaza un derecho sobre una intención pendiente o del curso |
| E2E | **PASS** 159/159 (prod, lab y capture; eran 151) |
| E2E prod, nuevas | `/gracias`, `/guia` y `/descarga` dan 404 real, `no-store`, `noindex` y `no-referrer`, aun con una cookie inventada. Ninguna página enlaza a ellas |
| E2E capture, nuevas | Con el flag y el almacenamiento configurados pero sin entrega aprobada, las tres rutas dan 404 |
| E2E lab, nuevas | Paso de `/confirmar` a la entrega (foco en el H1, paso «3. Entrega»); confirmado sin acceso; los seis estados de la vista de entrega; sin desborde y sin violaciones axe a 390 y 1440 px |
| Smoke | **PASS**. Con la configuración por defecto, las tres rutas nuevas dan 404 con `noindex` |
| `check:artifacts` | **PASS**: 53 marcadores (incluido el del fixture de entrega) y nada privado en `.next/` ni en `public/` |
| `catalog:check` con el catálogo privado real | **PASS**: 0 publicados y manifiesto de entrega vacío, iguales a los archivos versionados |
| Mutaciones (cada una se revirtió y se verificó byte a byte) | Las 7 se detectaron:<br>- sin vencimiento de sesión, 1 prueba falla;<br>- sin control de versión, 1;<br>- reabrir un derecho revocado, 1;<br>- no revocar la sesión anterior, 1;<br>- sin checksum, 2;<br>- sin control de sesión en el handler, 3;<br>- guía con mismo origen, 2 |
| Revisión visual contra el prototipo | Capturas a 390 y 1440 px en `docs/progress/evidence/dev-11/`: lista y sin acceso. La jerarquía coincide con «Tu guía está lista.»: estado, H1 con acento, «Abrir mi guía digital» como principal y «Descargar PDF» como secundario |

**Quedó sin ejecutar** (fuera de alcance o requiere aprobación):
- recorrido de navegador de punta a punta con descarga real. El build no tiene R00 publicado y no se agregó un fixture al build para forzarlo; lo cubren la integración con la base real y el laboratorio;
- entrega con los archivos reales de R00 (siguen en borrador);
- prueba en el VPS con el proxy real (caché, cabeceras y cookie `Secure`);
- lectores de pantalla y navegadores distintos de Chromium (DEV-14).

## Defectos y limitaciones
- **Corregido durante el ticket:** el primer borrador del estado «error del servicio» repetía «Tu guía está lista…» como título, lo que anunciaba un éxito que no había ocurrido. Ahora dice «No pudimos comprobar tu acceso.».
- **Limitación conocida:** en la guía digital, el progreso del checklist no se guarda entre visitas (`localStorage` está bloqueado por el aislamiento). El PDF es la copia permanente.
- **Limitación conocida:** revocar un acceso se hace hoy por SQL; no hay panel.
- **Limitación conocida:** `delivery.served` indica que el servidor envió el archivo completo y verificado. No prueba lectura ni una descarga terminada.

## Decisiones nuevas
- **ADR-0013**, de la 1 a la 8: manifiesto, gate, derecho y sesión, revalidación, archivos y CSP, pantallas, medición y fixtures.
- **ADR-0012** pasa a «Aprobada (PR #9)» y queda reemplazada en parte (§10).
- **D-S05-06** queda confirmada completa.
- **D-S05-02:** su parte de Storage pasa a una carpeta privada del servidor.

## Impacto
- **Con la configuración por defecto, y aun con los flags encendidos:** nada cambia para el público. R00 sigue en borrador y el manifiesto está vacío, así que las rutas nuevas dan 404 y el formulario del roadmap sigue cerrado.
- **Para habilitar la entrega hacen falta:**
  1. aprobar R00 por versión con alcance `download`;
  2. correr `npm run catalog:project`;
  3. copiar los archivos aprobados a la carpeta privada del VPS;
  4. configurar `STORAGE_MODE`, `DELIVERY_FILES_DIR` y `ROADMAP_DELIVERY_ENABLED` (DEV-15/16).

## Gates pendientes
- **R00** (`release-gates.md`): licencia, prueba del ejercicio y con lectores, enlaces, acceso autorizado al PDF y al HTML, y correo aprobado.
- **Legal:** conservación de derechos y sesiones de acceso; texto del correo.
- **Visual:** vista de entrega.
- **Captación** y **Lanzamiento:** sin cambios respecto de DEV-10.

## Siguiente paso
DEV-12: preferencias, consentimiento de novedades y baja idempotente.
