// Renders the Bantai logo PNGs from render.html using Playwright's Chromium.
// Usage: NODE_PATH=<dir containing playwright-core> node render.cjs
const path = require('path');
const { chromium } = require('playwright-core');

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.goto('file://' + path.join(dir, 'render.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  for (const [id, file] of [['light', 'bantai-logo-light.png'], ['dark', 'bantai-logo-dark.png']]) {
    await page.locator('#' + id).screenshot({ path: path.join(dir, file) });
  }
  await page.locator('#icon').screenshot({ path: path.join(dir, 'bantai-icon.png'), omitBackground: true });
  await browser.close();
  console.log('ok');
})().catch((e) => { console.error(e); process.exit(1); });
