const puppeteer = require('puppeteer-core');

(async () => {
  const url = process.argv[2] || 'http://127.0.0.1:8099/index.html';
  const outDir = process.argv[3] || '/tmp/states';
  const w = parseInt(process.argv[4] || '1960', 10);
  const h = parseInt(process.argv[5] || '840', 10);
  const fs = require('fs');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', `--window-size=${w},${h}`],
    defaultViewport: { width: w, height: h, deviceScaleFactor: 1 },
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 120000, polling: 300 });
  await new Promise((r) => setTimeout(r, 1800));
  for (const clip of ['walk', 'wave', 'punch', 'crawl', 'tpose']) {
    await page.evaluate((c) => window.__app.play(c), clip);
    await new Promise((r) => setTimeout(r, clip === 'tpose' ? 300 : 1400));
    await page.screenshot({ path: `${outDir}/${clip}.png` });
    console.log('shot', clip);
  }
  await browser.close();
})();
