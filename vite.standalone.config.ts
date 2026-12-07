import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile({ outputFileName: 'BR-OrgBoard-Offline.html', removeViteModuleLoader: true })],
  build: {
    outDir: 'dist-standalone',
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
