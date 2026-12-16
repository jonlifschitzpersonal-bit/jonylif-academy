import type { Metadata } from "next";
import { connection } from "next/server";
import { keepShortWords } from "@/content/typography";
import { Accordion } from "@/components/ui/Accordion";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { COURSE } from "@/content/academy";
import { HELP_CONTACT, helpItems } from "@/content/help";
import { publicCatalog } from "@/content/public-catalog";
import { captureOpen, marketingOpen } from "@/server/capture";
import { canonical } from "@/server/site";

export const metadata: Metadata = {
  title: "Ayuda",
  description: "Respuestas sobre la formación, la lista de espera y los recursos gratuitos de jonylif academy.",
  ...canonical("/ayuda"),
};

/**
 * Ayuda (DEV-07). Solo preguntas que aplican al estado actual del sitio. Sin canal de contacto hasta que
 * exista una dirección aprobada: no se simula soporte. La pregunta sobre enlaces vencidos aparece solo con la
 * lista de espera abierta (se evalúa en cada petición, DEV-10).
 */
export default async function AyudaPage() {
  await connection();
  const items = helpItems({ hasResources: publicCatalog.resources.length > 0, recovery: captureOpen("waitlist_course"), marketing: marketingOpen() });
  return (
    <>
      <div className="wrap">
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Ayuda" }]} />
      </div>
      <section className="section hero" aria-labelledby="hero-title">
        <div className="wrap stack">
          <p className="eyebrow">Ayuda y soporte</p>
          <h1 id="hero-title" tabIndex={-1}>
            {keepShortWords("Encuentra el siguiente paso.")}
          </h1>
          <p className="hero-lead">Respuestas sobre la formación, la lista de espera y los recursos gratuitos.</p>
        </div>
      </section>
      <section className="section" aria-labelledby="ayuda-preguntas">
        <div className="wrap stack">
          <h2 id="ayuda-preguntas">Preguntas frecuentes</h2>
          <Accordion
            items={items.map((q) => ({
              id: q.id,
              title: q.question,
              content: (
                <>
                  <p>{q.answer}</p>
                  {q.link ? (
                    <div className="actions">
                      <ButtonLink href={q.link.href} variant="secondary">
                        {q.link.label}
                      </ButtonLink>
                    </div>
                  ) : null}
                </>
              ),
            }))}
          />
          {HELP_CONTACT ? (
            <p>
              Si no encuentras tu respuesta, escríbenos a{" "}
              <a className="text-link" href={`mailto:${HELP_CONTACT}`}>
                {HELP_CONTACT}
              </a>
              .
            </p>
          ) : (
            <p className="muted">Todavía no hay un canal de contacto publicado.</p>
          )}
          <div className="actions">
            <ButtonLink href={COURSE.path} variant="secondary">
              Conocer la formación
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
