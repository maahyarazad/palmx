import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    //visualizer({ open: true }),
    react({
      jsxRuntime: "automatic",
    }),
  ],
  define: {
    global: "window",
  },
  optimizeDeps: {
    include: ["buffer", "process"],
  },

  server: {
    // The Express API (server.js) listens on 5605, so the dev client must not.
    port: 5173,
    strictPort: true,
  },
  base: "/",
}));
