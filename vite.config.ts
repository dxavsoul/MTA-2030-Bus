import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type Plugin } from 'vite';
import { mtaApiPlugin } from './src/server/apiPlugin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function googleTagHtmlPlugin(): Plugin {
  return {
    name: 'mta-bus-2030-google-tag',
    transformIndexHtml(html) {
      const raw =
        process.env.VITE_GA_MEASUREMENT_ID ||
        process.env.GA_MEASUREMENT_ID ||
        process.env.VITE_GOOGLE_ANALYTICS_ID ||
        process.env.GOOGLE_ANALYTICS_ID ||
        process.env.VITE_GA_ID ||
        process.env.GA_ID ||
        process.env.VITE_GOOGLE_TAG_ID ||
        process.env.GOOGLE_TAG_ID ||
        process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
        process.env.NEXT_PUBLIC_GA_ID ||
        '';
      const id = raw.trim().replace(/^["']|["']$/g, '');
      if (!/^(G|AW|DC|GT)-[A-Z0-9]+$/i.test(id)) {
        // Keep placeholder intact so server.ts can inject runtime env var in Docker
        return html;
      }
      if (html.includes('googletagmanager.com/gtag/js')) {
        return html;
      }
      const snippet = [
        '<!-- Google tag (gtag.js) -->',
        `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>`,
        '<script>',
        '  window.dataLayer = window.dataLayer || [];',
        '  function gtag(){dataLayer.push(arguments);}',
        "  gtag('js', new Date());",
        `  gtag('config', '${id}');`,
        '</script>',
      ].join('\n    ');
      return html.replace('<!-- GOOGLE_TAG_PLACEHOLDER -->', snippet);
    },
  };
}

export default defineConfig(() => {
  return {
    root: path.resolve(__dirname, './'),
    plugins: [react(), tailwindcss(), mtaApiPlugin(), googleTagHtmlPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
      extensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client'],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      strictPort: true,
      hmr: false,
    },
    build: {
      outDir: 'dist',
      rollupOptions: {
        input: path.resolve(__dirname, 'index.html'),
      },
    },
  };
});
