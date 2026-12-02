/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // Values are set at runtime from src/theme.tsx (light/dark).
      colors: {
        background: "var(--color-background)",
        card: "var(--color-card)",
        "card-overlay": "var(--color-card-overlay)",
        primary: "var(--color-primary)",
        "primary-dark": "var(--color-primary-dark)",
        "on-primary": "var(--color-on-primary)",
        secondary: "var(--color-secondary)",
        accent: "var(--color-accent)",
        lucky: "var(--color-lucky)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        border: "var(--color-border)",
        danger: "var(--color-danger)",
        shadow: "var(--color-shadow)",
        "shadow-deep": "var(--color-shadow-deep)",
        "lantern-glyph": "var(--color-lantern-glyph)",
      },
    },
  },
  plugins: [],
};
