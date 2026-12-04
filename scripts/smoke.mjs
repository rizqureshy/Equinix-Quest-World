// End-to-end smoke test: plays Genesis through in a real (headless) browser using
// keyboard, mouse and the non-spatial action list, and checks the world responds.
//
//   npm run smoke
//
// Needs Playwright with Chromium. If it is not already available:
//   npm install --no-save playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
mkdirSync(out, { recursive: true });

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is not installed. See the note at the top of scripts/smoke.mjs.');
  process.exit(2);
}

const server = await createServer({ root: join(here, '..'), logLevel: 'error', server: { port: 5199, strictPort: false } });
await server.listen();
const url = `${server.resolvedUrls.local[0]}?debug&quality=low`;

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
});

let passed = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) {
    passed++;
    console.log(`  ok    ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name} ${detail}`);
  }
};
const qw = (fn, arg) => page.evaluate(fn, arg);
// Software rendering in CI is slow, so simulated time is advanced directly instead of waiting.
const advance = (s) => qw((sec) => window.__qw.advance(sec), s);
const state = () => qw(() => window.__qw.state());
const caption = () => page.locator('#captions .text').textContent();
const captionShown = async () => !(await page.locator('#captions').getAttribute('class'))?.includes('is-empty');
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });

try {
  await page.goto(url);
  await page.waitForFunction(() => window.__qw !== undefined);

  console.log('Title');
  check('title is shown', await page.locator('#title').isVisible());
  check('Enter button has keyboard focus', await qw(() => document.activeElement?.id === 'btn-enter'));
  check('world input is off before entering', (await state()) === 'threshold' && (await qw(() => window.__qw.phase())) === 'title');
  await shot('01-title');

  console.log('The Threshold');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  check('entered with the keyboard alone', true);
  check('canvas has focus', await qw(() => document.activeElement?.tagName === 'CANVAS'));
  await page.waitForFunction(() => window.__qw.voice().ready, null, { timeout: 20000 }).catch(() => {});
  check("Quinn's recorded voice is loaded", (await qw(() => window.__qw.voice())).ready === true);
  await advance(3);
  check('arrives in the white, before anything is loaded', (await state()) === 'threshold' && (await qw(() => window.__qw.blank())) === 1);
  check('Quinn greets the player in captions', (await captionShown()) && /You're here|I'm Quinn/.test(await caption()), await caption());
  const audio = await qw(() => window.__qw.audio());
  check('audio context is running', audio.state === 'running', JSON.stringify(audio));
  const tooSoon = await qw(() => window.__qw.gateway.highlightObject('keystone'));
  check('the city cannot be pointed at before it exists', tooSoon.ok === false && tooSoon.reason === 'not_available_in_current_state');
  await shot('02-threshold');

  console.log('Navigation');
  const p0 = await qw(() => window.__qw.player());
  await page.keyboard.down('KeyW');
  await advance(1.0);
  await page.keyboard.up('KeyW');
  const p1 = await qw(() => window.__qw.player());
  check('W walks forward', p1.z < p0.z - 2, `z ${p0.z} -> ${p1.z}`);
  await page.keyboard.down('ArrowLeft');
  await advance(0.5);
  await page.keyboard.up('ArrowLeft');
  const p2 = await qw(() => window.__qw.player());
  check('arrow keys turn (keyboard-only look)', p2.yaw > p1.yaw + 0.3);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(840, 360, { steps: 8 });
  await page.mouse.up();
  await advance(0.2);
  const p3 = await qw(() => window.__qw.player());
  check('dragging looks around', Math.abs(p3.yaw - p2.yaw) > 0.3);
  await qw(() => window.__qw.teleport(0, 100, 0));
  await advance(0.2);
  const leashed = await qw(() => window.__qw.player());
  check('player stays within the Threshold', Math.hypot(leashed.x, leashed.z - 27) < 6.6, JSON.stringify(leashed));

  console.log('The city in miniature');
  check('the city cannot be entered before Quinn has shown it', (await qw(() => window.__qw.perform('enter-city'))) === false);
  await qw(() => window.__qw.teleport(0, 27, 0));
  await advance(16);
  check('Quinn shows the little city', /where we're going|A lot is possible|Step up to it/.test(await caption()), await caption());
  await page.keyboard.press('KeyQ');
  await advance(1.2);
  await page.keyboard.press('KeyQ');
  await advance(1.2);
  check('Q twice: the second hint points at the little city', (await qw(() => window.__qw.highlight())) === 'model', await caption());
  await qw(() => window.__qw.teleport(0, 32, 0));
  await advance(0.2);
  check('the city cannot be entered from across the room', (await qw(() => window.__qw.perform('enter-city'))) === false);
  await page.keyboard.press('KeyG');
  await advance(6);
  check('G walks the player to the little city', (await qw(() => window.__qw.focused())) === 'model');
  check('prompt names the action', (await page.locator('#prompt').textContent()).includes('Step into the city'));
  await shot('03-miniature');
  await page.keyboard.press('KeyE');
  await advance(0.2);
  check('E steps into the city', (await state()) === 'loading');
  await advance(3.4);
  const mid = await qw(() => window.__qw.blank());
  check('the world loads in around the player', mid > 0.02 && mid < 0.98, `blank ${mid}`);
  check('nothing can be done while it loads', (await qw(() => window.__qw.perform('take-thread'))) === false);
  await shot('04-loading');
  await advance(3.6);
  check('the city has loaded', (await state()) === 'exploring' && (await qw(() => window.__qw.blank())) === 0, await state());
  await advance(1.3);
  check('Quinn welcomes the player to QuestWorld', /Welcome to QuestWorld|Listen\. A whole city/.test(await caption()), await caption());
  await shot('05-arrival');

  console.log('The plaza');
  await qw(() => window.__qw.teleport(0, 100, 0));
  await advance(0.2);
  const edge = await qw(() => window.__qw.player());
  check('player cannot leave the plaza', Math.hypot(edge.x, edge.z) < 36.7 && edge.z > 34, JSON.stringify(edge));
  await qw(() => window.__qw.teleport(0, 0, 0));
  await advance(0.2);
  const inDais = await qw(() => window.__qw.player());
  check('player cannot walk through the dais', Math.hypot(inDais.x, inDais.z) > 5.5);
  await qw(() => window.__qw.teleport(0, 26, 0));

  console.log('Quinn');
  await advance(20);
  await page.keyboard.press('KeyQ');
  await advance(1.2);
  check('Q: first hint is the gentlest', (await caption()).includes('still humming'));
  await page.keyboard.press('KeyQ');
  await advance(1.2);
  check('Q again: second hint highlights the keystone', (await caption()).includes('keystone') && (await qw(() => window.__qw.highlight())) === 'keystone');
  await page.keyboard.press('KeyQ');
  await advance(1.2);
  check('Q again: third hint draws a path', await qw(() => window.__qw.hasPath()));
  await shot('06-hint-path');
  const ctx = await qw(() => window.__qw.context());
  check('companion context is minimal and synthetic', ctx.zone === 'The Nexus' && ctx.hintsDelivered === 3 && Object.keys(ctx).length === 9);
  const bad = await qw(() => window.__qw.gateway.highlightObject('ring-of-power'));
  const early = await qw(() => window.__qw.gateway.highlightObject('anchor'));
  check('gateway refuses unknown objects', bad.ok === false && bad.reason === 'unknown_object');
  check('gateway refuses objects not available in this state', early.ok === false && early.reason === 'not_available_in_current_state');

  console.log('Click to walk');
  await qw(() => {
    window.__qw.teleport(-8, 20, 0);
    window.__qw.look(54.46, 0);
  });
  await advance(0.2);
  await page.mouse.click(640, 366);
  await advance(0.3);
  check('clicking a distant object starts walking to it', (await qw(() => window.__qw.player())).guided === true);
  await page.keyboard.down('KeyS');
  await advance(0.3);
  await page.keyboard.up('KeyS');
  check('any movement key hands control back', (await qw(() => window.__qw.player())).guided === false);
  await qw(() => window.__qw.teleport(0, 26, 0));

  console.log('Taking the thread');
  check('thread cannot be taken from across the plaza', (await qw(() => window.__qw.perform('take-thread'))) === false);
  await page.keyboard.press('KeyG');
  await advance(8);
  check('G walks the player to the keystone', (await qw(() => window.__qw.focused())) === 'keystone');
  check('prompt names the action', (await page.locator('#prompt').textContent()).includes('Take the thread'));
  await shot('07-keystone');
  await page.keyboard.press('KeyE');
  await advance(0.5);
  check('E takes the thread', (await state()) === 'carrying');
  check('connecting is refused away from the Nexus', (await qw(() => window.__qw.perform('connect-thread'))) === false);
  await advance(3);
  await shot('08-carrying');

  console.log('Connecting (non-spatial path)');
  await page.click('#btn-actions');
  const labels = await page.locator('#actions-list button').allTextContents();
  check('action list offers the connection', labels.some((l) => l.includes('connect it')), labels.join(' | '));
  await page.locator('#actions-list button', { hasText: 'connect it' }).click();
  await advance(9);
  check('action list walks there and connects', (await state()) === 'awakening', await state());
  await advance(3);
  await shot('09-awakening');
  await advance(9);
  check('the city wakes', (await state()) === 'awake' && (await qw(() => window.__qw.awakeLevel())) > 0.99);
  const status = await qw(() => window.__qw.status());
  check('quest reports completion', status.complete && status.completedThisVisit);
  await advance(4);
  check('Quinn reflects on what happened', (await caption()).length > 0);
  await qw(() => {
    window.__qw.teleport(-20, 26, 0);
    window.__qw.look(-40, 22);
  });
  await advance(0.3);
  await shot('10-awake');

  console.log('Menu, sound and comfort');
  await page.keyboard.press('Escape');
  check('Esc opens the menu and pauses', (await page.locator('#menu').isVisible()) && (await qw(() => window.__qw.phase())) === 'paused');
  check('Resume has focus in the menu', await qw(() => document.activeElement?.id === 'btn-resume'));
  await page.locator('#set-motion').check();
  check('reduced motion can be switched on', (await qw(() => window.__qw.settings())).reducedMotion === true);
  await shot('11-menu');
  await page.keyboard.press('Escape');
  check('Esc resumes', (await qw(() => window.__qw.phase())) === 'playing');
  await page.keyboard.press('KeyM');
  check('M mutes', (await qw(() => window.__qw.settings())).muted === true && (await page.locator('#btn-sound').textContent()) === 'Sound off');
  await page.keyboard.press('KeyM');
  await advance(1);

  console.log('Quinn on request');
  await page.click('#btn-actions');
  await page.locator('#actions-list button', { hasText: 'stay quiet' }).click();
  check('Quinn can be asked to stay quiet', (await qw(() => window.__qw.settings())).quinnQuiet === true);
  await advance(6);
  await page.keyboard.press('KeyQ');
  check('calling Quinn brings them back', (await qw(() => window.__qw.settings())).quinnQuiet === false);
  await advance(6);

  console.log('Reversal and replay');
  await page.click('#btn-actions');
  await page.locator('#actions-list button', { hasText: 'release the connection' }).click();
  await advance(16);
  check('releasing the thread quiets the city', (await state()) === 'exploring' && (await qw(() => window.__qw.awaken())) === 0, await state());
  check('completion is remembered for the visit', (await qw(() => window.__qw.status())).completedThisVisit);
  await shot('12-quiet-again');

  console.log('Leaving');
  await page.keyboard.press('Escape');
  await page.click('#btn-leave');
  await page.waitForFunction(() => window.__qw.phase() === 'title');
  check('leaving returns to the title and resets the visit', (await state()) === 'threshold' && (await qw(() => window.__qw.status())).completedThisVisit === false);

  console.log('Returning (skipping the Threshold)');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  await advance(1);
  check('a return visit begins in the white again', (await qw(() => window.__qw.blank())) === 1);
  await page.click('#btn-actions');
  const again = await page.locator('#actions-list button').allTextContents();
  check('action list offers to skip ahead', again.some((l) => l.includes('Skip ahead')), again.join(' | '));
  await page.locator('#actions-list button', { hasText: 'Skip ahead' }).click();
  await advance(8);
  check('skipping loads the city without the walk', (await state()) === 'exploring' && (await qw(() => window.__qw.blank())) === 0, await state());

  const q = await qw(() => window.__qw.quality());
  console.log(`\nRender: ${q.drawCalls} draw calls, ${q.triangles} triangles (tier ${q.tier}).`);
} catch (err) {
  failures.push(`exception: ${err.message}`);
  console.error(err);
}

check('no page or console errors', problems.length === 0, problems.join('\n'));
await browser.close();
await server.close();
console.log(`\n${passed} passed, ${failures.length} failed. Screenshots: scripts/out/`);
process.exit(failures.length ? 1 : 0);
