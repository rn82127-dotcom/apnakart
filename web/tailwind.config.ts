import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#1B1F5E", 600: "#2A2F86" },
        saffron: { DEFAULT: "#FF7A1A", light: "#FF9F2E" },
        purple: { DEFAULT: "#5B2EE6", light: "#8B3DFF" },
        ink: "#1d2040",
        muted: "#6b6f8e",
        line: "#ececf4",
      },
      fontFamily: {
        heading: ["var(--font-poppins)", "sans-serif"],
        body: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        saffron: "linear-gradient(135deg,#FF7A1A,#FF9F2E)",
        purple: "linear-gradient(135deg,#5B2EE6,#8B3DFF)",
      },
    },
  },
  // Design CSS ships its own reset in globals.css; keep Tailwind's preflight off so it does not fight it.
  corePlugins: { preflight: false },
  plugins: [],
};
export default config;
