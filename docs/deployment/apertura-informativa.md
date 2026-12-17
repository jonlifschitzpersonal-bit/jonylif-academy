# Apertura informativa (DEV-16, etapa 4a)

**Plan aprobado por el propietario el 2026-12-17** («si»). Primera apertura de producción: solo el inicio, el curso y la ayuda, como sitio informativo. **Todo lo demás sigue apagado.** La lista de espera se abre después, en la etapa 4b.

| Sigue apagado en la 4a | Flag o estado |
|---|---|
| Lista de espera (la página muestra «en preparación») | `CAPTURE_ENABLED=false` |
| Roadmap R00 y su entrega | `ROADMAP_DELIVERY_ENABLED=false`, manifiesto vacío |
| Novedades | `MARKETING_ENABLED=false` |
| Analítica | `ANALYTICS_ENABLED=false` |
| Biblioteca y descargas | catálogo vacío, `DOWNLOADS_ENABLED=false` |
| Indexación | se decide en la A4 (ver §5) |

## 1. Gates y en qué quedan

| Gate | Estado | Qué falta |
|---|---|---|
| Visual | **PASS** (2026-12-17) | Nada. El propietario recorrió la release `e61f28c9316a` en staging («está perfecto»); retrato aprobado en DEV-21; logo y fuentes verificados en DEV-04 |
| Curso | Pendiente | Que el propietario apruebe la hoja de §2 |
| Legal | Pendiente | Aprobar los borradores de [privacidad](../legal/privacidad-v1-borrador.md) y [términos](../legal/terminos-v1-borrador.md), con responsable, correo de contacto y jurisdicción |
| Compatibilidad | Pendiente | QA-07 corto con los dispositivos del propietario (§3) |
| Accesibilidad | Pendiente | Aceptación del riesgo de QA-11 por escrito para la 4a (§4) |
| UX | Pendiente | Aceptación del riesgo de QA-15 por escrito para la 4a (§4) |
| Infraestructura | PASS (producción cerrada) | Nada. Producción cerrada pasó a `e61f28c9316a` el 2026-12-17 con el OK del propietario: copia previa de la base, manifiesto con 2360 archivos y 0 distintos, arranque en 3,6 s, 403 sin credencial en todas las rutas y mantenimiento y flags sin cambios. Las 24 webs del VPS y los servicios, iguales antes y después |
| Publicación | Pendiente | A4 (§5) |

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

Recomendación aprobada en el plan: para la 4a se acepta el riesgo y las dos pruebas se hacen antes de abrir la lista de espera (4b). Texto para que el propietario lo confirme tal cual:

> Acepto abrir el sitio informativo (inicio, curso y ayuda, sin formularios) sin la prueba con lector de pantalla (QA-11) ni las sesiones con usuarios (QA-15). Las pruebas automáticas de accesibilidad están en PASS (QA-01 a QA-06). Las dos pruebas manuales se hacen antes de abrir la lista de espera.

## 5. Checklist para pedir la A4

1. Visual, curso, legal, compatibilidad y las dos aceptaciones de riesgo: cerrados (§1 a §4).
2. Textos legales aprobados en `src/content/legal.ts` y los enlaces de Privacidad y Términos prendidos en el pie (`site-nav.ts`). Hoy son dos cambios separados: se hacen juntos.
3. Correo de contacto en `/ayuda` (`HELP_CONTACT`): el mismo que el de los textos legales, si el propietario quiere.
4. Plazo de los registros del servidor medido en el VPS y escrito en el aviso de privacidad.
5. ~~Producción en la release candidata~~: hecho el 2026-12-17 (`e61f28c9316a`). Si la A4 llega con otra release, se repite.
6. **Decisiones de la A4:**
   - ¿Se indexa desde el primer día (`INDEXING_ENABLED=true` y sitemap) o se abre sin indexar unos días?
   - Revisar el `robots.txt` gestionado de Cloudflare (RL-08).
7. Apertura: se apaga el mantenimiento y se saca Access del hostname de producción. Lo hace desarrollo con el OK del propietario en ese momento.
8. Después de abrir: smoke autorizado (RL-10), cookies reales que pone Cloudflare (aviso de privacidad, «Cookies») y vigía en verde.
