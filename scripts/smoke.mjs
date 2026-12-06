// End-to-end smoke test: plays Genesis and Quest 001 through in a real (headless) browser
// using keyboard, mouse and the non-spatial action list, and checks the world responds.
// No speech and no external service is involved.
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

const server = await createServer({ root: join(here, '..'), logLevel: 'error', server: { port: 5199, strictPort: false, hmr: false, watch: null } });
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

const beats = () => qw(() => window.__qw.beats());
const view = () => qw(() => window.__qw.view());
const prompt = async () => ((await page.locator('#prompt').getAttribute('class'))?.includes('is-empty') ? null : page.locator('#prompt').textContent());
const program = () => qw(() => window.__qw.program());
const city = () => qw(() => window.__qw.city());
const ask = async (text) => {
  await page.keyboard.press('t');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await advance(0.2);
};
const standAt = async (node) => {
  const p = await qw((n) => window.__qw.post(n), node);
  const c = await qw(() => window.__qw.post('exchange'));
  // Stand on the open side of the post (away from its own buildings), facing it.
  const dx = node === 'exchange' ? 0 : c.x - p.x;
  const dz = node === 'exchange' ? 1 : c.z - p.z;
  const len = Math.hypot(dx, dz) || 1;
  const x = p.x + (dx / len) * 1.2;
  const z = p.z + (dz / len) * 1.2;
  const yawDeg = (Math.atan2(-(p.x - x), -(p.z - z)) * 180) / Math.PI;
  await qw(([px, pz, yaw]) => window.__qw.teleport(px, pz, yaw), [x, z, yawDeg]);
  await advance(0.3);
};

try {
  await page.goto(url);
  await page.waitForFunction(() => window.__qw !== undefined);

  console.log('Title');
  check('title is shown', await page.locator('#title').isVisible());
  check('Enter button has keyboard focus', await qw(() => document.activeElement?.id === 'btn-enter'));
  check('world input is off before entering', (await state()) === 'canvas' && (await qw(() => window.__qw.phase())) === 'title');
  await shot('01-title');

  console.log('The Canvas');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  check('entered with the keyboard alone', true);
  check('canvas has focus', await qw(() => document.activeElement?.tagName === 'CANVAS'));
  await page.waitForFunction(() => window.__qw.voice().ready, null, { timeout: 20000 }).catch(() => {});
  check("Quinn's recorded voice is loaded", (await qw(() => window.__qw.voice())).ready === true);
  await advance(3);
  check('arrives in an empty world: nothing is loaded', (await state()) === 'canvas' && (await program()).phase === 'empty');
  check('Quinn is present and greets the player in captions', (await qw(() => window.__qw.quinn())).visible && (await captionShown()) && /There you are|I'm Quinn|It's quiet/.test(await caption()), await caption());
  const audio = await qw(() => window.__qw.audio());
  check('audio context is running', audio.state === 'running', JSON.stringify(audio));
  check('the story opens its first chapter', (await beats()).join() === 'chapter: The Canvas', (await beats()).join());
  check('and shows it as a title card that takes no input', (await page.locator('#beat .beat-title').textContent()) === 'The Canvas' && (await page.locator('#beat').evaluate((n) => getComputedStyle(n).pointerEvents)) === 'none');
  check('the view starts at eye level', (await view()).name === 'eye' && (await page.locator('#btn-view').textContent()) === 'View: eye level', JSON.stringify(await view()));
  check('nothing can be pointed at or used yet', (await qw(() => window.__qw.context())).availableDestinations.length === 0 && (await prompt()) === null);
  await shot('02-canvas');

  console.log('Walking and looking');
  const before = await qw(() => window.__qw.player());
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  await page.keyboard.up('w');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  const after = await qw(() => window.__qw.player());
  check('W walks forward', after.z < before.z - 0.05, `${before.z} -> ${after.z}`);
  check('arrow keys turn (keyboard-only look)', Math.abs(after.yaw - before.yaw) > 0.02);
  await qw(() => window.__qw.teleport(0, 0, 0));

  console.log("Quinn's demonstration");
  let demo = false;
  for (let i = 0; i < 40 && !demo; i++) {
    await advance(1);
    demo = (await program()).loaded === 'colonnade';
  }
  check('Quinn loads something unasked, once, to show it can be done', demo, JSON.stringify(await program()));
  await advance(0.8);
  check('Quinn is visibly at work while the world changes', (await qw(() => window.__qw.quinn())).state === 'working', (await qw(() => window.__qw.quinn())).state);
  check('a program arrives over time, not all at once', (await program()).phase === 'loading' && (await program()).presence < 1);
  await advance(2.2);
  await shot('03-materializing');
  await advance(4);
  check('the colonnade is ready', (await program()).ready === 'colonnade');
  check('the quest has not moved: this was only a demonstration', (await state()) === 'canvas');
  await advance(1);
  check('Quinn invites the player to ask', /Somewhere to stand|real for as long|bring into the world/.test(await caption()), await caption());
  await shot('04-colonnade');
  await advance(12);

  console.log('Asking Quinn, in words');
  await page.keyboard.press('t');
  check('T opens the line for asking, with keyboard focus in it', await qw(() => document.activeElement?.id === 'ask-input'));
  check('suggestions are offered', (await page.locator('#ask-suggestions button').count()) >= 2);
  await page.keyboard.type('pqm');
  check('typing a request does not trigger game controls', (await qw(() => window.__qw.phase())) === 'playing' && (await qw(() => window.__qw.settings())).muted === false);
  await page.keyboard.press('Escape');
  check('Escape closes it without pausing', (await page.locator('#ask').isHidden()) && (await qw(() => window.__qw.phase())) === 'playing');
  check('focus returns to the world', await qw(() => document.activeElement?.tagName === 'CANVAS'));

  await ask('make me a sandwich');
  check('an unknown request changes nothing', (await program()).ready === 'colonnade' && (await qw(() => window.__qw.lastRequest())).intent.type === 'unknown');
  await advance(0.5);
  check('and Quinn says what can be loaded instead', /can't load that one/.test(await caption()), await caption());
  await advance(8);

  await ask('Load the interconnection simulation');
  check('the request is understood', (await qw(() => window.__qw.lastRequest())).intent.program === 'city');
  check('what was asked is shown back', (await page.locator('#heard').textContent()) === 'Load the interconnection simulation');
  check('the colonnade starts to leave first', (await program()).phase === 'unloading' && (await program()).loaded === 'colonnade');
  await ask('colonnade');
  check('a second request while the world is changing is refused', (await program()).loaded === 'colonnade' && (await program()).phase === 'unloading');
  await advance(3.2);
  check('then the city starts to arrive', (await program()).loaded === 'city' && (await program()).phase === 'loading', JSON.stringify(await program()));
  await qw(() => window.__qw.look(0, -8));
  await advance(1.4);
  await shot('05-city-arriving');
  await advance(4);
  check('the simulation is ready and the quest has begun', (await program()).ready === 'city' && (await state()) === 'quiet');
  check('nothing in the city reaches anything else yet', (await city()).links.length === 0 && (await city()).life < 0.01);
  check('a second chapter opens with the city', (await beats()).includes('chapter: A city in small'), (await beats()).join());
  check('the view has risen to take the city in, unasked', (await view()).suggested === true && Math.abs((await view()).target - 0.4) < 0.01 && (await view()).eye[1] > 2.5, JSON.stringify(await view()));
  check('the View button names the height', /overview/.test((await page.locator('#btn-view').textContent()) ?? ''), await page.locator('#btn-view').textContent());
  await page.keyboard.press('o');
  await advance(2.5);
  check('O steps the view to the next height, from above, and it is now the player choice', (await view()).name === 'above' && (await view()).suggested === false && (await view()).pitch < -0.9 && /from above/.test((await page.locator('#btn-view').textContent()) ?? ''), JSON.stringify(await view()));
  await page.mouse.move(640, 360);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, -900);
    await advance(0.2);
  }
  await advance(2.5);
  check('scrolling brings it back down', (await view()).target < 0.3 && (await view()).eye[1] < 4, JSON.stringify(await view()));
  await page.click('#btn-view');
  await advance(2.5);
  check('the View button raises it again', (await view()).name === 'overview' && (await view()).eye[1] > 4, JSON.stringify(await view()));
  await qw(() => window.__qw.setView(0.4));
  await advance(2);
  await advance(1);
  await shot('06-city');
  await advance(14);

  console.log('Hints and guidance');
  await page.keyboard.press('q');
  await advance(1.2);
  check('Q gives the gentlest hint first', /little posts/.test(await caption()), await caption());
  check('the first hint does not point at anything', (await qw(() => window.__qw.highlight())) === null);
  await advance(5);
  await page.keyboard.press('q');
  await advance(1.2);
  check('the second hint highlights a post', (await qw(() => window.__qw.highlight())) !== null);
  await advance(6);
  // From further off, so there is a path worth lighting.
  await qw(() => window.__qw.teleport(0, 7, 0));
  await page.keyboard.press('q');
  await advance(1.2);
  check('the third hint lights a path on the floor', (await qw(() => window.__qw.hasPath())) === true);
  await shot('07-hint-path');
  check('the gateway refuses to point at things that do not exist', (await qw(() => window.__qw.gateway.highlightObject('nexus'))).ok === false);
  check('the gateway refuses to load things that do not exist', (await qw(() => window.__qw.gateway.loadProgram('dragon'))).reason === 'unknown_program');

  console.log('Threads');
  check('a post cannot be used from far away', (await qw(() => window.__qw.perform('take-thread', 'garden'))) === false);
  await advance(6);
  await page.keyboard.press('g');
  let arrived = false;
  for (let i = 0; i < 20 && !arrived; i++) {
    await advance(1);
    arrived = !(await qw(() => window.__qw.player())).guided;
  }
  check('G walks the player to the next place of interest', arrived && (await qw(() => window.__qw.focused())) !== null, JSON.stringify(await qw(() => window.__qw.player())));
  const first = await qw(() => window.__qw.focused());
  check('the post offers its thread', /Take a thread/.test((await prompt()) ?? ''), await prompt());
  await page.keyboard.press('e');
  await advance(0.5);
  check('E takes the thread', (await state()) === 'carrying' && (await city()).carrying === first, JSON.stringify(await city()));
  await advance(1.5);
  check('Quinn reacts in captions', /came with you/.test(await caption()), await caption());
  check('the same post now offers to take it back', /Put the thread back/.test((await prompt()) ?? ''), await prompt());
  await shot('08-carrying');
  await page.keyboard.press('e');
  await advance(0.5);
  check('putting it back is always possible', (await state()) === 'quiet' && (await city()).carrying === null);

  await standAt('exchange');
  check('take a thread at the exchange', (await qw(() => window.__qw.perform('take-thread', 'exchange'))) === true);
  await standAt('harbour');
  check('the far post offers to connect', /Connect the thread/.test((await prompt()) ?? ''), await prompt());
  await page.keyboard.press('e');
  await advance(2);
  check('landing the thread connects two places', (await city()).links.length === 1 && (await state()) === 'quiet');
  check('both of them come alive', (await city()).life > 0.3, String((await city()).life));
  check('Quinn names what happened', /found each other/.test(await caption()), await caption());
  await shot('09-first-link');
  await advance(5);

  await standAt('exchange');
  await qw(() => window.__qw.perform('take-thread', 'exchange'));
  await standAt('works');
  await qw(() => window.__qw.perform('connect-thread', 'works'));
  await advance(2.5);
  check('two places reach each other through the middle', /through the middle/.test(await caption()), await caption());
  await advance(6);

  console.log('The non-spatial route');
  await page.click('#btn-actions');
  const labels = await page.locator('#actions-list button').allTextContents();
  check('the action list offers every post by name', labels.some((l) => /Take a thread from The Archive/.test(l)), labels.join(' | '));
  check('and the things Quinn can be asked for', labels.some((l) => /clear the threads/i.test(l)) && labels.some((l) => /clear it all away/i.test(l)), labels.join(' | '));
  await page.locator('#actions-list button', { hasText: 'Take a thread from The Exchange' }).click();
  let took = false;
  for (let i = 0; i < 25 && !took; i++) {
    await advance(1);
    took = (await city()).carrying === 'exchange';
  }
  check('choosing an action walks there and does it', took, JSON.stringify(await city()));
  await page.click('#btn-actions');
  await page.locator('#actions-list button', { hasText: 'Carry the thread to The Archive' }).click();
  let linked = false;
  for (let i = 0; i < 30 && !linked; i++) {
    await advance(1);
    linked = (await city()).links.length === 3;
  }
  check('and carries the thread across', linked, JSON.stringify(await city()));
  await advance(4);

  console.log('Everything reachable');
  await standAt('exchange');
  await qw(() => window.__qw.perform('take-thread', 'exchange'));
  await standAt('garden');
  await qw(() => window.__qw.perform('connect-thread', 'garden'));
  await advance(0.5);
  check('the last thread makes every place reachable', (await city()).connected && (await state()) === 'awake');
  check('with four threads, not ten', (await city()).links.length === 4);
  check('the quest reports completion', (await qw(() => window.__qw.status())).complete === true);
  await advance(3.5);
  check('Quinn marks the moment', /Everyone can reach everyone/.test(await caption()), await caption());
  const c = await qw(() => window.__qw.post('exchange'));
  await qw(([x, z]) => window.__qw.teleport(x - 3, z + 9, -15), [c.x, c.z]);
  await qw(() => window.__qw.look(-15, -12));
  await advance(4);
  check('the whole city is alive', (await city()).life > 0.95 && (await city()).awake > 0.9, JSON.stringify(await city()));
  await shot('10-whole');
  await advance(4);
  check('Quinn reflects, without lecturing', /already here|city where it matters|Invisible City when/.test(await caption()), await caption());
  await advance(14);

  console.log('Changing it');
  await standAt('garden');
  await qw(() => window.__qw.perform('take-thread', 'garden'));
  await standAt('exchange');
  check('an existing connection can be taken away', /Take this connection away/.test((await prompt()) ?? ''), await prompt());
  await page.keyboard.press('e');
  await advance(2);
  check('one place goes quiet again', !(await city()).connected && (await city()).links.length === 3 && (await state()) === 'quiet');
  await ask('clear the threads');
  await advance(1.5);
  check('asking Quinn clears every thread but keeps the city', (await city()).links.length === 0 && (await program()).ready === 'city' && (await state()) === 'quiet');
  await advance(4);

  console.log('Quest 001: the Invisible City');
  const story = () => qw(() => window.__qw.story.snapshot());
  const card = () => qw(() => window.__qw.story.card());
  const questId = () => qw(() => window.__qw.questId());
  const obstacles = () => qw(() => window.__qw.story.obstacles());
  // The city is placed around wherever the player is standing when it is asked for.
  const home = { x: 0, z: 0 };
  const standBy = async (id) => {
    const p = await qw((n) => window.__qw.story.post(n), id);
    const len = Math.hypot(home.x - p.x, home.z - p.z) || 1;
    const x = p.x + ((home.x - p.x) / len) * 1.3;
    const z = p.z + ((home.z - p.z) / len) * 1.3;
    const yawDeg = (Math.atan2(-(p.x - x), -(p.z - z)) * 180) / Math.PI;
    await qw(([px, pz, yaw]) => window.__qw.teleport(px, pz, yaw), [x, z, yawDeg]);
    await advance(0.3);
  };
  const goHome = async () => {
    await qw(([x, z]) => window.__qw.teleport(x, z, 0), [home.x, home.z]);
    await advance(0.3);
  };
  const choose = async (label) => {
    await page.click('#btn-actions');
    await page.locator('#actions-list button', { hasText: label }).first().click();
    await advance(0.3);
  };

  // Escape puts an open card away. With no card open it would open the menu instead.
  const putAway = async () => {
    if (await card()) await page.keyboard.press('Escape');
  };

  await goHome();
  await ask('Load the Invisible City');
  check('the request is understood', (await qw(() => window.__qw.lastRequest())).intent.program === 'invisible-city');
  await advance(3.2);
  check('the Invisible City starts to arrive, and its quest with it', (await program()).loaded === 'invisible-city' && (await questId()) === 'quest-001-invisible-city' && (await state()) === 'loaded', `${await questId()} ${await state()}`);
  await advance(6);
  check('it is ready, with nothing done yet', (await program()).ready === 'invisible-city' && (await story()).credits === 2 && (await story()).links.length === 0 && !(await story()).lens);
  await page.waitForFunction(() => window.__qw.voice().held.includes('quest-001-invisible-city'), null, { timeout: 20000 }).catch(() => {});
  check("the quest's recorded lines are ready while it is loaded", (await qw(() => window.__qw.voice())).held.join() === 'quest-000-first-light,quest-001-invisible-city', (await qw(() => window.__qw.voice())).held.join());
  check('the quest opens with its first chapter', (await beats()).at(-1) === 'chapter: Meridian Financial', (await beats()).join());
  check('and says where the story is beside who the player is', /Chapter 1 of 7 · Meridian Financial/.test((await page.locator('#quest-chapter').textContent()) ?? ''), (await page.locator('#quest-chapter').textContent()) ?? '');
  check('arriving raises the view again, although the player had chosen a height', Math.abs((await view()).target - 0.5) < 0.01, JSON.stringify(await view()));
  check('Quinn introduces Meridian in captions', /Meridian|payments|CTO/.test(await caption()), await caption());
  check('the player is told who they are', /CTO/.test((await page.locator('#quest-role').textContent()) ?? ''));
  check('no legend before there is anything to read with it', await page.locator('#quest-legend').isHidden());
  const baseObstacles = await obstacles();
  await advance(9);
  await page.keyboard.press('l');
  await advance(0.2);
  check('the Lens cannot be used before Quinn offers it', !(await story()).lens);
  check('and nothing can be connected yet', (await qw(() => window.__qw.story.connect('payments'))) !== null && (await story()).credits === 2);
  check('the companion has no way to make a connection for the player', await qw(() => { const names = Object.getOwnPropertyNames(Object.getPrototypeOf(window.__qw.gateway)); return names.includes('previewConnection') && !names.some((k) => /^(connect|confirm|remove|provision)/i.test(k)); }));
  check('the gateway rejects things that are not in this city', (await qw(() => window.__qw.gateway.inspectEntity('nexus'))).ok === false && (await qw(() => window.__qw.gateway.previewConnection('dragon'))).ok === false);

  await standBy('meridian');
  check('Meridian can be looked at', /Look at Meridian Financial/.test((await prompt()) ?? ''), await prompt());
  await page.keyboard.press('e');
  await advance(0.4);
  check('a card opens beside it', (await card())?.id === 'meridian' && (await page.locator('#card').isVisible()));
  check('and offers to send a payment request, on the card itself with its key', /^E ?Send a payment request/.test((await page.locator('#card-primary').textContent()) ?? '') && (await prompt()) === null, `${await page.locator('#card-primary').textContent()} | ${await prompt()}`);
  await page.keyboard.press('e');
  await advance(0.5);
  check('E sends the payment request', (await state()) === 'follow_data' && (await story()).sending === true);
  await advance(1);
  // A chapter that turns while something is moving is said in the line of status, not on a card.
  check('the chapter turns in the line at the top, and no card goes up over the payment', /Chapter 2 of 7/.test((await page.locator('#quest-chapter').textContent()) ?? '') && (await qw(() => window.__qw.beatIsCard())) === false && (await story()).sending === true, String(await qw(() => window.__qw.beat())));
  check('the request is in plain sight as it leaves', (await story()).unseen < 0.05, String((await story()).unseen));
  // Where exactly the fade falls depends on the pauses at each network, so watch for it.
  let faintest = 0;
  let spent = 0;
  while (spent < 4.4 && faintest <= 0.8) {
    await advance(0.2);
    spent += 0.2;
    faintest = Math.max(faintest, (await story()).unseen);
  }
  check("between other people's networks it goes out of sight", faintest > 0.8, String(faintest));
  await shot('13-payment-route');
  await advance(6.8 - spent);
  check('it arrives by the existing route', (await story()).arrivals === 1 && (await story()).lastRoute === 'existing');
  await standBy('transit_a');
  await page.keyboard.press('e');
  await advance(0.5);
  check('looking at a network it passed through moves the story on', (await state()) === 'hint' && (await card())?.id === 'transit_a');
  check('chapters two and three have opened in turn', (await beats()).slice(-2).join() === 'chapter: Follow the payment,chapter: Something is hidden', (await beats()).join());
  check('nothing is named before the Lens', !/payment processor|cloud|recovery|AI/i.test((await qw(() => window.__qw.story.labels())).map((l) => l.title).join(' ')));
  await page.keyboard.press('Escape');
  check('Escape puts the card away without pausing', (await card()) === null && (await qw(() => window.__qw.phase())) === 'playing');
  await goHome();
  await advance(9);
  check('Quinn offers the Lens', /Turn on the Lens/.test((await prompt()) ?? ''), await prompt());
  const next = await qw(() => window.__qw.story.post('payments'));
  check('and has gone to stand over the building next door', Math.hypot((await qw(() => window.__qw.quinn())).x - next.x, (await qw(() => window.__qw.quinn())).z - next.z) < 2.5, JSON.stringify(await qw(() => window.__qw.quinn())));

  await page.keyboard.press('l');
  await advance(0.6);
  check('L turns the Lens on', (await story()).lens === true && (await state()) === 'lens');
  await advance(4);
  check('the Lens sweeps the whole city', (await story()).lensProgress > 0.99);
  check('a legend says what the lines mean', (await page.locator('#quest-legend').isVisible()) && (await page.locator('#quest-legend li').count()) === 4);
  const named = await qw(() => window.__qw.story.labels());
  check('the buildings now have names and a kind of reach', named.some((l) => l.title === 'Payment processor' && /facility/i.test(l.sub ?? '')), JSON.stringify(named.map((l) => [l.title, l.sub])));
  check('each kind of reach has its own mark, not only a colour', (await page.locator('#spatial .tag .glyph').count()) >= 4);
  await shot('14-lens');
  await standBy('payments');
  await page.keyboard.press('e');
  await advance(0.5);
  check('the payment processor turns out to be next door', /facility/i.test(JSON.stringify(await card())), JSON.stringify(await card()));
  check('and that is the first realization', (await beats()).slice(-2).join() === 'chapter: The Lens,thought: I never knew we were this close.', (await beats()).join());
  check('nothing is offered for connection until the player has looked around', (await card()).primary === null);
  await choose('Look at the recovery provider');
  await advance(0.5);
  check('looking at a second participant opens the choice', (await state()) === 'connect');
  check('the recovery provider cannot be connected, and says why', (await card()).primary === null && /verif/i.test(JSON.stringify(await card())) && (await qw(() => window.__qw.story.connect('recovery'))) === 'needs_verification' && (await story()).credits === 2, JSON.stringify(await card()));
  check('the capacity is shown in words', /2 of 2/.test((await page.locator('#quest-capacity').textContent()) ?? ''), await page.locator('#quest-capacity').textContent());

  await standBy('payments');
  await page.keyboard.press('e');
  await advance(0.5);
  check('the card now offers the connection', /Connect Meridian to the payment processor/.test((await card()).primary ?? ''), JSON.stringify(await card()));
  await page.click('#card-primary');
  await advance(1);
  check('confirming on the card makes the connection and spends one', (await story()).links.join() === 'payments' && (await story()).credits === 1);
  check('asking for the same connection twice spends nothing more', (await qw(() => window.__qw.story.connect('payments'))) === 'already_linked' && (await story()).credits === 1);
  check('the same card now offers to take it back', /Remove this link/.test((await card()).primary ?? ''));
  await goHome();
  await putAway();
  await choose('Look at the AI provider');
  await choose('Connect Meridian to the AI provider');
  await advance(1);
  check('a second connection, made from the action list', (await story()).links.join() === 'payments,ai' && (await story()).credits === 0, JSON.stringify(await story()));
  check('a third is refused: the capacity is spent', (await qw(() => window.__qw.story.connect('cloud'))) === 'no_capacity' && (await story()).links.length === 2);
  check('choosing is not the consequence: the story waits for a payment', (await state()) === 'connect');
  await page.keyboard.press('e');
  await advance(1);
  check('a connection can be taken back, and the capacity returns', (await story()).links.join() === 'payments' && (await story()).credits === 1);
  await putAway();
  await choose('Send a payment request');
  await advance(0.5);
  check('the payment is sent again', (await story()).sending === true && (await story()).paymentsSent === 2);
  await advance(1.2);
  check('on the direct link it stays in sight the whole way', (await story()).unseen === 0, String((await story()).unseen));
  await shot('15-direct-route');
  await advance(5);
  check('the second realization comes before the chapter turns', (await beats()).slice(-3).join() === "thought: Why aren't we already connected?,chapter: The city answers,thought: What else could we make possible?", (await beats()).join());
  check('this time it goes straight there', (await story()).lastRoute === 'alternative' && (await state()) === 'awaken', JSON.stringify(await story()));
  await choose('Look at Meridian Financial');
  check('the old way can still be sent, to compare', /old way/.test((await card()).secondary ?? ''), JSON.stringify(await card()));
  await page.click('#card-secondary');
  await advance(8);
  check('before and after can be told apart', (await story()).lastRoute === 'existing' && (await story()).paymentsSent === 3);
  await putAway();
  await goHome();
  await advance(24);
  check('Quinn offers to step back', (await story()).sellerOffered === true && /see like a seller/.test((await prompt()) ?? ''), await prompt());
  await shot('16-awake');

  await page.keyboard.press('e');
  await advance(1);
  check('the player becomes a seller', (await state()) === 'seller' && (await story()).role === 'seller' && /seller/.test((await page.locator('#quest-role').textContent()) ?? ''));
  check('the last chapter opens, and the view pulls back for it', (await beats()).at(-1) === 'chapter: See like a seller' && /Chapter 7 of 7/.test((await page.locator('#quest-chapter').textContent()) ?? '') && Math.abs((await view()).target - 0.8) < 0.01, JSON.stringify(await view()));
  await advance(6);
  check('and the wider picture arrives around the city', (await story()).wider > 0.99 && (await obstacles()) > baseObstacles, `${(await story()).wider} ${await obstacles()} ${baseObstacles}`);
  await shot('17-seller');
  await advance(10);
  await page.keyboard.press('t');
  check('the request line asks for the opening', (await page.locator('#ask-input').getAttribute('placeholder')) === 'How would you open the conversation?');
  await page.keyboard.type('Meridian needs predictable payments, and that depends on their processor, so I would explore a private connection.');
  await page.keyboard.press('Enter');
  await advance(1);
  check('an answer in the player own words completes the quest', (await state()) === 'complete' && (await qw(() => window.__qw.status())).complete === true);
  check('the words themselves are not kept', !/predictable/.test(JSON.stringify(await qw(() => window.__qw.lastRequest()))) && !/predictable/.test(JSON.stringify(await story())), JSON.stringify(await qw(() => window.__qw.lastRequest())));
  check('the five elements are shown, with what was heard marked', (await page.locator('#story').isVisible()) && (await page.locator('#story-list button').count()) === 5 && (await page.locator('#story-list button[aria-pressed="true"]').count()) === (await story()).story.length && (await story()).story.includes('need'), JSON.stringify((await story()).story));
  check('the story is given an ending', (await beats()).at(-1) === 'ending: It was there the whole time.', (await beats()).join());
  check('each realization was announced once, and all seven chapters', (await beats()).filter((b) => b.startsWith('thought')).length === 3 && (await beats()).filter((b) => b.startsWith('chapter')).length === 10, (await beats()).join(' | '));
  check('Quinn replies with one thing to add, not a score', /verify|opening|conversation/i.test(await caption()), await caption());
  const marked = await page.locator('#story-list button[aria-pressed="true"]').count();
  await page.locator('#story-list button[aria-pressed="false"]').first().click();
  check('the player can mark an element themselves', (await page.locator('#story-list button[aria-pressed="true"]').count()) === marked + 1);
  await shot('18-reflection');
  await page.click('#story-close');
  check('and put the list away', await page.locator('#story').isHidden());
  await advance(14);

  await ask('Start it again');
  await advance(4);
  const again = await story();
  check('asking Quinn starts the quest over, with nothing left behind', (await state()) === 'loaded' && again.credits === 2 && again.links.length === 0 && !again.lens && again.role === 'cto' && again.paymentsSent === 0 && again.inspected.length === 0 && again.wider < 0.01 && again.story === null, JSON.stringify(again));
  check('starting over starts the story over', (await beats()).at(-1) === 'chapter: Meridian Financial' && /Chapter 1 of 7/.test((await page.locator('#quest-chapter').textContent()) ?? ''), (await beats()).at(-1));
  check('the wider picture has gone, and so has what it put in the way', (await obstacles()) === baseObstacles, `${await obstacles()} ${baseObstacles}`);
  await page.keyboard.press('l');
  await advance(0.2);
  check('the Lens has to be offered again', !(await story()).lens);
  await ask('Clear it away');
  await advance(4);
  check('the view comes back down to eye level when it has gone', (await view()).target === 0, JSON.stringify(await view()));
  check('clearing it away returns to white, and to the first quest', (await program()).phase === 'empty' && (await questId()) === 'quest-000-first-light' && (await state()) === 'canvas', `${await questId()} ${await state()}`);
  check('nothing of the quest is left on screen', (await page.locator('#quest-status').isHidden()) && (await page.locator('#card').isHidden()) && (await page.locator('#story').isHidden()) && (await page.locator('#spatial .tag').count()) === 0 && (await prompt()) === null);
  check('or in the way', (await obstacles()) === 0, String(await obstacles()));
  check('and its recorded lines are let go', (await qw(() => window.__qw.voice())).held.join() === 'quest-000-first-light', (await qw(() => window.__qw.voice())).held.join());
  await ask('the Invisible City');
  await advance(6);
  check('it can be loaded a second time, clean', (await program()).ready === 'invisible-city' && (await state()) === 'loaded' && (await story()).credits === 2 && (await story()).inspected.length === 0 && (await obstacles()) === baseObstacles, JSON.stringify(await story()));
  await ask('Load the interconnection simulation');
  await advance(9);
  check('another program can replace it, and the first quest carries on', (await program()).ready === 'city' && (await questId()) === 'quest-000-first-light' && (await state()) === 'quiet' && (await story()).active === false, `${await questId()} ${await state()}`);
  await advance(4);

  console.log('Menu and settings');
  await page.keyboard.press('Escape');
  check('Escape opens the menu', await page.locator('#menu').isVisible());
  check('the menu shows the current objective', ((await page.locator('#menu-objective').textContent()) ?? '').length > 10);
  const frozen = await qw(() => window.__qw.player());
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  await page.keyboard.up('w');
  check('the world is paused behind the menu', (await qw(() => window.__qw.player())).z === frozen.z);
  await page.locator('#set-motion').check();
  await page.locator('#set-captions').check();
  await page.locator('#set-quiet').check();
  const prefs = await qw(() => window.__qw.settings());
  check('settings apply immediately', prefs.reducedMotion && prefs.quinnQuiet, JSON.stringify(prefs));
  check('spoken requests are off unless switched on', prefs.voiceInput === false);
  check('larger captions apply', ((await page.locator('#captions').getAttribute('class')) ?? '').includes('large'));
  await shot('11-menu');
  await page.keyboard.press('Escape');
  check('Escape resumes', (await qw(() => window.__qw.phase())) === 'playing');
  await advance(7);
  check('a quiet Quinn steps back', (await qw(() => window.__qw.quinn())).state === 'quiet', (await qw(() => window.__qw.quinn())).state);
  await page.keyboard.press('m');
  check('M mutes', (await qw(() => window.__qw.settings())).muted === true);
  await page.keyboard.press('m');

  console.log('Back to white');
  await ask('Clear it away');
  check('the city begins to leave', (await program()).phase === 'unloading');
  check('the quest returns to the empty Canvas', (await state()) === 'canvas');
  await advance(1.1);
  await shot('12-leaving');
  await advance(3);
  check('nothing is left', (await program()).phase === 'empty' && (await program()).loaded === null);
  check('and nothing remains to be used', (await prompt()) === null && (await qw(() => window.__qw.focused())) === null);
  await ask('clear it away');
  await advance(0.5);
  check('clearing an empty world is answered, not obeyed', /Nothing to clear/.test(await caption()), await caption());
  await ask('the city again');
  await advance(6);
  check('the simulation can be loaded again, clean', (await program()).ready === 'city' && (await city()).links.length === 0 && (await state()) === 'quiet');
  check('completion is remembered for this visit only', (await qw(() => window.__qw.status())).completedThisVisit === true);

  console.log('Leaving');
  await page.keyboard.press('Escape');
  await page.click('#btn-leave');
  await page.waitForFunction(() => window.__qw.phase() === 'title');
  check('leaving returns to the title', await page.locator('#title').isVisible());
  check('and the world is white again, with nothing kept', (await state()) === 'canvas' && (await program()).phase === 'empty' && (await qw(() => window.__qw.status())).completedThisVisit === false);
  const stored = await qw(() => Object.keys(window.localStorage));
  check('only preferences are stored in the browser', stored.length === 1 && stored[0] === 'questworld.settings.v1', stored.join(','));

  console.log("Keeping the player's place");
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  await advance(3);
  await ask('the Invisible City');
  await advance(8);
  await qw(() => window.__qw.story.inspect('meridian'));
  await advance(0.5);
  await qw(() => window.__qw.story.send());
  await advance(10);
  await ask('show me the whole city');
  await advance(1);
  check('inside the Invisible City, "the city" is this one: nothing is swapped', (await program()).ready === 'invisible-city' && (await state()) === 'follow_data' && !(await qw(() => window.__qw.confirming())), JSON.stringify(await program()));
  await ask('Clear it away');
  await advance(0.5);
  check('clearing a quest part-way through is asked about first', (await qw(() => window.__qw.confirming())) && (await program()).ready === 'invisible-city' && (await page.locator('#confirm').isVisible()));
  check('and staying is the answer that has the focus', await qw(() => document.activeElement?.id === 'btn-confirm-no'));
  await shot('19-confirm');
  await page.keyboard.press('Escape');
  await advance(0.5);
  check('Escape keeps everything as it was, without pausing', !(await qw(() => window.__qw.confirming())) && (await program()).ready === 'invisible-city' && (await qw(() => window.__qw.phase())) === 'playing' && (await state()) === 'follow_data');
  check('the place in the quest is kept in the browser, and nothing typed is in it', (await qw(() => window.__qw.visit()))?.chapter?.index === 2 && !/whole city|Clear it away/i.test(await qw(() => JSON.stringify(window.localStorage))), await qw(() => JSON.stringify(window.__qw.visit())));
  await page.reload();
  await page.waitForFunction(() => window.__qw !== undefined);
  check('after a reload the title offers to continue, and that has the focus', /Continue the Invisible City, chapter 2 of 7/.test((await page.locator('#btn-continue').textContent()) ?? '') && (await qw(() => document.activeElement?.id === 'btn-continue')), await page.locator('#btn-continue').textContent());
  await shot('20-continue');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  await page.waitForFunction(() => window.__qw.voice().ready, null, { timeout: 20000 }).catch(() => {});
  await advance(7);
  const back = await story();
  check('continuing goes straight back to the same chapter, with what was done', (await program()).ready === 'invisible-city' && (await state()) === 'follow_data' && back.paymentsSent === 1 && back.inspected.includes('meridian') && (await qw(() => window.__qw.chapter()))?.index === 2, JSON.stringify(back));
  check('the chapter is announced again, and the opening is not replayed', (await beats()).join() === 'chapter: Meridian Financial,chapter: Follow the payment', (await beats()).join());
  // Quinn was asked to stay quiet earlier in this run, and coming back does not undo that.
  check('a Quinn who was asked to stay quiet is still quiet after coming back', (await qw(() => window.__qw.settings())).quinnQuiet === true && !/What did I miss/.test((await caption()) ?? ''), await caption());
  await page.keyboard.press('q');
  await advance(0.8);
  check('and comes back when the player calls', (await captionShown()) && /What did I miss/.test((await caption()) ?? '') && (await qw(() => window.__qw.settings())).quinnQuiet === false, await caption());
  await advance(3);
  await ask('Clear it away');
  await advance(0.5);
  await page.click('#btn-confirm-yes');
  await advance(5);
  check('agreeing clears it away, and the kept place goes with it', (await program()).phase === 'empty' && (await state()) === 'canvas' && (await qw(() => window.__qw.visit())) === null);

  console.log('The guided demo');
  await page.keyboard.press('Escape');
  await page.click('#btn-leave');
  await page.waitForFunction(() => window.__qw.phase() === 'title');
  check('the title offers a guided demo', await page.locator('#btn-demo').isVisible());
  await page.click('#btn-demo');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  await advance(9);
  const stoodAt = await qw(() => window.__qw.player());
  check('the demo goes straight to the Invisible City', (await qw(() => window.__qw.demo())) === true && (await program()).ready === 'invisible-city' && (await state()) === 'loaded');
  await advance(8);
  check('Meridian is shown without the player going anywhere', (await story()).card === 'meridian' && (await page.locator('#card-primary').isVisible()));
  await page.click('#card-primary');
  await advance(1);
  check('one click sends the payment, and nothing asks to be pressed while it travels', (await story()).sending === true && (await prompt()) === null, String(await prompt()));
  await advance(14);
  check('the network it crossed is shown next, and the story has moved on by itself', (await state()) === 'hint' && (await story()).card === 'transit_a', await state());
  check('the next step is a pill that can be clicked', /Turn on the Lens/.test((await prompt()) ?? ''), String(await prompt()));
  await page.click('#prompt button');
  await advance(6);
  check('clicking it turns on the Lens', (await state()) === 'lens' && (await story()).lens === true);
  await advance(16);
  check('the two buildings are looked at in turn, and the choice opens', (await state()) === 'connect' && (await story()).inspected.includes('payments') && (await story()).inspected.includes('cloud'), JSON.stringify((await story()).inspected));
  check('nothing has been connected for the player', (await story()).links.length === 0 && (await story()).credits === 2);
  check('a click on a building looks at it at once', (await qw(() => window.__qw.story.clicked('payments'))) === true && (await story()).card === 'payments');
  await page.click('#card-primary');
  await advance(7);
  check('connecting is the player own click, and the tower is offered again to send from', (await story()).links.join() === 'payments' && (await story()).card === 'meridian', JSON.stringify(await story()));
  await page.click('#card-primary');
  await advance(30);
  check('the city answers, and stepping back is offered as a pill', (await state()) === 'awaken' && /Step back/.test((await prompt()) ?? ''), String(await prompt()));
  await page.click('#prompt button');
  await advance(6);
  check('the demo can be finished without typing', (await state()) === 'seller' && /Finish the demo/.test((await prompt()) ?? ''), String(await prompt()));
  await page.click('#prompt button');
  await advance(8);
  check('and it ends with the ending', (await state()) === 'complete' && (await beats()).at(-1) === 'ending: It was there the whole time.', (await beats()).join());
  const stoodNow = await qw(() => window.__qw.player());
  check('the player was never moved', Math.hypot(stoodNow.x - stoodAt.x, stoodNow.z - stoodAt.z) < 0.05, JSON.stringify([stoodAt, stoodNow]));
  check('a demo keeps no place in the browser', (await qw(() => window.__qw.visit())) === null);

  console.log('The debrief');
  const learned = () => qw(() => window.__qw.learning());
  check('finishing the simulation is noted, and nothing is reported because nothing launched the page', (await learned()).done.includes('invisible-city') && (await learned()).reporting === false && !(await learned()).complete, JSON.stringify(await learned()));
  await advance(4);
  check('once it is finished, the debrief is offered', (await qw(() => window.__qw.debrief.offered())) === true && /Read the debrief/.test((await prompt()) ?? ''), String(await prompt()));
  await page.click('#prompt button');
  await advance(0.5);
  const sheet = await page.locator('#stop').innerText();
  check('it opens beside the world and says it is a draft', (await qw(() => window.__qw.debrief.isOpen())) === true && /Draft/i.test((await page.locator('.stop-status').textContent()) ?? '') && /not reviewed by a product expert/i.test(sheet), await page.locator('.stop-status').textContent());
  check('it sets what was seen beside what it is called', /In the simulation/i.test(sheet) && /Equinix Fabric/.test(sheet) && /Beyond the easy case/i.test(sheet));
  check('it lists six offerings, each of which opens', (await page.locator('.debrief-part details').count()) === 6);
  await page.locator('.debrief-part details summary').first().click();
  const firstOffering = await page.locator('.debrief-part details').first().innerText();
  check('an offering says what it is, when it fits, what to ask and what to verify', /What it is/i.test(firstOffering) && /When it fits/i.test(firstOffering) && /Ask/i.test(firstOffering) && /Verify first/i.test(firstOffering), firstOffering.slice(0, 120));
  check('it carries no price and no measured figure', !/[$€£]\s*\d/.test(sheet) && !/\d+\s*(ms|%|percent)/i.test(sheet));
  const outside = await page.locator('.debrief-part .sources a').evaluateAll((links) => links.map((a) => ({ target: a.target, rel: a.rel, host: new URL(a.href).host })));
  check('its sources are public pages that open only if clicked, in a window of their own', outside.length >= 3 && outside.every((a) => a.target === '_blank' && /noopener/.test(a.rel) && /equinix\.com$/.test(a.host)), JSON.stringify(outside));
  check('reading it is noted', (await learned()).done.includes('debrief'));
  await shot('20b-debrief');
  await page.keyboard.press('Escape');
  await advance(0.3);
  check('Escape closes it', (await qw(() => window.__qw.debrief.isOpen())) === false);

  console.log('The tour of what is possible');
  await page.keyboard.press('Escape');
  await page.click('#btn-leave');
  await page.waitForFunction(() => window.__qw.phase() === 'title');
  check('the title offers the tour', (await page.locator('#btn-tour').isVisible()) && /Take the tour/i.test(await page.locator('#btn-tour').innerText()));
  await page.click('#btn-tour');
  await page.waitForFunction(() => window.__qw.phase() === 'playing');
  const fast = () => qw(() => ({ active: window.__qw.run.active(), paused: window.__qw.run.paused(), clock: window.__qw.run.clock(), word: window.__qw.run.word() }));
  check('it begins as a run against a clock, with a way to hold it and a way out', (await fast()).active && (await fast()).clock === '1:30' && (await page.locator('#run-skip').isVisible()) && (await page.locator('#run-pause').isVisible()) && !(await page.locator('#btn-menu').isVisible()), JSON.stringify(await fast()));
  await advance(10);
  check('Quinn brings the business in and sends a payment without being asked', (await program()).ready === 'invisible-city' && (await state()) === 'follow_data' && /payment/i.test((await caption()) ?? ''), `${await state()} ${await caption()}`);
  check('the clock has counted the same ten seconds', (await fast()).clock === '1:20', (await fast()).clock);
  await page.keyboard.press('Space');
  await advance(4);
  check('Space holds it: the clock and the world both stop', (await fast()).paused && (await fast()).clock === '1:20' && (await state()) === 'follow_data', JSON.stringify(await fast()));
  await page.keyboard.press('Space');
  await advance(6);
  check('and lets it go again, on to the Lens', !(await fast()).paused && (await state()) === 'lens', await state());
  await page.keyboard.press('Escape');
  check('Escape leaves it at once, without opening the menu', !(await fast()).active && (await qw(() => window.__qw.phase())) === 'playing' && !(await page.locator('#run').isVisible()));
  await advance(9);
  const tour = () => qw(() => window.__qw.tour.snapshot());
  check('the tour opens in the Atrium', (await program()).ready === 'atrium' && (await tour()).active === true);
  const tags = await page.locator('.tag').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0 && Number(getComputedStyle(e).opacity) > 0.5).map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent, left: r.left, right: r.right }; }));
  check('all six stops are named, and all six fit in one look', tags.length === 6 && tags.every((t) => t.left >= 0 && t.right <= 1280), JSON.stringify(tags));
  check('each says whether it works or is a sample', tags.every((t) => /Working|Sample/.test(t.text ?? '')));
  await advance(6);
  check('the place is named as it arrives', (await beats()).some((b) => /What this place can do/.test(b)), (await beats()).join());
  check('one button starts the tour', /Start the tour/.test((await prompt()) ?? ''), String(await prompt()));
  const tourStood = await qw(() => window.__qw.player());
  await page.click('#prompt button');
  await advance(2.5);
  check('it opens the first stop in a sheet at the side', (await tour()).open === 'simulation' && (await page.locator('#stop').isVisible()) && /Simulations · Working · 1 of 6/.test((await page.locator('.stop-status').textContent()) ?? ''), await page.locator('.stop-status').textContent());
  check('Quinn says what it is, in a line', /A whole business/.test((await caption()) ?? ''), await caption());
  check('the view turns to it', Math.abs((await qw(() => window.__qw.player())).yaw - tourStood.yaw) > 0.1);
  await page.click('#prompt button');
  await advance(2.5);
  check('the next click moves on, and Quinn moves on with it', (await tour()).open === 'film' && /screening room/i.test((await caption()) ?? ''), await caption());
  const film = await page.locator('#stop video').evaluate(async (v) => {
    const sources = [...v.querySelectorAll('source')].map((s) => s.src);
    const track = v.querySelector('track').src;
    const got = await Promise.all(sources.map(async (src) => { const r = await fetch(src); return r.ok ? (await r.arrayBuffer()).byteLength : 0; }));
    const vtt = await (await fetch(track)).text();
    return { sources: sources.length, bytes: got, controls: v.controls, autoplay: v.autoplay, paused: v.paused, captions: vtt.startsWith('WEBVTT') ? (vtt.match(/-->/g) ?? []).length : 0 };
  });
  check('the film is a real file with a play button and captions, and it waits to be played', film.sources === 2 && film.bytes.every((b) => b > 200000) && film.controls && !film.autoplay && film.paused && film.captions >= 5, JSON.stringify(film));
  const played = await page.locator('#stop video').evaluate(async (v) => {
    await new Promise((done) => { if (v.readyState >= 1) done(); else { v.addEventListener('loadedmetadata', done, { once: true }); v.addEventListener('error', done, { once: true }); setTimeout(done, 8000); v.load(); } });
    v.muted = true;
    await v.play().catch(() => {});
    await new Promise((done) => setTimeout(done, 1500));
    const at = v.currentTime;
    v.pause();
    return { duration: v.duration, at, width: v.videoWidth, cues: v.textTracks[0]?.cues?.length ?? 0 };
  });
  check('it plays: about forty seconds, with its captions loaded', played.duration > 30 && played.duration < 50 && played.at > 0 && played.width === 960 && played.cues >= 5, JSON.stringify(played));
  await page.click('#prompt button');
  await advance(1.5);
  const files = await page.locator('#stop .files a').evaluateAll((links) => Promise.all(links.map(async (a) => { const r = await fetch(a.href); const head = new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)); return { name: a.getAttribute('download'), ok: r.ok, head }; })));
  check('the library holds three files that download, and all are PDFs', files.length === 3 && files.every((f) => f.ok && f.head === '%PDF-' && /\.pdf$/.test(f.name ?? '')), JSON.stringify(files));
  await page.click('#prompt button');
  await advance(1.5);
  check('the practice room says plainly that its customer is scripted', (await tour()).open === 'conversation' && /Working\./.test((await page.locator('.stop-note').textContent()) ?? '') && /scripted/.test((await page.locator('.stop-note').textContent()) ?? ''), await page.locator('.stop-note').textContent());
  check('it offers three customers, the easy one first', (await page.locator('.practice-pick button').count()) === 3 && /Meridian/.test(await page.locator('.practice-brief').innerText()), await page.locator('.practice-brief').innerText());
  const said = () => page.locator('.talk li').count();
  await page.fill('.talk-say input', 'zxqv blorp wibble');
  await page.keyboard.press('Enter');
  check('a line it cannot follow gets a human answer, not an error', (await said()) === 3 && !/error|invalid|undefined/i.test(await page.locator('.talk li').last().innerText()), await page.locator('.talk li').last().innerText());
  await page.fill('.talk-say input', 'Before anything else, what do you need payments to do?');
  await page.keyboard.press('Enter');
  check('a line typed in the seller\'s own words is understood and answered', (await said()) === 5 && /settle the same way/i.test(await page.locator('.talk li').last().innerText()), await page.locator('.talk li').last().innerText());
  await page.click('.talk-lines summary');
  for (let i = 0; i < 14 && !(await page.locator('.practice-summary').count()); i += 1) await page.locator('.talk-choices button').first().click();
  const summary = (await page.locator('.practice-summary').innerText().catch(() => '')) ?? '';
  check('it can be played to an ending, which says what the conversation did', /The customer wants to go on/.test(summary) && /The business need · touched/.test(summary) && /What must be verified · touched/.test(summary), summary.slice(0, 200));
  check('it names the objection that was met and what the answer did', /Objections you met/i.test(summary) && /Why change it/.test(summary), summary.slice(0, 300));
  check('there is no score, mark or grade anywhere in it', !/score|points|grade|\d\s*\/\s*\d|%/i.test(summary), summary);
  const [notes] = await Promise.all([page.waitForEvent('download'), page.click('.practice-summary button:has-text("Download my call notes")')]);
  check('the notes of the call can be taken away', /\.txt$/.test(notes.suggestedFilename()), notes.suggestedFilename());
  check('playing one to the end, with the simulation finished, completes the course', (await learned()).complete === true && (await learned()).conversations === 1 && (await learned()).elements.verify === true, JSON.stringify(await learned()));
  await page.click('.practice-pick button:nth-child(2)');
  check('a harder customer opens: an architect, with a different problem', /Calder/.test(await page.locator('.practice-brief').innerText()) && (await said()) === 1, await page.locator('.practice-brief').innerText());
  await page.fill('.talk-say input', 'I am not here to tell you about our platform. How many clouds and partners does your traffic move between?');
  await page.keyboard.press('Enter');
  check('saying what one will not do is not mistaken for doing it', (await said()) === 3 && /Three clouds now/.test(await page.locator('.talk li').last().innerText()), await page.locator('.talk li').last().innerText());
  await page.fill('.talk-say input', 'Then let me tell you about our platform and its features.');
  await page.keyboard.press('Enter');
  check('a pitch typed to the architect is heard as one, and they push back', (await said()) === 5 && /So does a slide/.test(await page.locator('.talk li').last().innerText()), await page.locator('.talk li').last().innerText());
  await shot('20c-practice');
  await page.click('#prompt button');
  await advance(1.5);
  await page.waitForFunction(() => document.querySelector('.pane-page')?.shadowRoot?.textContent?.includes('Before you meet Meridian'), null, { timeout: 5000 }).catch(() => {});
  check('the window shows a page of its own, inside the world', (await page.locator('.pane-page').evaluate((el) => el.shadowRoot?.textContent ?? '')).includes('Before you meet Meridian'));
  await page.keyboard.press('Escape');
  await advance(0.3);
  check('Escape closes the sheet before it opens the menu', (await tour()).open === null && !(await page.locator('#stop').isVisible()) && (await qw(() => window.__qw.phase())) === 'playing');
  await qw(() => window.__qw.tour.show('trail'));
  await advance(1.5);
  const trailLines = await page.locator('#stop .trail li').allTextContents();
  check('the trail says what was practised, without a mark', trailLines.some((l) => /^Practised: The CTO next door\. The customer wants to go on\. Touched 5 of 5\.$/.test(l)), trailLines.join('|'));
  check('the trail lists what was opened, in order', trailLines.filter((l) => l.startsWith('Opened:')).join('|') === ['Simulations', 'Screening room', 'Library', 'Practice room', 'Window', 'Your trail'].map((n) => `Opened: ${n}`).join('|'), trailLines.join('|'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#stop .stop-content > button')]);
  check('and can be taken away as a file', download.suggestedFilename() === 'questworld-trail.txt');
  check('the last stop offers to finish', /Finish the tour/.test((await prompt()) ?? ''), String(await prompt()));
  await page.click('#prompt button');
  await advance(2);
  check('finishing closes the sheet and leaves the visitor free', (await tour()).finished === true && (await prompt()) === null && /That's the tour/.test((await caption()) ?? ''), await caption());
  const tourNow = await qw(() => window.__qw.player());
  check('the visitor was never walked anywhere', Math.hypot(tourNow.x - tourStood.x, tourNow.z - tourStood.z) < 0.05, JSON.stringify([tourStood, tourNow]));
  await shot('21-atrium');
  await page.mouse.click(215, 420);
  await advance(1.5);
  check('a click on a stop in the world opens it', (await tour()).open !== null, JSON.stringify(await tour()));
  await qw(() => window.__qw.tour.show('simulation'));
  await advance(0.5);
  await page.click('#stop .primary');
  await advance(9);
  check('the simulation stop steps into the real exercise, in its guided form', (await qw(() => window.__qw.demo())) === true && (await program()).ready === 'invisible-city' && (await state()) === 'loaded' && (await tour()).active === false);
  check('a tour keeps no place in the browser', (await qw(() => window.__qw.visit())) === null);
  await advance(6);
  await ask('Show me what is possible');
  await advance(1);
  if (await page.locator('#btn-confirm-yes').isVisible()) await page.click('#btn-confirm-yes');
  await advance(10);
  check('and Quinn brings the Atrium back when asked', (await program()).ready === 'atrium' && (await tour()).active === true, JSON.stringify(await program()));

  console.log('The tour at speed, watched to the end');
  {
    const show = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const showProblems = [];
    show.on('pageerror', (e) => showProblems.push(e.message));
    await show.goto(url);
    await show.waitForFunction(() => window.__qw);
    await show.click('#btn-tour');
    await show.waitForFunction(() => window.__qw.phase() === 'playing');
    const on = (s) => show.evaluate((sec) => window.__qw.advance(sec), s);
    const seen = () => show.evaluate(() => ({ state: window.__qw.state(), program: window.__qw.program().ready, stop: window.__qw.tour.snapshot().open, debrief: window.__qw.debrief.isOpen(), clock: window.__qw.run.clock(), active: window.__qw.run.active(), word: window.__qw.run.word() }));
    await on(24);
    check('by a quarter of the way: the Lens has been used and one connection made', (await seen()).state === 'connect' && (await show.evaluate(() => window.__qw.story.snapshot().lens === true && window.__qw.story.snapshot().links.length === 1)), JSON.stringify(await seen()));
    await on(5);
    check('then the wider picture', (await seen()).state === 'seller', JSON.stringify(await seen()));
    await on(20);
    const midway = await show.locator('.practice-summary').innerText().catch(() => '');
    check('halfway: the Atrium has arrived and a whole conversation has been played to its ending', (await seen()).program === 'atrium' && /The customer wants to go on/.test(midway) && /What must be verified · touched/.test(midway), JSON.stringify(await seen()));
    await on(5);
    check('then what it is all called', (await seen()).debrief === true && /Equinix Fabric/.test(await show.locator('#stop').innerText()), JSON.stringify(await seen()));
    await on(6);
    check('then the film', (await seen()).stop === 'film' && (await seen()).debrief === false, JSON.stringify(await seen()));
    await on(10);
    check('the papers and the page', ['window', 'trail'].includes((await seen()).stop), JSON.stringify(await seen()));
    await on(12);
    check('in the last ten seconds the clock says so in words as well as colour', /seconds left/i.test(await show.locator('.run-label').innerText()) && (await seen()).word === 'Ten seconds', JSON.stringify(await seen()));
    await on(9);
    const ended = await seen();
    check('at nothing, it ends in the Atrium with the visitor free to look round', !ended.active && ended.program === 'atrium' && ended.stop === null && !(await show.locator('#run').isVisible()) && (await show.locator('#btn-menu').isVisible()), JSON.stringify(ended));
    check('what is offered next is the same tour, slowly', /Go round again, slowly/.test(await show.locator('#prompt').innerText()), await show.locator('#prompt').innerText());
    const kept = await show.evaluate(() => ({ learning: window.__qw.learning(), trail: window.__qw.tour.trail(), visit: window.__qw.visit() }));
    check('being shown is not doing: nothing is recorded as practised, read or finished', kept.learning.done.length === 0 && kept.learning.conversations === 0 && kept.trail.length === 0 && kept.visit === null, JSON.stringify(kept));
    await show.click('#prompt button');
    await on(2);
    check('and Quinn then says each stop as if for the first time', (await seen()).stop === 'simulation' && /A whole business/.test((await show.locator('#captions .text').textContent()) ?? ''), await show.locator('#captions .text').textContent());
    check('nothing broke on that page', showProblems.length === 0, showProblems.join(' | '));
    await show.screenshot({ path: join(out, '22-after-run.png') });
    await show.close();
  }

  console.log('Launched from a learning system');
  {
    // A pretend learning system: the SCORM 1.2 interface, on the window, before the page loads.
    const lms = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await lms.addInitScript(() => {
      const values = {};
      const calls = [];
      window.__lms = { values, calls };
      window.API = {
        LMSInitialize: () => (calls.push('LMSInitialize'), 'true'),
        LMSFinish: () => (calls.push('LMSFinish'), 'true'),
        LMSGetValue: (k) => values[k] ?? '',
        LMSSetValue: (k, v) => ((values[k] = v), calls.push(`set ${k}`), 'true'),
        LMSCommit: () => (calls.push('LMSCommit'), 'true'),
        LMSGetLastError: () => '0',
        LMSGetErrorString: () => '',
        LMSGetDiagnostic: () => '',
      };
    });
    const lmsProblems = [];
    lms.on('pageerror', (e) => lmsProblems.push(e.message));
    await lms.goto(url);
    await lms.waitForFunction(() => window.__qw);
    const told = () => lms.evaluate(() => window.__lms);
    check('the page finds it and tells the learner what will be reported', (await lms.locator('#lms-note').isVisible()) && /Nothing you type or say is sent/.test(await lms.locator('#lms-note').innerText()));
    check('it opens the session and reports the course as not yet complete', (await told()).calls[0] === 'LMSInitialize' && (await told()).values['cmi.core.lesson_status'] === 'incomplete', JSON.stringify((await told()).values));
    await lms.click('#btn-practice');
    await lms.waitForFunction(() => window.__qw.phase() === 'playing');
    await lms.evaluate(() => window.__qw.advance(9));
    await lms.waitForSelector('.practice-pick', { timeout: 15000 });
    check('the way straight to practice opens the practice room', (await lms.locator('.talk li').count()) === 1);
    await lms.click('.talk-lines summary');
    for (let i = 0; i < 14 && !(await lms.locator('.practice-summary').count()); i += 1) await lms.locator('.talk-choices button').first().click();
    const v = (await told()).values;
    const objective = (id) => { const k = Object.keys(v).find((key) => /^cmi\.objectives\.\d+\.id$/.test(key) && v[key] === id); return k ? v[k.replace(/id$/, 'status')] : undefined; };
    check('a conversation played to the end is reported as done, with the elements it touched', objective('activity.practice') === 'completed' && objective('element.need') === 'completed' && objective('activity.invisible-city') !== 'completed', JSON.stringify(v));
    check('the course is still incomplete, because the simulation has not been done', v['cmi.core.lesson_status'] === 'incomplete');
    check('no score, no pass or fail and none of the words typed are sent', !Object.keys(v).some((k) => /score|comments|suspend_data|interactions/.test(k)) && !Object.values(v).some((x) => /passed|failed/.test(x) || x.length > 60), JSON.stringify(v));
    await lms.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const after = await told();
    check('on leaving, it reports the time and closes the session', /^\d{2,}:\d\d:\d\d$/.test(after.values['cmi.core.session_time'] ?? '') && after.calls.at(-1) === 'LMSFinish', JSON.stringify(after.calls.slice(-4)));
    check('nothing broke on that page', lmsProblems.length === 0, lmsProblems.join(' | '));
    await lms.close();
  }

  const q = await qw(() => window.__qw.quality());
  console.log(`\n  render: tier ${q.tier}, ${q.drawCalls} draw calls, ${q.triangles} triangles (software rendering here; frame rate is not meaningful)`);
} catch (error) {
  failures.push(`exception: ${error.message}`);
  console.log(`  FAIL  exception: ${error.message}`);
} finally {
  await browser.close();
  await server.close();
}

for (const p of problems) {
  failures.push(p);
  console.log(`  FAIL  ${p}`);
}
console.log(`\n${passed} checks passed, ${failures.length} failed.`);
process.exit(failures.length ? 1 : 0);
