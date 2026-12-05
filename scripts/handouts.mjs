/**
 * Makes the Library's files: each page in content/handouts is printed to a PDF in
 * public/assets/atrium, and the portfolio map is printed from content/debrief/portfolio.json. Run it again after changing the text: `npm run handouts`.
 * The content is invented for the exercise. Nothing here comes from real material.
 */
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Playwright is found the same way the smoke test finds it (see the note at the top of smoke.mjs).
const { chromium } = createRequire(import.meta.url)('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'content', 'handouts');
const to = join(root, 'public', 'assets', 'atrium');
// The name at the head of each page follows the same setting as the site (src/brand.ts):
// `VITE_BRAND= npm run handouts` prints them with no company name.
const brand = process.env.VITE_BRAND === undefined ? 'Equinix' : process.env.VITE_BRAND.trim();
const place = brand ? `${brand} QuestWorld` : 'QuestWorld';
const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of readdirSync(from).filter((f) => f.endsWith('.html'))) {
  await page.goto(pathToFileURL(join(from, file)).href);
  await page.evaluate((name) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) node.nodeValue = node.nodeValue.replaceAll('Equinix QuestWorld', name);
  }, place);
  const out = join(to, file.replace(/\.html$/, '.pdf'));
  await page.pdf({ path: out, format: 'A4', printBackground: true });
  console.log(`made ${out}`);
}

// The portfolio map is printed from the same file the debrief sheet reads, so the two cannot
// drift apart. It says "draft" until that file says who reviewed it.
const d = JSON.parse(readFileSync(join(root, 'content', 'debrief', 'portfolio.json'), 'utf8'));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const name = (id) => d.offerings.find((o) => o.id === id)?.name ?? id;
const state = d.status === 'reviewed' ? `Reviewed by ${esc(d.reviewedBy)} on ${esc(d.reviewedOn)}` : 'Draft, not reviewed by a product expert';
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>From the simulation to the portfolio</title>
<style>${readFileSync(join(from, '_style.css'), 'utf8')}
table.map { width: 100%; border-collapse: collapse; margin: 0 0 4mm; } table.map th { text-align: left; font-size: 7pt; letter-spacing: 0.08em; text-transform: uppercase; color: #667; padding: 0 2mm 1.5mm 0; border-bottom: 0.3mm solid #1d2530; }
table.map td { vertical-align: top; font-size: 8.4pt; line-height: 1.35; padding: 1.6mm 2mm 1.6mm 0; border-bottom: 0.2mm solid #d5d8dd; } table.map td:first-child { font-weight: 600; white-space: nowrap; }
.pairs p { margin: 0 0 1.6mm; font-size: 8.6pt; line-height: 1.35; } .pairs b { font-weight: 600; }
.foot { position: static; margin-top: 5mm; } tr, .box, .pairs p { break-inside: avoid; }</style></head><body>
<p class="eyebrow">${esc(place)} · The Invisible City · ${state}</p>
<h1>From the simulation to the portfolio</h1><div class="rule"></div>
<p class="lede">The simulation used plain words on purpose. This page sets what you saw beside what it is called.</p>
<h2>In the simulation</h2>
<div class="pairs">${d.moments.map((m) => `<p><b>${esc(m.saw)}</b> ${esc(m.means)}${m.offerings.length ? ` <i>(${m.offerings.map(name).map(esc).join(', ')})</i>` : ''}</p>`).join('')}</div>
<h2>The portfolio, briefly</h2>
<table class="map"><tr><th>Name</th><th>What it is</th><th>When it fits</th><th>Verify first</th></tr>
${d.offerings.map((o) => `<tr><td>${esc(o.name)}</td><td>${esc(o.what)}</td><td>${esc(o.fits)}</td><td>${esc(o.verify)}</td></tr>`).join('')}</table>
<h2>Beyond the easy case</h2>
<div class="pairs">${d.harder.map((h) => `<p><b>${esc(h.case)}.</b> ${esc(h.point)}</p>`).join('')}</div>
<div class="box"><h2>Prices</h2><p>${esc(d.pricing)}</p></div>
<p class="foot">${esc(d.note)} The scenario it refers to is invented.</p>
</body></html>`;
await page.setContent(html);
const map = join(to, 'portfolio-map.pdf');
await page.pdf({ path: map, format: 'A4', printBackground: true });
console.log(`made ${map}`);

await browser.close();
