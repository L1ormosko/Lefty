import type { Config } from "tailwindcss";

/**
 * Design tokens — the LEADRO identity (docs/PLAN-ui.md "Visual direction", mock `docs/ui-directions/c-brand.html`).
 *
 * - `deep` (#0e3b43) is the brand ground: the top bar, the home header band, the technician header.
 * - `teal` (#14707a) is the working accent: links, focus, selected rows, "done" in the day bar. `brand` is the same teal
 *   scale under its old name, so every screen built on `brand-*` (administration) moved to the new identity unchanged.
 * - `sun` (#ffc93c) is reserved for THE primary action of a screen (yellow button, deep-teal text, 7.9:1).
 * - `coral` (#ef6b4d) marks problems: late, waiting for a technician, failed. As a fill or a large number only; small
 *   coral text uses `coral-ink` / `danger` (#a23a20, 6.6:1 on white).
 * - Neutrals are green-tinted greys. Text pairs re-checked for WCAG AA (4.5:1): ink on canvas 13.8:1, ink-muted on white
 *   6.3:1 and on `surface-sunken` 5.2:1, white on teal 5.8:1, white on deep 12.2:1, pill texts on their soft fills 5.4–7.1:1.
 *   Control borders (`line-strong`) reach 3:1 against white (WCAG 1.4.11).
 * - Borders over shadows: surfaces are white with a 1-px `line` border; only floating layers (menus, drawers) cast a shadow.
 * - Radii: 14 px panels (`rounded-panel`), pills and buttons fully rounded, inputs `rounded-lg`.
 * - Type: Rubik (Latin + Hebrew, self-hosted by next/font in the root layout); numbers are tabular wherever they line up.
 * - Job types get a stable colour (`kind-1` … `kind-6`) for the thin bar next to a visit; never the only signal.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#eef2f1",
        surface: { DEFAULT: "#ffffff", subtle: "#f6f9f8", sunken: "#e3ecea" },
        line: { DEFAULT: "#d6dfdd", strong: "#7f9599" },
        ink: { DEFAULT: "#10272b", muted: "#4f6469", subtle: "#53676c", inverse: "#ffffff" },
        deep: { DEFAULT: "#0e3b43", 600: "#164a53", 700: "#12434b", 900: "#0a2c32", muted: "#b9d3d6" },
        teal: { DEFAULT: "#14707a", 50: "#e6f1f0", 100: "#cfe4e2", 200: "#a9d0cc", 700: "#115f68" },
        sun: { DEFAULT: "#ffc93c", 600: "#f2b61b", soft: "#fff1c7", ink: "#7b5800" },
        coral: { DEFAULT: "#ef6b4d", 700: "#c2462a", soft: "#fde3dc", ink: "#a23a20" },
        brand: { 50: "#e6f1f0", 100: "#cfe4e2", 200: "#a9d0cc", 500: "#1b8792", 600: "#14707a", 700: "#115f68", 800: "#0e3b43" },
        success: { DEFAULT: "#18694a", soft: "#dff3ea", line: "#a6d9c2" },
        warning: { DEFAULT: "#7b5800", soft: "#fff1c7", line: "#f0d27c" },
        danger: { DEFAULT: "#a23a20", soft: "#fde3dc", line: "#f4b2a1" },
        info: { DEFAULT: "#115f68", soft: "#e3f0ef", line: "#a9d0cc" },
        neutral: { DEFAULT: "#3d4f54", soft: "#e3ecea", line: "#cbd7d5" },
        kind: { 1: "#14707a", 2: "#4f74c9", 3: "#9a5cc6", 4: "#d08a12", 5: "#2f8f5b", 6: "#c2462a" },
      },
      fontFamily: {
        sans: ["var(--font-rubik)", "Rubik", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Arial", "sans-serif"],
      },
      fontSize: {
        "2xl": ["1.5rem", { lineHeight: "2rem", letterSpacing: "-0.01em" }],
        "3xl": ["1.875rem", { lineHeight: "2.25rem", letterSpacing: "-0.015em" }],
      },
      borderRadius: { panel: "14px" },
      boxShadow: {
        // Kept for callers that ask for them; flat on purpose (borders carry the structure).
        card: "none",
        raised: "0 1px 2px rgba(14, 59, 67, 0.08)",
        overlay: "0 18px 40px rgba(10, 44, 50, 0.22), 0 2px 6px rgba(10, 44, 50, 0.10)",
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
