/**
 * Grohub POS design tokens — "Ember" theme.
 * Orange on warm paper, with a near-black brand panel. Kept separate from Karkhana on purpose.
 */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Every colour is a CSS variable (see index.css), so light and dark themes swap in one place.
        white: "rgb(var(--c-white) / <alpha-value>)", // surfaces (cards, fields): white in light, dark in dark
        snow: "#ffffff", // text that stays white on orange/green/dark chips in both themes
        counter: "rgb(var(--c-counter) / <alpha-value>)",
        signal: "rgb(var(--c-signal) / <alpha-value>)",
        "signal-bright": "rgb(var(--c-signal-bright) / <alpha-value>)",
        "signal-soft": "rgb(var(--c-signal-soft) / <alpha-value>)",
        marigold: "rgb(var(--c-marigold) / <alpha-value>)",
        paper: "rgb(var(--c-paper) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        mist: "rgb(var(--c-mist) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        ok: "rgb(var(--c-ok) / <alpha-value>)",
        "ok-soft": "rgb(var(--c-ok-soft) / <alpha-value>)",
        danger: "rgb(var(--c-danger) / <alpha-value>)",
        tint: {
          mint: "rgb(var(--c-tint-mint) / <alpha-value>)",
          amber: "rgb(var(--c-tint-amber) / <alpha-value>)",
          sky: "rgb(var(--c-tint-sky) / <alpha-value>)",
          rose: "rgb(var(--c-tint-rose) / <alpha-value>)",
          violet: "rgb(var(--c-tint-violet) / <alpha-value>)",
          sand: "rgb(var(--c-tint-sand) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      // One type scale for the whole app. Do not use arbitrary sizes in screens.
      fontSize: {
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "20px" }],
        base: ["14px", { lineHeight: "22px" }],
        md: ["16px", { lineHeight: "24px" }],
        lg: ["18px", { lineHeight: "26px" }],
        xl: ["22px", { lineHeight: "28px" }],
        "2xl": ["26px", { lineHeight: "32px" }],
        "3xl": ["32px", { lineHeight: "38px" }],
      },
      borderRadius: {
        card: "16px",
        control: "10px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(29,22,19,.04), 0 8px 24px -12px rgba(29,22,19,.10)",
        lift: "0 2px 4px rgba(29,22,19,.05), 0 16px 32px -16px rgba(29,22,19,.18)",
      },
    },
  },
  plugins: [],
};
