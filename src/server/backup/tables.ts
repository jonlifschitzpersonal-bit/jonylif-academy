/**
 * Qué entra en una copia de la base (DEV-16, ADR-0021). Toda tabla del esquema `academy` tiene que estar en una de
 * las dos listas: una prueba de base falla si aparece una tabla nueva sin clasificar.
 *
 * BACKUP_TABLES va en orden de dependencias (claves foráneas): así se restaura. `key` ordena las filas para que dos
 * copias de los mismos datos sean iguales.
 */
export type BackupTable = { name: string; key: string; identity?: boolean };

export const BACKUP_TABLES: readonly BackupTable[] = [
  { name: "contacts", key: "id" },
  { name: "intents", key: "id" },
  { name: "verifications", key: "id" },
  { name: "consent_events", key: "id" },
  { name: "marketing_preferences", key: "contact_id" },
  { name: "resource_access", key: "id" },
  { name: "access_sessions", key: "id" },
  { name: "outbox", key: "id" },
  { name: "unsubscribe_credentials", key: "id" },
  { name: "intent_attribution", key: "intent_id" },
  { name: "analytics_events", key: "event_id" },
  { name: "analytics_daily", key: "id", identity: true },
];

/** De vida corta: se regeneran solas y restaurarlas no recupera nada (límites de frecuencia e idempotencia). */
export const EPHEMERAL_TABLES: readonly string[] = ["rate_limits", "request_idempotency"];
