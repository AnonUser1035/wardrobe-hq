import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "shared", include: ["shared/test/**/*.test.ts"], environment: "node" } },
      { test: { name: "worker", include: ["worker/test/**/*.test.ts"], environment: "node" } },
      { test: { name: "web", include: ["web/src/**/*.test.ts"], environment: "node" } }
    ]
  }
});
