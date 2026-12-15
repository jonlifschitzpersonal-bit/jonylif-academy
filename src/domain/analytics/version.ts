/**
 * Versión del esquema de eventos. Va en un módulo sin zod porque el código del navegador solo necesita este
 * número: importarlo de events.ts arrastraba zod entero a todas las páginas medidas (DEV-14, presupuesto de JS).
 */
export const ANALYTICS_SCHEMA_VERSION = 1;
