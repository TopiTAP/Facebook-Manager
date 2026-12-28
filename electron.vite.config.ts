import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const port = process.env.VITE_PORT ? Number(process.env.VITE_PORT) : 39572

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    server: {
      port: port,
      strictPort: false
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react(), tailwindcss()]
  }
})
