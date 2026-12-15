/** Progreso textual del flujo (contrato FlowSteps): el paso actual con aria-current="step"; no es navegación. */
export function FlowSteps({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="flow-steps" aria-label="Progreso">
      {steps.map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined}>
          {i + 1}. {s}
        </li>
      ))}
    </ol>
  );
}
