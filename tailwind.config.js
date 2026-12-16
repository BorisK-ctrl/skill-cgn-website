/** Tokens nach DESIGN.md: nur die Farben der Palette (Schwarz, Anthrazit #2A3133, Gelb #FBFF00, Weiß, Grau #b0b8bc und #d4d9db, Linie
 *  #3a4547), Schriftstufen mit clamp, keine Rundungen, keine Schatten. Die alten Namen (card, primary, muted, line und so weiter) bleiben und
 *  zeigen auf Farben der Palette. */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: { DEFAULT: "1rem", sm: "1.5rem", lg: "2rem" }, screens: { lg: "1400px" } },
    extend: {
      colors: {
        background: "#000000",
        foreground: "#ffffff",
        card: { DEFAULT: "#2A3133", foreground: "#ffffff" },
        popover: { DEFAULT: "#2A3133", foreground: "#ffffff" },
        primary: { DEFAULT: "#fbff00", foreground: "#000000" },
        secondary: { DEFAULT: "#2A3133", foreground: "#ffffff" },
        muted: { DEFAULT: "#3a4547", foreground: "#b0b8bc" },
        accent: { DEFAULT: "#fbff00", foreground: "#000000" },
        destructive: { DEFAULT: "#fbff00", foreground: "#000000" },
        border: "#3a4547",
        input: "#3a4547",
        ring: "#fbff00",
        black: "#000000",
        yellow: "#FBFF00",
        anthracite: "#2A3133",
        /* Linien 1 px zwischen Feldern (C3.2) */
        line: "#3a4547",
        /* Grau für Text: grey für Nebeninfos und Labels (mindestens 6,6 zu 1 auf Anthrazit), grey-light für ruhigen Fließtext */
        grey: { DEFAULT: "#b0b8bc", light: "#d4d9db" },
      },
      fontFamily: {
        display: ["'Bebas Neue'", "Impact", "sans-serif"],
        sans: ["'Space Grotesk'", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
      /* Schriftstufen (DESIGN.md, Schrift): Headlines groß und eng, Fließtext 16 bis 18 px mit Zeilenhöhe 1,5, Dachzeile 12 px */
      fontSize: {
        "display-xl": ["clamp(3.5rem, 12vw, 8rem)", { lineHeight: "0.88" }],
        "display-lg": ["clamp(2.5rem, 7vw, 4.5rem)", { lineHeight: "0.9" }],
        "display-md": ["clamp(1.75rem, 3.5vw, 2.25rem)", { lineHeight: "0.95" }],
        figure: ["clamp(2.75rem, 8vw, 4.5rem)", { lineHeight: "1" }],
        /* Preis der empfohlenen Tarifkarte (SKILL), deutlich größer als figure */
        "figure-xl": ["clamp(4rem, 14vw, 6.5rem)", { lineHeight: "1" }],
        "body-lg": ["1.125rem", { lineHeight: "1.5" }],
        body: ["1rem", { lineHeight: "1.5" }],
        eyebrow: ["0.75rem", { lineHeight: "1.3", letterSpacing: "0.2em" }],
      },
      maxWidth: { site: "1180px" },
      keyframes: {
        "slide-in-from-bottom": { from: { transform: "translateY(100%)", opacity: "0" }, to: { transform: "none", opacity: "1" } },
      },
      animation: { "slide-in-from-bottom": "slide-in-from-bottom .5s ease-out both" },
    },
  },
  plugins: [],
};
