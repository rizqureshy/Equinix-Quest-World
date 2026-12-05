/**
 * Writes docs/THIRD_PARTY.md: every package the project depends on, with its version and
 * licence, read from what is installed. What ships to a learner's browser is listed apart
 * from what is only used to build and test.   npm run licences
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const info = (name) => {
  const p = JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'));
  const repo = typeof p.repository === 'string' ? p.repository : (p.repository?.url ?? '');
  return { name, version: p.version, licence: p.license ?? 'not stated', home: p.homepage ?? repo.replace(/^git\+/, '').replace(/\.git$/, '') };
};
const row = (i) => `| ${i.name} | ${i.version} | ${i.licence} | ${i.home} |`;
const table = (names) => ['| Package | Version | Licence | Home |', '| --- | --- | --- | --- |', ...names.map((n) => row(info(n)))].join('\n');

// Everything installed that is not development-only is what a production install would bring.
const shipped = Object.entries(lock.packages)
  .filter(([path, p]) => path.startsWith('node_modules/') && !p.dev && !p.optional && !p.peer)
  .map(([path]) => path.replace(/^.*node_modules\//, ''));
const direct = Object.keys(pkg.dependencies ?? {});
const tools = Object.keys(pkg.devDependencies ?? {});
const everything = Object.keys(lock.packages).filter((p) => p.startsWith('node_modules/')).length;

writeFileSync(
  join(root, 'docs', 'THIRD_PARTY.md'),
  `# Third-party software

Written by \`npm run licences\` from what is installed. Do not edit by hand.

## Shipped to the learner's browser

${table([...new Set([...direct, ...shipped])].sort())}

Nothing else from outside the project is in the built page: no fonts, no analytics, no
embedded services. The page's own text, the film and the PDFs are original to the project.
Quinn's voice (not in the enterprise build) is a generated asset, recorded in
[public/assets/manifest.json](../public/assets/manifest.json).

## Used only to build and test

${table(tools.sort())}

These and what they depend on (${everything} packages installed in all) never reach a
learner. Their exact versions are fixed in \`package-lock.json\`. The smoke test, the film and
the PDFs also use Playwright with Chromium and, for the film, ffmpeg; neither is a dependency
of the project and neither is shipped.
`,
);
console.log(`wrote docs/THIRD_PARTY.md: ${new Set([...direct, ...shipped]).size} shipped, ${tools.length} tools, ${everything} installed`);
