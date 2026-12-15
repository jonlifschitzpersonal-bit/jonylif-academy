import type { FaqItem } from "./academy";

/**
 * Contenido de /ayuda. Cada pregunta indica cuándo aplica: las de recuperación de enlaces llegan con los
 * flujos de verificación (DEV-10) y no se muestran antes, para no ofrecer acciones que no existen.
 */
export const HELP_CONTACT: string | null = null; // dirección de soporte aprobada (ninguna por ahora)

export function helpItems({ hasResources }: { hasResources: boolean }): FaqItem[] {
  const items: FaqItem[] = [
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
  return items;
}
