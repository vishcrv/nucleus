import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 48213,
    strictPort: true,
    allowedHosts: ['nucleus.local'],
  },
})
