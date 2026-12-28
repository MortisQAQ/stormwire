import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  define: { __STORMWIRE_ROOMS__: 'null' },
  plugins: [svelte(), viteSingleFile()],
  build: { outDir: 'build', target: 'es2022', assetsInlineLimit: 10_000_000 },
  server: {
    host: '127.0.0.1',
    proxy: { '/wire': { target: 'ws://127.0.0.1:4317', ws: true, changeOrigin: false } },
  },
})
