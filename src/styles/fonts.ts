import { Instrument_Serif, Inter, JetBrains_Mono } from "next/font/google";

/**
 * Fuentes de marca (ADR-0006). Las tres tienen licencia SIL Open Font License 1.1 y vienen de Google Fonts.
 * next/font las descarga en el build y las sirve desde el propio dominio:
 * el navegador del visitante no hace pedidos a Google.
 */
export const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-instrument-serif-face",
});

export const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter-face",
});

export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono-face",
});

export const fontVariables = [instrumentSerif.variable, inter.variable, jetbrainsMono.variable].join(" ");
