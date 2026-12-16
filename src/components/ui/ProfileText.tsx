import { Fragment } from "react";
import { INSTRUCTOR } from "@/content/academy";

type Profile = keyof typeof INSTRUCTOR.profiles;
const PATTERN = /(Udemy|YouTube)/;

/**
 * Texto en el que cada mención de Udemy o YouTube es un enlace al perfil del propietario (DEV-21, pedido suyo).
 * Abre en una pestaña nueva, sin `opener` ni `Referer` (no se filtra la URL de la página), y lo avisa: con una flecha
 * visible y con texto para lectores de pantalla.
 */
export function ProfileText({ text }: { text: string }) {
  return (
    <>
      {text.split(PATTERN).map((part, i) => {
        if (!PATTERN.test(part)) return <Fragment key={i}>{part}</Fragment>;
        return (
          <a key={i} className="text-link profile-link" href={INSTRUCTOR.profiles[part as Profile]} target="_blank" rel="noopener noreferrer">
            {part}
            <span aria-hidden="true">↗</span>
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        );
      })}
    </>
  );
}
