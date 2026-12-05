/**
 * Packages the built site as a SCORM 1.2 course that a learning system can import.
 *
 *   npm run scorm                         the build as it is
 *   VITE_PROFILE=enterprise npm run scorm the build with no generated voice and no speech input
 *
 * It builds the site, adds the manifest a learning system reads (imsmanifest.xml), and zips
 * the lot to scripts/out/questworld-scorm12.zip. When the course is launched from a learning
 * system, src/learning/Scorm.ts reports completion to it; see docs/LEARNING_RECORD.md.
 *
 * Needs the `zip` command. It has been checked for form (well-formed manifest, every file
 * listed, the launch page at the root); it has not been imported into a real learning system.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'scripts', 'out');
const stage = join(out, 'scorm');
const zip = join(out, 'questworld-scorm12.zip');

if (!process.argv.includes('--no-build')) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: process.env });
if (!existsSync(join(dist, 'index.html'))) {
  console.error('There is no build to package. Run `npm run build` first.');
  process.exit(2);
}

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(dist, stage, { recursive: true });

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(relative(stage, path).split(sep).join('/'));
  }
};
walk(stage);
files.sort();

const brand = (process.env.VITE_BRAND ?? 'Equinix').trim();
const title = `${brand ? `${brand} ` : ''}QuestWorld: The Invisible City`;
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="questworld-invisible-city" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="questworld">
    <organization identifier="questworld">
      <title>${esc(title)}</title>
      <item identifier="course" identifierref="site">
        <title>${esc(title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="site" type="webcontent" adlcp:scormtype="sco" href="index.html">
${files.map((f) => `      <file href="${esc(f)}"/>`).join('\n')}
    </resource>
  </resources>
</manifest>
`;
writeFileSync(join(stage, 'imsmanifest.xml'), manifest);

rmSync(zip, { force: true });
try {
  execFileSync('zip', ['-r', '-X', '-q', zip, '.'], { cwd: stage });
} catch {
  console.error('The `zip` command is needed to make the package. The files are ready in scripts/out/scorm.');
  process.exit(2);
}
const mb = (statSync(zip).size / 1048576).toFixed(1);
console.log(`made ${relative(root, zip)}: ${files.length + 1} files, ${mb} MB, launch page index.html`);
