import { defineConfig } from 'vite';
import { resolve } from 'path';
import { tmpdir } from 'os';
import 'dotenv/config';

const apiPort = process.env.PORT || 3001;

// Public pages, in sitemap order. admin.html is left out on purpose (it's noindex).
// Add new public pages here and to rollupOptions.input below.
const SITEMAP_PATHS = ['/', '/surgalt.html', '/zuwluguu.html', '/TD.html'];

// Writes sitemap.xml and robots.txt into the build, using SITE_URL from .env
// (sitemaps must contain full URLs).
function sitemap() {
  return {
    name: 'mindora-sitemap',
    apply: 'build',
    generateBundle() {
      // On Vercel, fall back to the project's own production address.
      const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
      const siteUrl = process.env.SITE_URL || (vercelHost && `https://${vercelHost}`);
      if (!siteUrl) {
        this.warn('SITE_URL is not set in .env - skipping sitemap.xml and robots.txt.');
        return;
      }
      let origin;
      try {
        origin = new URL(siteUrl).origin;
      } catch {
        origin = 'null';
      }
      if (!/^https?:/.test(origin)) {
        this.error(`SITE_URL must be a full address like https://example.com (got "${siteUrl}").`);
      }

      const urls = SITEMAP_PATHS.map((path) => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
      // /api stays crawlable: search engines need it to render the CMS content.
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [sitemap()],
  cacheDir: resolve(tmpdir(), 'mindora-vite-cache'),
  server: {
    proxy: {
      '/api': `http://localhost:${apiPort}`,
    },
  },
  build: {
    // Hashed bundles go under /static so the server can cache them forever,
    // separate from the unhashed files copied as-is from public/ (assets/, js/).
    assetsDir: 'static',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        surgalt: resolve(import.meta.dirname, 'surgalt.html'),
        zuwluguu: resolve(import.meta.dirname, 'zuwluguu.html'),
        td: resolve(import.meta.dirname, 'TD.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
});
