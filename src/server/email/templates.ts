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

const COPY: Record<LinkPurpose, Copy> = {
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

const C = { ivory: "#F5F1EA", stone: "#D6CFC4", copperInk: "#98502E", charcoal: "#25231F", muted: "#6F6258" };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function verificationEmail(opts: {
  purpose: LinkPurpose;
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
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:${C.charcoal};${extra}">${s}</p>`;
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.ivory};">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 24px;font-size:14px;letter-spacing:.04em;color:${C.muted};">jonylif academy</p>
<h1 style="margin:0 0 24px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.15;color:${C.charcoal};">Confirma tu <em style="color:${C.copperInk};">correo.</em></h1>
${p(esc(c.intro))}
${p("Para confirmar, abre el enlace y pulsa «Confirmar mi correo».")}
<p style="margin:0 0 24px;"><a href="${esc(opts.link)}" style="display:inline-block;padding:14px 22px;background:${C.charcoal};color:${C.ivory};text-decoration:none;font-size:16px;border-radius:2px;">Abrir el enlace de confirmación</a></p>
${p(`Si el botón no funciona, copia esta dirección en tu navegador:<br><span style="word-break:break-all;color:${C.copperInk};">${esc(opts.link)}</span>`, "font-size:14px;")}
${p(esc(c.after))}
${p(`El enlace vence en ${opts.ttlMinutes} minutos y sirve una sola vez. Si vence, <a href="${esc(recover)}" style="color:${C.copperInk};">pide otro enlace</a>.`)}
<hr style="border:0;border-top:1px solid ${C.stone};margin:24px 0;">
${p(esc(c.scope), `font-size:14px;color:${C.muted};`)}
${p(esc(ignore), `font-size:14px;color:${C.muted};`)}
${p(`<a href="${esc(help)}" style="color:${C.copperInk};">Ayuda</a>`, "font-size:14px;")}
</div>
</body></html>`;

  return { subject: c.subject, text, html };
}
