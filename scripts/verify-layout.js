#!/usr/bin/env node
/**
 * F4: Headless-browser layout verification across 4 viewports:
 *   1920x1080, 1366x768, 768x1024, 390x844
 * Checks: no page scroll, .scroll-region scrolls, canvas matches container, zero console errors.
 * Saves screenshots to screenshots/layout_<W>x<H>.png.
 *
 * Prerequisites:
 *   npm install -D playwright && npx playwright install chromium
 *   node scripts/verify-layout.js
 */
'use strict';

const path = require('path');
const fs = require('fs');
const http = require('http');

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 768,  height: 1024 },
  { width: 390,  height: 844 }
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function startStaticServer(rootDir) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  let playwright;
  try {
    playwright = require('playwright');
  } catch (_) {
    console.error('Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium');
    process.exit(1);
  }

  const rootDir = path.resolve(__dirname, '..');
  const shotDir = path.join(rootDir, 'screenshots');
  fs.mkdirSync(shotDir, { recursive: true });

  const { server, port } = await startStaticServer(rootDir);
  const browser = await playwright.chromium.launch();
  let failed = false;

  try {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({ viewport: vp });
      const errors = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', err => errors.push(err.message));

      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);

      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const sr = document.querySelector('.scroll-region');
        const vpEl = document.getElementById('viewport3d');
        const canvas = vpEl ? vpEl.querySelector('canvas') : null;
        const vpRect = vpEl ? vpEl.getBoundingClientRect() : { width: 0, height: 0 };
        const cRect = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
        return {
          pageScrollableY: doc.scrollHeight > window.innerHeight + 2,
          pageScrollableX: doc.scrollWidth > window.innerWidth + 2,
          panelCanScroll: sr ? (sr.scrollHeight > sr.clientHeight) : false,
          canvasMatches: Math.abs(vpRect.width - cRect.width) <= 2 && Math.abs(vpRect.height - cRect.height) <= 2,
          vpW: Math.round(vpRect.width),
          vpH: Math.round(vpRect.height)
        };
      });

      const shotPath = path.join(shotDir, `layout_${vp.width}x${vp.height}.png`);
      await page.screenshot({ path: shotPath });
      const ok = !metrics.pageScrollableY && !metrics.pageScrollableX && metrics.panelCanScroll && metrics.canvasMatches && errors.length === 0;
      console.log(`${vp.width}x${vp.height}: ${ok ? 'PASS' : 'FAIL'}`, JSON.stringify(metrics), errors.length ? `errors=${errors.join('; ')}` : '');
      if (!ok) failed = true;
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  process.exit(failed ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
