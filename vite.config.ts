import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {fs:{deny:['**/.env','**/.env.*','**/*.local','**/backend/**','**/.git/**','**/*.{crt,pem}']},proxy:{'/api':'http://127.0.0.1:8000'}},
  preview: {proxy:{'/api':'http://127.0.0.1:8000'}},
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'canvas', test: /node_modules[\\/](?:@xyflow|d3-|zustand)/ },
            { name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
})
