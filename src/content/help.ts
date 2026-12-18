import type { FaqItem } from "./academy";
import { RECOVERY_PATH } from "./capture";
import { PUBLIC_CONTACT_EMAIL } from "./contact";

/**
 * Contenido de /ayuda. Cada pregunta indica cuándo aplica: las de recuperación de enlaces llegan con los
 * flujos de verificación (DEV-10) y no se muestran antes, para no ofrecer acciones que no existen.
 */
/** Contacto aprobado por el propietario el 2026-12-17 (DEV-16, etapa 4a). */
export const HELP_CONTACT: string | null = PUBLIC_CONTACT_EMAIL;

export type HelpItem = FaqItem & { link?: { href: `/${string}`; label: string } };

export function helpItems({
  hasResources,
  recovery = false,
  marketing = false,
}: {
  hasResources: boolean;
  recovery?: boolean;
  /** Novedades abiertas (DEV-12): explica cómo darse de baja. */
  marketing?: boolean;
}): HelpItem[] {
  const items: HelpItem[] = [
    {
      id: "ayuda-disponible",
      question: "¿Cuándo estará disponible la formación?",
      answer: "La formación está en preparación. No hay fecha de inscripción confirmada.",
    },
    {
      id: "ayuda-compra",
      question: "¿Anotarme en la lista de espera supone una compra?",
      answer: "No. La lista de espera solo expresa interés: no es una compra ni reserva una plaza.",
    },
  ];
  items.push(
    hasResources
      ? {
          id: "ayuda-descarga",
          question: "¿Necesito registrarme para descargar un recurso?",
          answer: "No. Los recursos publicados se descargan directamente desde su ficha, cuando sus archivos están disponibles.",
        }
      : {
          id: "ayuda-descarga",
          question: "¿Por qué todavía no hay recursos para descargar?",
          answer: "Los materiales siguen en revisión. Se publicarán cuando estén aprobados.",
        },
  );
  // Solo con la lista de espera abierta (DEV-10): antes no hay enlaces que puedan vencer.
  if (recovery) {
    items.push({
      id: "ayuda-enlace",
      question: "¿Qué hago si mi enlace vence o no me llega el correo?",
      answer:
        "Pide un enlace nuevo con la misma dirección. No tienes que registrarte otra vez y no cambia ninguna de tus preferencias.",
      link: { href: RECOVERY_PATH.waitlist_course, label: "Solicitar otro enlace" },
    });
  }
  if (marketing) {
    items.push({
      id: "ayuda-novedades",
      question: "¿Cómo dejo de recibir novedades?",
      answer:
        "Las novedades son opcionales y solo las recibes si las confirmaste. Cada correo de novedades trae un enlace para darte de baja; darte de baja no cambia tu lista de espera ni tu acceso a la guía.",
    });
  }
  return items;
}
