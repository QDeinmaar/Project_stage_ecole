import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, watch: { usePolling: !!process.env.CHOKIDAR_USEPOLLING } },
});
