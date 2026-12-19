import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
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
  },
});
