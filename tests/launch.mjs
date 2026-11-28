import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export async function launch() {
  const args = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try { return await chromium.launch({ args }); } catch { /* try a cached or installed browser */ }
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(os.homedir(), 'AppData/Local/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')].filter(Boolean);
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const directory of fs.readdirSync(root).filter(name => /^chromium-\d+$/.test(name)).sort().reverse()) {
      for (const binary of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const executablePath = path.join(root, directory, binary);
        if (!fs.existsSync(executablePath)) continue;
        try { return await chromium.launch({ executablePath, args }); } catch { /* try next browser */ }
      }
    }
  }
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, args }); } catch { /* try next browser */ }
  }
  throw new Error('Install a test browser with: npx playwright install chromium');
}
