import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Assets are served from the domain root so the build can drop straight into
// Cloudflare Pages. The app uses hash routing, so no server rewrites are needed.
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
  },
});
