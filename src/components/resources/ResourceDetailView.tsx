import Link from "next/link";
import type { ReactNode } from "react";
import { TrackedLink } from "@/components/analytics/TrackedLink";
import { EditorialSection } from "@/components/sections/EditorialSection";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { COURSE, PROGRAM } from "@/content/academy";
import { formatBytes, levelLabel } from "@/domain/catalog/library";
import type { PublicResource } from "@/domain/catalog/schema";
import type { ResourceSummary } from "@/server/resources";
import { ResourceCover } from "./ResourceCover";

const FORMAT_LABELS: Record<string, string> = { zip: "ZIP", pdf: "PDF", html: "HTML" };

const MODULE_TITLES = new Map(PROGRAM.flatMap((l) => l.modules.map((m) => [m.id, m.title] as const)));

/**
 * Ficha de recurso (DEV-06), una sola plantilla para todos. Solo datos de la proyección pública.
 * La descarga se ofrece únicamente si el servidor puede entregar el archivo aprobado (DEV-17, ADR-0022): un clic
 * nunca se presenta como descarga exitosa. Si la descarga falló, el aviso se anuncia sin ocultar el botón.
 */
export function ResourceDetailView({
  resource,
  cover,
  related,
  basePath,
  downloadsAvailable,
  downloadError = false,
  trackDownloads = false,
}: {
  resource: PublicResource;
  cover: string | null;
  related: ResourceSummary[];
  basePath: `/${string}`;
  downloadsAvailable: boolean;
  /** La descarga anterior falló (`?descarga=error`, lo pone /descargas al no poder verificar el archivo). */
  downloadError?: boolean;
  /** Medir el clic en «Descargar» (DEV-13). Solo en el sitio, no en el laboratorio. */
  trackDownloads?: boolean;
}) {
  const downloadLink = (href: string, children: ReactNode, className?: string) =>
    trackDownloads ? (
      <TrackedLink
        className={className}
        href={href}
        download
        event={{ name: "resource_download_click", page: "resource_detail", resource: { id: resource.id, version: resource.version } }}
      >
        {children}
      </TrackedLink>
    ) : (
      <a className={className} href={href} download>
        {children}
      </a>
    );
  const canDownload = downloadsAvailable && resource.downloads.length > 0;
  const modules = resource.modules.filter((id) => MODULE_TITLES.has(id));
  const meta: [string, string][] = [
    ["Versión", resource.version],
    ["Temática", resource.topic],
    ["Nivel", levelLabel(resource.level)],
    ["Licencia", resource.license],
  ];
  if (resource.tested_versions.length > 0) meta.push(["Probado con", resource.tested_versions.join(", ")]);

  return (
    <>
      <div className="wrap">
        <Breadcrumbs
          items={[{ label: "Inicio", href: "/" }, { label: "Recursos gratuitos", href: basePath }, { label: resource.title }]}
        />
      </div>

      <section className="section hero" aria-labelledby="hero-title">
        <div className="wrap two">
          <div className="stack">
            <p className="eyebrow">
              {resource.id} / {levelLabel(resource.level)} / Recurso gratuito
            </p>
            <h1 id="hero-title" tabIndex={-1}>
              {resource.title}
            </h1>
            <p className="hero-lead">{resource.description}</p>
            {downloadError ? (
              <div className="form-alert" role="alert">
                No pudimos entregar el archivo. Inténtalo de nuevo; si sigue fallando, vuelve más tarde.
              </div>
            ) : null}
            <div className="actions">
              {canDownload ? (
                downloadLink(resource.downloads[0]!.href, <>Descargar {FORMAT_LABELS[resource.downloads[0]!.format]}</>, "btn")
              ) : null}
              <ButtonLink href={basePath} variant="secondary">
                Volver a la biblioteca
              </ButtonLink>
            </div>
            {canDownload ? (
              <p className="small muted">Descarga directa, sin registro.</p>
            ) : (
              <p className="small muted">Los archivos de este recurso todavía no están disponibles para descargar.</p>
            )}
            <dl className="meta">
              {meta.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <ResourceCover id={resource.id} src={cover} />
        </div>
      </section>

      <EditorialSection id="contenido" eyebrow="Contenido" title="Qué encontrarás.">
        <p>{resource.outcome}</p>
        {modules.length > 0 ? (
          <p className="muted">
            Relacionado con la formación:{" "}
            {modules.map((id) => `${id} · ${MODULE_TITLES.get(id)}`).join("; ")}.
          </p>
        ) : null}
        <div className="two two-top">
          <div className="stack">
            <h3>Requisitos</h3>
            <p>{resource.requirements}</p>
          </div>
          <div className="stack">
            <h3>Cómo empezar</h3>
            <ol className="steps-list">
              <li>{canDownload ? "Descarga los archivos." : "Descarga los archivos cuando estén disponibles."}</li>
              <li>Descomprime el archivo y lee README.md.</li>
              <li>Realiza el ejercicio y comprueba los resultados.</li>
            </ol>
          </div>
        </div>
        {resource.downloads.length > 0 ? (
          <div className="stack">
            <h3>Archivos incluidos</h3>
            <ul className="file-list">
              {resource.downloads.map((d) => (
                <li key={d.href}>
                  {canDownload ? (
                    downloadLink(d.href, FORMAT_LABELS[d.format])
                  ) : (
                    <span>{FORMAT_LABELS[d.format]}</span>
                  )}
                  <span className="muted">{formatBytes(d.bytes)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {resource.tutorial_url ? (
          <p>
            <a className="text-link" href={resource.tutorial_url} rel="noopener noreferrer">
              Ver el tutorial en vídeo
            </a>
          </p>
        ) : null}
      </EditorialSection>

      <EditorialSection id="continua" eyebrow="Siguiente paso" title="Continúa aprendiendo">
        {related.length > 0 ? (
          <ul className="related-list">
            {related.map((r) => (
              <li key={r.id}>
                <span className="stage">{r.id}</span>
                <Link href={r.href}>{r.title}</Link>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="actions justify-center">
          <ButtonLink href={COURSE.path} variant="secondary">
            Conocer la formación
          </ButtonLink>
        </div>
      </EditorialSection>
    </>
  );
}
