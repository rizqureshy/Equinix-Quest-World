/**
 * Checks everything an author can change without a developer: the practice conversations in
 * content/practice/ and the debrief in content/debrief/. It says what is wrong in plain words
 * and exits with an error if anything is, so it can stand in front of a publish.
 *
 *   npm run check-content
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
let SCENARIOS, practice, understand, debrief;
try {
  ({ SCENARIOS } = await server.ssrLoadModule('/src/practice/scenarios.ts'));
  practice = await server.ssrLoadModule('/src/practice/Practice.ts');
  ({ understand } = await server.ssrLoadModule('/src/practice/understand.ts'));
  debrief = await server.ssrLoadModule('/src/debrief/debrief.ts');
} catch (error) {
  console.log(`A content file could not be read at all. It is probably not valid JSON (a missing comma or quote).\n  ${error.message}`);
  await server.close();
  process.exit(1);
}
await server.close();

const problems = [];
const advice = [];
const ids = new Set();
console.log(`Practice conversations (${SCENARIOS.length}):`);
for (const s of SCENARIOS) {
  const found = practice.scenarioProblems(s);
  if (ids.has(s.id)) found.push(`${s.id}: another file already uses this id`);
  ids.add(s.id);
  problems.push(...found);
  if (found.length) {
    console.log(`  ${s.id || '(no id)'}: ${found.length} problem${found.length === 1 ? '' : 's'}`);
    continue;
  }
  const beats = Object.entries(s.beats);
  const endings = beats.filter(([, b]) => b.ending);
  const elements = practice.reachableElements(s);
  // A learner who types exactly the line that is offered must be understood as meaning it.
  for (const [id, beat] of beats) {
    for (const reply of beat.replies ?? []) {
      const heard = understand(reply.say, beat.replies);
      if (heard !== reply) advice.push(`${s.id}: at "${id}", typing the offered line "${reply.say.slice(0, 50)}..." would be heard as ${heard ? `"${heard.move}"` : 'nothing'}, not "${reply.move}". Add a "cues" list to that reply with a few of its own words.`);
    }
  }
  if (elements.length < 5) advice.push(`${s.id}: no path can touch all five elements (missing ${5 - elements.length}); the summary will always show a gap.`);
  console.log(`  ${s.id}: ${beats.length} beats, ${endings.filter(([, b]) => b.ending === 'continues').length} good and ${endings.filter(([, b]) => b.ending === 'stalls').length} stalled endings, ${beats.filter(([, b]) => b.objection).length} objections, ${elements.length} of 5 elements reachable`);
}

const d = debrief.DEBRIEF;
const debriefFound = debrief.debriefProblems(d);
problems.push(...debriefFound);
console.log(`Debrief: ${d.offerings.length} offerings, ${d.moments.length} moments, ${d.harder.length} harder cases, status "${d.status}"${debriefFound.length ? `, ${debriefFound.length} problems` : ''}`);
if (d.status !== 'reviewed') advice.push('debrief: still a draft. It will say so on screen and on paper until a product expert signs it (status, reviewedBy, reviewedOn).');

if (advice.length) console.log(`\nWorth a look (${advice.length}):\n${advice.map((a) => `  - ${a}`).join('\n')}`);
if (problems.length) {
  console.log(`\nMust be fixed (${problems.length}):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\nEverything would play.');
