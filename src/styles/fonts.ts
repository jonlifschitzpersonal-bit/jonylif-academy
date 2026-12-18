import { Inter, JetBrains_Mono, Lexend } from "next/font/google";

/**
 * Fuentes de marca (ADR-0027). Las tres tienen licencia SIL Open Font License 1.1 y vienen de Google Fonts.
 * next/font las descarga en el build y las sirve desde el propio dominio:
 * el navegador del visitante no hace pedidos a Google. Lexend e Inter son variables (Inter se usa en peso 380).
 */
export const lexend = Lexend({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lexend-face",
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

export const fontVariables = [lexend.variable, inter.variable, jetbrainsMono.variable].join(" ");
