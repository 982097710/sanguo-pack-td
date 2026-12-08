import { copyFile, readFile } from 'node:fs/promises';
import { pack } from './mapp-sdk-pack.mjs';

const manifest = JSON.parse(await readFile('mapp/manifest.json', 'utf8'));
manifest.id = process.env.MINI_APP_ID || manifest.id;
manifest.version = process.env.MINI_APP_VERSION || manifest.version;

await copyFile('mapp/template.html', 'dist/mapp-web/index.html');
await copyFile('mapp/strings.json', 'dist/mapp-web/strings.json');

const files = {};
for (const name of ['index.html', 'app.js', 'app.css', 'strings.json']) {
  files[name] = await readFile(`dist/mapp-web/${name}`);
}

for (const assetPath of manifest.assets || []) {
  if (
    !/^[a-zA-Z0-9_.\-/]{1,160}$/.test(assetPath) ||
    assetPath.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    throw new Error(`Invalid package asset path: ${assetPath}`);
  }
  files[assetPath] = await readFile(`dist/mapp-web/${assetPath}`);
}

const result = await pack({
  manifest,
  files,
  outputDirectory: 'dist/mapp-package',
});

console.log(
  `Created ${result.file} (${result.size} bytes), SHA-256 ${result.zipSha256}, app ${manifest.id}, version ${manifest.version}`
);
