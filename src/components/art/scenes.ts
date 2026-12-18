/**
 * Las seis escenas de la ventana oscura, el gráfico del design system (ADR-0027). Vienen del paquete que entregó el
 * propietario (TerminalWindow). Dibujo hecho con barras y líneas: es una ilustración, no la captura de un producto.
 * Contenido estático y propio: sin scripts, enlaces ni texto (lo verifica un test). Los colores salen de las clases w-*.
 */
export type Hue = "cyan" | "yellow" | "coral";
export type SceneName = "proyecto" | "pedido" | "comprobacion" | "aplicacion" | "agentes" | "automatizacion";
export type Scene = { title: string; label: string; hue: Hue; icon: string; art: string };

export const SCENES: Record<SceneName, Scene> = {
  proyecto: {
    title: "Proyecto",
    label: "Ventana con el árbol de archivos de un proyecto",
    hue: "cyan",
    icon: `<path d="M2 4.5h4.500L8 6h6v6.500H2z"/>`,
    art: `<path class="w-on" d="M20 18h12l4 5h14v15H20z"/><rect class="w-hi" x="62" y="24" width="120" height="8" rx="4"/><path class="w-ln" d="M30 38V126M30 64H50M30 95H50M30 126H50"/><rect class="w-row" x="54" y="50" width="326" height="28" rx="6"/><rect class="w-on" x="66" y="60" width="108" height="8" rx="4"/><rect class="w-on" x="328" y="60" width="40" height="8" rx="4"/><rect class="w-lo" x="62" y="91" width="150" height="8" rx="4"/><rect class="w-lo" x="62" y="122" width="96" height="8" rx="4"/>`,
  },
  pedido: {
    title: "Pedido",
    label: "Ventana de terminal con un pedido escrito",
    hue: "yellow",
    icon: `<path d="M3 5l3 3-3 3M8 11.500h5"/>`,
    art: `<path class="w-ck" d="M22 22l12 11-12 11"/><rect class="w-hi" x="50" y="29" width="96" height="8" rx="4"/><rect class="w-hi" x="154" y="29" width="54" height="8" rx="4"/><rect class="w-hi" x="216" y="29" width="70" height="8" rx="4"/><rect class="w-on" x="294" y="20" width="11" height="26"/><rect class="w-lo" x="50" y="68" width="180" height="8" rx="4"/><rect class="w-lo" x="238" y="68" width="64" height="8" rx="4"/><rect class="w-lo" x="50" y="90" width="130" height="8" rx="4"/><rect class="w-lo" x="50" y="112" width="210" height="8" rx="4"/><rect class="w-lo" x="50" y="134" width="84" height="8" rx="4"/>`,
  },
  comprobacion: {
    title: "Comprobación",
    label: "Ventana que compara la respuesta con el archivo, línea por línea",
    hue: "coral",
    icon: `<path d="M3 8.500l3.5 3.500L13 4.5"/>`,
    art: `<rect class="w-hi" x="20" y="22" width="124" height="8" rx="4"/><path class="w-dash" d="M172 26H218"/><rect class="w-lo" x="232" y="22" width="88" height="8" rx="4"/><path class="w-ck" d="M356 26l5 5 10-12"/><rect class="w-hi" x="20" y="58" width="100" height="8" rx="4"/><path class="w-dash" d="M172 62H218"/><rect class="w-lo" x="232" y="58" width="96" height="8" rx="4"/><path class="w-ck" d="M356 62l5 5 10-12"/><rect class="w-hi" x="20" y="94" width="132" height="8" rx="4"/><path class="w-dash" d="M172 98H218"/><rect class="w-lo" x="232" y="94" width="70" height="8" rx="4"/><path class="w-ck" d="M356 98l5 5 10-12"/><rect class="w-hi" x="20" y="130" width="82" height="8" rx="4"/><path class="w-dash" d="M172 134H218"/><rect class="w-lo" x="232" y="130" width="90" height="8" rx="4"/><path class="w-ck" d="M356 134l5 5 10-12"/>`,
  },
  aplicacion: {
    title: "Aplicación",
    label: "Ventana con una interfaz en construcción",
    hue: "cyan",
    icon: `<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M6 3v10"/>`,
    art: `<path class="w-ln" d="M112 0V168"/><rect class="w-row" x="12" y="16" width="88" height="24" rx="6"/><rect class="w-on" x="22" y="24" width="52" height="8" rx="4"/><rect class="w-lo" x="22" y="58" width="60" height="8" rx="4"/><rect class="w-lo" x="22" y="84" width="44" height="8" rx="4"/><rect class="w-lo" x="22" y="110" width="56" height="8" rx="4"/><rect class="w-box" x="128" y="16" width="120" height="62" rx="8"/><rect class="w-hi" x="142" y="30" width="52" height="8" rx="4"/><rect class="w-lo" x="142" y="48" width="80" height="8" rx="4"/><rect class="w-box" x="262" y="16" width="120" height="62" rx="8"/><rect class="w-hi" x="276" y="30" width="60" height="8" rx="4"/><rect class="w-lo" x="276" y="48" width="72" height="8" rx="4"/><rect class="w-box" x="128" y="92" width="254" height="60" rx="8"/><rect class="w-lo" x="146" y="126" width="16" height="14" rx="3"/><rect class="w-lo" x="174" y="118" width="16" height="22" rx="3"/><rect class="w-lo" x="202" y="122" width="16" height="18" rx="3"/><rect class="w-lo" x="230" y="108" width="16" height="32" rx="3"/><rect class="w-lo" x="258" y="114" width="16" height="26" rx="3"/><rect class="w-on" x="286" y="102" width="16" height="38" rx="3"/><rect class="w-lo" x="314" y="110" width="16" height="30" rx="3"/><rect class="w-lo" x="342" y="118" width="16" height="22" rx="3"/>`,
  },
  agentes: {
    title: "Agentes",
    label: "Ventana con un agente que coordina a otros tres",
    hue: "yellow",
    icon: `<circle cx="4" cy="8" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="12" cy="12" r="2"/><path d="M6 7l4-2M6 9l4 2"/>`,
    art: `<path class="w-ln" d="M150 84H200M200 32V136M200 32H236M200 84H236M200 136H236"/><rect class="w-row" x="20" y="58" width="130" height="52" rx="8"/><circle class="w-on" cx="42" cy="84" r="8"/><rect class="w-on" x="60" y="74" width="70" height="8" rx="4"/><rect class="w-lo" x="60" y="90" width="46" height="8" rx="4"/><rect class="w-box" x="236" y="14" width="146" height="36" rx="8"/><circle class="w-on" cx="256" cy="32" r="6"/><rect class="w-hi" x="272" y="28" width="78" height="8" rx="4"/><rect class="w-box" x="236" y="66" width="146" height="36" rx="8"/><circle class="w-on" cx="256" cy="84" r="6"/><rect class="w-hi" x="272" y="80" width="60" height="8" rx="4"/><rect class="w-box" x="236" y="118" width="146" height="36" rx="8"/><circle class="w-on" cx="256" cy="136" r="6"/><rect class="w-hi" x="272" y="132" width="88" height="8" rx="4"/>`,
  },
  automatizacion: {
    title: "Automatización",
    label: "Ventana con un flujo de tres pasos que termina en una comprobación",
    hue: "coral",
    icon: `<path d="M13 8a5 5 0 11-1.5-3.500M13 2.500v2.500h-2.5"/>`,
    art: `<path class="w-ln" d="M112 62H144M256 62H288"/><path class="w-ln" d="M138 57l6 5-6 5M282 57l6 5-6 5"/><rect class="w-box" x="20" y="30" width="92" height="64" rx="8"/><circle class="w-ck" cx="66" cy="62" r="14"/><path class="w-ck" d="M66 54v8l6 4"/><rect class="w-box" x="144" y="30" width="112" height="64" rx="8"/><rect class="w-hi" x="160" y="46" width="64" height="8" rx="4"/><rect class="w-lo" x="160" y="62" width="80" height="8" rx="4"/><rect class="w-lo" x="160" y="78" width="48" height="8" rx="4"/><rect class="w-row" x="288" y="30" width="92" height="64" rx="8"/><path class="w-ck" d="M322 63l8 8 16-19"/><rect class="w-lo" x="34" y="114" width="64" height="8" rx="4"/><rect class="w-lo" x="160" y="114" width="74" height="8" rx="4"/><rect class="w-lo" x="302" y="114" width="64" height="8" rx="4"/><rect class="w-lo" x="34" y="134" width="40" height="8" rx="4"/><rect class="w-lo" x="160" y="134" width="52" height="8" rx="4"/><rect class="w-lo" x="302" y="134" width="36" height="8" rx="4"/>`,
  },
};
