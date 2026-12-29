import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startBrowserFixture, resolveDependency } from './browser-fixture.mjs';

const require = createRequire(import.meta.url);
const out = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../preview/screenshots/v' + require('../package.json').version));
const { chromium } = require(resolveDependency('playwright', 'index.js'));
const fixture = await startBrowserFixture();
let browser;

async function capture(page, label) {
  await page.mouse.move(0, 0);
  // Advance the real particle loop to a repeatable frame after the temporary notice.
  await page.clock.runFor(2000);
  const menu = page.locator('[data-ces-menu="root"]');
  assert.equal(await menu.getByRole('slider').getAttribute('aria-valuetext'), label);
  assert.equal(await menu.locator('[data-ces-part="model-notice"]').getAttribute('data-ces-notice'), 'idle');
  await menu.evaluate(el => Promise.all(el.getAnimations({ subtree: true })
    .filter(animation => animation instanceof CSSTransition).map(animation => animation.finished)));
  const { x, y, width, height } = await menu.boundingBox();
  const png = await page.screenshot({
    clip: { x: x - 20, y: y - 32, width: width + 40, height: height + 64 },
    animations: 'disabled',
    style: '.fixture { opacity: 0 }',
  });
  return `<img src="data:image/png;base64,${png.toString('base64')}">`;
}

try {
  browser = await chromium.launch({ executablePath: fixture.executablePath, headless: true });
  const rows = [];
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2, colorScheme: theme });
    // The deterministic clock controls the page, not a dedicated worker.
    // Use the same canvas renderer on the page for these reproducible stills.
    await page.addInitScript(() => { window.Worker = undefined; });
    await page.goto(fixture.url + '?goal=1');
    const background = await page.evaluate(theme => {
      document.body.dataset.theme = theme;
      document.body.toggleAttribute('data-ds-dark-theme', theme === 'dark');
      window.__applyPlugin();
      return getComputedStyle(document.body).backgroundColor;
    }, theme);
    await page.locator('[data-ces-part="anchor"]').waitFor({ state: 'attached' });
    await page.getByRole('button', { name: 'Select model' }).click();
    const slider = page.getByRole('slider');
    await slider.waitFor();
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);

    const high = await capture(page, 'High (high)');
    await slider.press('End');
    await slider.blur();
    const ultra = await capture(page, 'Ultra (max)');
    await page.getByRole('button', { name: 'Persistent' }).click();
    const persistent = await capture(page, 'Persistent (max)');
    assert.equal(await page.evaluate(() => window.__fixture.phase), 'claimed');
    rows.push(`<section style="background:${background}">${high}${ultra}${persistent}</section>`);
    await page.close();
  }

  const gallery = await browser.newPage();
  await gallery.setContent(`<!doctype html><style>
    body { margin: 0; width: max-content }
    section { display: flex; align-items: center; padding-inline: 28px }
  </style>${rows.join('')}`);
  await gallery.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  const output = path.join(out, 'overview.png');
  await gallery.locator('body').screenshot({ path: output });
  console.log(`Captured ${output}`);
} finally {
  await browser?.close();
  await new Promise(resolve => fixture.server.close(resolve));
}
