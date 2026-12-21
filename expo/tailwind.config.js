/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // Named type scale (docs/design-system.md). Sizes multiply --text-scale (set by theme.tsx), so text follows the
      // user's Text size setting on web and native. Never write text-[Npx] for text.
      fontSize: Object.fromEntries(
        Object.entries({
          title: 29,
          "card-name": 28,
          heading: 22,
          section: 20,
          lead: 18,
          button: 16,
          body: 15,
          label: 14,
          caption: 13,
          meta: 12,
          micro: 11,
          // One-offs: ink-seal glyph and the photo placeholder glyph.
          "seal-glyph": 19,
          "hero-glyph": 96,
        }).map(([name, px]) => [
          name,
          `calc(${px}px * var(--text-scale, 0.875))`,
        ]),
      ),
      // Line heights that pair with the sizes above; they scale with the text too.
      lineHeight: Object.fromEntries(
        Object.entries({ body: 22, bubble: 21, meta: 15, input: 20 }).map(
          ([name, px]) => [name, `calc(${px}px * var(--text-scale, 0.875))`],
        ),
      ),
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
        gold: "var(--color-gold)",
        "on-gold": "var(--color-on-gold)",
        lucky: "var(--color-lucky)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        border: "var(--color-border)",
        "border-strong": "var(--color-border-strong)",
        danger: "var(--color-danger)",
        shadow: "var(--color-shadow)",
        "shadow-deep": "var(--color-shadow-deep)",
        "lantern-glyph": "var(--color-lantern-glyph)",
        lacquer: "var(--color-lacquer)",
        paper: "var(--color-paper)",
      },
    },
  },
  plugins: [],
};
