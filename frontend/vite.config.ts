import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Dev proxy: the browser talks to localhost:5173/api and Vite forwards to the Express API.
    // Same origin in dev, so the httpOnly refresh cookie just works.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
