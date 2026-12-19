import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // Без префікса VITE_: адреса потрібна лише dev-серверу й не потрапляє в клієнтський код.
  const env = loadEnv(mode, import.meta.dirname, 'BACKEND_');

  return {
    plugins: [react(), tailwindcss()],
    test: { environment: 'jsdom' },
    server: {
      port: 5173,
      proxy: { '/api': env.BACKEND_URL || 'http://localhost:3000' },
    },
  };
});
