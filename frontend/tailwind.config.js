// Tokens copied from the Stitch design system (watchtower_design_system.md).
const c = {
  primary: "#F2F2F0", "on-primary": "#000000", "primary-container": "#D4D5D9", "on-primary-container": "#09090B",
  secondary: "#B8B9BE", "on-secondary": "#0A0A0B", "secondary-container": "#1E1E22", "on-secondary-container": "#E2E2E6",
  tertiary: "#FFFFFF", "on-tertiary": "#000000", "tertiary-container": "#2A2A2E", "on-tertiary-container": "#F2F2F0",
  background: "#000000", "on-background": "#F2F2F0", surface: "#000000", "surface-bright": "#232327",
  "surface-container-lowest": "#050505", "surface-container-low": "#0A0A0B", "surface-container": "#111113",
  "surface-container-high": "#18181B", "surface-container-highest": "#232327", "on-surface": "#F2F2F0",
  "surface-variant": "#262629", "on-surface-variant": "#B8B9BE", outline: "#7D7F85", "outline-variant": "#262629",
};
const fs = (size, lh, ls, w) => [size, { lineHeight: lh, letterSpacing: ls, fontWeight: w }];
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: c,
      borderRadius: { none: "0px", sm: "2px", DEFAULT: "4px", md: "6px", lg: "8px", full: "9999px" },
      spacing: { "gutter-xs": "4px", "gutter-sm": "8px", "gutter-md": "16px", "gutter-lg": "24px", "gutter-xl": "32px", section: "48px", "page-margin": "32px" },
      fontFamily: { display: ['"Gelasio"', "serif"], headline: ['"Gelasio"', "serif"], title: ['"Proza Libre"', "sans-serif"], body: ['"Proza Libre"', "sans-serif"], label: ['"Spline Sans Mono"', "monospace"] },
      fontSize: {
        "display-lg": fs("44px", "50px", "-0.75px", "500"), "headline-lg": fs("28px", "34px", "-0.35px", "500"),
        "headline-md": fs("20px", "28px", "-0.15px", "400"), "title-md": fs("15px", "22px", "0px", "500"),
        "body-lg": fs("16px", "24px", "0.1px", "400"), "body-md": fs("14px", "21px", "0.15px", "400"), "body-sm": fs("12px", "18px", "0.2px", "400"),
        "label-lg": fs("13px", "18px", "0.4px", "500"), "label-md": fs("12px", "16px", "0.5px", "400"), "label-sm": fs("12px", "14px", "0.6px", "400"),
      },
      transitionDuration: { "state-change": "180ms", "surface-enter": "300ms", "surface-exit": "200ms" },
      transitionTimingFunction: { "state-change": "ease-out", "surface-enter": "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
};
