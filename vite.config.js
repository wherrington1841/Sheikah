import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/calendar-api': 'http://localhost:8788',
      '/google-auth': 'http://localhost:8788',
      '/plaid-api': 'http://localhost:8788',
      '/research-api': 'http://localhost:8788',
      '/todo-api': 'http://localhost:8788',
      '/sheets-api': 'http://localhost:8788',
      '/journal-api': 'http://localhost:8788',
      '/google-oauth-auth': 'http://localhost:8788',
      '/google-oauth-callback': 'http://localhost:8788',
      '/api/timeline': 'http://localhost:8788',
      '/api/notes': 'http://localhost:8788',
      '/shopping-api': 'http://localhost:8788',
      '/control-api': 'http://localhost:8788',
    }
  }
})

