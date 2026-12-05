/**
 * Writes docs/review/CONTENT_REVIEW.md: every line of text a learner can read or hear, in
 * one place, so that a subject expert can review the wording without running anything and
 * without reading code. Run it again after any change to the text:   npm run review-pack
 *
 * It reads the same files the experience reads, so it cannot fall out of step with them.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
const load = (path) => server.ssrLoadModule(path);
const { genesisManifest } = await load('/src/quests/000-genesis/manifest.ts');
const { invisibleCityManifest } = await load('/src/quests/001-invisible-city/manifest.ts');
const scenario = await load('/src/quests/001-invisible-city/scenario.ts');
const { STOPS } = await load('/src/tour/AtriumTour.ts');
const { SCENARIOS } = await load('/src/practice/scenarios.ts');
const { DEBRIEF } = await load('/src/debrief/debrief.ts');
await server.close();

const out = [];
const h = (level, text) => out.push('', `${'#'.repeat(level)} ${text}`, '');
const p = (text) => out.push(text, '');
const cell = (t) => String(t ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const table = (head, rows) => out.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), '');
let count = 0;
const tally = (rows) => ((count += rows.length), rows);

out.push('# Content for review', '');
p('Written by `npm run review-pack`. Do not edit by hand: change the source named in each section and run it again.');
p('**What this is for.** Nothing below has been reviewed by a subject expert. Every scenario is invented. A reviewer is asked three things of each section: is it accurate, is it how we would say it, and does anything promise or imply more than we could stand behind. Mark changes on a copy, or edit the source file named.');
p('**What is not here.** Prices, availability and performance figures: there are none in the experience, by rule, and the tests refuse any that appear.');

const manifestSection = (m, file) => {
  h(2, `${m.title} (${m.id})`);
  p(`Source: \`${file}\`. Role: ${m.role}. What it is meant to teach: ${m.learningOutcome}`);
  h(3, 'What Quinn says');
  table(['When', 'Lines, in order'], tally(Object.entries(m.lines).map(([key, lines]) => [key, lines.join(' / ')])));
  h(3, 'Objectives and hints, by stage');
  table(['Stage', 'On screen', 'Hints, gentlest first'], tally(Object.entries(m.states).map(([id, s]) => [id, [s.chapter ? `${s.chapter.title}: ${s.chapter.line}` : '', s.objective ?? ''].filter(Boolean).join(' / '), s.hints.map((x) => x.text).join(' / ')])));
  if (m.entities && Object.keys(m.entities).length) {
    h(3, 'What things are called');
    table(['Thing', 'Called', 'Described as'], tally(Object.entries(m.entities).map(([id, e]) => [id, e.label, e.description])));
  }
  if (m.beats) {
    h(3, 'Title cards');
    table(['Card', 'Kind', 'Text'], tally(Object.entries(m.beats).map(([id, b]) => [id, b.kind, [b.label, b.title, b.line].filter(Boolean).join(' / ')])));
  }
};
manifestSection(genesisManifest, 'src/quests/000-genesis/manifest.ts');
manifestSection(invisibleCityManifest, 'src/quests/001-invisible-city/manifest.ts');

h(3, 'The Invisible City: the scenario');
p('Source: `src/quests/001-invisible-city/scenario.ts`.');
table(['Thing', 'Name', 'Before it is identified', 'What the Lens says'], tally(Object.values(scenario.ENTITIES).map((e) => [e.id, e.name, e.plainName, scenario.REACH_WORDS[e.reach]])));
h(3, 'The five elements of a customer value story');
table(['Element', 'Called', 'The question that finds it'], tally(scenario.STORY_ELEMENTS.map((e) => [e, scenario.STORY_WORDS[e].label, scenario.STORY_WORDS[e].ask])));
table(['Openings offered to someone who would rather pick than write'], tally(scenario.DISCOVERY_PROMPTS.map((t) => [t])));

h(3, 'The Invisible City: cards, tips and prompts written in code');
p('Source: `src/quests/001-invisible-city/InvisibleCityQuest.ts`. These are taken from the code by pattern, so a few may be lines no learner sees. A piece in `${braces}` is filled in when shown.');
const code = readFileSync(join(root, 'src/quests/001-invisible-city/InvisibleCityQuest.ts'), 'utf8')
  .split('\n')
  .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
  .join('\n');
const literals = [...code.matchAll(/'((?:[^'\\\n]|\\.){24,})'|"((?:[^"\\\n]|\\.){24,})"|`((?:[^`\\]|\\.){24,})`/g)]
  .map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'"))
  .filter((t) => /^[A-Z"“]/.test(t) && t.includes(' ') && !/^[A-Z_]+$/.test(t));
table(['Text'], tally([...new Set(literals)].map((t) => [t])));

h(2, 'The Atrium');
p('Source: `src/tour/AtriumTour.ts`.');
table(['Stop', 'Heading', 'Says', 'What is real (shown on the sheet)'], tally(Object.values(STOPS).map((s) => [s.name, s.title, s.body.join(' '), s.statusNote])));

h(2, 'The practice room');
p('Sources: the files in `content/practice/`. Each customer is invented. A reply marked with elements is one the room credits; its note is what the learner is told that turn did.');
for (const s of SCENARIOS) {
  h(3, `${s.title} (${s.id})`);
  p(`${s.level}. ${s.customer.name}, ${s.customer.role}, ${s.customer.company}. ${s.situation}`);
  const rows = [];
  for (const [id, beat] of Object.entries(s.beats)) {
    rows.push([id, `**Customer${beat.objection ? ` (objection: ${beat.objection})` : ''}:** ${beat.customer}${beat.ending ? ` *[ends: ${beat.ending}]*` : ''}`, '', '']);
    for (const r of beat.replies ?? []) rows.push(['', `Seller (${r.move}): ${r.say}`, (r.covers ?? []).join(', '), r.note ?? '']);
  }
  table(['Beat', 'Line', 'Credits', 'What the learner is told it did'], tally(rows));
}

h(2, 'The debrief');
p(`Source: \`content/debrief/portfolio.json\`. Status: **${DEBRIEF.status}**${DEBRIEF.reviewedBy ? `, reviewed by ${DEBRIEF.reviewedBy} on ${DEBRIEF.reviewedOn}` : ''}. ${DEBRIEF.note}`);
p('To sign it: correct the file, set `status` to `reviewed` and fill in `reviewedBy` and `reviewedOn`. The word "draft" then goes from the sheet and from the PDF.');
table(['In the simulation', 'What it means', 'Named'], tally(DEBRIEF.moments.map((m) => [m.saw, m.means, m.offerings.join(', ')])));
table(['Offering', 'What it is', 'When it fits', 'Ask', 'Verify first', 'Written from'], tally(DEBRIEF.offerings.map((o) => [o.name, o.what, o.fits, o.ask, o.verify, o.source])));
table(['Beyond the easy case', 'Point', 'Named'], tally(DEBRIEF.harder.map((x) => [x.case, x.point, x.offerings.join(', ')])));
p(`Prices: ${DEBRIEF.pricing}`);

h(2, 'The film');
p('Source: `scripts/film.mjs` (captions), `public/assets/atrium/invisible-city.vtt`.');
const vtt = readFileSync(join(root, 'public/assets/atrium/invisible-city.vtt'), 'utf8').split('\n\n').slice(1).map((c) => c.trim().split('\n')).filter((c) => c.length >= 3);
table(['Time', 'Caption'], tally(vtt.map((c) => [c[1], c.slice(2).join(' ')])));

h(2, 'The handouts and the sample page');
const strip = (html) => html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<title[\s\S]*?<\/title>/g, ' ').replace(/<\/(p|h1|h2|h3|li|td|th|div)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").split('\n').map((l) => l.trim()).filter(Boolean);
for (const file of readdirSync(join(root, 'content/handouts')).filter((f) => f.endsWith('.html'))) {
  h(3, `content/handouts/${file}`);
  table(['Text'], tally(strip(readFileSync(join(root, 'content/handouts', file), 'utf8')).map((l) => [l])));
}
h(3, 'public/assets/atrium/field-notes.html');
table(['Text'], tally(strip(readFileSync(join(root, 'public/assets/atrium/field-notes.html'), 'utf8')).map((l) => [l])));

h(2, 'Sign-off');
table(['Section', 'Reviewed by', 'Date', 'Changes asked for'], ['First Light (Genesis)', 'The Invisible City', 'The Atrium', 'The practice room', 'The debrief', 'The film', 'The handouts'].map((s) => [s, '', '', '']));

writeFileSync(join(root, 'docs/review/CONTENT_REVIEW.md'), `${out.join('\n').replace(/\n{3,}/g, '\n\n')}\n`);
console.log(`wrote docs/review/CONTENT_REVIEW.md: ${count} rows of text for review`);
