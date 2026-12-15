import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DeliveryView, type DeliveryViewState } from "@/components/flow/DeliveryView";
import { captureOpen } from "@/server/capture";
import { currentDeliveryStatus } from "@/server/delivery/status";

export const metadata: Metadata = {
  title: "Tu guía",
  description: "Acceso a la guía del roadmap.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * /recursos/roadmap/gracias (DEV-11, vista resultado-roadmap). Muestra el estado real de la sesión de descarga,
 * leído de la base en cada pedido. Gate de entrega cerrado: 404 real. `?entrega=error` solo agrega el aviso de
 * archivo no entregado (lo ponen /guia y /descarga al fallar); nunca habilita nada por sí mismo.
 * Cabeceras: no-store, no-referrer y noindex (next.config.ts).
 */
export default async function DeliveryResultPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const status = await currentDeliveryStatus();
  if (status.kind === "closed") notFound();
  const { entrega } = await searchParams;

  let state: DeliveryViewState;
  switch (status.kind) {
    case "authorized":
      state = {
        kind: "authorized",
        ttlMinutes: status.ttlMinutes,
        pdfBytes: status.delivery.pdf.bytes,
        fileError: entrega === "error",
        track: { id: status.delivery.id, version: status.delivery.version },
      };
      break;
    case "no_access":
      state = { kind: "no_access", ttlMinutes: status.ttlMinutes, recoveryOpen: captureOpen("roadmap_delivery") };
      break;
    case "denied":
      state = { kind: "denied" };
      break;
    case "service_error":
      state = { kind: "service_error" };
      break;
  }
  return (
    <section className="section">
      <div className="wrap stack">
        <DeliveryView state={state} />
      </div>
    </section>
  );
}
