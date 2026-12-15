/**
 * Grohub POS design tokens — "Prism" theme (crafted crystal).
 *
 * A cut-crystal look: an obsidian–sapphire brand panel, a violet→azure→aqua
 * prism gradient for primary actions, cool glass surfaces and faceted sheen.
 * Token KEYS are unchanged from the old "Ember" theme on purpose, so every
 * screen and component picks up the new look with no markup changes.
 * Kept separate from Karkhana.
 */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        counter: "#0C1226", // deep obsidian–sapphire: brand panel, sidebar, logo tile
        signal: "#5B45E0", // amethyst-indigo: primary action and active states
        "signal-bright": "#7C5CFF", // brighter violet for gradients and glow
        "signal-soft": "#ECE9FF", // violet tint behind active items
        marigold: "#4DE6D0", // aqua crystal highlight on dark (prism counter-accent)
        paper: "#F4F6FC", // cool near-white page background
        ink: "#141A2E", // main text (deep cool ink)
        mist: "#69728F", // secondary text (cool grey)
        line: "#E4E8F3", // borders (cool light)
        ok: "#0F9D74", // online / ready (emerald-teal)
        "ok-soft": "#DCF4EC",
        danger: "#E11D48", // ruby/rose
        // soft jewel tints for the quick actions
        tint: {
          mint: "#D7F4EC", // aquamarine
          amber: "#FBECCF", // citrine
          sky: "#DEE9FE", // sapphire
          rose: "#FBE1EC", // rose quartz
          violet: "#E9E4FF", // amethyst
          sand: "#E4EAF6", // moonstone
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
        card: "18px",
        control: "11px",
      },
      boxShadow: {
        // cool, glassy shadows with a faint violet lift
        card: "0 1px 2px rgba(20,26,46,.04), 0 10px 30px -14px rgba(20,26,46,.14)",
        lift: "0 2px 6px rgba(20,26,46,.06), 0 22px 44px -18px rgba(91,69,224,.26)",
      },
    },
  },
  plugins: [],
};
