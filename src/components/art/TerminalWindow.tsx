import { SCENES, type Hue, type SceneName } from "./scenes";

/**
 * Ventana oscura de terminal: el gráfico del sistema (ADR-0027). Un solo color del trío por ventana, el de la escena
 * salvo que se pase `hue`. `label` describe la figura para lectores de pantalla; `decorative` la oculta cuando el
 * texto de al lado ya dice lo mismo. El SVG es contenido estático propio (scenes.ts): por eso se inserta como HTML.
 */
export function TerminalWindow({
  scene,
  title,
  label,
  hue,
  decorative = false,
}: {
  scene: SceneName;
  title?: string;
  label?: string;
  hue?: Hue;
  decorative?: boolean;
}) {
  const s = SCENES[scene];
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label ?? s.label };
  return (
    <div className="window" data-hue={hue ?? s.hue} {...a11y}>
      <p className="window-bar">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" dangerouslySetInnerHTML={{ __html: s.icon }} />
        {title ?? s.title}
      </p>
      <svg className="window-art" viewBox="0 0 400 168" aria-hidden="true" dangerouslySetInnerHTML={{ __html: s.art }} />
    </div>
  );
}

/** Ventana sobre la aguada de su color, para tarjetas y columnas. */
export function WindowScene(props: Parameters<typeof TerminalWindow>[0]) {
  return (
    <div className="scene" data-hue={props.hue ?? SCENES[props.scene].hue}>
      <TerminalWindow {...props} />
    </div>
  );
}

/** Tres ventanas en cascada que cuentan una secuencia, en orden cian, amarillo y coral. La última se ve entera. */
export function WindowCascade() {
  return (
    <div className="cascade">
      <TerminalWindow scene="proyecto" title="Abre un proyecto" />
      <TerminalWindow scene="pedido" title="Pide una lectura" />
      <TerminalWindow scene="comprobacion" title="Comprueba la respuesta" />
    </div>
  );
}
