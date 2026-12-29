import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiTarget = process.env.VITE_API_TARGET ?? "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/zustand/")
          ) {
            return "vendor-react";
          }
          if (
            id.includes("node_modules/motion/") ||
            id.includes("node_modules/framer-motion/")
          ) {
            return "vendor-motion";
          }
          if (
            id.includes("node_modules/socket.io-client/") ||
            id.includes("node_modules/engine.io-client/")
          ) {
            return "vendor-socket";
          }
          if (id.includes("node_modules/lucide-react/")) {
            return "vendor-icons";
          }
          if (
            id.includes("node_modules/zod/") ||
            id.includes("packages/engine/") ||
            id.includes("packages/protocol/")
          ) {
            return "talo-engine";
          }
          if (id.includes("node_modules/three/")) {
            if (id.includes("three.core")) {
              return "vendor-three-core";
            }
            return "vendor-three";
          }
          if (
            id.includes("/src/config/avatars") ||
            id.includes("/src/components/avatar/")
          ) {
            return "avatar-art";
          }
          return undefined;
        }
      }
    }
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true
      },
      "/health": {
        target: apiTarget,
        changeOrigin: true
      },
      "/socket.io": {
        target: apiTarget,
        ws: true,
        changeOrigin: true
      }
    }
  }
});
