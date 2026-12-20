import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    // three.js is large; keep it in its own long-cached chunk.
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
      },
    },
  },
  preview: {
    port: 5101,
    strictPort: true,
  },
});
