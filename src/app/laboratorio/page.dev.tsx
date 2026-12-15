import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Hero } from "@/components/sections/Hero";
import { Accordion } from "@/components/ui/Accordion";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Eyebrow, Note, Section } from "@/components/ui/Section";
import { Stats } from "@/components/ui/Stats";
import { TextLink } from "@/components/ui/TextLink";
import { publicCatalog } from "@/content/public-catalog";
import type { NavItem } from "@/content/site-nav";
import { parseServerEnv } from "@/server/env";
import { LoadingButtonDemo } from "./lab-demos";

/**
 * LABORATORIO LOCAL DE COMPONENTES (DEV-04). Solo existe en `next dev` (pageExtensions "dev.tsx").
 * Datos ficticios. Nunca enlazar desde el sitio. El marcador de abajo lo busca check:artifacts.
 */
const LAB_MARKER = "LAB-LOCAL-NO-PUBLICAR-4C1D";

export const metadata: Metadata = { title: "Laboratorio local", robots: { index: false, follow: false } };

const FAKE_NAV: NavItem[] = [
  { href: "/laboratorio", label: "Laboratorio", enabledBy: "demo", enabled: true },
  { href: "/demo-formacion", label: "Formación (demo)", enabledBy: "demo", enabled: true },
  { href: "/demo-recursos", label: "Recursos (demo)", enabledBy: "demo", enabled: true },
  { href: "/demo-cta", label: "CTA (demo)", enabledBy: "demo", enabled: true, kind: "cta" },
];

const PALETTE = ["ivory", "stone", "copper", "burnt-copper", "copper-ink", "warm-grey", "charcoal", "paper", "error", "success", "disabled"];

function Swatches() {
  return (
    <ul className="grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
      {PALETTE.map((name) => (
        <li key={name} className="border border-stone p-3 text-sm">
          <span className="mb-2 block h-12 border border-warm-grey" style={{ background: `var(--${name})` }} />
          {name}
        </li>
      ))}
    </ul>
  );
}

function ButtonMatrix() {
  return (
    <div className="stack">
      <div className="actions">
        <ButtonLink href="/laboratorio" arrow>
          Primario (enlace)
        </ButtonLink>
        <ButtonLink href="/laboratorio" variant="secondary">
          Secundario
        </ButtonLink>
        <ButtonLink href="/laboratorio" variant="dark">
          Dark
        </ButtonLink>
      </div>
      <div className="actions">
        <Button>Acción</Button>
        <Button variant="secondary">Acción secundaria</Button>
        <Button disabled>Deshabilitado</Button>
        <Button loading loadingLabel="Cargando…">
          Nunca visible
        </Button>
      </div>
    </div>
  );
}

const yesNo = (v: boolean) => (v ? "activada" : "desactivada");

/** Diagnóstico del entorno local (antes estaba en `/`, hasta que llegó la home en DEV-05). */
function Diagnostics() {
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
    <dl className="grid max-w-xl grid-cols-2 gap-2">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-fg-muted">{k}</dt>
          <dd className="m-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function LaboratorioPage() {
  return (
    <>
      <div className="wrap stack">
        <p className="small muted" data-lab-marker={LAB_MARKER}>
          Laboratorio local · {LAB_MARKER} · datos ficticios
        </p>
        <Diagnostics />
      </div>

      <Hero
        eyebrow="Hero (demo)"
        title={
          <>
            Título de ejemplo con <em>acento editorial.</em>
          </>
        }
        description="Texto de ejemplo del hero. En mobile va antes que la ilustración."
        primary={{ href: "/laboratorio", label: "CTA principal" }}
        secondary={{ href: "/laboratorio", label: "CTA secundario" }}
        art={
          <svg viewBox="0 0 620 495" xmlns="http://www.w3.org/2000/svg">
            <rect x="17" y="17" width="586" height="445" fill="var(--paper)" stroke="var(--stone)" />
            <path d="M80 380 L310 120 L540 380 Z" fill="none" stroke="var(--copper)" strokeWidth="2" />
          </svg>
        }
      />

      <Section labelledBy="lab-header">
        <div className="stack">
          <h2 id="lab-header">Header con navegación (demo)</h2>
          <Note>En mobile, el menú se abre con el botón, Escape lo cierra y el foco vuelve al botón.</Note>
        </div>
      </Section>
      <div data-testid="demo-header">
        <SiteHeader items={FAKE_NAV} />
      </div>

      <Section labelledBy="lab-tokens">
        <div className="stack">
          <Eyebrow>Tokens</Eyebrow>
          <h2 id="lab-tokens">Paleta y tipografía</h2>
          <Swatches />
          <p className="font-serif text-4xl">Instrument Serif — Aprende a construir</p>
          <p className="font-serif text-4xl italic">Instrument Serif itálica</p>
          <p>Inter — Texto de interfaz con acentos: áéíóú ñ ¿¡</p>
          <p className="font-mono text-sm">JetBrains Mono — claude --version</p>
        </div>
      </Section>

      <Section labelledBy="lab-buttons">
        <div className="stack">
          <h2 id="lab-buttons">Botones (claro)</h2>
          <ButtonMatrix />
          <LoadingButtonDemo />
          <p>
            Enlace de texto: <TextLink href="/laboratorio">ir al laboratorio</TextLink>
          </p>
        </div>
      </Section>

      <Section tone="dark" labelledBy="lab-dark">
        <div className="stack">
          <Eyebrow>Superficie oscura</Eyebrow>
          <h2 id="lab-dark">
            Botones sobre <em>oscuro</em>
          </h2>
          <ButtonMatrix />
          <p>
            Enlace de texto: <TextLink href="/laboratorio" tone="dark">ir al laboratorio</TextLink>
          </p>
          <Note>Nota sobre superficie oscura.</Note>
        </div>
      </Section>

      <Section labelledBy="lab-misc">
        <div className="stack">
          <h2 id="lab-misc">Stats, acordeón y migas</h2>
          <Stats
            label="Cifras de ejemplo"
            items={[
              { value: "4", label: "niveles (demo)" },
              { value: "11", label: "módulos (demo)" },
              { value: "55", label: "clases (demo)" },
            ]}
          />
          <Accordion
            items={[
              { id: "acc-1", title: "Pregunta de ejemplo uno", content: <p>Respuesta de ejemplo uno.</p> },
              {
                id: "acc-2",
                title: "Pregunta de ejemplo dos, con un texto bastante más largo para comprobar el wrap en mobile",
                content: <p>Respuesta de ejemplo dos.</p>,
                initiallyOpen: true,
              },
            ]}
          />
          <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Laboratorio" }]} />
        </div>
      </Section>

      <SiteFooter items={FAKE_NAV.filter((i) => i.kind !== "cta")} />
    </>
  );
}
