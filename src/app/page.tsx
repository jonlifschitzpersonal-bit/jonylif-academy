import { publicCatalog } from "@/content/public-catalog";
import { parseServerEnv } from "@/server/env";

export const dynamic = "force-dynamic";

const yesNo = (v: boolean) => (v ? "activada" : "desactivada");

/** Pantalla de diagnóstico interno (DEV-02). No es la home comercial. */
export default function DiagnosticPage() {
  const env = parseServerEnv(process.env);
  return (
    <main className="mx-auto max-w-2xl p-8">
      <p className="text-sm uppercase tracking-wide">Desarrollo interno · no publicar</p>
      <h1 className="mt-2 text-2xl font-semibold">jonylif academy</h1>
      <p className="mt-4">Scaffold local de la aplicación. Las páginas definitivas llegan en DEV-04 a DEV-07.</p>
      <dl className="mt-6 grid grid-cols-2 gap-2">
        <dt>Entorno</dt>
        <dd>{env.APP_ENV}</dd>
        <dt>Correo</dt>
        <dd>{env.EMAIL_MODE}</dd>
        <dt>Captación</dt>
        <dd>{yesNo(env.CAPTURE_ENABLED)}</dd>
        <dt>Entrega del roadmap</dt>
        <dd>{yesNo(env.ROADMAP_DELIVERY_ENABLED)}</dd>
        <dt>Analítica</dt>
        <dd>{yesNo(env.ANALYTICS_ENABLED)}</dd>
        <dt>Recursos publicados</dt>
        <dd>{publicCatalog.resources.length}</dd>
      </dl>
    </main>
  );
}
