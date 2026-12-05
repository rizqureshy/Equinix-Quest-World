/**
 * Makes the Library's two files: each page in content/handouts is printed to a PDF in
 * public/assets/atrium. Run it again after changing the text: `npm run handouts`.
 * The content is invented for the exercise. Nothing here comes from real material.
 */
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Playwright is found the same way the smoke test finds it (see the note at the top of smoke.mjs).
const { chromium } = createRequire(import.meta.url)('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'content', 'handouts');
const to = join(root, 'public', 'assets', 'atrium');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of readdirSync(from).filter((f) => f.endsWith('.html'))) {
  await page.goto(pathToFileURL(join(from, file)).href);
  const out = join(to, file.replace(/\.html$/, '.pdf'));
  await page.pdf({ path: out, format: 'A4', printBackground: true });
  console.log(`made ${out}`);
}
await browser.close();
