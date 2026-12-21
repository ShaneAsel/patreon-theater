import { build } from 'esbuild';
import sharp from 'sharp';
import { mkdir, rm, copyFile, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/icons', { recursive: true });
await mkdir('artifacts', { recursive: true });
await build({
  entryPoints: ['src/content.js', 'src/popup.js'],
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  minify: false,
});
for (const file of ['content.css', 'popup.css', 'popup.html'])
  await copyFile(`src/${file}`, `dist/${file}`);
for (const size of [16, 32, 48, 128])
  await sharp('assets/icon.svg').resize(size, size).png().toFile(`dist/icons/icon${size}.png`);
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const manifest = {
  manifest_version: 3,
  name: 'Patreon Theater',
  version: pkg.version,
  description:
    'Wide Patreon video with native comments alongside. Switch between Standard, Theater and Cinema views.',
  minimum_chrome_version: '120',
  permissions: ['storage'],
  icons: Object.fromEntries([16, 32, 48, 128].map((s) => [s, `icons/icon${s}.png`])),
  action: { default_popup: 'popup.html', default_title: 'Patreon Theater' },
  content_scripts: [
    {
      matches: ['https://www.patreon.com/*', 'https://patreon.com/*'],
      js: ['content.js'],
      css: ['content.css'],
      run_at: 'document_idle',
    },
  ],
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
};
await writeFile('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
const zip = `artifacts/patreon-theater-${pkg.version}.zip`;
await rm(zip, { force: true });
execFileSync('/usr/bin/zip', ['-q', '-r', `../${zip}`, '.'], { cwd: 'dist' });
console.log(`Built ${zip}`);
