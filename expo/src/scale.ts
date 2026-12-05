// Text size and UI size steps. Text size multiplies the named font sizes (--text-scale in tailwind.config.js);
// UI size multiplies the root rem (spacing, rounded corners, min sizes) and the helper below.
export const scaleSteps = [
  { value: 0.875, label: "Small" },
  { value: 1, label: "Medium" },
  { value: 1.125, label: "Large" },
  { value: 1.25, label: "Extra large" },
] as const;

export type ScaleValue = (typeof scaleSteps)[number]["value"];

export const defaultScale: ScaleValue = 0.875;

// Tailwind's 1rem, the base the UI size multiplies.
export const BASE_REM = 16;

export function isScaleValue(value: unknown): value is ScaleValue {
  return scaleSteps.some((step) => step.value === value);
}

// Rounds to whole pixels so scaled icons and avatars stay crisp.
export function scaled(px: number, scale: number): number {
  return Math.round(px * scale);
}
