import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The frontend is fully static and deployable independently (GitHub Pages,
// Netlify, any static host). It talks to the optional processing backend
// through a configurable API base URL — no hosting vendor is required.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          icons: ["lucide-react"],
        },
      },
    },
  },
  server: {
    port: 5180,
    proxy: {
      // Optional local backend (Phase 2+). When absent, the frontend
      // degrades gracefully to browser-only processing.
      "/api": {
        target: "http://127.0.0.1:8400",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
} as never);
