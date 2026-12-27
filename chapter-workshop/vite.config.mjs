import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist/pages',
    emptyOutDir: true,
    rollupOptions: {
      input: { workshop: 'index.html' },
      output: {
        entryFileNames: 'assets/workshop-[hash].js',
        assetFileNames: 'assets/workshop-[hash].[ext]',
        chunkFileNames: 'assets/[name]-[hash].js'
      }
    }
  }
});
