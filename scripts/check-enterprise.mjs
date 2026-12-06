/**
 * Builds the enterprise profile and proves what it promises:
 *   - the generated voice is not in the build, and is never asked for;
 *   - the browser's speech recogniser is never touched;
 *   - the page carries its content security policy, and nothing it does breaks it;
 *   - every request the page makes goes to the place it was served from;
 *   - it still plays: the tour opens, a practice conversation runs, the debrief opens.
 *
 *   npm run check:enterprise
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'scripts', 'out', 'enterprise');
const { chromium } = createRequire(import.meta.url)('playwright');

execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: root, stdio: 'inherit', env: { ...process.env, VITE_PROFILE: 'enterprise' } });

let passed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failures.push(name);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : ` ${detail}`}`);
};

const html = readFileSync(join(dist, 'index.html'), 'utf8');
check('the build carries a content security policy', /http-equiv="Content-Security-Policy"/.test(html) && /default-src 'none'/.test(html) && /connect-src 'self'/.test(html));
check('no script is written into the page itself', !/<script(?![^>]*\bsrc=)[^>]*>/.test(html));
check('the generated voice is not in the build', !existsSync(join(dist, 'assets', 'voice')));

const server = await preview({ root, build: { outDir: dist }, preview: { port: 4188, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const requests = [];
const problems = [];
page.on('request', (r) => requests.push(r.url()));
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text());
});
// If anything reaches for the recogniser, it is seen.
await page.addInitScript(() => {
  window.__recogniser = 0;
  const spy = function () {
    window.__recogniser += 1;
  };
  for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
    Object.defineProperty(window, name, { configurable: true, get: () => ((window.__recogniser += 1), spy) });
  }
});
try {
  await page.goto(`${base}?debug&quality=low`);
  await page.waitForFunction(() => window.__qw !== undefined);
  const qw = (fn, arg) => page.evaluate(fn, arg);
  const advance = (s) => qw((sec) => window.__qw.advance(sec), s);
  check('it says it is the enterprise build', (await qw(() => window.__qw.profile())) === 'enterprise');
  await page.click('#btn-tour');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  // The tour opens at speed. Watch a little of it, then leave it for the Atrium.
  await advance(12);
  check('the tour at speed runs under the policy', (await qw(() => window.__qw.run.active())) && (await qw(() => window.__qw.program().ready)) === 'invisible-city');
  await qw(() => window.__qw.run.skip());
  await advance(9);
  check('the tour opens', (await qw(() => window.__qw.program().ready)) === 'atrium');
  check('Quinn still speaks, in captions', ((await page.locator('#captions .text').textContent()) ?? '').length > 5);
  await qw(() => window.__qw.tour.show('conversation'));
  await advance(1);
  await page.fill('.talk-say input', 'What are you trying to achieve with payments?');
  await page.press('.talk-say input', 'Enter');
  check('a practice conversation runs', (await page.locator('.talk li').count()) === 3);
  await qw(() => window.__qw.tour.show('window'));
  await advance(1);
  await page.waitForFunction(() => document.querySelector('.pane-page')?.shadowRoot?.textContent?.includes('Before you meet Meridian'), null, { timeout: 5000 }).catch(() => {});
  check('the sample page opens under the policy', (await page.locator('.pane-page').evaluate((el) => el.shadowRoot?.textContent ?? '')).includes('Before you meet Meridian'));
  await qw(() => window.__qw.debrief.open());
  await advance(0.5);
  check('the debrief opens', await page.locator('#stop[data-stop="debrief"]').isVisible());
  await qw(() => window.__qw.tour.show('film'));
  await advance(1);
  await page.locator('#stop video').evaluate((v) => v.load());
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await page.locator('#stage canvas').click({ position: { x: 300, y: 620 } });
  await page.keyboard.press('t');
  await page.waitForTimeout(300);
  check('the request line opens, and offers no microphone', (await page.locator('#ask-input').isVisible()) && !(await page.locator('#btn-mic').isVisible()));
  await page.keyboard.press('Escape');
  check('the speech recogniser was never touched', (await qw(() => window.__recogniser)) === 0);
  check('the voice was never asked for', !requests.some((u) => /assets\/voice\//.test(u)), requests.filter((u) => /voice/.test(u)).join(' '));
  const outside = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check(`every one of ${requests.length} requests went to the place it was served from`, outside.length === 0, outside.join(' '));
  check('nothing broke the policy, and nothing failed', problems.length === 0, problems.join(' | '));
} catch (error) {
  failures.push(`exception: ${error.message}`);
  console.log(`  FAIL  exception: ${error.message}`);
} finally {
  await browser.close();
  await new Promise((done) => server.httpServer.close(done));
}

// The same build with no company name set: for use before brand review has happened.
console.log('\nWith no company name (VITE_BRAND empty)');
{
  const plain = join(root, 'scripts', 'out', 'nobrand');
  execFileSync('npx', ['vite', 'build', '--outDir', plain, '--emptyOutDir', '--logLevel', 'error'], { cwd: root, stdio: 'inherit', env: { ...process.env, VITE_PROFILE: 'enterprise', VITE_BRAND: '' } });
  const plainServer = await preview({ root, build: { outDir: plain }, preview: { port: 4189, strictPort: false }, logLevel: 'error' });
  const plainBrowser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await plainBrowser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(`${plainServer.resolvedUrls.local[0]}?debug&quality=low`);
    await p.waitForFunction(() => window.__qw !== undefined);
    const seen = [await p.locator('body').innerText()];
    check('the title carries no company name', !/equinix/i.test(seen[0]) && !/equinix/i.test(readFileSync(join(plain, 'index.html'), 'utf8')));
    await p.click('#btn-tour');
    await p.waitForFunction(() => window.__qw.phase() === 'playing');
    // The whole of the tour at speed, reading the screen as it goes.
    for (let s = 0; s < 92; s += 4) {
      await p.evaluate(() => window.__qw.advance(4));
      seen.push(await p.locator('body').innerText());
    }
    await p.evaluate(() => window.__qw.advance(6));
    for (const id of ['simulation', 'film', 'library', 'conversation', 'window', 'trail']) {
      await p.evaluate((stop) => window.__qw.tour.show(stop), id);
      await p.evaluate(() => window.__qw.advance(1));
      seen.push(await p.locator('body').innerText());
    }
    check('nor does any stop of the tour, nor anything Quinn says there', !seen.some((text) => /equinix/i.test(text)), seen.find((text) => /equinix/i.test(text))?.match(/.{0,40}equinix.{0,40}/i)?.[0]);
    await p.evaluate(() => window.__qw.tour.show('library'));
    check('the library leaves out the page that names products', (await p.locator('#stop .files a').count()) === 2);
    await p.evaluate(() => window.__qw.debrief.open());
    check('and the debrief, which names products, is not offered', (await p.evaluate(() => window.__qw.debrief.isOpen())) === false);
  } catch (error) {
    failures.push(`exception: ${error.message}`);
    console.log(`  FAIL  exception: ${error.message}`);
  } finally {
    await plainBrowser.close();
    await new Promise((done) => plainServer.httpServer.close(done));
  }
}

console.log(`\n${passed} checks passed, ${failures.length} failed.`);
process.exit(failures.length ? 1 : 0);
