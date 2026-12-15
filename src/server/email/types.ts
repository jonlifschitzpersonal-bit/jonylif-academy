/**
 * Interfaz de envío de correo (DEV-10, D-S05-04). Un adaptador nunca lanza por un fallo del proveedor:
 * devuelve un resultado que el procesador del outbox sabe tratar. «accepted» significa que el proveedor
 * aceptó el mensaje, no que llegó al buzón.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Clave estable por mensaje lógico: los reintentos del mismo mensaje la repiten (deduplicación del proveedor). */
  idempotencyKey: string;
};

export type SendResult =
  | { kind: "accepted"; providerId: string }
  /** Fallo transitorio (timeout, 5xx, límite de frecuencia): reintentar más tarde con la misma clave. */
  | { kind: "retry"; reason: string; retryAfterSeconds?: number }
  /** Cuota del proveedor agotada: frenar los envíos sin dar el mensaje por fallido. */
  | { kind: "quota"; reason: string; retryAfterSeconds?: number }
  /** Rechazo definitivo (dirección o mensaje inválidos, credencial mal configurada): no reintentar. */
  | { kind: "permanent"; reason: string };

export type EmailSender = (message: EmailMessage) => Promise<SendResult>;
