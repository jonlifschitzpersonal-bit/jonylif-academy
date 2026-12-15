import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { UnsubscribeView } from "@/components/flow/UnsubscribeView";
import { preferencesOpen } from "@/server/capture";

export const metadata: Metadata = {
  title: "Baja de novedades",
  description: "Deja de recibir las novedades de jonylif academy.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * /novedades/baja (DEV-12, ADR-0014). GET solo presenta la pantalla: la credencial va en el fragmento y nunca
 * llega aquí, y nada cambia hasta pulsar el botón (POST /api/preferences). Sin base de datos: 404 real.
 * No depende de la captación ni de MARKETING_ENABLED: un enlace de baja recibido tiene que seguir funcionando.
 * Cabeceras: no-referrer, sin caché y noindex (next.config.ts).
 */
export default async function UnsubscribePage() {
  await connection();
  if (!preferencesOpen()) notFound();
  return (
    <section className="section">
      <div className="wrap stack">
        <UnsubscribeView />
      </div>
    </section>
  );
}
