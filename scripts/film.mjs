/**
 * Captures the Screening room's film from the simulation itself.
 *
 * The Invisible City is played through its main moments with the world's clock held still
 * and stepped one frame at a time, so every frame is exactly a twenty-fourth of a second
 * after the last however slowly this machine draws. The frames are then encoded, and the
 * captions are written from the same timeline, so the two cannot drift apart.
 *
 *   FFMPEG=/path/to/ffmpeg npm run film
 *
 * Needs Playwright with Chromium (see smoke.mjs) and an ffmpeg that can encode H.264 and VP9.
 * Nothing here calls an external service, and nothing in the film is real: it is the
 * invented Meridian scenario, as the simulation draws it.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const frames = join(root, 'scripts', 'out', 'film');
const to = join(root, 'public', 'assets', 'atrium');
const FPS = 24;
const [W, H] = [960, 540];
const ffmpeg = process.env.FFMPEG || 'ffmpeg';

rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
mkdirSync(to, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
const qw = (fn, arg) => page.evaluate(fn, arg);

let n = 0;
/** Captions, in film time. Written out as WebVTT at the end. */
const cues = [];
const now = () => n / FPS;
const caption = (text, seconds) => cues.push({ from: now() + 0.2, to: now() + seconds - 0.2, text });
/** Films this many seconds of the world. */
const film = async (seconds) => {
  const count = Math.round(seconds * FPS);
  for (let i = 0; i < count; i++) {
    await qw((dt) => window.__qw.step(dt), 1 / FPS);
    // Two animation frames: one for the world to be drawn, one for the picture to be shown.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: join(frames, `f${String(n).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
    n += 1;
  }
  console.log(`  ${now().toFixed(1)}s filmed`);
};
const must = async (label, fn, arg) => {
  const ok = await qw(fn, arg);
  if (ok === false) throw new Error(`the simulation refused: ${label}`);
};

try {
  await page.goto(`${server.resolvedUrls.local[0]}?debug&quality=high`);
  await page.waitForFunction(() => window.__qw !== undefined);
  // Only the world and the names in it: no controls, captions or cards. The film carries its own captions.
  await page.addStyleTag({ content: '#top, #dock, #side, #beat, #actions { display: none !important; }' });
  await page.click('#btn-enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  await qw(() => window.__qw.hold(true));
  await qw(() => window.__qw.skipOpening());
  await qw(() => window.__qw.step(1));

  await qw(() => window.__qw.ask('the invisible city'));
  caption('Meridian Financial. Its payments work. Nobody can say why they are unpredictable.', 7);
  await film(7);

  await must('look at Meridian', () => window.__qw.story.inspect('meridian'));
  await must('send a payment', () => window.__qw.story.send());
  caption('One payment request leaves the tower.', 3.4);
  await film(3.4);
  caption("It crosses two networks Meridian does not run. For a while, it is out of sight.", 6.6);
  await film(6.6);

  await must('look at a network', () => window.__qw.story.inspect('transit_a'));
  await qw(() => window.__qw.step(0.2));
  await must('the Lens', () => window.__qw.story.lens(true));
  caption('The Lens. Nothing moves. What changes is what can be seen.', 5);
  await film(5);

  await must('look next door', () => window.__qw.story.inspect('payments'));
  await must('look at another', () => window.__qw.story.inspect('cloud'));
  caption('The payment processor was next door the whole time.', 3.2);
  await film(3.2);
  const refused = await qw(() => window.__qw.story.connect('payments'));
  if (refused) throw new Error(`could not connect: ${refused}`);
  caption('One connection, chosen by the player.', 2.6);
  await film(2.6);

  await must('send again', () => window.__qw.story.send());
  caption('The same payment, straight across, in sight the whole way.', 5);
  await film(5);

  await must('step back', () => window.__qw.story.seller());
  caption('Step back. Meridian was one customer among many.', 7.5);
  await film(7.5);
} finally {
  await browser.close();
  await server.close();
}

const stamp = (t) => `00:${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`;
writeFileSync(join(to, 'invisible-city.vtt'), `WEBVTT\n\n${cues.map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join('\n')}`);
const input = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, 'f%05d.jpg')];
execFileSync(ffmpeg, [...input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(to, 'invisible-city.mp4')]);
// The same film as WebM, for browsers built without H.264 (the one the smoke test runs in is one).
execFileSync(ffmpeg, [...input, '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-pix_fmt', 'yuv420p', join(to, 'invisible-city.webm')]);
// The still shown before the film is played: a frame from the middle of it, with the Lens on.
copyFileSync(join(frames, `f${String(Math.round(19 * FPS)).padStart(5, '0')}.jpg`), join(to, 'invisible-city.jpg'));
console.log(`made a film of ${now().toFixed(1)}s from ${n} frames`);
