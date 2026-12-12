const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
    defaultViewport: { width: 1960, height: 840, deviceScaleFactor: 1 },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://127.0.0.1:8099/index.html', { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 120000, polling: 300 });
  await new Promise((r) => setTimeout(r, 1200));

  for (const clip of ['walk', 'wave', 'punch', 'crawl', 'tpose']) {
    await page.click(`.anim-btn[data-clip="${clip}"]`);
    await new Promise((r) => setTimeout(r, 700));
    const state = await page.evaluate(() => ({
      clip: window.__app.clip,
      active: document.querySelector('.anim-btn.is-active')?.dataset.clip,
    }));
    console.log(clip, JSON.stringify(state));
  }
  await page.keyboard.press('Space');
  await new Promise((r) => setTimeout(r, 300));
  console.log('paused', await page.evaluate(() => ({
    paused: window.__app.paused,
    tag: document.querySelector('.pause-tag') ? getComputedStyle(document.querySelector('.pause-tag')).opacity : 'none',
    cls: document.querySelector('.stage').className,
  })));
  await page.keyboard.press('Space');

  await page.setViewport({ width: 1440, height: 900 });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: '/tmp/check-169.png' });
  await page.setViewport({ width: 390, height: 844 });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: '/tmp/check-mobile.png' });

  console.log('errors', errors.length ? errors : 'none');
  await browser.close();
})();
