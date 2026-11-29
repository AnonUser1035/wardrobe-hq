import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Deployed at https://<pages-host>/wardrobe-hq/, so every asset URL is relative to that base.
 * Modes:
 *   production (default build): VITE_API_BASE and VITE_GOOGLE_CLIENT_ID come from the environment (GitHub Actions variables).
 *   mock: local mock API on :8787 with a fixed test token. Never used for the deployed build.
 */
export default defineConfig(({ mode }) => {
  const mock = mode === "mock";
  return {
    base: process.env.VITE_BASE ?? "/wardrobe-hq/",
    plugins: [react()],
    define: mock
      ? {
          "import.meta.env.VITE_API_BASE": JSON.stringify("http://localhost:8787"),
          "import.meta.env.VITE_DEV_TOKEN": JSON.stringify("mock-owner-token"),
          "import.meta.env.VITE_GOOGLE_CLIENT_ID": JSON.stringify("mock-client-id"),
        }
      : {},
    server: { port: 5173, strictPort: true },
    preview: { port: 5173, strictPort: true },
    build: { sourcemap: false, target: "es2022", outDir: "dist", emptyOutDir: true },
  };
});
