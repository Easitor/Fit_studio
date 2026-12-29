'use strict';

// Package only a committed revision. A local backup or .env must never enter a build.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

process.chdir(path.resolve(__dirname, '..'));
const git = (...args) => execFileSync('git', args, { encoding:'utf8' }).trim();
const revision = git('rev-parse', 'HEAD');
const tree = git('ls-tree', '-r', revision).split('\n');
const files = new Set(tree.filter(line => line.startsWith('100644 blob ') || line.startsWith('100755 blob '))
  .map(line => line.split('\t')[1]));
const worker = git('show', revision + ':sw.js');
const list = worker.match(/const ASSETS\s*=\s*\[([^\]]+)\]/)?.[1];
if (!list) throw new Error('Missing service worker assets');
const web = new Set(['sw.js']);
for (const item of list.split(',')) {
  const name = item.trim().match(/^['"]\.\/([^?'"]*)(?:\?v=\d+)?['"]$/)?.[1];
  if (name === '') continue;
  if (!/^(index\.html|manifest\.json|js\/[\w-]+\.js|css\/[\w-]+\.css|icons\/[\w-]+\.(?:jpg|png))$/.test(name)) {
    throw new Error('Unexpected public asset');
  }
  web.add(name);
}
for (const file of ['index.html','manifest.json','js/app.js','js/backup.js','css/style.css']) {
  if (!web.has(file)) throw new Error('Missing public asset ' + file);
}
const packages = {
  server: [...web, 'LICENSE', 'CREDITS.md', 'package.json', 'server.js', 'account-server.js',
    'advisor-server.js', 'pilot-server.js', 'config.js', 'openai-provider.js'],
  exporter: ['LICENSE', 'docs/SET_CSV.md', 'examples/training.json', 'js/backup.js', 'tools/export-sets.cjs']
};
const destination = path.join('dist', revision);
fs.mkdirSync(destination, {recursive:true});
const sums = [];
for (const [target, entries] of Object.entries(packages)) {
  for (const file of entries) {
    if (!files.has(file)) throw new Error('Expected regular file at HEAD: ' + file);
  }
  const name = 'fit-studio-' + target + '-' + revision.slice(0,12) + '.zip';
  const bytes = execFileSync('git', ['archive', '--format=zip', revision, '--', ...entries], {maxBuffer: 64*1024*1024});
  const file = path.join(destination, name);
  fs.writeFileSync(file, bytes);
  const listing = process.platform === 'win32'
    ? execFileSync('tar', ['-tf', file], {encoding:'utf8'})
    : execFileSync('unzip', ['-Z1', file], {encoding:'utf8'});
  const manifest = listing.split(/\r?\n/).filter(file => file && !file.endsWith('/'));
  require('node:assert/strict').deepEqual(manifest.sort(), entries.sort());
  sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}
fs.writeFileSync(path.join(destination,'SHA256SUMS'), sums.join('\n') + '\n');
console.log(destination, ...sums);
