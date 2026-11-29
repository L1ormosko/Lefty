import type { Config } from "tailwindcss";

/**
 * Design tokens (spec §24.1: restrained enterprise palette; docs/PLAN-ui.md: calm, mature product look).
 *
 * - Neutrals: a cool grey scale for canvas, surfaces, lines and text. One accent: `brand` (blue).
 * - Every text/background pairing used by components meets WCAG AA (4.5:1) — see src/components/ui/README.md.
 *   Control borders (`line-strong`) reach 3:1 against white (WCAG 1.4.11 non-text contrast).
 * - Status colours come in `DEFAULT` (text), `soft` (background) and `line` (border) so a badge is never
 *   colour-only: components always add an icon + label.
 * - Rhythm: Tailwind's 4-px scale used in steps of 2 (8 px). Radii: `rounded-lg` controls, `rounded-xl` cards.
 * - Type: Inter for Latin, Heebo for Hebrew (both self-hosted by next/font in the root layout), then system fonts.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f4f6f8",
        surface: { DEFAULT: "#ffffff", subtle: "#f8f9fb", sunken: "#eef1f4" },
        line: { DEFAULT: "#e2e6eb", strong: "#868f9c" },
        ink: { DEFAULT: "#151b26", muted: "#556070", subtle: "#5f6978", inverse: "#ffffff" },
        brand: { 50: "#eef4ff", 100: "#dce7fd", 200: "#bfd3fb", 500: "#3b6fe6", 600: "#2557d6", 700: "#1d46b0", 800: "#1b3a8c" },
        success: { DEFAULT: "#166534", soft: "#e3f6e9", line: "#9fdcb3" },
        warning: { DEFAULT: "#8a3d0c", soft: "#fdf1dc", line: "#f3c983" },
        danger: { DEFAULT: "#b42318", soft: "#fdecea", line: "#f4aca5" },
        info: { DEFAULT: "#1d46b0", soft: "#e8effd", line: "#a9c2f5" },
        neutral: { DEFAULT: "#3d4654", soft: "#eef0f3", line: "#d3d8df" },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "var(--font-heebo)",
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      fontSize: {
        // Slightly tighter display sizes; body stays 14/16 px.
        "2xl": ["1.5rem", { lineHeight: "2rem", letterSpacing: "-0.01em" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem", letterSpacing: "-0.015em" }],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.06)",
        raised: "0 4px 12px rgba(16, 24, 40, 0.08), 0 1px 3px rgba(16, 24, 40, 0.06)",
        overlay: "0 16px 40px rgba(15, 23, 42, 0.18), 0 2px 6px rgba(15, 23, 42, 0.08)",
      },
      keyframes: {
        shimmer: { "0%": { opacity: "1" }, "50%": { opacity: "0.55" }, "100%": { opacity: "1" } },
      },
      animation: { shimmer: "shimmer 1.6s ease-in-out infinite" },
    },
  },
  plugins: [],
};

export default config;
