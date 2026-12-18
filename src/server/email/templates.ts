import type { LinkPurpose } from "../../domain/verification/link.ts";

/**
 * Plantillas transaccionales (DEV-10, S05_P03 §6.2). BORRADOR hasta el gate Legal/Captación.
 * Una finalidad por mensaje, texto + HTML, motivo, vencimiento, qué hacer si no lo pediste y ayuda.
 * Sin imágenes, píxeles, enlaces de seguimiento, venta ni suscripción. El HTML usa estilos en línea con los
 * colores de marca (los clientes de correo no leen tokens CSS; valores de src/styles/tokens.css) y fuentes del sistema (no se cargan fuentes).
 */
export type RenderedEmail = { subject: string; text: string; html: string };

const COURSE_NAME = "Claude Code: De Cero a Experto";
const ROADMAP_NAME = "El roadmap de Claude Code";

type Copy = { subject: string; intro: string; after: string; scope: string; recoverPath: string };

/** Curso y guía. Las novedades tienen su propia plantilla (marketingConfirmationEmail). */
export type AddressPurpose = Exclude<LinkPurpose, "marketing">;

const COPY: Record<AddressPurpose, Copy> = {
  waitlist_course: {
    subject: "Confirma tu registro en la lista de espera",
    intro: `Recibimos una solicitud para unirte a la lista de espera de «${COURSE_NAME}» en jonylif academy.`,
    after: "Al confirmar, quedarás en la lista y te avisaremos cuando abra la inscripción.",
    scope: "La lista de espera no es una compra ni reserva una plaza, y no te suscribe a novedades.",
    recoverPath: "/curso/claude-code/lista-de-espera?recuperar=1",
  },
  roadmap_delivery: {
    subject: "Confirma tu correo para obtener la guía",
    intro: `Recibimos una solicitud para recibir la guía «${ROADMAP_NAME}» de jonylif academy.`,
    after: "Al confirmar, podrás abrir la guía digital y descargar el PDF. El acceso es temporal: si vence, puedes pedir otro enlace.",
    scope: "Esta solicitud no te anota en la lista de espera del curso ni te suscribe a novedades.",
    recoverPath: "/recursos/roadmap?recuperar=1",
  },
};

const C = { canvas: "#ffffff", hairline: "#e5e5e5", action: "#000000", strong: "#151515", ink: "#3a3b3c", muted: "#646567" };
/** Los correos no cargan letras: se ve Lexend o Inter solo si la persona las tiene instaladas; si no, Arial. */
const FONT = "Inter,Arial,Helvetica,sans-serif";
const FONT_TITLE = "Lexend,Inter,Arial,Helvetica,sans-serif";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function verificationEmail(opts: {
  purpose: AddressPurpose;
  link: string;
  origin: string;
  ttlMinutes: number;
}): RenderedEmail {
  const c = COPY[opts.purpose];
  const base = new URL(opts.origin).origin;
  const help = `${base}/ayuda`;
  const recover = `${base}${c.recoverPath}`;
  const expiry = `El enlace vence en ${opts.ttlMinutes} minutos y sirve una sola vez. Si vence, puedes pedir otro en ${recover}`;
  const ignore = "Si no lo solicitaste, ignora este mensaje: no confirmaremos nada sin que lo hagas tú.";

  const text = [
    "Hola:",
    "",
    c.intro,
    "",
    "Para confirmar tu correo, abre este enlace y pulsa «Confirmar mi correo»:",
    opts.link,
    "",
    c.after,
    expiry,
    "",
    c.scope,
    ignore,
    "",
    `Ayuda: ${help}`,
    "",
    "jonylif academy",
  ].join("\n");

  const p = (s: string, extra = "") =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.ink};${extra}">${s}</p>`;
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:${FONT};">
<p style="margin:0 0 24px;font-size:14px;font-weight:600;color:${C.strong};">jonylif academy</p>
<h1 style="margin:0 0 24px;font-family:${FONT_TITLE};font-weight:500;font-size:30px;line-height:1.2;color:${C.strong};">Confirma tu <em style="font-style:normal;">correo.</em></h1>
${p(esc(c.intro))}
${p("Para confirmar, abre el enlace y pulsa «Confirmar mi correo».")}
<p style="margin:0 0 24px;"><a href="${esc(opts.link)}" style="display:inline-block;padding:12px 24px;background:${C.action};color:${C.canvas};text-decoration:none;font-size:16px;font-weight:600;line-height:24px;border-radius:24px;">Abrir el enlace de confirmación</a></p>
${p(`Si el botón no funciona, copia esta dirección en tu navegador:<br><span style="word-break:break-all;color:${C.strong};">${esc(opts.link)}</span>`, "font-size:14px;")}
${p(esc(c.after))}
${p(`El enlace vence en ${opts.ttlMinutes} minutos y sirve una sola vez. Si vence, <a href="${esc(recover)}" style="color:${C.strong};">pide otro enlace</a>.`)}
<hr style="border:0;border-top:1px solid ${C.hairline};margin:24px 0;">
${p(esc(c.scope), `font-size:14px;color:${C.muted};`)}
${p(esc(ignore), `font-size:14px;color:${C.muted};`)}
${p(`<a href="${esc(help)}" style="color:${C.strong};">Ayuda</a>`, "font-size:14px;")}
</div>
</body></html>`;

  return { subject: c.subject, text, html };
}

/**
 * Confirmación de novedades (DEV-12, ADR-0014; asunto de S05_P03 §6.2). Pedido explícito con la casilla; sale
 * recién cuando la dirección está probada. Sin venta ni contenido de novedades: solo pide confirmar. Incluye el
 * enlace de baja propio de este correo (registra la negativa y le gana a cualquier confirmación posterior de
 * este enlace), aunque no confirmar ya basta para no recibir nada.
 */
export function marketingConfirmationEmail(opts: {
  link: string;
  unsubscribeLink: string;
  origin: string;
  ttlMinutes: number;
}): RenderedEmail {
  const subject = "Confirma si quieres recibir novedades";
  const base = new URL(opts.origin).origin;
  const help = `${base}/ayuda`;
  const intro =
    "Al registrarte en jonylif academy marcaste la casilla para recibir consejos, recursos y novedades de la academia.";
  const how = "Para confirmar que quieres recibirlas, abre este enlace y pulsa «Sí, quiero recibir novedades»:";
  const scope =
    "Es independiente de tu lista de espera y de la guía: no confirmar no cambia nada de eso. Sin tu confirmación no te enviaremos novedades.";
  const expiry = `El enlace vence en ${opts.ttlMinutes} minutos y sirve una sola vez. Si vence, puedes volver a marcar la casilla de novedades la próxima vez que completes un formulario.`;
  const ignore = "Si no lo solicitaste, ignora este mensaje.";
  const unsub = "Si prefieres no recibirlas, o más adelante quieres darte de baja, usa este enlace:";

  const text = [
    "Hola:",
    "",
    intro,
    "",
    how,
    opts.link,
    "",
    expiry,
    "",
    scope,
    ignore,
    "",
    unsub,
    opts.unsubscribeLink,
    "",
    `Ayuda: ${help}`,
    "",
    "jonylif academy",
  ].join("\n");

  const p = (s: string, extra = "") =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.ink};${extra}">${s}</p>`;
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:${FONT};">
<p style="margin:0 0 24px;font-size:14px;font-weight:600;color:${C.strong};">jonylif academy</p>
<h1 style="margin:0 0 24px;font-family:${FONT_TITLE};font-weight:500;font-size:30px;line-height:1.2;color:${C.strong};">¿Quieres recibir <em style="font-style:normal;">novedades?</em></h1>
${p(esc(intro))}
${p("Para confirmarlo, abre el enlace y pulsa «Sí, quiero recibir novedades».")}
<p style="margin:0 0 24px;"><a href="${esc(opts.link)}" style="display:inline-block;padding:12px 24px;background:${C.action};color:${C.canvas};text-decoration:none;font-size:16px;font-weight:600;line-height:24px;border-radius:24px;">Abrir el enlace de confirmación</a></p>
${p(`Si el botón no funciona, copia esta dirección en tu navegador:<br><span style="word-break:break-all;color:${C.strong};">${esc(opts.link)}</span>`, "font-size:14px;")}
${p(esc(expiry))}
<hr style="border:0;border-top:1px solid ${C.hairline};margin:24px 0;">
${p(esc(scope), `font-size:14px;color:${C.muted};`)}
${p(esc(ignore), `font-size:14px;color:${C.muted};`)}
${p(`Si prefieres no recibirlas, o más adelante quieres darte de baja, <a href="${esc(opts.unsubscribeLink)}" style="color:${C.strong};">date de baja aquí</a>.`, "font-size:14px;")}
${p(`<a href="${esc(help)}" style="color:${C.strong};">Ayuda</a>`, "font-size:14px;")}
</div>
</body></html>`;

  return { subject, text, html };
}
