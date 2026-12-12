import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * One id per production build: baked into the bundle and written to
 * ``build.json`` (read by ``raft serve`` → ``X-Raft-Build``). A mismatch
 * tells a tab it runs a stale bundle. Dev builds define nothing.
 */
function raftBuildId(): Plugin {
  const buildId = Date.now().toString(36);
  return {
    name: "raft-build-id",
    config(_config, { command }) {
      if (command !== "build") return;
      return { define: { __RAFT_BUILD_ID__: JSON.stringify(buildId) } };
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "build.json",
        source: `${JSON.stringify({ buildId })}\n`,
      });
    },
  };
}

// Production build → packaged static files served by ``raft serve`` (one process).
export default defineConfig({
  plugins: [
    raftBuildId(),
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "pwa-512-maskable.png",
      ],
      manifest: {
        id: "/",
        name: "Raft",
        short_name: "Raft",
        description: "Operator dashboard for the raft control plane.",
        theme_color: "#0f6b5c",
        background_color: "#f3efe6",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        scope: "/",
        lang: "en",
        categories: ["utilities", "developer"],
        icons: [
          {
            src: "pwa-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,ico,svg,png,webmanifest}"],
      },
    }),
  ],
  base: "/",
  build: {
    outDir: path.resolve(
      rootDir,
      "../raft/core/platform/share/serve/spa",
    ),
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
