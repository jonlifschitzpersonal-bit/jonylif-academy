"use client";

import { useEffect, useRef } from "react";
import { sendEvent, type TrackedEvent } from "./send";

/**
 * Vista efectiva (DEV-13, AN-03): se envía al montar en el navegador, nunca en el render del servidor ni en un
 * prefetch (que no monta la página). Una sola vez por montaje: el doble efecto de StrictMode no la repite.
 * Recargar o volver a la página es una visita nueva y legítima; pasar a otra ficha (otro recurso) también.
 */
export function TrackView(props: TrackedEvent) {
  const sent = useRef<string | null>(null);
  const { name, page, resource } = props;
  const resourceId = resource?.id;
  const resourceVersion = resource?.version;
  useEffect(() => {
    const key = `${name}|${page}|${resourceId ?? ""}|${resourceVersion ?? ""}`;
    if (sent.current === key) return;
    sent.current = key;
    sendEvent({
      name,
      page,
      ...(resourceId && resourceVersion ? { resource: { id: resourceId, version: resourceVersion } } : {}),
    });
  }, [name, page, resourceId, resourceVersion]);
  return null;
}
