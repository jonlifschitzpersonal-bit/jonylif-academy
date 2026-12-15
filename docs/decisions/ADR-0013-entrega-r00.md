# ADR-0013 — Entrega protegida de R00: derecho, sesión de descarga y archivos verificados (DEV-11)

- **Estado:** Implementada, en revisión (DEV-11)
- **Fecha:** 2026-12-15
- **Contexto:**
  - S05_P03 §4 (`resource_access`, `access_sessions`), §7 (DEV-11) y matriz BE-13/BE-14;
  - S05_P01 V3 §10 (almacenamiento privado; D-S05-06);
  - S05_P05 (R00 protegido, nunca en `public/`);
  - `specs/flow-contracts.md` (estado de entrega propio, «un clic no es entrega»);
  - `specs/product-scope.md` (no habilitar el formulario de una guía que no se puede entregar);
  - vista `resultado-roadmap` de `views.json` (`/recursos/roadmap/gracias`, «Tu guía está lista.»).
- **Aprobación:** el propietario aprobó el plan el 2026-12-15 con las cuatro recomendaciones:
  1. carpeta privada en el servidor;
  2. guía aislada sin guardar el progreso;
  3. una sesión vigente por persona;
  4. evento de entrega postergado a DEV-13.
- **Reemplaza en parte a:**
  - ADR-0012 §10: el resultado del roadmap ya no se muestra en `/confirmar` cuando hay acceso.
  - D-S05-02 en su parte de Storage: no se usa Storage de Supabase.
  - El modo `STORAGE_MODE=supabase`, que figuraba en la configuración sin implementar.

## Decisiones

1. **Manifiesto privado de entrega** (`src/server/delivery/manifest.json`, esquema en `src/domain/catalog/delivery.ts`).
   - Lo genera `npm run catalog:project`, junto con la proyección pública, y `catalog:check` compara los dos archivos.
   - Solo incluye R00 cuando está publicado y tiene aprobación `download` **para esa versión**.
   - Exige exactamente un PDF y un HTML, cada uno con tamaño y SHA-256. Si no, la proyección aborta.
   - Guarda solo el nombre de cada archivo, nunca su ruta privada.
   - Se verifica al importar contra la proyección y las aprobaciones: si alguien lo edita a mano sin aprobación, el build falla.
   - Hoy está vacío: `{"schema_version":1,"deliveries":[]}`.
   - Es solo de servidor: no se sirve y ningún componente lo importa.
   - R00 sigue sin descarga pública (ADR-0005 §5).
2. **Gate de entrega** (`deliveryOpenFor`, evaluado en cada petición):
   - `ROADMAP_DELIVERY_ENABLED`;
   - `STORAGE_MODE=filesystem` con `DELIVERY_FILES_DIR` absoluta;
   - `DATABASE_URL`;
   - una entrega en el manifiesto.

   La captación del roadmap exige además el gate de entrega: no se puede pedir una guía que no se puede entregar.

   La entrega **no** depende de `CAPTURE_ENABLED`: cerrar las altas no corta el acceso de quien ya confirmó.

   Con el gate cerrado, `/recursos/roadmap/gracias`, `/guia` y `/descarga` responden 404 real.

   La configuración falla cerrado si `ROADMAP_DELIVERY_ENABLED` no tiene almacenamiento.
3. **Derecho y sesión en la transacción de la confirmación** (`src/server/delivery/access.ts`).
   - **Derecho:** al confirmar un roadmap con la entrega abierta, en la misma transacción:
     - se crea el derecho (`resource_access`, único por intención, recurso y versión; la base exige intención confirmada y del roadmap);
     - se abre una sesión de descarga (`access_sessions`).
   - **Sesión:**
     - credencial opaca de 32 bytes; la base guarda solo su SHA-256;
     - dura 15 min (`ACCESS_SESSION_TTL_MINUTES`, tope 60), según el reloj de la base;
     - **una sola vigente por derecho:** abrir otra revoca las anteriores.
   - **Replay o confirmación simultánea:** el token se consume una sola vez (ADR-0012 §5), así que no hay segundo derecho ni segunda sesión.
   - **Recuperación:** un enlace nuevo abre otra sesión sobre el mismo derecho. No toca marketing ni duplica la evidencia.
   - **Derecho revocado:** no se reabre solo; la confirmación responde `delivery: "not_available"`.
   - **Cookie:**
     - va únicamente en la respuesta del `POST /api/confirm`: `HttpOnly`, `SameSite=Strict`, `Path=/recursos/roadmap` y `Max-Age`;
     - en HTTPS, además `Secure` y el prefijo `__Secure-`;
     - nunca va en el cuerpo, en la URL ni en el registro.
4. **Revalidación en cada pedido** (`checkDeliverySession`):
   - `authorized`: la sesión y el derecho están vigentes, la intención está confirmada y la versión coincide con la aprobada hoy.
   - `no_access`: no hay sesión, está vencida o revocada, o es de otra versión. Se arregla pidiendo otro enlace.
   - `denied`: el derecho está revocado o la intención ya no está confirmada.
5. **Archivos** (`src/server/delivery/storage.ts`, `http.ts`).
   - **Ruta:** `<DELIVERY_FILES_DIR>/<id>/<versión>/<archivo>`, armada solo con datos del manifiesto validados por patrón. Nada sale del pedido: no hay path traversal.
   - **Carpeta:** no puede estar dentro de la app ni contenerla.
   - **Antes de enviar un byte**, se comprueban tamaño y SHA-256. Si algo difiere, falta o no se puede leer, no se envía nada: hay un 303 a `/recursos/roadmap/gracias?entrega=error` y un código en el registro.
   - **Sin acceso:** un 303 a `/recursos/roadmap/gracias`, que explica el estado real.
   - **Cabeceras privadas:**
     - `Cache-Control: private, no-store`;
     - `X-Robots-Tag: noindex, nofollow`;
     - `Referrer-Policy: no-referrer`;
     - `nosniff`.
   - **PDF:** `application/pdf` con `Content-Disposition: attachment`.
   - **Guía HTML:** CSP `default-src 'none'` con `sandbox` **sin** `allow-same-origin`.
     - Queda en un origen opaco: no puede usar la cookie, leer el sitio ni llamar a la API.
     - Solo corren sus scripts en línea, permitidos por hash, calculado sobre el archivo ya verificado.
     - Estilos en línea; nada de otro origen.
     - **Costo aceptado:** el progreso del checklist de la guía no persiste entre visitas, porque `localStorage` queda bloqueado. El autodiagnóstico funciona.
   - **Alternativa descartada:** Storage privado de Supabase. Suma una clave de servicio, una dependencia de red y un backup aparte (S05_P05). Las URL firmadas son credenciales al portador y no se pueden revocar antes de que venzan.
6. **Pantallas.**
   - `/recursos/roadmap/gracias` (vista `resultado-roadmap`) es un componente de servidor con el estado leído de la base:
     - **lista:** «Tu guía está lista.», con «Abrir mi guía digital», «Descargar PDF» (con su tamaño), «Explorar otros recursos» y «Conocer la formación»;
     - **sin acceso:** «Necesitas un enlace nuevo.», con «Solicitar otro enlace» solo si la recuperación está abierta;
     - **no disponible:** con enlace a la ayuda;
     - **error del servicio:** con «Reintentar»;
     - **archivo no entregado:** aviso `role="alert"` sin ocultar el acceso.
   - Los enlaces a la guía y al PDF son `<a>` simples, no `next/link`: no se precargan ni navegan por el cliente.
   - En `/confirmar`, si la respuesta trae `delivery: "authorized"`, la pantalla muestra «Preparando tu guía…» y se reemplaza por `/recursos/roadmap/gracias` (`location.replace`). Sin acceso, muestra «Confirmamos tu correo.» y dice que la guía no está disponible.
   - La FAQ «¿Cómo recibiré la guía?» describe la entrega real solo si el formulario está abierto.
   - El correo del roadmap pasa a decir que el acceso es temporal. Sigue siendo BORRADOR.
7. **Medición.**
   - No se emite `roadmap_delivery_success` (DEV-13).
   - El servidor registra `delivery.served` con el formato cuando envió la respuesta completa con el archivo verificado. Esto no prueba lectura ni una descarga terminada en el navegador.
   - Sin datos de la persona.
8. **Pruebas sin archivos reales.**
   - Guía y PDF **sintéticos** en `tests/fixtures/delivery/R00/0.0.0-fixture/`:
     - con el marcador `FIXTURE-ENTREGA-R00-NO-PUBLICAR`, que `check:artifacts` busca en el build;
     - con checksums conocidos;
     - marcados como binarios en `.gitattributes`.
   - El build nunca tiene R00 publicado, así que el recorrido completo se prueba en integración con PostgreSQL real y los handlers reales, inyectando la entrega sintética. Las pantallas se prueban en el laboratorio.
   - No se agregó ningún flag ni fixture al build para forzar la entrega.

## Consecuencias

- Sin migraciones: el esquema de ADR-0010 ya tenía `resource_access` y `access_sessions`, con trigger, FK por propósito y permisos por columna.
- Sin dependencias nuevas.
- **Configuración:**
  - `STORAGE_MODE` pasa a `disabled | filesystem`.
  - Se agregan `DELIVERY_FILES_DIR` y `ACCESS_SESSION_TTL_MINUTES`.
  - Se quitan `SUPABASE_URL` y `SUPABASE_SECRET_KEY` de `.env.example`, porque no se usan.
- D-S05-06 queda confirmada completa: token de 30 min (ADR-0012) y sesión de 15 min.
- **Pendientes antes de habilitar en staging o producción:**
  - aprobación de R00 por versión (licencia, pruebas y revisión humana; gate R00 de `release-gates.md`);
  - copia de los archivos aprobados a la carpeta privada del VPS y backup de esa carpeta (DEV-15/16);
  - política de conservación de derechos y sesiones (gate Legal);
  - revisión visual de la vista de entrega (gate Visual).
- **Revocar un acceso** se hace hoy por SQL (`update academy.resource_access set revoked_at = now() …`). No hay panel de administración.
