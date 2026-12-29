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

// Inline relative file links used by the repository's Markdown guides.
function missingLinks(file, text, files) {
  const missing = [];
  let fence = '';
  text.split(/\r?\n/).forEach((line, i) => {
    const marker = line.match(/^\s*(```|~~~)/)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence === marker) fence = '';
      return;
    }
    if (fence) return;
    for (const [, url] of line.matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(url)) continue;
      const target = url.split(/[?#]/)[0];
      let name;
      try { name = decodeURIComponent(target); }
      catch { missing.push([i + 1, url]); continue; }
      const resolved = path.posix.join(path.posix.dirname(file),name);
      if (!files.has(resolved)) missing.push([i + 1, url]);
    }
  });
  return missing;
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
  const files = new Set();
  const guides = new Map();
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (entry.isSymbolicLink() || skip.has(name.toLowerCase())) continue;
      const file = path.join(dir, name);
      const relative = path.relative(root,file).split(path.sep).join('/');
      if (entry.isFile() && relative === '.env.example') files.add(relative);
      if (/^\.env(?:\.|$)/i.test(name)) continue;
      if (entry.isDirectory()) {
        scan(file);
        continue;
      }
      if (!entry.isFile() || /(?:^fitstudio-|backup|\.sqlite|\.db).*\.json$/i.test(name)) continue;
      files.add(relative);
      if (!special.has(name) && !textFile.test(name)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (/\.md$/i.test(name)) guides.set(relative,content);
      for (const [line, token] of issues(content, version)) {
        console.error(path.relative(root, file) + ':' + line + '  ' + token);
        process.exitCode = 1;
      }
    }
  }
  scan(root);
  for (const [file, content] of guides) {
    for (const [line, target] of missingLinks(file, content, files)) {
      console.error(file + ':' + line + '  Missing file: ' + target);
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) console.log('PASS local links in', guides.size, 'Markdown files');
  if (!process.exitCode) console.log('PASS release references and cache version', version);
}
module.exports = issues;
module.exports.missingLinks = missingLinks;
