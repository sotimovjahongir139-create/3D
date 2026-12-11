import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--color-bg) / <alpha-value>)",
        card: "rgb(var(--color-card) / <alpha-value>)",
        ink: "rgb(var(--color-ink) / <alpha-value>)",
        primary: "rgb(var(--color-primary) / <alpha-value>)",
        orange: "rgb(var(--color-orange) / <alpha-value>)",
        yellow: "rgb(var(--color-yellow) / <alpha-value>)",
        blue: "rgb(var(--color-blue) / <alpha-value>)",
        teal: "rgb(var(--color-teal) / <alpha-value>)",
        green: "rgb(var(--color-green) / <alpha-value>)",
        red: "rgb(var(--color-red) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        line: "rgb(var(--color-line) / <alpha-value>)",
        cyan: "rgb(var(--color-cyan) / <alpha-value>)",
        soft: {
          red: "rgb(var(--color-soft-red) / <alpha-value>)",
          orange: "rgb(var(--color-soft-orange) / <alpha-value>)",
          yellow: "rgb(var(--color-soft-yellow) / <alpha-value>)",
          blue: "rgb(var(--color-soft-blue) / <alpha-value>)",
          teal: "rgb(var(--color-soft-teal) / <alpha-value>)",
          green: "rgb(var(--color-soft-green) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: ["var(--font-jakarta, ui-sans-serif)", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["var(--font-inter, ui-sans-serif)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl: "0.625rem",
        "2xl": "0.625rem",
        "3xl": "0.625rem",
      },
    },
  },
  plugins: [],
};
export default config;
