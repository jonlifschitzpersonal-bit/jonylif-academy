# jonylif academy — instrucciones del repositorio

Adaptado del CLAUDE.md vigente del paquete de referencias (S01–S05). Ese paquete vive **fuera** de este repo, en `../jonylif-academy/`; se abre solo como lectura. Si hay conflicto, mandan las decisiones del propietario, después este archivo, después los documentos S05 vigentes y por último el handoff S04.

## Misión
Academia de IA en español para el prelanzamiento de «Claude Code: De Cero a Experto». El handoff es el contrato: no improvisar una landing genérica ni cambiar el alcance.

## Referencias (rutas relativas al repo)
- Índice: `../jonylif-academy/START_HERE.md`.
- Encargos S05: `../jonylif-academy/05_desarrollo/` (P01 V3, P01B V2, P02 V2, P03, P04, P05).
- Handoff: `../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/` (`specs/`, `reference/`, `assets/`, `private/`). Su CLAUDE.md, README y START-S05 son históricos.
- Abrir solo lo necesario para el ticket en curso. `99_historico_no_vigente/` no se consulta.

## Forma de trabajo
- Una única sesión principal, secuencial por ticket. **Sin** Agent Teams, subagentes, agentes de Product Design/UX/UI/Critic ni delegación. No crear configuraciones de agentes. Los kits R02–R09 son producto, no herramientas.
- Por ticket: leer contexto → proponer → rama `feat/DEV-xx-*` → implementar → `npm run check` → revisar contra prototipo y criterios → registrar en `docs/progress/` y `docs/decisions/`.
- **Commit y push en cada cambio** (decisión del propietario). El remoto es público: ver ADR-0004.
- No declarar terminado un ticket si falta una prueba o una aprobación. Los ADR son append-only: una decisión reemplazada se enlaza, no se borra.

## Reglas no negociables
- Marca (ADR-0027): fondo blanco, textos y botones en negro, y el trío cian, amarillo y coral solo en detalles, nunca como texto. Lexend en títulos, Inter en textos. Gráficos: ventanas oscuras de terminal (`src/components/art/`), sin texto inventado dentro. Sin secciones oscuras, robots, neón, testimonios inventados ni urgencia ficticia. Única excepción aprobada: el brillo de la portada. El documento de diseño de referencia no se sube al repo (licencia). El prototipo define la jerarquía; no se copia como SPA con hash.
- Curso, roadmap y novedades tienen finalidades independientes. El opt-in de marketing es opcional y nunca viene premarcado. La lista de espera no genera compra ni cupo.
- Todos los recursos son borradores. Nunca copiar al repo ni a `public/` los ZIP, PDF, catálogos internos, QA ni prototipos. El sitio consume solo `src/content/catalog.public.json`, generado por proyección fail-closed. Noindex no es autorización.
- El backend es la fuente de verdad: prohibido simular éxito en producción. Nunca poner emails, secretos ni datos identificables en URLs, logs o analytics. Sin tokens reales en pruebas.
- Accesibilidad: semántica, etiquetas visibles, teclado, foco, errores anunciados, reduced motion, contraste y reflow. No quitar estados de error.
- No alterar pruebas para ocultar fallos. Prohibido `--force` y `--legacy-peer-deps`.
- Sin aprobación explícita, nada de: despliegues, SSH al VPS, DNS, dominios, cuentas de Supabase o Resend, envío de correos, publicar recursos ni facturación. No usar Vercel como hosting.

## Comandos
`npm ci` · `npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npm run check:artifacts` y `npm run smoke` (requieren build) · `npm run test:e2e` · `npm run check` (todo).

## Diseño
Tokens en `src/styles/tokens.css`, sin hex sueltos. Laboratorio de componentes solo en dev (`page.dev.tsx`). La navegación muestra únicamente destinos habilitados en `src/content/site-nav.ts`. Ver ADR-0006 y ADR-0027.

## Al cerrar cada ticket
Archivos cambiados, pruebas ejecutadas y no ejecutadas (PASS/FAIL/BLOCKED/NOT RUN), defectos, decisiones, impacto, gates pendientes y siguiente ticket.
