import fs from 'node:fs';
import path from 'node:path';

// Keep the original SVG loader usable: it expects a complete HTML document,
// not source imports that require a development server.
export function standalonePlugin() {
  return {
    name: 'standalone-room-document',
    enforce: 'post',
    writeBundle(options) {
      const root = path.resolve(options.dir);
      const filename = path.join(root, 'index.html');
      let html = fs.readFileSync(filename, 'utf8');
      html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, asset) => {
        const code = fs.readFileSync(path.join(root, asset.replace(/^\.\//, '')), 'utf8').replace(/<\/script/gi, '<\\/script');
        return `<script type="module">${code}</script>`;
      });
      html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, asset) => {
        return `<style>${fs.readFileSync(path.join(root, asset.replace(/^\.\//, '')), 'utf8')}</style>`;
      });
      html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '');
      const favicon = fs.readFileSync('public/favicon.svg', 'utf8');
      html = html.replace(/href="\.\/favicon\.svg"/g, `href="data:image/svg+xml,${encodeURIComponent(favicon)}"`);
      for (const icon of ['favicon-32.png', 'apple-touch-icon.png']) {
        html = html.replace(`href="./${icon}"`, `href="data:image/png;base64,${fs.readFileSync(`public/${icon}`).toString('base64')}"`);
      }
      const credits = ['credits.txt', 'licenses/SpaceGrotesk-OFL.txt', 'licenses/IBMPlexMono-OFL.txt']
        .map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n\n');
      html += `\n<!-- Third-party credits and font licenses\n${credits.replace(/-->/g, '-- >')}\n-->\n`;
      fs.writeFileSync(filename, html);
      fs.writeFileSync('standalone.html', html);
    },
  };
}
