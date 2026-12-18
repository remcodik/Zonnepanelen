import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || "2.0.0"),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        thuis: resolve(import.meta.dirname, "thuis/index.html"),
        widget: resolve(import.meta.dirname, "thuis/w.html"),
      },
    },
  },
});
