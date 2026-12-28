import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const watch = process.argv.includes('--watch') ? {} : null;

// Cleared once here: letting Vite do it would delete the scripts below on every rebuild in watch mode.
rmSync(resolve(root, 'dist'), { recursive: true, force: true });

// Extension pages: regular ES module build with shared chunks.
await build({
  configFile: false,
  root: resolve(root, 'src/ui'),
  base: './',
  publicDir: resolve(root, 'public'),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: false,
    watch,
    rollupOptions: {
      input: ['popup', 'panel', 'options'].map((p) => resolve(root, `src/ui/${p}.html`)),
    },
  },
});

// Content scripts cannot be ES modules, so every script is bundled into one IIFE file.
for (const [name, entry] of Object.entries({
  main: 'src/injected/main.ts',
  content: 'src/content/index.ts',
  background: 'src/background/index.ts',
})) {
  await build({
    configFile: false,
    root,
    publicDir: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      watch,
      lib: { entry: resolve(root, entry), formats: ['iife'], name: `tu_${name}`, fileName: () => `${name}.js` },
    },
  });
}
