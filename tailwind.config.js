/** Grohub POS design tokens. Kept separate from Karkhana on purpose. */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        counter: "#0F1E3A", // deep navy of the brand panel
        signal: "#2F5FA7",  // secondary blue
        marigold: "#F3A83B", // scanner light and primary action
        paper: "#EEF2F7",   // form side background
        ink: "#14233F",     // text on paper
        mist: "#5B6B85",    // secondary text
        line: "#CBD5E3",    // field borders
        danger: "#B42318",
      },
      fontFamily: {
        sans: ['"Archivo"', "system-ui", "sans-serif"],
      },
      keyframes: {
        sweep: {
          "0%": { transform: "translateX(-10%)", opacity: "0" },
          "8%": { opacity: "1" },
          "92%": { opacity: "1" },
          "100%": { transform: "translateX(110%)", opacity: "0" },
        },
        rise: {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        sweep: "sweep 2.4s cubic-bezier(.6,.05,.3,1) 0.5s 1 both, sweep 2.4s cubic-bezier(.6,.05,.3,1) 9s infinite both",
        rise: "rise .8s cubic-bezier(.2,.7,.2,1) both",
      },
    },
  },
  plugins: [],
};
