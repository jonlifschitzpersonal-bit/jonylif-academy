import { publicCatalog } from "@/content/public-catalog";
import { parseServerEnv } from "@/server/env";

export const dynamic = "force-dynamic";

const yesNo = (v: boolean) => (v ? "activada" : "desactivada");

/** Pantalla de diagnóstico interno. La home comercial llega en DEV-05. */
export default function DiagnosticPage() {
  const env = parseServerEnv(process.env);
  const rows: [string, string][] = [
    ["Entorno", env.APP_ENV],
    ["Correo", env.EMAIL_MODE],
    ["Captación", yesNo(env.CAPTURE_ENABLED)],
    ["Entrega del roadmap", yesNo(env.ROADMAP_DELIVERY_ENABLED)],
    ["Analítica", yesNo(env.ANALYTICS_ENABLED)],
    ["Recursos publicados", String(publicCatalog.resources.length)],
  ];
  return (
    <section className="section" aria-labelledby="diag-title">
      <div className="wrap stack">
        <p className="eyebrow">Desarrollo interno · no publicar</p>
        <h1 id="diag-title">jonylif academy</h1>
        <p className="muted">Scaffold local de la aplicación. Las páginas definitivas llegan en DEV-05 a DEV-07.</p>
        <dl className="grid max-w-xl grid-cols-2 gap-2">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-fg-muted">{k}</dt>
              <dd className="m-0">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
