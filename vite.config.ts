import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Stamp dist/sw.js with a unique version per build so each deploy gets a new
// service-worker cache name and browsers never serve stale bundles.
function stampServiceWorkerVersion(): Plugin {
  return {
    name: 'stamp-sw-version',
    apply: 'build',
    closeBundle() {
      const swPath = join(fileURLToPath(new URL('.', import.meta.url)), 'dist', 'sw.js');
      if (!existsSync(swPath)) return;
      const source = readFileSync(swPath, 'utf8');
      if (!source.includes('__SW_BUILD_ID__')) return;
      const buildId = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
      writeFileSync(swPath, source.replace(/__SW_BUILD_ID__/g, buildId));
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), stampServiceWorkerVersion()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
