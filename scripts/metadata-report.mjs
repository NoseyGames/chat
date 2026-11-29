import fs from 'node:fs';
import path from 'node:path';

const base = process.env.CHAT_URL || 'http://127.0.0.1:4400/';
const destination = process.argv[2] || 'test-results/metadata.json';
const meta = (html, key) => html.match(new RegExp(`<meta[^>]+(?:name|property)="${key}"[^>]+content="([^"]*)"`, 'i'))?.[1];
const result = { date: new Date().toISOString(), base, pages: [] };
for (const path of ['', 'how-it-works.html']) {
  const response = await fetch(new URL(path, base));
  const html = await response.text();
  result.pages.push({
    url: response.url,
    status: response.status,
    title: html.match(/<title>(.*?)<\/title>/s)?.[1],
    description: meta(html, 'description'),
    canonical: html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1],
    h1Count: (html.match(/<h1[\s>]/g) || []).length,
    mainLandmark: /<main[\s>]/.test(html),
    language: html.match(/<html[^>]+lang="([^"]+)"/)?.[1],
    openGraphTitle: meta(html, 'og:title'),
    openGraphDescription: meta(html, 'og:description'),
    openGraphImage: meta(html, 'og:image'),
    twitterCard: meta(html, 'twitter:card'),
  });
}
const missing = await fetch(new URL('deep/path/missing', base));
const missingHtml = await missing.text();
result.missingPage = { status: missing.status, h1: missingHtml.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1].replace(/<[^>]+>/g, ' '), noindex: /name="robots"[^>]+content="noindex"/.test(missingHtml) };
const robots = await fetch(new URL('robots.txt', base));
result.robots = { status: robots.status, body: await robots.text() };
const sitemap = await fetch(new URL('sitemap.xml', base));
result.sitemap = { status: sitemap.status, body: await sitemap.text() };
const image = await fetch(result.pages[0].openGraphImage);
const bytes = Buffer.from(await image.arrayBuffer());
result.openGraphImage = { status: image.status, contentType: image.headers.get('content-type'), bytes: bytes.length, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
const icon = await fetch(new URL('favicon.svg', base));
result.favicon = { status: icon.status, contentType: icon.headers.get('content-type') };
fs.mkdirSync(path.dirname(path.resolve(destination)), { recursive: true });
fs.writeFileSync(destination, JSON.stringify(result, null, 2));
console.log(`Wrote ${destination}`);
