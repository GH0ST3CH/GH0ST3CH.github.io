import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Deployed at https://GH0ST3CH.github.io/ (user site root).
// Override with VITE_BASE_PATH if deploying to a project subpath.
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || '/',
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          esptool: ['esptool-js']
        }
      }
    }
  }
});
