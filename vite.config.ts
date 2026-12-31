import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // The dev server must not hand out the unsealed content or passphrase.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/vault/**', '**/.git/**'] },
    watch: { ignored: ['**/vault/**'] },
  },
})
