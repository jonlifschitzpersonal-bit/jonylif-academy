import type { Metadata } from "next";
import { DeliveryView, type DeliveryViewState } from "@/components/flow/DeliveryView";

export const metadata: Metadata = { title: "Laboratorio · entrega", robots: { index: false, follow: false } };

/**
 * Vista «resultado-roadmap» (DEV-11) en cada estado, sin base ni archivos: solo `next dev`.
 * `?estado=lista|error-archivo|sin-acceso|sin-acceso-cerrado|denegado|servicio`. Los enlaces a la guía y al PDF
 * apuntan a las rutas reales, que en el laboratorio responden 404 (la entrega está cerrada).
 */
const STATES: Record<string, DeliveryViewState> = {
  lista: { kind: "authorized", ttlMinutes: 15, pdfBytes: 512_000, fileError: false },
  "error-archivo": { kind: "authorized", ttlMinutes: 15, pdfBytes: 512_000, fileError: true },
  "sin-acceso": { kind: "no_access", ttlMinutes: 15, recoveryOpen: true },
  "sin-acceso-cerrado": { kind: "no_access", ttlMinutes: 15, recoveryOpen: false },
  denegado: { kind: "denied" },
  servicio: { kind: "service_error" },
};

export default async function LabDeliveryPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { estado } = await searchParams;
  const key = estado && estado in STATES ? estado : "lista";
  return (
    <section className="section">
      <div className="wrap stack">
        <p className="note">Laboratorio local: estado «{key}» simulado, sin base de datos ni archivos.</p>
        <nav aria-label="Estados de la entrega">
          <ul className="actions">
            {Object.keys(STATES).map((k) => (
              <li key={k}>
                <a href={`/laboratorio/flujos/entrega?estado=${k}`} aria-current={k === key ? "page" : undefined}>
                  {k}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <DeliveryView state={STATES[key]!} />
      </div>
    </section>
  );
}
