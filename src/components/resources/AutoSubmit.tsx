"use client";

import { useEffect } from "react";

/**
 * Mejora progresiva del formulario de filtros: al cambiar un select se envía solo, y los campos vacíos
 * no ensucian la URL. Sin JavaScript el formulario funciona igual con el botón «Buscar».
 */
export function AutoSubmit({ formId }: { formId: string }) {
  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return;
    const onChange = (e: Event) => {
      if (e.target instanceof HTMLSelectElement) form.requestSubmit();
    };
    const onSubmit = () => {
      for (const el of Array.from(form.elements)) {
        if ((el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.name && el.value.trim() === "") {
          el.disabled = true; // los controles deshabilitados no se envían
          setTimeout(() => (el.disabled = false), 0); // después de armar los datos del envío
        }
      }
    };
    form.addEventListener("change", onChange);
    form.addEventListener("submit", onSubmit);
    form.dataset.enhanced = "true"; // la mejora está activa (lo usan las pruebas para esperar la hidratación)
    return () => {
      delete form.dataset.enhanced;
      form.removeEventListener("change", onChange);
      form.removeEventListener("submit", onSubmit);
    };
  }, [formId]);
  return null;
}
