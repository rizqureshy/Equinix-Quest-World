/**
 * An automated accessibility audit, a keyboard-only run and a touch run of the parts a learner
 * spends time in: the title, a stop of the tour, the practice room and the debrief.
 *
 *   npm run check:access
 *
 * It uses axe-core (WCAG 2.1 A and AA rules) in a real browser. An automated audit finds
 * perhaps a third of what a person using a screen reader would; it is a floor, not a review.
 * The 3D view itself is a canvas and cannot be audited this way: everything in it is also
 * offered as a plain button in the Actions list, which is what is checked here.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const server = await createServer({ root: join(here, '..'), logLevel: 'error', server: { port: 5197, strictPort: false, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let passed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failures.push(name);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n          ${detail}`}`);
};

const open = async (context, query = '') => {
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`${base}?debug&quality=low${query}`);
  await page.waitForFunction(() => window.__qw);
  return { page, problems };
};
const advance = (page, s) => page.evaluate((sec) => window.__qw.advance(sec), s);
const audit = async (page, where) => {
  await page.evaluate(axeSource);
  const result = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
  const found = result.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.help}. First: ${v.nodes[0].target.join(' ')}`);
  check(`${where}: no accessibility violations found by the audit (${result.passes.length} rules passed)`, found.length === 0, found.join('\n          '));
};

// --- Desktop, keyboard only ------------------------------------------------------------------
console.log('\nDesktop, with the keyboard only');
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page, problems } = await open(context);
  await audit(page, 'Title');

  // Tab to the practice button and press it: no mouse anywhere in this section.
  for (let i = 0; i < 12 && (await page.evaluate(() => document.activeElement?.id)) !== 'btn-practice'; i += 1) await page.keyboard.press('Tab');
  check('the way straight to practice can be reached with Tab', (await page.evaluate(() => document.activeElement?.id)) === 'btn-practice');
  await page.keyboard.press('Enter');
  await advance(page, 9);
  await page.waitForSelector('.practice-pick', { timeout: 15000 });
  check('pressing it opens the practice room, with no tour to sit through', await page.locator('.talk li').count() >= 1);
  await audit(page, 'Practice room');

  await page.locator('.talk-say input').focus();
  await page.keyboard.type('What do you need payments to do?');
  await page.keyboard.press('Enter');
  check('a typed line is answered', (await page.locator('.talk li').count()) >= 3);
  check('the conversation is announced as it grows', (await page.locator('.talk').getAttribute('aria-live')) === 'polite');
  check('focus stays in the box, ready for the next line', await page.evaluate(() => document.activeElement?.matches('.talk-say input')));
  // Finish it by picking lines, still by keyboard.
  await page.locator('.talk-lines summary').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 14 && !(await page.locator('.practice-summary').count()); i += 1) {
    await page.locator('.talk-choices button').first().focus();
    await page.keyboard.press('Enter');
  }
  check('the conversation reaches its summary by keyboard', (await page.locator('.practice-summary').count()) === 1);
  check('the summary says each element in words, not by a mark alone', /touched|not yet/.test(await page.locator('.practice-summary').innerText()));
  await audit(page, 'Practice summary');

  // A stop of the tour, and the debrief.
  await page.evaluate(() => window.__qw.tour.show('library'));
  await page.waitForSelector('#stop .files', { timeout: 8000 });
  await audit(page, 'Tour stop (Library)');
  const hasDebrief = await page.evaluate(() => Boolean(window.__qw.debrief));
  if (hasDebrief) {
    await page.evaluate(() => window.__qw.debrief.open());
    await page.waitForSelector('.debrief-part', { timeout: 8000 });
    await audit(page, 'Debrief');
    check('each part of the debrief has a heading, and each offering opens by keyboard', (await page.locator('.debrief-part h3').count()) >= 4 && (await page.locator('.debrief-part details summary').count()) >= 6);
  }
  await page.keyboard.press('Escape');
  check('nothing broke on the page', problems.length === 0, problems.join(' | '));
  await page.screenshot({ path: join(out, 'access-desktop.png') });
  await context.close();
}

// --- A link straight to one customer -----------------------------------------------------------
console.log('\nA link straight to one customer');
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page } = await open(context, '&go=practice&customer=calder-architect');
  check('the link puts focus on the practice button and starts nothing by itself', (await page.evaluate(() => document.activeElement?.id)) === 'btn-practice' && (await page.evaluate(() => window.__qw.phase())) === 'title');
  await page.keyboard.press('Enter');
  await advance(page, 9);
  await page.waitForSelector('.practice-pick', { timeout: 15000 });
  check('one press opens the customer the link named', /Calder/.test(await page.locator('.practice-brief').innerText()));
  await context.close();
}

// --- A phone, by touch -------------------------------------------------------------------------
console.log('\nA phone, by touch');
{
  const context = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined });
  const { page, problems } = await open(context);
  await audit(page, 'Title on a phone');
  await page.tap('#btn-practice');
  await advance(page, 9);
  await page.waitForSelector('.practice-pick', { timeout: 15000 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('the practice room fits the width of the phone', await fits());
  await page.tap('.talk-lines summary');
  let taps = 0;
  for (; taps < 14 && !(await page.locator('.practice-summary').count()); taps += 1) await page.locator('.talk-choices button').first().tap();
  check(`a whole conversation can be played by touch (${taps} taps)`, (await page.locator('.practice-summary').count()) === 1);
  check('the summary fits the width of the phone', await fits());
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('#stop button, #stop summary, #stop a[href], #stop input')]
      .filter((n) => n.getClientRects().length)
      .map((n) => ({ text: (n.textContent || n.getAttribute('aria-label') || n.tagName).trim().slice(0, 30), h: Math.round(n.getBoundingClientRect().height), w: Math.round(n.getBoundingClientRect().width) }))
      .filter((n) => n.h < 24 || n.w < 24),
  );
  check('every control in the sheet is at least 24 pixels each way (WCAG 2.2 target size)', small.length === 0, JSON.stringify(small));
  await page.screenshot({ path: join(out, 'access-phone.png') });
  check('nothing broke on the page', problems.length === 0, problems.join(' | '));
  await context.close();
}

await browser.close();
await server.close();
console.log(`\n${passed} checks passed, ${failures.length} failed.`);
if (failures.length) process.exit(1);
