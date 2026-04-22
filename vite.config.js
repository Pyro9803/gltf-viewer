import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
      '/gltf-files': 'http://localhost:3001',
    },
    allowedHosts: ['d2e4-113-190-252-197.ngrok-free.app'],
  },
});
