import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// sql.js ships its WASM beside the JS in node_modules; the storage adapter
// loads it same-origin as ./sql-wasm.wasm (self-hosted, offline, precached
// by the service worker). Copy it into dist at build; serve it in dev.
function sqlWasmPlugin(): Plugin {
  const wasmPath = path.resolve(import.meta.dirname, 'node_modules/sql.js/dist/sql-wasm.wasm');
  return {
    name: 'tessera-sql-wasm',
    configureServer(server) {
      server.middlewares.use('/sql-wasm.wasm', (_req, res) => {
        res.setHeader('Content-Type', 'application/wasm');
        fs.createReadStream(wasmPath).pipe(res);
      });
    },
    closeBundle() {
      const dist = path.resolve(import.meta.dirname, 'dist');
      if (fs.existsSync(dist) && fs.existsSync(wasmPath)) {
        fs.copyFileSync(wasmPath, path.join(dist, 'sql-wasm.wasm'));
      }
    },
  };
}

export default defineConfig({
  // Relative base: the same dist works at a domain root, a GitHub Pages
  // subpath, and inside the Tauri webview.
  base: './',
  plugins: [react(), tailwindcss(), sqlWasmPlugin()],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id: string) => {
          if (id.includes('node_modules/react')) return 'vendor';
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/@dimforge/rapier3d-compat')) return 'rapier';
          return undefined;
        },
      },
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
});
