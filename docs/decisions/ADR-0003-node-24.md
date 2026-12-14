# ADR-0003 — Node.js 24 LTS

- **Fecha:** 2026-12-14 · **Aprobador:** propietario · **Estado:** aprobada

## Contexto
La PC tenía Node 22.23.5 (P01 V3 registraba 22.16.0). Node 22 llega a fin de vida el 30/04/2027, cerca del lanzamiento. Node 24 está en LTS de mantenimiento hasta abril de 2028; Node 26 es la Active LTS, pero es más nueva y no tiene la compatibilidad con el stack verificada.

## Decisión
Node **24.24.0**, instalado con nvm, y fijado en `.nvmrc`, `engines` (`>=24 <25`) y CI (`node-version-file`). El default global de nvm sigue en 22.23.5 para no afectar otros proyectos: el shim usa `.nvmrc` dentro del repo.

## Pendiente
El runtime del VPS (Docker o Node/systemd) se decide en el diagnóstico de staging (DEV-15) y debe usar Node 24.
