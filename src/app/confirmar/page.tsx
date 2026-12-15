import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ConfirmView } from "@/components/flow/ConfirmView";
import { purposeFromSlug } from "@/domain/verification/link";
import { linkOpen } from "@/server/capture";

export const metadata: Metadata = {
  title: "Confirma tu correo",
  description: "Confirma tu dirección de correo para completar tu solicitud.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * /confirmar (DEV-10, vista «Confirmar email»). GET solo presenta la pantalla: no lee ni consume credenciales
 * (el token va en el fragmento y nunca llega aquí) ni cambia nada. El propósito de la query decide los textos;
 * el servidor lo contrasta con el token al confirmar. Propósito desconocido o captación cerrada (novedades:
 * además MARKETING_ENABLED): 404 real.
 * Cabeceras: no-referrer y sin caché (next.config.ts), noindex.
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { p } = await searchParams;
  const purpose = purposeFromSlug(typeof p === "string" ? p : null);
  if (!purpose || !linkOpen(purpose)) notFound();
  return (
    <section className="section">
      <div className="wrap stack">
        <ConfirmView purpose={purpose} />
      </div>
    </section>
  );
}
