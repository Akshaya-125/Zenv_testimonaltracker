import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Reachable from other devices (phone on the same Wi-Fi, or via a tunnel).
    host: true,
    allowedHosts: true,
    // The browser only talks to this one address; /api is forwarded to the API server.
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
});