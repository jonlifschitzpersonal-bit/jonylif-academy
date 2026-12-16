# ADR-0007 — Contenido y comportamiento de inicio y curso (DEV-05)

- **Fecha:** 2026-12-14 · **Aprobador:** pendiente de revisión del propietario · **Estado:** implementada

## Decisiones
1. **Fuentes del contenido.** El copy sale del prototipo final S04 P05. Los nombres de niveles y módulos salen del programa académico vigente v2 (`00_estrategia/02_programa_academico_claude_code.md`). Todo vive en `src/content/academy.ts`. Un test unitario compara los 11 títulos con los encabezados «### Módulo NN — …» del programa; en CI, donde no está el paquete privado, ese test se omite.
2. **Cifras como programa previsto.** «04 niveles · 11 módulos · 55 clases previstas» y «53 esenciales + 2 opcionales previstas». No hay fechas, precio, compra, plazas ni testimonios. El E2E busca y rechaza esos patrones en el texto de las dos páginas.
3. **Sin destinos no operativos.** Se omiten «Explorar recursos gratuitos» del hero, el bloque de recursos del inicio y la pregunta frecuente «¿Qué diferencia hay entre los recursos y el curso?». Los tres dependen de que la proyección pública tenga al menos un recurso aprobado; la pregunta vuelve sola cuando lo haya (`faqFor`), y el bloque llega en DEV-06.
4. **Lista de espera informativa.** Hasta que el gate de Captación y DEV-09 la habiliten, la sección muestra un panel informativo («Lista de espera en preparación») sin formulario, botón ni enlace. El CTA «Avísame cuando abra la inscripción» del hero se reemplaza por «Ver programa». Los textos del panel son nuevos y requieren el OK del propietario.
5. **Navegación habilitada.** Header: «Formación» (`/curso/claude-code`) y «Sobre mí» (`/#sobre-mi`, el ancla de la sección del instructor). Footer: «Formación». Recursos, ayuda, legales y lista de espera siguen ocultos. Un test unitario verifica que cada ítem habilitado tenga su página y su ancla.
6. **Instructor.** Se muestra el monograma provisional «JL.» como elemento decorativo, sin la nota interna «Retrato real… pendiente». El retrato real depende del gate Visual. *(2026-12-16, DEV-21: el propietario aportó su foto y el texto de «Sobre mí»; el monograma se reemplaza por el retrato.)*
7. **Ilustraciones.** Son los 8 SVG propios del prototipo, en `src/components/art/illustrations.ts`, con cuatro cambios:
   - (a) Accesibilidad: llevan `aria-hidden`, y la etiqueta accesible la pone el contenedor.
   - (b) Tipografía: el `font-family` fijo se reemplazó por las clases `svg-serif` y `svg-sans`, para que el texto use las fuentes autoalojadas.
   - (c) Figura 01: se quitó la firma «J.A. / 2027». Las iniciales no son del instructor y el año sugiere una fecha.
   - (d) Figura «clases»: el botón de play se reemplazó por líneas de contenido, porque P02 §5.2 prohíbe un play falso si no hay vídeo autorizado.

   Se insertan como HTML estático. Un test verifica que no tengan scripts, enlaces, `foreignObject` ni manejadores de eventos.
8. **Programa.** Un acordeón nativo por nivel y un botón «Mostrar/Ocultar todos los módulos». Cada lista continúa la numeración global (1–11 = M01–M11). Sin JavaScript, cada nivel sigue abriéndose por separado.
9. **Diagnóstico de entorno.** Ocupaba `/` y pasó al laboratorio local (`next dev`).
10. **Metadata.** Plantilla de título «%s · jonylif academy», más título y descripción propios en inicio y curso. Canonical, Open Graph y sitemap quedan para DEV-07; el sitio sigue con noindex.
