import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root,
  resolve: { alias: { $lib: resolve(root, 'upstream') } },
  plugins: [
    tailwind(),
    svelte({ onwarn(warning, handler) { if (!warning.filename?.includes('upstream')) handler(warning); } }),
    {
      name: 'restoapp-offline-html',
      enforce: 'post',
      generateBundle: { order: 'post', handler(_options, bundle) {
        const script = Object.values(bundle).find((file) => file.type === 'chunk' && file.isEntry);
        const css = Object.values(bundle).filter((file) => file.type === 'asset' && file.fileName.endsWith('.css'));
        if (!script || !css.length) throw new Error('Floor editor bundle is missing JavaScript or styles.');
        const fonts = [
          ['DM Sans', 400, 'dm-sans/400Regular/DMSans_400Regular.ttf'],
          ['Outfit', 600, 'outfit/600SemiBold/Outfit_600SemiBold.ttf'],
        ].map(([family, weight, path]) => '@font-face{font-family:"' + family + '";font-weight:' + weight +
          ';src:url(data:font/ttf;base64,' + readFileSync(resolve(root, '../node_modules/@expo-google-fonts', path)).toString('base64') + ')}');
        const notices = ['upstream/LICENSE', 'LICENSE-DM-Sans', 'LICENSE-Outfit', 'LICENSE-Svelte', 'LICENSE-Tailwind']
          .map((path) => readFileSync(resolve(root, path), 'utf8')).join('\n\n').replaceAll('--', '—');
        const html = '<!doctype html><!--\n' + notices + '\n--><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; font-src data:"><style>' +
          fonts.concat(css.map((file) => String(file.source))).join('\n') + '</style></head><body><main id="floor-root"></main><script>' +
          script.code.replace(/<\/script/gi, '<\\/script') + '</script></body></html>';
        writeFileSync(resolve(root, '../src/features/openplan3d/editor.bundle.json'), JSON.stringify(html) + '\n');
      } },
    },
  ],
  build: { write: false, lib: { entry: resolve(root, 'main.ts'), name: 'RestoFloor', formats: ['iife'] } },
});
