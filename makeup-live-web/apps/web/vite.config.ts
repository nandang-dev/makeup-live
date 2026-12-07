import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// HTTPS hanya bila dijalankan lewat `npm run dev:https` (kamera di HP wajib koneksi aman).
const key = process.env.ML_HTTPS_KEY;
const cert = process.env.ML_HTTPS_CERT;

export default defineConfig({
  plugins: [react()],
  server: {
    https: key && cert ? { key: readFileSync(key), cert: readFileSync(cert) } : undefined,
  },
});
