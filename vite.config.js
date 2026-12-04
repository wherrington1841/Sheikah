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
      '/api/research-api': 'http://localhost:8788',
      '/api/stremio': 'http://localhost:8788',
      '/todo-api': 'http://localhost:8788',
      '/api/push-api': 'http://localhost:8788',
      '/budget-api': 'http://localhost:8788',
      '/api/journal-api': 'http://localhost:8788',
      '/api/fortnite-friends-api': 'http://localhost:8788',
      '/api/location-names-api': 'http://localhost:8788',
      '/api/journal-dictionary-api': 'http://localhost:8788',
      '/google-oauth-auth': 'http://localhost:8788',
      '/google-oauth-callback': 'http://localhost:8788',
      '/api/timeline': 'http://localhost:8788',
      '/api/notes-api': 'http://localhost:8788',
      '/api/shopping-api': 'http://localhost:8788',
      '/api/media-api': 'http://localhost:8788',
      '/control-api': 'http://localhost:8788',
      '/users-api': 'http://localhost:8788',
    }
  }
})

