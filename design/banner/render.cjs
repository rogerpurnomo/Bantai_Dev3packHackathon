#!/usr/bin/env node
/* Deterministic local renderer for the Bantai A1 poster and 1920×1080 banner. */
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const assets = path.join(dir, 'assets');
const exportsDir = path.join(dir, 'exports');
const frontendModules = path.resolve(dir, '../../frontend/node_modules');

function load(name) {
  const candidates = [
    name,
    path.join(frontendModules, name),
    path.resolve(dir, '../../.agents/tasks/bantai-ui-stitch/run/node_modules', name),
  ];
  for (const candidate of candidates) {
    try { return require(candidate); } catch (_) { /* try next local installation */ }
  }
  throw new Error(`Cannot load ${name}. Install it outside the repository or set NODE_PATH.`);
}

(async () => {
  fs.mkdirSync(exportsDir, { recursive: true });
  const QRCode = load('qrcode');
  const { chromium } = load('playwright-core');
  const qrOptions = { type: 'svg', errorCorrectionLevel: 'H', margin: 4, color: { dark: '#241022', light: '#FFFFFF' } };
  fs.writeFileSync(path.join(assets, 'qr-live.svg'), await QRCode.toString('https://bantai-dev3pack-hackathon.vercel.app', qrOptions));
  fs.writeFileSync(path.join(assets, 'qr-github.svg'), await QRCode.toString('https://github.com/rogerpurnomo/Bantai_Dev3packHackathon', qrOptions));

  const browser = await chromium.launch({ headless: true });
  const url = `file://${path.join(dir, 'poster.html')}`;

  // The 2× device scale renders the A1 preview at about 192 DPI. The PDF keeps vector text and shapes.
  const a1Context = await browser.newContext({ viewport: { width: 3300, height: 2350 }, deviceScaleFactor: 2 });
  const a1Page = await a1Context.newPage();
  await a1Page.goto(url);
  await a1Page.evaluate(() => document.fonts.ready);
  await a1Page.locator('#a1').screenshot({ path: path.join(exportsDir, 'bantai-a1-landscape.png') });
  await a1Page.pdf({ path: path.join(exportsDir, 'bantai-a1-landscape.pdf'), width: '841mm', height: '594mm', margin: { top: 0, right: 0, bottom: 0, left: 0 }, printBackground: true, preferCSSPageSize: true });
  await a1Context.close();

  const bannerContext = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const bannerPage = await bannerContext.newPage();
  await bannerPage.goto(url);
  await bannerPage.evaluate(async () => {
    await document.fonts.ready;
    document.querySelector('#a1').remove();
    document.querySelector('#banner').style.margin = '0';
  });
  await bannerPage.screenshot({ path: path.join(exportsDir, 'bantai-web-1920x1080.png'), clip: { x: 0, y: 0, width: 1920, height: 1080 } });
  await bannerContext.close();

  await browser.close();
  console.log('Rendered A1 PDF, A1 PNG preview, and 1920×1080 banner.');
})().catch((error) => { console.error(error); process.exit(1); });
