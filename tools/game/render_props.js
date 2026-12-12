const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const props = [
    ['tv.glb', 'tv'],
    ['remote.glb', 'remote'],
    ['battery.glb', 'battery'],
    ['toycar.glb', 'toycar'],
    ['book.glb', 'book'],
  ];
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: 'new',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
    defaultViewport: { width: 900, height: 900, deviceScaleFactor: 1 },
  });
  for (const [file, name] of props) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('ERR', name, e.message));
    page.on('console', (m) => { if (m.type() === 'log') console.log(name, m.text()); });
    await page.goto(`http://127.0.0.1:8099/tools/game/render-props.html?f=${encodeURIComponent(file)}`, { waitUntil: 'networkidle2', timeout: 180000 });
    await page.waitForFunction('window.__ready === true', { timeout: 180000, polling: 400 });
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({ path: `assets/props/${name}.png`, omitBackground: true });
    console.log('saved', name);
    await page.close();
  }
  await browser.close();
})();
