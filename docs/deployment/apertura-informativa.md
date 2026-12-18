# Apertura informativa (DEV-16, etapa 4a)

**Plan aprobado por el propietario el 2026-12-17** («si»). **Abierta el 2026-12-17** con la release `80e7312e07de` (A4: «hacelo y subí todo y hacé todo»; detalle en el [runbook §10](runbook-release-rollback.md)). Primera apertura de producción: solo el inicio, el curso y la ayuda, como sitio informativo. **Todo lo demás sigue apagado.** La lista de espera se abre después, en la etapa 4b.

| Sigue apagado en la 4a | Flag o estado |
|---|---|
| Lista de espera (la página muestra «en preparación») | `CAPTURE_ENABLED=false` |
| Roadmap R00 y su entrega | `ROADMAP_DELIVERY_ENABLED=false`, manifiesto vacío |
| Novedades | `MARKETING_ENABLED=false` |
| Analítica | `ANALYTICS_ENABLED=false` |
| Biblioteca y descargas | catálogo vacío, `DOWNLOADS_ENABLED=false` |
| ~~Indexación~~ | **prendida en la A4**: `INDEXING_ENABLED=true` |

## 1. Gates y en qué quedan

| Gate | Estado | Qué falta |
|---|---|---|
| Visual | **PASS** (2026-12-17) | Nada. El propietario recorrió la release `e61f28c9316a` en staging («está perfecto»); retrato aprobado en DEV-21; logo y fuentes verificados en DEV-04 |
| Curso | **PASS** (2026-12-17) | Nada. El propietario aprobó la hoja de §2 («Si»): Product Design, UX, UI y Critic y el proyecto AI Product Studio siguen valiendo, y los costos de herramientas quedan como están. Las cifras del instructor se revisan el día de la apertura |
| Legal | v1 lista (2026-12-17) | Datos del propietario: Jonathan Lifschitz, Buenos Aires, con su correo personal como contacto público. Registros del servidor: 7 días (journald del VPS). La v1 está en `src/content/legal.ts`, sin las notas de revisión, y queda vigente al mergear su PR con el OK del propietario. La revisión de un abogado no se hizo |
| Compatibilidad | **Riesgo aceptado para la 4a** (2026-12-17) | QA-07 no se ejecutó: el propietario autorizó abrir sin revisar («confío»). Se hace antes de la 4b |
| Accesibilidad | **Riesgo aceptado para la 4a** (2026-12-17) | QA-11 antes de la 4b |
| UX | **Riesgo aceptado para la 4a** (2026-12-17) | QA-15 antes de la 4b |
| Infraestructura | PASS (producción cerrada) | Nada. Producción cerrada pasó a `e61f28c9316a` el 2026-12-17 con el OK del propietario: copia previa de la base, manifiesto con 2360 archivos y 0 distintos, arranque en 3,6 s, 403 sin credencial en todas las rutas y mantenimiento y flags sin cambios. Las 24 webs del VPS y los servicios, iguales antes y después |
| Publicación | **PASS** (A4, 2026-12-17) | — |

## 2. Hoja del curso (gate Curso)

Es todo lo que el sitio dice hoy del curso: la release `e61f28c9316a`, leída del HTML del inicio y de `/curso/claude-code`. El propietario aprueba la hoja entera o marca qué cambia.

**Lo que se promete**
1. Nombre: «Claude Code: De Cero a Experto». Subtítulo: «Aprende a crear aplicaciones, automatizaciones y agentes de inteligencia artificial».
2. Estado: «Formación en preparación». No hay fecha, precio, cupos ni inscripción. El soporte figura como «pendiente de definición».
3. Cifras previstas: 4 niveles, 11 módulos y 55 clases (53 esenciales y 2 opcionales).
4. Niveles y módulos: los que renombró el propietario el 2026-12-17 (M01 a M11).
5. Metodología: aprende, practica, comprueba y construye. «Laboratorios y archivos reutilizables» y «criterios para evaluar resultados».
6. Resultados: aplicaciones, agentes y automatizaciones.
7. Público: «Diseñadores, creadores y desarrolladores». Requisitos: leer código y usar terminal y Git, sin necesidad de una carrera de programación.
8. Instructor: biografía y cifras de DEV-21 (+65K estudiantes, +19K suscriptores y +10K valoraciones, tal cual las publica el propietario).

**Para confirmar o cambiar**
- **a.** En `/curso/claude-code`, «Agentes: coordinar Product Design, UX, UI y Critic» y el proyecto «AI Product Studio, con especialistas de Product Design, UX, UI y Critic». ¿Sigue siendo el proyecto final después del cambio de nombres de los módulos?
- **b.** «Los costes de herramientas externas son independientes.» Propuesta: decirlo concreto, por ejemplo «Claude Code requiere un plan pago de Claude o una cuenta de la API; ese costo es aparte». Es opcional.
- **c.** Las cifras del instructor tienen que estar al día el día que se abra.
- **d.** El sitio trata de «tú» al lector (español neutro, como en todo el prototipo). Se confirma así.

## 3. Compatibilidad: QA-07 corto, en staging

Son unos 15 minutos con los dispositivos del propietario, en `staging-academia.jonathanlif.com.ar`, que tiene la misma release que se va a abrir. El login de Access funciona también desde el celular. Es la versión corta del [guion completo](../qa/guion-dispositivos.md): para la 4a no hay formulario, así que se saltean los puntos del correo y del envío.

| Qué revisar | iPhone (Safari) | Android (Chrome) | Safari en Mac (si hay) |
|---|---|---|---|
| 1. Inicio, curso, ayuda y una ruta inexistente (`/no-existe`): fuentes de la marca, nada se corta y no hay desplazamiento hacia los costados | | | |
| 2. Girar el teléfono: nada se superpone | | | — |
| 3. Menú: abre, cierra y deja todo en su lugar | | | |
| 4. Zoom con los dedos: el texto se agranda sin perder contenido | | | — |
| 5. Atrás, adelante y recarga: la página se mantiene | | | |
| 6. La frase que se revela con el scroll y la terminal del inicio se ven bien | | | |

Se anotan el modelo y la versión del sistema y, si algo falla, una captura.

## 4. Lector de pantalla (QA-11) y usuarios (QA-15)

Recomendación aprobada en el plan. **El propietario confirmó el texto tal cual el 2026-12-17** («Perfecto»):

> Acepto abrir el sitio informativo (inicio, curso y ayuda, sin formularios) sin la prueba con lector de pantalla (QA-11) ni las sesiones con usuarios (QA-15). Las pruebas automáticas de accesibilidad están en PASS (QA-01 a QA-06). Las dos pruebas manuales se hacen antes de abrir la lista de espera.

## 5. Checklist para pedir la A4

1. Visual, curso, legal, compatibilidad y las dos aceptaciones de riesgo: cerrados (§1 a §4).
2. ~~Textos legales en `src/content/legal.ts`, con los enlaces del pie~~: el pie ahora se prende solo con el texto aprobado.
3. ~~Correo de contacto en `/ayuda`~~: el mismo que el de los textos legales (`src/content/contact.ts`).
4. ~~Plazo de los registros del servidor~~: 7 días (`MaxRetentionSec=7day` en journald).
5. ~~Producción en la release candidata~~: hecho el 2026-12-17 (`e61f28c9316a`). Si la A4 llega con otra release, se repite.
6. **Decisiones de la A4:**
   - ¿Se indexa desde el primer día (`INDEXING_ENABLED=true` y sitemap) o se abre sin indexar unos días?
   - Revisar el `robots.txt` gestionado de Cloudflare (RL-08).
7. Apertura: se apaga el mantenimiento y se saca Access del hostname de producción. Lo hace desarrollo con el OK del propietario en ese momento.
8. Después de abrir: smoke autorizado (RL-10), cookies reales que pone Cloudflare (aviso de privacidad, «Cookies») y vigía en verde.

## 6. Resultado de la A4 (2026-12-17)
- Decisiones que el propietario delegó («hacé todo»): indexación **prendida** desde el primer día; el `robots.txt` gestionado de Cloudflare queda prendido. Se combina bien con el de la app: búsqueda sí, entrenamiento de IA no, y sitemap anunciado.
- Cookies reales: ninguna en el sitio público. El aviso de privacidad no cambia.
- Pendiente: QA-07 con dispositivos; el error de consola por el script de Web Analytics de Cloudflare (bloqueado por la CSP; arreglo propuesto en el runbook §10); las cifras del instructor, al día; y la etapa 4b (lista de espera).
