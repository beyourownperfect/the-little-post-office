import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

const nodeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
const basePath = nodeProcess?.env?.VITE_BASE_PATH ?? '/';

/** Lets the server tests run the real Edge Functions against an in-memory database. */
const memoryPostOffice: Plugin = {
  name: 'memory-post-office',
  enforce: 'pre',
  transform: (code, id) =>
    nodeProcess?.env?.VITEST && id.includes('/supabase/functions/')
      ? code.replace(/https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+/, '/tests/server/postOffice.ts')
      : undefined,
};

/** Lets src/scenes/compile.js start every shader before waiting for any of them. */
const linkShadersFirst: Plugin = {
  name: 'link-shaders-first',
  transform(code, id) {
    if (!/three[\\/]build[\\/]three\.module\.js/.test(id)) return undefined;
    const wait = 'const progUniforms = program.getUniforms();';
    if (!code.includes(wait)) this.error('three.js has changed: update the link-shaders-first patch.');
    return code.replace(wait, `if ( _this.linkOnly ) return program;\n\t\t${wait}`);
  },
};

export default defineConfig({
  base: basePath,
  plugins: [
    memoryPostOffice,
    linkShadersFirst,
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'robots.txt'],
      manifest: {
        name: 'The Little Post Office',
        short_name: 'Post Office',
        description: 'A quiet digital home for handwritten letters.',
        theme_color: '#1a0f08',
        background_color: '#2a170c',
        display: 'standalone',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: `${basePath}icons/icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: `${basePath}icons/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: `${basePath}icons/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webp}'],
        // The desk's pictures and sounds are kept once they have been used, not fetched up front
        globIgnores: ['desk/**'],
        navigateFallbackDenylist: [/^\/l\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /\/l\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /\/(textures|desk)\/.*\.(webp|jpg)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'paper-textures',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'ui-vendor': ['lucide-react', 'zod'],
          'motion-vendor': ['motion'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: false,
    exclude: ['node_modules', 'dist', 'tests/e2e/**'],
  },
});
