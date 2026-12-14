# jonylif academy — aplicación

Aplicación del MVP de prelanzamiento de jonylif academy («Claude Code: De Cero a Experto»). **Estado: scaffold local (DEV-02).** No hay páginas finales, captación, base de datos, correo ni despliegue.

## Requisitos

| Herramienta | Versión fijada | Dónde |
|---|---|---|
| Node.js | 24.24.0 (LTS) | `.nvmrc`, `engines` (`>=24 <25`), CI |
| npm | 11.x (viene con Node 24) | `engines` |

Con nvm: `nvm install 24.24.0` y, dentro del repo, el shim toma la versión de `.nvmrc`.

## Comandos

```bash
npm ci              # instalación reproducible desde package-lock.json
npm run dev         # desarrollo en http://localhost:3000
npm run lint        # ESLint, 0 warnings permitidos
npm run typecheck   # tsc --noEmit (strict)
npm test            # Vitest
npm run build       # build de producción
npm run smoke       # levanta el build en :3100, comprueba 200/404/noindex y lo detiene
npm run check       # todo lo anterior en orden
```

Antes de usar `npm run dev` conviene exportar `NEXT_TELEMETRY_DISABLED=1` (o correr una vez `npx next telemetry disable`) para no enviar telemetría.

## Configuración

Copiar `.env.example` a `.env.local` si hace falta. Todas las variables son de servidor y todas las integraciones vienen **desactivadas** por defecto. `src/server/env.ts` valida la configuración y falla cerrado: por ejemplo, rechaza correo real sin credenciales o producción con correo fake y captación activa.

## Organización

```text
src/app/          rutas (App Router)
src/server/       código solo de servidor (env; DB, correo y storage más adelante)
scripts/          utilidades de verificación (smoke HTTP)
tests/            pruebas Vitest
docs/decisions/   ADR append-only
docs/progress/    estado del backlog e informes por ticket
.github/workflows CI sin despliegue
```

Las referencias privadas (handoff, catálogo interno, recursos) viven fuera del repo, en `../jonylif-academy/`, y **nunca** se copian acá.

## Diagnóstico rápido

- `node --version` dentro del repo debe dar `v24.x`.
- Si `npm run smoke` falla por puerto ocupado: `SMOKE_PORT=3200 npm run smoke`.
- La CI (`.github/workflows/ci.yml`) solo verifica: no despliega ni usa secretos.
