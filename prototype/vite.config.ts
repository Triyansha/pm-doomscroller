import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pdfPipeline } from './server/pdf-pipeline';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pdfPipeline()],
  server: { watch: { ignored: ['**/.private/**'] } },
});
