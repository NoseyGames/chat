import { defineConfig, loadEnv } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import { standalonePlugin } from './scripts/standalone-plugin.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const site = new URL((env.SITE_URL || 'http://127.0.0.1:4400/').replace(/\/?$/, '/'));
  const standalone = mode === 'standalone';
  return {
    base: standalone ? './' : site.pathname,
    plugins: [{
      name: 'room-metadata',
      transformIndexHtml(html, context) {
        const filename = path.basename(context.filename);
        const canonical = new URL(filename === 'index.html' ? '' : filename, site).href;
        if (!standalone) html = html.replace(/href="\.\/"/g, `href="${site.pathname}"`)
          .replace(/href="\.\/how-it-works\.html/g, `href="${site.pathname}how-it-works.html`);
        const schema = filename === 'index.html' ? `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org', '@type': 'WebApplication', name: '4-Char Fast Room Chat',
          url: site.href, applicationCategory: 'CommunicationApplication', operatingSystem: 'Web browser',
        })}</script>` : '';
        return html.replace('</head>', `<link rel="canonical" href="${canonical}" />\n${schema}\n</head>`)
          .replace('content="./og.png"', `content="${new URL('og.png', site).href}"`);
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', site).href}\n` });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'how-it-works.html'].map(page => `<url><loc>${new URL(page, site).href}</loc></url>`).join('')}</urlset>\n` });
        for (const name of ['SpaceGrotesk-OFL.txt', 'IBMPlexMono-OFL.txt']) {
          this.emitFile({ type: 'asset', fileName: `licenses/${name}`, source: fs.readFileSync(`LICENSES/${name}`, 'utf8') });
        }
        this.emitFile({ type: 'asset', fileName: 'credits.txt', source: 'Solar icons by 480 Design, CC BY 4.0: https://creativecommons.org/licenses/by/4.0/\nhttps://www.figma.com/community/file/1166831539721848736\nUnslop workflow by Damir Sokolovsky (@heydamir), CC BY 4.0: https://x.com/heydamir\nSpace Grotesk and IBM Plex Mono: SIL Open Font License, see licenses/.\n' });
      },
    }, ...(standalone ? [standalonePlugin()] : [])],
    build: {
      target: 'es2022',
      outDir: standalone ? 'dist-standalone' : 'dist',
      cssCodeSplit: !standalone,
      assetsInlineLimit: standalone ? Infinity : 4096,
      // The largest file is the optional Three.js scene, lazy-loaded after paint.
      chunkSizeWarningLimit: standalone ? 1000 : 600,
      rolldownOptions: {
        input: standalone ? 'index.html' : { main: 'index.html', guide: 'how-it-works.html', missing: '404.html' },
        ...(standalone ? { output: { codeSplitting: false } } : {}),
      },
    },
  };
});
