import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startBrowserFixture } from './browser-fixture.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RUNTIME_DEPS = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); }
catch { playwright = require(path.join(RUNTIME_DEPS, 'playwright')); }
const { chromium } = playwright;
let fixture;
let browser;

before(async () => {
  fixture = await startBrowserFixture();
  browser = await chromium.launch({ executablePath: fixture.executablePath, headless: true, args: ['--no-sandbox'] });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => fixture?.server.close(resolve));
});

async function pageWithPlugin(options = {}) {
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 1280, height: 900 }, deviceScaleFactor: options.scale ?? 1, hasTouch: options.hasTouch ?? false, isMobile: options.hasTouch ?? false });
  if (options.oldSettings) {
    await context.addInitScript(() => localStorage.setItem('dsh-codex-effort-slider.settings', JSON.stringify({ v: 1, motion: 'fast', reachedTicks: 'dim', legacyGlow: true })));
  }
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => console.error('[fixture pageerror]', error.message));
  await page.goto(fixture.url + '?' + new URLSearchParams({ ...(options.session ? { session: options.session } : {}), ...(options.manyModels ? { manyModels: '1' } : {}), ...(options.goal ? { goal: '1' } : {}) }));
  await page.waitForFunction(() => window.__fixtureReady && window.__registration && window.__fixtureRender);
  await page.evaluate(() => window.__applyPlugin());
  await page.waitForSelector('[data-ces-part="anchor"]', { state: 'attached' });
  return { context, page };
}

test('real React DOM integration follows root/model selection, keeps effort picker out of native model pane, and emits no messages', async () => {
  const { context, page } = await pageWithPlugin();
  try {
    const trigger = page.getByRole('button', { name: 'Select model' });
    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    assert.equal(await page.locator('[data-ces-menu="root"] [role="menuitem"]').count(), 2);
    assert.equal(await page.locator('[data-ces-part="track"]').count(), 1);
    assert.equal(await page.locator('[data-ces-menu="root"]').evaluate((el) => getComputedStyle(el).borderRadius), '16px');
    // DSH can replace just the native value or remove a portal on a menu refresh.
    await page.locator('[data-ces-part="host"]').evaluate(el => el.remove());
    await page.getByRole('slider').waitFor();
    assert.equal(await page.getByRole('slider').count(), 1);
    assert.equal(await page.locator('[data-ces-part="header-host"]').count(), 1);

    await page.getByRole('menuitem', { name: /模型/ }).click();
    await page.waitForSelector('[data-ces-menu="models"]');
    assert.equal(await page.locator('[data-ces-menu="models"]').getAttribute('role'), 'group');
    assert.equal(await page.getByRole('menuitemradio').count(), 2);
    assert.equal(await page.locator('[data-ces-part="track"]').count(), 0);
    await page.getByRole('menuitemradio').first().focus();
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-ces-menu="root"]');
    assert.equal(await page.locator('[data-ces-part="track"]').count(), 1);
    await page.getByRole('menuitem', { name: /模型/ }).click();
    await page.locator('[role="menuitemradio"] [data-model-id="deepseek-reasoner"]').click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu]'));
    await page.waitForFunction(() => window.__fixture.current.model === 'deepseek-reasoner');
    assert.equal(await page.evaluate(() => window.__fixture.current.model), 'deepseek-reasoner');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);

    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    await trigger.click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu]'));
    const sessionTwo = await pageWithPlugin({ session: 'session-2' });
    try {
      await sessionTwo.page.waitForFunction(() => window.__fixture.directoryLookups.includes('session-2'));
      assert.equal(await sessionTwo.page.evaluate(() => window.__fixture.directoryLookups.includes('session-1')), false);
    } finally {
      await sessionTwo.context.close();
    }
  } finally {
    await context.close();
  }
});

test('native searchable model pane keeps its skin through filtering, empty results, keyboard selection and narrow layouts', async (t) => {
  if (!fixture.supportsModelSearch) return t.skip('Installed host has no model-search CSS exports');
  const { context, page } = await pageWithPlugin({ manyModels: true, viewport: { width: 320, height: 600 } });
  try {
    await page.getByRole('button', { name: 'Select model' }).click();
    await page.locator('[data-ces-row="model"]').click();
    const menu = page.locator('[data-ces-menu="models"]');
    const search = page.getByRole('searchbox');
    await search.waitFor();
    assert.equal(await page.getByRole('menuitemradio').count(), 5);
    assert.equal(await search.getAttribute('aria-controls'), 'official-model-session-1-models');
    for (const dark of [false, true]) {
      await page.evaluate(dark => document.body.toggleAttribute('data-ds-dark-theme', dark), dark);
      const box = await menu.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 600, 'model pane fits narrow viewport in either theme');
    }
    // rc.1's native positioner limits panels to the space available around the anchor.
    await menu.evaluate(el => { el.style.setProperty('--dsh-anchored-max-width', '260px'); el.style.setProperty('--dsh-anchored-max-height', '180px'); });
    const constrained = await menu.boundingBox();
    assert.ok(constrained.width <= 260 && constrained.height <= 180, 'model pane respects host-provided available space');
    await search.fill('no matching model');
    await page.getByRole('status').waitFor();
    assert.equal(await page.getByRole('menuitemradio').count(), 0);
    assert.equal(await menu.count(), 1, 'hidden but mounted native list identifies the empty model pane');
    assert.equal(await page.locator('[data-ces-part="track"]').count(), 0);
    await search.fill('R1');
    assert.equal(await page.getByRole('menuitemradio').count(), 1);
    const option = page.getByRole('menuitemradio');
    await search.press('ArrowDown');
    assert.equal(await option.evaluate(el => el === document.activeElement), true, 'host keyboard navigation retains focus');
    const optionBox = await option.boundingBox();
    const checkBox = await option.locator(':scope > span').last().boundingBox();
    assert.ok(optionBox.x + optionBox.width - checkBox.x - checkBox.width <= 12, 'native check stays at the right edge');
    assert.equal(await option.evaluate(el => getComputedStyle(el).outlineStyle), 'solid', 'keyboard focus remains visible');
    await page.screenshot({ path: path.join(ROOT, '.work', 'model-search-narrow.png') });
    await option.press('Enter');
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu]'));
    await page.waitForFunction(() => window.__fixture.current.model === 'deepseek-reasoner');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);
    assert.equal(await page.locator('[data-ces-part="header-host"], [data-ces-part="model-notice-host"]').count(), 0);
  } finally {
    await context.close();
  }
});

test('boost notice fades the native model row, restarts on rapid clicks, and cancels cleanly on close', async () => {
  const { context, page } = await pageWithPlugin();
  try {
    const trigger = page.getByRole('button', { name: 'Select model' });
    await trigger.click();
    const row = page.locator('[data-ces-menu="root"] [data-ces-row="model"]');
    const nativeParts = row.locator(':scope > [data-ces-native]');
    const boost = page.locator('[data-ces-part="boost"]');
    const notice = page.locator('[data-ces-part="model-notice"]');
    assert.equal(await notice.textContent(), '使用额度消耗更快');
    assert.equal(await boost.getAttribute('title'), null, 'boost has no hover tooltip');
    assert.equal(await boost.getAttribute('aria-label'), '开启快速动效');
    assert.equal(await nativeParts.first().evaluate((el) => getComputedStyle(el).opacity), '1');
    assert.match(await nativeParts.first().evaluate((el) => getComputedStyle(el).transitionDuration), /0\.16s/);

    await boost.click();
    await page.waitForTimeout(60);
    await boost.click();
    assert.equal(await boost.getAttribute('aria-label'), '开启快速动效');
    assert.equal(await notice.getAttribute('data-ces-notice'), 'idle', 'turning boost off immediately cancels the hint');
    await page.waitForTimeout(60);
    await boost.click();
    const secondEnableAt = await page.evaluate(() => performance.now());
    await page.waitForTimeout(100);
    assert.notEqual(await notice.getAttribute('data-ces-notice'), 'show-hint', 'off/on cancels the earlier timer and restarts the 180ms delay');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="model-notice"]')?.getAttribute('data-ces-notice') === 'show-hint');
    const shownAt = await page.evaluate(() => performance.now());
    assert.ok(shownAt - secondEnableAt >= 145, 'hint appears after the restarted enable delay');
    await page.waitForFunction(() => {
      const part = document.querySelector('[data-ces-part="model-notice"]');
      return part && getComputedStyle(part).opacity === '1';
    });
    await page.waitForFunction(() => {
      const parts = document.querySelectorAll('[data-ces-menu="root"] [data-ces-row="model"] > [data-ces-native]');
      return parts.length > 0 && [...parts].every((el) => getComputedStyle(el).opacity === '0');
    });
    assert.match(await notice.evaluate((el) => getComputedStyle(el).transitionDuration), /0\.15s/);

    // The overlay cannot intercept the host's actual model-row click.
    await row.click();
    await page.waitForSelector('[data-ces-menu="models"]');
    assert.equal(await page.locator('[data-ces-part="model-notice-host"]').count(), 0, 'switching to native models pane detaches the notice host');
    await page.getByRole('menuitemradio').first().focus();
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-ces-menu="root"]');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="model-notice"]')?.getAttribute('data-ces-notice') === 'idle');

    // Disabling during another notice sequence cancels it and restores the native model row.
    await boost.click();
    assert.equal(await boost.getAttribute('aria-label'), '开启快速动效');
    assert.equal(await notice.getAttribute('data-ces-notice'), 'idle');
    await boost.click();
    await page.waitForFunction(() => document.querySelector('[data-ces-part="model-notice"]')?.getAttribute('data-ces-notice') === 'show-hint');
    await boost.click();
    assert.equal(await boost.getAttribute('aria-label'), '开启快速动效');
    assert.equal(await notice.getAttribute('data-ces-notice'), 'idle');
    await page.waitForFunction(() => {
      const parts = document.querySelectorAll('[data-ces-menu="root"] [data-ces-row="model"] > [data-ces-native]');
      return parts.length > 0 && [...parts].every((el) => getComputedStyle(el).opacity === '1');
    });

    // Start another sequence, then close while its hint is visible. Reopening must not replay an old timer.
    await boost.click();
    await page.waitForFunction(() => document.querySelector('[data-ces-part="model-notice"]')?.getAttribute('data-ces-notice') === 'show-hint');
    await trigger.click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu]'));
    assert.equal(await page.locator('[data-ces-part="host"], [data-ces-part="header-host"], [data-ces-part="model-notice-host"]').count(), 0, 'closing removes all three injected UI containers');

    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="model-notice"]')?.getAttribute('data-ces-notice') === 'idle');
    await page.waitForTimeout(1650);
    assert.equal(await notice.getAttribute('data-ces-notice'), 'idle', 'canceled timers do not change the reopened notice state');
    assert.equal(await page.locator('[data-ces-part="host"], [data-ces-part="header-host"], [data-ces-part="model-notice-host"]').count(), 3, 'reopened menu owns one fresh set of containers');
  } finally {
    await context.close();
  }
});

test('seven display levels map to native IDs, retain aliases, scope sessions, and keep boost visual-only', async () => {
  const { context, page } = await pageWithPlugin({ viewport: { width: 390, height: 844 }, scale: 1.25, hasTouch: true, oldSettings: true });
  try {
    const firstComposer = page.locator('[data-fixture-session="session-1"]');
    const trigger = firstComposer.getByRole('button', { name: 'Select model' });
    await trigger.click();
    const slider = page.locator('[data-ces-part="track"]');
    await slider.focus();
    assert.equal(await slider.getAttribute('aria-valuemax'), '6');
    assert.equal(await page.locator('[data-ces-part="tick"]').count(), 7);
    assert.equal(await slider.getAttribute('aria-valuetext'), 'High (high)');
    assert.equal(await page.locator('[data-ces-part="level"]').textContent(), 'High (high)');
    assert.deepEqual(await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('dsh-codex-effort-slider.settings'));
      return [s.v, s.motion, s.reachedTicks];
    }), [3, 'fast', 'dim'], 'legacy preferences should migrate while valid settings survive');

    // Simulate DSH's global superellipse and a host radius override; the knob stays round.
    await page.addStyleTag({ content: '@supports(corner-shape:superellipse(1.5)){:root{--dsw-corner-shape:superellipse(1.5)}*,:before,:after{corner-shape:var(--dsw-corner-shape)}}' });
    const shape = await page.locator('[data-ces-part="knob"]').evaluate((el) => {
      const css = getComputedStyle(el), box = el.getBoundingClientRect();
      const track = getComputedStyle(el.closest('.ces-track'));
      return { width: box.width, height: box.height, radius: css.borderRadius, cornerShape: css.cornerShape, background: css.backgroundColor, trackCornerShape: track.cornerShape };
    });
    assert.deepEqual(shape, { width: 28, height: 28, radius: '50%', cornerShape: 'superellipse(1)', background: 'rgb(255, 255, 255)', trackCornerShape: 'superellipse(1)' });

    const root = page.locator('.ces-inline[data-ces-part="root"]');
    const field = root.locator('.ces-stars');
    const boost = page.locator('[data-ces-part="boost"]');
    const lightning = await boost.evaluate((el) => {
      const css = getComputedStyle(el), icon = getComputedStyle(el.querySelector('svg'));
      return { background: css.backgroundColor, radius: css.borderRadius, cornerShape: css.cornerShape, fill: icon.fill, stroke: icon.stroke };
    });
    assert.equal(lightning.background, 'rgba(0, 0, 0, 0)');
    assert.equal(lightning.radius, '8px');
    assert.equal(lightning.cornerShape, 'superellipse(1)');
    assert.equal(lightning.fill, 'none');
    assert.equal(lightning.stroke, 'rgb(105, 105, 105)');
    const selectionsBeforeBoost = await page.evaluate(() => window.__fixture.selections.length);
    assert.equal(await boost.getAttribute('aria-pressed'), 'false');
    await boost.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await root.getAttribute('data-boost'), '1');
    await boost.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    assert.equal(await boost.locator('svg').evaluate(el => getComputedStyle(el).fill), 'rgb(120, 71, 160)');
    assert.equal(await root.getAttribute('data-boost'), '1');
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), selectionsBeforeBoost, 'boost must not submit a native effort selection');
    assert.equal(await page.locator('[data-ces-menu="root"]').count(), 1, 'boost activation must not trigger the native row');
    await boost.click();
    await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'false');
    await slider.focus();

    const expected = [
      { key: 'Home', label: 'Off', id: 'off', request: true },
      { key: 'ArrowRight', label: 'Light', id: 'low', request: true },
      { key: 'ArrowRight', label: 'Medium', id: 'low', request: false },
      { key: 'ArrowRight', label: 'High', id: 'high', request: true },
      { key: 'ArrowRight', label: 'Extra High', id: 'high', request: false },
      { key: 'ArrowRight', label: 'Max', id: 'max', request: true },
      { key: 'ArrowRight', label: 'Ultra', id: 'max', request: false },
    ];
    let requested = 0;
    for (let index = 0; index < expected.length; index += 1) {
      const item = expected[index];
      await slider.focus();
      await page.keyboard.press(item.key);
      await page.waitForFunction(({ label, id }) => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === `${label} (${id})`, { label: item.label, id: item.id });
      if (item.request) {
        requested += 1;
        await page.waitForFunction((count) => window.__fixture.selections.length === count, requested);
      } else {
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => window.__fixture.selections.length), requested, `${item.label} is an alias of native ${item.id}`);
      }
      await page.locator('.ces-level').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      assert.equal(await slider.getAttribute('aria-valuenow'), String(index));
      assert.equal(await page.locator('[data-ces-part="level"]').textContent(), `${item.label} (${item.id})`);
      if (item.label === 'Ultra') {
        await page.waitForFunction(() => document.querySelector('[data-ces-part="root"]').style.getPropertyValue('--ces-energy') === '1');
        assert.equal(await root.getAttribute('data-energy'), '1', 'Ultra alone enables purple energy');
        assert.equal(await page.locator('[data-ces-part="fill"]').getAttribute('data-fill'), 'energy');
        assert.equal(await page.locator('[data-ces-part="level"]').evaluate((el) => getComputedStyle(el).color), 'rgb(118, 56, 206)');
        assert.equal(await field.getAttribute("data-field"),"ultra");
        await field.locator('canvas').waitFor();
      } else {
        assert.equal(await root.getAttribute('data-energy'), '0', `${item.label} keeps purple energy off`);
        assert.equal(await page.locator('[data-ces-part="fill"]').getAttribute('data-fill'), item.label === 'Off' ? 'gray' : 'blue', `${item.label} fill remains gray/blue`);
        const expectedColor = item.label === 'Off' ? 'rgb(105, 105, 105)' : 'rgb(24, 91, 184)';
        assert.equal(await page.locator('[data-ces-part="level"]').evaluate((el) => getComputedStyle(el).color), expectedColor, `${item.label} uses its gray/blue text color`);
        assert.equal(await field.getAttribute('data-field'), null, `${item.label} has no purple stars`);
      }
      if (item.label === 'Off') {
        const count = await page.evaluate(() => window.__fixture.selections.length);
        await boost.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'true');
        assert.equal(await root.getAttribute('data-energy'), '0');
        assert.equal(await root.getAttribute('data-off'), '1');
        assert.equal(await page.locator('[data-ces-part="fill"]').getAttribute('data-fill'), 'gray');
        assert.equal(await field.getAttribute("data-field"),null,"Off remains static under boost");
        assert.equal(await page.evaluate(() => window.__fixture.selections.length), count);
        await boost.click();
        await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'false');
      }
    }
    assert.deepEqual(await page.evaluate(() => window.__fixture.selections.map((s) => s.reasoningEffort)), ['off', 'low', 'high', 'max']);
    assert.ok((await page.evaluate(() => window.__fixture.reports.map((r) => r.effort).filter(Boolean))).every((id) => ['off', 'low', 'high', 'max'].includes(id)), 'store reports must remain in the native four-ID domain');

    // A same-native-ID report and root menu reopen retain the selected Ultra alias.
    await page.evaluate(() => window.__fixture.report('max'));
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Ultra (max)');
    await slider.focus();
    const backwardSelectionStart = await page.evaluate(() => window.__fixture.selections.length);
    for (const label of ['Max', 'Extra High', 'High', 'Medium']) {
      await page.keyboard.press('ArrowLeft');
      const id = label === 'Max' ? 'max' : label === 'Extra High' || label === 'High' ? 'high' : 'low';
      await page.waitForFunction((value) => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === value, `${label} (${id})`);
    }
    await page.waitForFunction((count) => window.__fixture.selections.length === count, backwardSelectionStart + 2);
    await page.evaluate(() => window.__fixture.report('low'));
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Medium (low)');
    await trigger.click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu="root"]'));
    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Medium (low)');

    // Low gets only slow gray dust; its fill remains blue and the native ID stays low.
    const boostCountBeforeLow = await page.evaluate(() => window.__fixture.selections.length);
    await boost.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await root.getAttribute('data-boost'), '1');
    assert.equal(await field.getAttribute('data-field'), 'dust');
    const canvas = field.locator('canvas');
    const pixels = () => canvas.evaluate(el => {
      const sample = document.createElement('canvas');
      const ctx = sample.getContext('2d');
      ctx.drawImage(el,0,0);
      return sample.toDataURL();
    });
    await page.waitForTimeout(250);
    const dustPixels = await pixels();
    await page.waitForTimeout(250);
    assert.notEqual(await pixels(),dustPixels,'boosted dust moves on the canvas');
    assert.equal(await page.locator('[data-ces-part="fill"]').getAttribute('data-fill'), 'blue');
    assert.equal(await root.getAttribute('data-energy'), '0');
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), boostCountBeforeLow);
    await boost.click();
    await page.waitForFunction(() => document.querySelector('[data-ces-part="boost"]')?.getAttribute('aria-pressed') === 'false');
    assert.equal(await field.getAttribute('data-field'), null, 'turning boost off stops low dust');
    assert.equal(await page.locator('[data-ces-part="fill"]').getAttribute('data-fill'), 'blue');
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), boostCountBeforeLow);

    // The seven tick centers are evenly ordered across the track and touch input reaches the first alias.
    const box = await slider.boundingBox();
    const points = await page.locator('[data-ces-part="tick"]').evaluateAll((nodes) => nodes.map((el) => { const r = el.getBoundingClientRect(); return r.x + r.width / 2; }));
    assert.equal(points.length, 7);
    assert.ok(points.every((x, index) => index === 0 || x > points[index - 1]));
    const touch = await context.newCDPSession(page);
    const y = box.y + box.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: points[6], y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: points[0], y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Off (off)');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);

    const reset = page.locator('[data-ces-part="reset"]');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="root"]')?.getAttribute('data-busy') === '0');
    await reset.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__fixture.selections.some((s) => s.provider && s.model && !Object.hasOwn(s, 'reasoningEffort')));
    await page.waitForFunction(() => window.__fixture.effort === 'high');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'High (high)');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);

    // A reasoner model's native max default resets to its canonical Max alias.
    await trigger.click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu="root"]'));
    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    await page.getByRole('menuitem', { name: /模型/ }).click();
    await page.locator('[role="menuitemradio"] [data-model-id="deepseek-reasoner"]').click();
    await page.waitForFunction(() => window.__fixture.current.model === 'deepseek-reasoner' && window.__fixture.effort === 'max');
    await trigger.click();
    await page.waitForSelector('[data-ces-menu="root"]');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Max (max)');
    await slider.focus();
    await page.keyboard.press('Home');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Off (off)');
    await page.locator('[data-ces-part="reset"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__fixture.selections.some((s) => s.model === 'deepseek-reasoner' && !Object.hasOwn(s, 'reasoningEffort')));
    await page.waitForFunction(() => window.__fixture.current.model === 'deepseek-reasoner' && window.__fixture.effort === 'max');
    await page.waitForFunction(() => document.querySelector('[data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Max (max)');

    // Two composers in the same page have independent directories, aliases, and selections.
    await trigger.click();
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu="root"]'));
    await page.evaluate(() => window.__mountSecondSession());
    await page.waitForFunction(() => document.querySelectorAll('[data-ces-part="anchor"]').length === 2);
    const secondComposer = page.locator('[data-fixture-session="session-2"]');
    await secondComposer.getByRole('button', { name: 'Select model' }).click();
    const secondTrack = page.locator('#official-model-session-2-menu [data-ces-part="track"]');
    await secondTrack.focus();
    await page.keyboard.press('End');
    await page.waitForFunction(() => window.__fixtureSessions.get('session-2').effort === 'max');
    await page.waitForFunction(() => document.querySelector('#official-model-session-2-menu [data-ces-part="track"]')?.getAttribute('aria-valuetext') === 'Ultra (max)');
    await secondComposer.getByRole('button', { name: 'Select model' }).click();
    await trigger.click();
    await page.waitForSelector('#official-model-session-1-menu [data-ces-part="track"]');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'Max (max)', 'session-2 must not change session-1 alias');
    assert.deepEqual(await page.evaluate(() => window.__fixtureSessions.get('session-2').selections.map((s) => s.reasoningEffort)), ['max']);
  } finally {
    await context.close();
  }
});

test('a long drag shares geometry, rechecks a shifted menu at release and rolls back rejected motion', async () => {
  const { page, context } = await pageWithPlugin({ goal: true });
  try {
    await page.getByRole('button', { name: 'Select model' }).click();
    const slider = page.getByRole('slider');
    await slider.waitFor();
    const center = () => slider.evaluate(el => {
      const knob = el.querySelector('.ces-knob').getBoundingClientRect();
      const rail = el.getBoundingClientRect();
      return Math.abs(knob.left + knob.width / 2 - rail.left - rail.width / 2);
    });
    const reads = await slider.evaluate(el => {
      const bounds = el.getBoundingClientRect.bind(el), r = bounds();
      let reads = 0;
      el.getBoundingClientRect = () => { reads++; return bounds(); };
      const move = (type, dx) => el.dispatchEvent(new PointerEvent(type, {
        bubbles:true, button:0, buttons:type === 'pointerup' ? 0 : 1, pointerId:84,
        isPrimary:true, clientX:r.left+r.width/2+dx, clientY:r.top+12,
      }));
      move('pointerdown',0);
      for(let i=0;i<100;i++) move('pointermove',i%5);
      el.closest('[data-ces-menu]').style.translate='56px';
      move('pointermove',56);
      move('pointerup',56);
      delete el.getBoundingClientRect;
      return reads;
    });
    assert.equal(reads, 2, 'measure at press and release, not per pointermove');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'High (high)');
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), 0);
    await page.evaluate(() => { window.__directory.select = async () => {
      await new Promise(resolve => setTimeout(resolve,90));
      return {ok:false,error:'rejected'};
    }; });
    await slider.press('End');
    await page.locator('.ces-error').waitFor();
    await page.waitForTimeout(460);
    assert.equal(await slider.getAttribute('aria-valuetext'), 'High (high)');
    assert.ok(await center() < .5, 'a failed request cannot leave a stale preview');
  } finally { await context.close(); }
});

test('native pointer capture loss settles once, foreign pointers cannot take over, and Escape discards the drag', async () => {
  const { context, page } = await pageWithPlugin();
  try {
    await page.getByRole('button', { name: 'Select model' }).click();
    const slider = page.locator('[data-ces-part="track"]');
    await slider.focus();
    await page.keyboard.press('Home');
    await page.waitForFunction(() => window.__fixture.effort === 'off');
    const before = await page.evaluate(() => window.__fixture.selections.length);
    const box = await slider.boundingBox();
    const right = box.x + box.width - 14;
    const left = box.x + 14;
    const y = box.y + box.height / 2;
    await slider.evaluate((el) => {
      el.addEventListener('pointerdown', (event) => { if (event.isTrusted) window.__testPointerId = event.pointerId; });
      window.__testLostCapture = 0;
      el.addEventListener('lostpointercapture', () => { window.__testLostCapture += 1; });
    });

    await page.mouse.move(right, y);
    await page.mouse.down();
    await page.mouse.move(right - 1, y);
    assert.equal(await slider.evaluate((el) => el.hasPointerCapture(window.__testPointerId)), true);
    await slider.evaluate((el) => {
      const foreignId = window.__testPointerId + 100;
      const x = el.getBoundingClientRect().left;
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
        el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: foreignId, clientX: x, buttons: 1 }));
      }
    });
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), before, 'foreign pointers cannot end the active drag');
    // Use the real browser capture API; the next native pointer event dispatches lostpointercapture.
    await slider.evaluate((el) => el.releasePointerCapture(window.__testPointerId));
    await page.mouse.move(right, y);
    await page.waitForFunction(() => window.__fixture.effort === 'max');
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), before + 1, 'capture loss and later pointerup commit once');
    assert.ok(await page.evaluate(() => window.__testLostCapture >= 2), 'native capture loss followed the injected foreign event');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'Ultra (max)', 'foreign movement did not replace the intended end position');

    // The current pointer's cancel settles too; a different pointer's cancel does not.
    await page.mouse.move(left, y);
    await page.mouse.down();
    await page.mouse.move(left + 1, y);
    await slider.evaluate((el) => {
      el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: window.__testPointerId + 100 }));
    });
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), before + 1);
    await slider.evaluate((el) => {
      el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: window.__testPointerId }));
    });
    await page.waitForFunction(() => window.__fixture.effort === 'off');
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), before + 2);

    await page.mouse.move(right, y);
    await page.mouse.down();
    await page.mouse.move(right - 1, y);
    await page.getByRole('button', { name: 'Select model' }).focus();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[data-ces-menu="root"]'));
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__fixture.selections.length), before + 2, 'Escape and node removal discard the uncommitted drag');
    await page.getByRole('button', { name: 'Select model' }).click();
    await slider.click({ position: { x: box.width - 14, y: 12 } });
    await page.waitForFunction(() => window.__fixture.effort === 'max');
    await page.waitForSelector('[data-ces-part="root"][data-drag="0"][data-join]');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'Ultra (max)', 'window pointerup retains the rightmost alias after settling');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);
  } finally {
    await context.close();
  }
});

test('Persistent arms on hold, cancels on retreat or touch cancellation and commits only on release', async () => {
  const { context, page } = await pageWithPlugin({ goal: true, hasTouch: true });
  try {
    await page.getByRole('button', { name: 'Select model' }).click();
    const slider = page.getByRole('slider');
    const draft = () => page.evaluate(() => window.__fixture.draft);
    const menu = page.locator('[data-ces-menu="root"]');
    await slider.waitFor();
    assert.ok(await slider.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), 'the model row must not intercept a drag when the menu first opens');
    await page.waitForFunction(() => document.querySelector('[data-ces-menu="root"]')?.offsetHeight === 96);
    const before = await slider.boundingBox();
    assert.equal(await menu.evaluate(el => el.offsetWidth), 254);
    assert.equal(before.height, 24);
    await slider.press('End');
    await page.waitForFunction(() => window.__fixture.effort === 'max');
    await page.waitForFunction(() => document.querySelector('[data-ces-menu="root"]').offsetHeight === 120);
    assert.ok(Math.abs((await slider.boundingBox()).y - before.y) < 1, 'Ultra expands upward without displacing the pointer');
    const x = before.x + before.width, y = before.y + before.height / 2;
    await page.mouse.move(x - 14, y);
    await page.mouse.down();
    await page.mouse.move(x + 4, y);
    await page.waitForTimeout(1200);
    await page.mouse.up();
    assert.equal(await slider.getAttribute('aria-valuetext'), 'Ultra (max)', 'dwelling in the gap cannot arm ∞');
    assert.equal(await draft(), '');
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: x - 14, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: x + 19, y }] });
    await page.waitForSelector('[data-persistent="1"]');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForSelector('[data-persistent="0"][data-drag="0"]');
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 0);
    assert.equal(await draft(), '', 'system cancellation cannot activate an armed Goal');

    // Dragging away from the separate button must not turn into a click.
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: x + 20, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: x + 20, y: y + 90 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 0);

    await page.mouse.move(x - 14, y);
    await page.mouse.down();
    await page.mouse.move(x + 19, y, { steps: 5 });
    await page.waitForSelector('[data-link="hold"]');
    assert.equal(await draft(), '');
    await page.mouse.move(x - 14, y);
    await page.mouse.up();
    await page.waitForTimeout(1050);
    assert.equal(await draft(), '', 'pulling back cancels the hold timer');
    await page.mouse.down();
    await page.mouse.move(x + 19, y, { steps: 5 });
    await page.waitForSelector('[data-persistent="1"]');
    await page.mouse.move(x + 19, y + 90);
    await page.waitForSelector('[data-persistent="0"]');
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 0, 'leaving the button vertically cancels Goal');
    await page.mouse.move(x - 14, y);
    await page.mouse.down();
    await page.mouse.move(x + 19, y, { steps: 5 });
    await page.waitForSelector('[data-persistent="1"]');
    assert.equal(await draft(), '', 'armed, still previewing');
    await page.mouse.up();
    await page.waitForFunction(() => window.__fixture.phase === 'claimed');
    assert.equal(await draft(), '/goal');
    assert.equal(await slider.getAttribute('aria-valuetext'), 'Persistent (max)');
    const caption = page.locator('[data-ces-caption="Persistent"]');
    await caption.waitFor();
    const metrics = await caption.evaluate(el => {
      const model = el.previousElementSibling.getBoundingClientRect(), name = el.getBoundingClientRect();
      return [model.height, name.height, Math.abs(model.y - name.y), getComputedStyle(el, '::after').content];
    });
    assert.deepEqual(metrics, [20, 20, 0, '"Persistent"'], 'model and effort share one aligned text line');
    await page.locator('[data-field="persistent"] canvas').waitFor();
    assert.equal(page.workers().length, 1, 'one worker across Ultra, retreat and Persistent');
    await page.getByRole('button', { name: 'Persistent' }).click();
    assert.equal(await draft(), '', 'only remove a command the plugin inserted');
    await page.waitForSelector('[data-ces-caption="Ultra"]');
    await page.mouse.move(before.x + 14, y);
    await page.mouse.down();
    await page.locator('.ces-set').waitFor();
    await page.mouse.up();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.__fixture.effort), 'max', 'opening settings cancels the drag');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Select model');
    // Escape dismisses the settings dialog first. The slider is still open.
    const workerClosed = new Promise(resolve => page.workers()[0].once('close', resolve));
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    await Promise.race([workerClosed, page.waitForTimeout(1500)]);
    assert.equal(page.workers().length, 0, 'closing the panel releases its worker');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);
  } finally { await context.close(); }
});

test('Persistent follows the native command across sessions and preserves edits on toggle and effort changes', async () => {
  const { context, page } = await pageWithPlugin({ goal: true });
  try {
    await page.getByRole('button', { name: 'Select model' }).click();
    const infinity = page.getByRole('button', { name: 'Persistent' });
    await infinity.press('Enter');
    await page.waitForFunction(() => window.__fixture.phase === 'claimed');
    await page.evaluate(() => { window.__fixtureRender('session-2'); });
    await page.waitForSelector('#official-model-session-2-menu [aria-valuetext="High (high)"]');
    assert.equal(await page.evaluate(() => window.__fixtureSessions.get('session-2').draft), '');
    await page.evaluate(() => { window.__fixtureRender(); });
    await page.waitForSelector('#official-model-session-1-menu [aria-valuetext="Persistent (max)"]');
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 1, 'returning does not reinsert the command');
    await page.evaluate(() => window.__fixture.setDraft('/goal keep this'));
    await infinity.click();
    await page.waitForSelector('.ces-error');
    assert.equal(await page.evaluate(() => window.__fixture.draft), '/goal keep this');
    await page.getByRole('slider').press('End');
    await page.waitForSelector('[aria-valuetext="Ultra (max)"]');
    await infinity.click();
    await page.waitForSelector('[aria-valuetext="Persistent (max)"]');
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 1, 'rejoining an edited Goal keeps its draft');
    await page.evaluate(() => { window.__fixture.selectionGate = Promise.withResolvers(); });
    await page.getByRole('slider').press('Home');
    await infinity.click();
    await page.waitForSelector('[data-persistent="1"][data-busy="1"]');
    await page.getByRole('button', {name:'Select model'}).click();
    await page.evaluate(() => window.__fixture.selectionGate.resolve());
    await page.waitForFunction(() => window.__fixture.effort === 'off');
    assert.deepEqual(await page.evaluate(() => window.__fixture.selections.map(s => s.reasoningEffort)), ['max','off']);
    assert.equal(await page.evaluate(() => window.__fixture.draft), '/goal keep this');
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);
  } finally { await context.close(); }
});

test('Goal cancels before writing on an edit, a new selection or a closed menu', async () => {
  const { context, page } = await pageWithPlugin({ goal: true });
  try {
    const trigger = page.getByRole('button', { name: 'Select model' });
    const infinity = page.getByRole('button', { name: 'Persistent' });
    await trigger.click();
    await page.evaluate(() => { window.__fixture.claimGate = Promise.withResolvers(); });
    await infinity.click();
    await page.evaluate(() => {
      window.__fixture.setDraft('unsent');
      window.__fixture.claimGate.resolve();
    });
    await page.waitForSelector('.ces-error');
    await infinity.click();
    assert.equal(await page.evaluate(() => window.__fixture.draft), 'unsent');
    await page.evaluate(() => {
      window.__fixture.setDraft('');
      window.__fixture.claimGate = Promise.withResolvers();
    });
    await infinity.click();
    await page.getByRole('slider').press('Home');
    await page.waitForFunction(() => window.__fixture.effort === 'off');
    await infinity.click();
    await trigger.click();
    await page.evaluate(() => window.__fixture.claimGate.resolve());
    assert.deepEqual(await page.evaluate(() => window.__fixture.selections.map(v => v.reasoningEffort)), ['off']);
    assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 0);
    assert.equal(await page.evaluate(() => window.__fixture.messages), 0);
  } finally { await context.close(); }
});

for (const action of ['close', 'edit', 'toggle']) {
  test(`Persistent drops a queued Max selection on ${action} before the current selection finishes`, async () => {
    const { context, page } = await pageWithPlugin({ goal: true });
    try {
      const trigger = page.getByRole('button', { name: 'Select model' });
      await trigger.click();
      await page.evaluate(() => { window.__fixture.selectionGate = Promise.withResolvers(); });
      await page.getByRole('slider').press('Home');
      await page.getByRole('button', { name: 'Persistent' }).click();
      await page.waitForSelector('[data-persistent="1"][data-busy="1"]');
      assert.equal(await page.evaluate(() => window.__fixture.pending.reasoningEffort), 'off');
      if (action === 'edit') await page.evaluate(() => window.__fixture.setDraft('unfinished'));
      else {
        if (action === 'toggle') await page.getByRole('button', { name: 'Persistent' }).click();
        else { await trigger.click(); await trigger.click(); }
        await page.waitForSelector('[data-busy="1"] [aria-valuetext="Off (off)"]');
      }
      await page.evaluate(() => window.__fixture.selectionGate.resolve());
      await page.waitForFunction(() => !window.__fixture.pending);
      assert.deepEqual(await page.evaluate(() => window.__fixture.selections.map(v => v.reasoningEffort)), ['off']);
      assert.equal(await page.evaluate(() => window.__fixture.draft), action === 'edit' ? 'unfinished' : '');
      assert.equal(await page.evaluate(() => window.__fixture.commandAttempts), 0);
    } finally { await context.close(); }
  });
}

test('capture light and dark native menu layouts at the supported viewport and scale matrix', async () => {
  const out = path.join(ROOT, '.work', 'browser-layouts');
  const fs = await import('node:fs/promises');
  await fs.mkdir(out, { recursive: true });
  for (const theme of ['light', 'dark']) {
    for (const width of [320, 1280]) {
      for (const scale of [1, 1.25, 1.5]) {
        const { context, page } = await pageWithPlugin({ viewport: { width, height: 900 }, scale });
        try {
          await page.evaluate((value) => { document.body.dataset.theme = value; if(value==='dark')document.body.dataset.dsDarkTheme=''; }, theme);
          await page.getByRole('button', { name: 'Select model' }).click();
          await page.waitForSelector('[data-ces-menu="root"]');
          const bounds = await page.locator('[data-ces-menu="root"]').boundingBox();
          assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, `menu stays within the ${width}px viewport at DPR ${scale}`);
          await page.screenshot({ path: path.join(out, `${theme}-${width}-dpr${String(scale).replace('.', '-')}.png`) });
        } finally {
          await context.close();
        }
      }
    }
  }
});
