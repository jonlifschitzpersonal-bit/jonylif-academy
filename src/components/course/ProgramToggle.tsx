"use client";

import { useEffect, useState } from "react";

/**
 * Abre o cierra todos los niveles del programa a la vez. Sin JavaScript cada nivel sigue abriéndose
 * por separado (details/summary), así que el programa completo siempre se puede consultar.
 */
export function ProgramToggle({ targetId }: { targetId: string }) {
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;
    // `toggle` no burbujea: se escucha en captura para enterarse también de los cambios manuales.
    const sync = () => {
      const all = Array.from(root.querySelectorAll("details"));
      setAllOpen(all.length > 0 && all.every((d) => d.open));
    };
    root.addEventListener("toggle", sync, true);
    return () => root.removeEventListener("toggle", sync, true);
  }, [targetId]);

  function toggleAll() {
    const root = document.getElementById(targetId);
    if (!root) return;
    const next = !allOpen;
    root.querySelectorAll("details").forEach((d) => {
      d.open = next;
    });
    setAllOpen(next);
  }

  return (
    <button type="button" className="btn btn-secondary" aria-controls={targetId} onClick={toggleAll}>
      {allOpen ? "Ocultar todos los módulos" : "Mostrar todos los módulos"}
    </button>
  );
}
