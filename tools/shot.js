const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const url = process.argv[2] || 'http://127.0.0.1:8099/tests/view.html';
  const out = process.argv[3] || '/tmp/probe.png';
  const w = parseInt(process.argv[4] || '1200', 10);
  const h = parseInt(process.argv[5] || '900', 10);
  const waitMs = parseInt(process.argv[6] || '120000', 10);
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', `--window-size=${w},${h}`],
    defaultViewport: { width: w, height: h, deviceScaleFactor: 1 },
  });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[console]', m.type(), m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('requestfailed', (r) => console.log('[reqfail]', r.url(), r.failure()?.errorText));
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 120000 });
  try {
    await page.waitForFunction('window.__ready === true', { timeout: waitMs, polling: 300 });
  } catch (e) {
    console.log('[warn] window.__ready not set:', e.message);
  }
  await new Promise((r) => setTimeout(r, 1200));
  const domLog = await page.evaluate(() => document.getElementById('log')?.textContent || '');
  console.log('[dom]', domLog.replace(/\n/g, ' | '));
  await page.screenshot({ path: out });
  console.log('saved', out);
  await browser.close();
})();
