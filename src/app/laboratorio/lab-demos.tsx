"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Demo local: el botón en carga bloquea el doble envío. Cuenta clics para que el test lo compruebe. */
export function LoadingButtonDemo() {
  const [loading, setLoading] = useState(false);
  const [count, setCount] = useState(0);
  return (
    <div className="stack">
      <Button
        loading={loading}
        loadingLabel="Enviando…"
        onClick={() => {
          setCount((c) => c + 1);
          setLoading(true);
          setTimeout(() => setLoading(false), 1500);
        }}
      >
        Enviar (demo)
      </Button>
      <p className="small muted" data-testid="click-count">
        Acciones registradas: {count}
      </p>
    </div>
  );
}
