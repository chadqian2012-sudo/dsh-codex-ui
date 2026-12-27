import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fixtureUi, resolveDependency } from '../test/browser-fixture.mjs';

// The demo runs the packaged plugin against the same in-memory editor as the tests.
// It contains no DSH application source, model credentials or recording frames.
const read = file => readFileSync(file, 'utf8');
const base = resolve(import.meta.dirname, '..');
const { name, version } = JSON.parse(read(resolve(base, 'package.json')));
const react = ['react', 'react-dom'];
const scripts = [
  ...react.map(pkg => read(resolveDependency(pkg, 'umd/' + pkg + '.production.min.js'))),
  fixtureUi, read(resolve(base, 'lib/client.js')),
];
const licenses = new Set([...react.map(pkg => read(resolveDependency(pkg, 'LICENSE'))),
  read(resolve(base, 'LICENSE')), read(resolve(base, 'THIRD_PARTY_NOTICES.md'))]);
const html = read(resolve(import.meta.dirname, 'panel.html'))
  .replace('<!-- bundle -->', () => scripts.map(source =>
    '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n'))
  .replace('<!-- licenses -->', () => '<!--\n' + [...licenses].join('\n').replaceAll('-->', '-- >') + '\n-->');
mkdirSync(resolve(base, 'dist'), { recursive: true });
const output = resolve(base, 'dist', name + '-' + version + '-preview.html');
writeFileSync(output, html);
console.log(output);
