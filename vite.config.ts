import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // Relative Asset-Pfade, damit die App auch unter einem Unterpfad läuft (GitHub Pages: /<repository>/)
  base: './',
  plugins: [react(), tailwindcss()],
})