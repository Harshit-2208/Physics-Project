'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function startServer(rootDir) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const p = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, p === '/' ? 'index.html' : p);
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const shotDir = path.join(__dirname, 'screenshots');
  fs.mkdirSync(shotDir, { recursive: true });
  const fileUrl = `file://${path.join(rootDir, 'index.html')}`;
  const browser = await chromium.launch();
  const report = { viewports: [], interactive: {} };

  try {
    // 1. Test 4 viewports
    for (const vp of [
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 768,  height: 1024 },
      { width: 390,  height: 844 }
    ]) {
      const page = await browser.newPage({ viewport: vp });
      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('pageerror', e => pageErrors.push(e.message));
      await page.goto(fileUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(800);

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const sr = document.querySelector('.scroll-region');
        const vpEl = document.getElementById('viewport3d');
        const status = document.getElementById('statusBadge')?.textContent?.trim();
        const fallback = vpEl ? /could not load|unavailable/i.test(vpEl.textContent) : false;
        const secHidden = document.querySelector('.vp-secondary-btn')
          ? getComputedStyle(document.querySelector('.vp-secondary-btn')).display === 'none'
          : null;
        return {
          pageScrollY: doc.scrollHeight > window.innerHeight + 2,
          pageScrollX: doc.scrollWidth > window.innerWidth + 2,
          panelScrollable: sr ? sr.scrollHeight > sr.clientHeight : false,
          status, fallback, secHidden,
          threeLoaded: typeof window.THREE !== 'undefined'
        };
      });
      await page.screenshot({ path: path.join(shotDir, `audit_${vp.width}x${vp.height}.png`) });
      report.viewports.push({ vp: `${vp.width}x${vp.height}`, ...m, consoleErrors, pageErrors });
      await page.close();
    }

    // 2. Interactive test: scrubber, pause/replay, 3-min demo path (A5, E1)
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(fileUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(600);

    // Pause & scrub to equilibrium (end)
    await page.click('#btnScrubPlay');
    const eqCheck = await page.evaluate(() => {
      const sl = document.getElementById('sl-scrub');
      sl.value = sl.max;
      sl.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        hudT: document.getElementById('hud-t').textContent,
        hudG: document.getElementById('hud-g').textContent,
        fbdEqBar: document.getElementById('fbdEqBar').textContent,
        fbdMg: document.getElementById('fbd-val-mg').textContent,
        fbdFn: document.getElementById('fbd-val-fn').textContent
      };
    });

    // Click 3 presets + Peak Comp snapshot + slope failure
    await page.click('[data-demo="earth-under"]');
    const underStatus = await page.textContent('#statusBadge');
    await page.click('[data-demo="earth-fast"]');
    const fastStatus = await page.textContent('#statusBadge');
    await page.click('[data-demo="earth-over"]');
    const overStatus = await page.textContent('#statusBadge');

    await page.click('#fbd-mode-peakcomp');
    const peakCompEq = await page.textContent('#fbdEqBar');

    // Slope failure
    const slopeStatus = await page.evaluate(() => {
      const sl = document.getElementById('sl-slope');
      sl.value = '35'; sl.dispatchEvent(new Event('input', { bubbles: true }));
      const vx = document.getElementById('sl-vx');
      vx.value = '1.2'; vx.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        badge: document.getElementById('statusBadge').textContent.trim(),
        valDisabled: document.getElementById('validationTableWrap').classList.contains('validation-disabled')
      };
    });

    report.interactive = { eqCheck, underStatus: underStatus.trim(), fastStatus: fastStatus.trim(), overStatus: overStatus.trim(), peakCompEq, slopeStatus };
    await page.close();
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(__dirname, 'browser_audit.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
