import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // pytest --maxfail=10
    bail: 10,
    // Flag slow cases; default reporter already prints per-file durations.
    slowTestThreshold: 300,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "./htmlcov",
      reportOnFailure: true,
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts"],
    },
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["test/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["test/**/*.test.tsx"],
          setupFiles: ["./test/setup.dom.ts"],
          testTimeout: 15000,
        },
      },
    ],
  },
});
