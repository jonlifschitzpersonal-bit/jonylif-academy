import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalView } from "@/components/legal/LegalView";
import { LEGAL_TEXTS } from "@/content/legal";
import { canonical } from "@/server/site";

const text = LEGAL_TEXTS.privacidad;

/** Se arma al pedirla: `robots` y `canonical` salen de la configuración del servidor (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = text ? { title: text.title, description: text.summary, ...canonical("/privacidad") } : {};

/** Sin texto aprobado (gate Legal) responde 404: no se presenta una maqueta como texto legal vigente. */
export default function Page() {
  if (!text) notFound();
  return <LegalView text={text} />;
}
