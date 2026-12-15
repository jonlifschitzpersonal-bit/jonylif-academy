import { TrackedLink } from "@/components/analytics/TrackedLink";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { FLOW_COPY, RECOVERY_PATH } from "@/content/capture";
import { DELIVERY_PATHS, DELIVERY_TEXT } from "@/content/delivery";
import { FlowSteps } from "./FlowSteps";

/**
 * Vista «resultado-roadmap» (DEV-11, ADR-0013; prototipo final «Tu guía está lista.»). Componente de servidor:
 * muestra SOLO el estado que dio la base en este pedido. «Lista» exige una sesión de descarga vigente.
 * - Los enlaces a la guía y al PDF son <a> simples, no next/link: no se precargan ni navegan por el cliente
 *   (son archivos protegidos que el servidor revalida en cada pedido).
 * - Sin datos de la persona en pantalla ni en la URL.
 */
export type DeliveryViewState =
  | {
      kind: "authorized";
      ttlMinutes: number;
      pdfBytes: number;
      fileError: boolean;
      /** Entrega vigente, para medir el clic en «Descargar PDF» (DEV-13). Sin ella (laboratorio), no se mide. */
      track?: { id: string; version: string };
    }
  | { kind: "no_access"; ttlMinutes: number; recoveryOpen: boolean }
  | { kind: "denied" }
  | { kind: "service_error" };

const STEPS = FLOW_COPY.roadmap_delivery.steps;
const T = DELIVERY_TEXT;

export function DeliveryView({ state }: { state: DeliveryViewState }) {
  return (
    <div className="stack" data-phase={state.kind}>
      <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Roadmap", href: "/recursos/roadmap" }, { label: T.crumb }]} />
      <FlowSteps steps={STEPS} current={state.kind === "authorized" ? 2 : 1} />
      <div className="flow-panel">
        {state.kind === "authorized" ? (
          <>
            <p className="flow-status" data-tone="success">
              {T.readyStatus}
            </p>
            <h1>
              {T.readyLead} <em>{T.readyAccent}</em>
            </h1>
            <p>{T.readyBody(state.ttlMinutes)}</p>
            {state.fileError ? (
              <div className="form-alert" role="alert">
                <p>{T.fileError}</p>
              </div>
            ) : null}
            <div className="actions">
              <a className="btn" href={DELIVERY_PATHS.guide}>
                {T.openGuide}
              </a>
              {state.track ? (
                <TrackedLink
                  className="btn btn-secondary"
                  href={DELIVERY_PATHS.pdf}
                  event={{ name: "roadmap_download_click", page: "roadmap_delivery", resource: state.track }}
                >
                  {T.downloadPdf}
                  <span className="sr-only"> ({T.pdfMeta(Math.max(1, Math.round(state.pdfBytes / 1024)))})</span>
                </TrackedLink>
              ) : (
                <a className="btn btn-secondary" href={DELIVERY_PATHS.pdf}>
                  {T.downloadPdf}
                  <span className="sr-only"> ({T.pdfMeta(Math.max(1, Math.round(state.pdfBytes / 1024)))})</span>
                </a>
              )}
            </div>
            <p className="flow-note">
              {T.pdfMeta(Math.max(1, Math.round(state.pdfBytes / 1024)))}. {T.readyScope}
            </p>
            <div className="actions">
              <ButtonLink href="/recursos" variant="secondary">
                {T.moreResources}
              </ButtonLink>
              <ButtonLink href="/curso/claude-code" variant="secondary">
                {T.course}
              </ButtonLink>
            </div>
          </>
        ) : state.kind === "no_access" ? (
          <>
            <p className="flow-status">{T.noAccessStatus}</p>
            <h1>
              {T.noAccessLead} <em>{T.noAccessAccent}</em>
            </h1>
            <p>{T.noAccessBody(state.ttlMinutes)}</p>
            <div className="actions">
              {state.recoveryOpen ? <ButtonLink href={RECOVERY_PATH.roadmap_delivery}>{T.noAccessAction}</ButtonLink> : null}
              <ButtonLink href="/recursos/roadmap" variant={state.recoveryOpen ? "secondary" : "primary"}>
                {T.backToRoadmap}
              </ButtonLink>
            </div>
          </>
        ) : state.kind === "denied" ? (
          <>
            <p className="flow-status" data-tone="error">
              {T.deniedStatus}
            </p>
            <h1>
              {T.deniedLead} <em>{T.deniedAccent}</em>
            </h1>
            <p>{T.deniedBody}</p>
            <div className="actions">
              <ButtonLink href="/ayuda">{T.help}</ButtonLink>
              <ButtonLink href="/recursos/roadmap" variant="secondary">
                {T.backToRoadmap}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p className="flow-status" data-tone="error">
              {T.serviceStatus}
            </p>
            <h1>
              {T.serviceLead} <em>{T.serviceAccent}</em>
            </h1>
            <div className="form-alert" role="alert">
              <p>{T.serviceError}</p>
            </div>
            <div className="actions">
              <a className="btn" href={DELIVERY_PATHS.result}>
                {T.retry}
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
