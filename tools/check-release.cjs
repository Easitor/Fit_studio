'use strict';

const fs = require('node:fs');
const path = require('node:path');

function issues(text, version) {
  const found = [];
  const markers = /<(?:GITHUB_USER|REPO_NAME|MAINTAINER_EMAIL)>|(?:CHANGED_FILES|OPEN_SOURCE_AUDIT|RELEASE_CHECKLIST)\.md/gi;
  const caches = /(?:fitstudio-v|\?v=|缓存(?:版本)?\s*v?|\bv(?=\d{2,}\b(?!\.\d)))(\d+)\b/gi;
  text.split(/\r?\n/).forEach((line, i) => {
    for (const [token] of line.matchAll(markers)) found.push([i + 1, token]);
    for (const [token, value] of line.matchAll(caches)) {
      if (value !== version) found.push([i + 1, token]);
    }
  });
  return found;
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const version = source.match(/\bconst\s+CACHE\s*=\s*['"]fitstudio-v(\d+)['"]/)?.[1];
  if (!version) throw new Error('无法从 sw.js 读取缓存版本');
  const textFile = /\.(?:md|txt|html|css|[cm]?js|json|sql|ya?ml)$/i;
  const special = new Set(['Dockerfile', 'LICENSE', '.gitignore', '.gitattributes', '.dockerignore']);
  const skip = new Set(['.git', 'node_modules', 'coverage', 'dist', 'test-results', 'playwright-report',
    'data', 'private', 'backup', 'backups', '.idea', '.vscode']);
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (entry.isSymbolicLink() || skip.has(name.toLowerCase()) || /^\.env(?:\.|$)/i.test(name)) continue;
      const file = path.join(dir, name);
      if (entry.isDirectory()) {
        scan(file);
        continue;
      }
      if (!entry.isFile() || /(?:^fitstudio-|backup|\.sqlite|\.db).*\.json$/i.test(name)) continue;
      if (!special.has(name) && !textFile.test(name)) continue;
      for (const [line, token] of issues(fs.readFileSync(file, 'utf8'), version)) {
        console.error(path.relative(root, file) + ':' + line + '  ' + token);
        process.exitCode = 1;
      }
    }
  }
  scan(root);
  if (!process.exitCode) console.log('PASS release references and cache version', version);
}
module.exports = issues;
