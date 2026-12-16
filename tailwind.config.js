/**
 * Grohub POS design tokens — "Ember" theme.
 * Orange on warm paper, with a near-black brand panel. Kept separate from Karkhana on purpose.
 */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        counter: "#1A1210", // warm near-black: brand panel, logo tile
        signal: "#D9480F", // orange: primary action and active states
        "signal-bright": "#F97316", // lighter orange for gradients and glow
        "signal-soft": "#FDEBDD", // tint behind active items
        marigold: "#FFA63D", // highlights on dark
        paper: "#F7F5F2", // page background
        ink: "#1D1613", // main text
        mist: "#6B625C", // secondary text
        line: "#E8E2DB", // borders
        ok: "#15803D", // online / ready
        "ok-soft": "#E3F4EA",
        danger: "#B42318",
        // soft tile tints for the quick actions
        tint: {
          mint: "#E3F4EC",
          amber: "#FDF0D5",
          sky: "#E2EEFB",
          rose: "#FBE6EA",
          violet: "#ECE7FB",
          sand: "#FDE9DC",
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
