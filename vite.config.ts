import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/photoroom': {
        target: 'https://sdk.photoroom.com',
        changeOrigin: true,
        secure: false, // In case of SSL issues locally
        rewrite: (path) => path.replace(/^\/api\/photoroom/, ''),
        configure: (proxy) => {
          proxy.on('error', (err) => {
            console.error('proxy error', err);
          });
          proxy.on('proxyReq', (proxyReq) => {
            // Photoroom blocks requests if it sees an Origin header it doesn't like, 
            // even from server-to-server if the original browser origin is preserved.
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('referer');
          });
        },
      },
    },
  },
})
