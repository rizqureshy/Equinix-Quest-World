/** Prints the pilot's scoring sheet to docs/pilot/scoring-sheet.pdf:   npm run pilot-kit */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'pilot');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(dir, 'scoring-sheet.html')).href);
await page.pdf({ path: join(dir, 'scoring-sheet.pdf'), format: 'A4', printBackground: true });
await page.screenshot({ path: join(dir, '..', '..', 'scripts', 'out', 'scoring-sheet.png'), fullPage: true });
await browser.close();
console.log('made docs/pilot/scoring-sheet.pdf');
