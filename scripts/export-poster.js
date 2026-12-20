#!/usr/bin/env node
/**
 * B2: Export poster/index.html to poster/poster.pdf using Playwright.
 *
 * Prerequisites (run locally where Playwright + Chromium are installed):
 *   npm install -D playwright
 *   npx playwright install chromium
 *   node scripts/export-poster.js
 */
'use strict';

const path = require('path');
const fs = require('fs');

async function main() {
  let playwright;
  try {
    playwright = require('playwright');
  } catch (err) {
    console.error('Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium');
    process.exit(1);
  }

  const posterHtml = path.resolve(__dirname, '../poster/index.html');
  const outPdf = path.resolve(__dirname, '../poster/poster.pdf');
  if (!fs.existsSync(posterHtml)) {
    console.error(`Missing ${posterHtml}`);
    process.exit(1);
  }

  const browser = await playwright.chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`file://${posterHtml}`, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    await page.pdf({
      path: outPdf,
      width: '594mm',
      height: '841mm',
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
    });
    console.log(`Exported A1 poster PDF -> ${outPdf}`);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
