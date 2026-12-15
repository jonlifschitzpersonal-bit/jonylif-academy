"use client";

import { useState, type ReactNode } from "react";
import { FLOW_COPY } from "@/content/capture";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { FlowSteps } from "./FlowSteps";
import { IntentForm, type FormPhase } from "./IntentForm";
import type { IntentTransport, ResendTransport } from "./transport";

/** Página de flujo: pasos, texto introductorio y formulario. El paso avanza solo con la respuesta real del servidor. */
export function CaptureFlow({
  purpose,
  noticeVersion,
  privacyHref,
  intro,
  transport,
  resendTransport,
  recoveryHref,
}: {
  purpose: RequestablePurpose;
  noticeVersion: string;
  privacyHref?: `/${string}` | undefined;
  intro: ReactNode;
  transport?: IntentTransport;
  resendTransport?: ResendTransport;
  recoveryHref?: `/${string}`;
}) {
  const [phase, setPhase] = useState<FormPhase>("idle");
  return (
    <div className="stack">
      <FlowSteps steps={FLOW_COPY[purpose].steps} current={phase === "accepted_pending" ? 1 : 0} />
      <div className="flow-layout">
        <div className="stack">{intro}</div>
        <IntentForm
          purpose={purpose}
          noticeVersion={noticeVersion}
          privacyHref={privacyHref}
          onPhaseChange={setPhase}
          {...(transport ? { transport } : {})}
          {...(resendTransport ? { resendTransport } : {})}
          {...(recoveryHref ? { recoveryHref } : {})}
        />
      </div>
    </div>
  );
}
