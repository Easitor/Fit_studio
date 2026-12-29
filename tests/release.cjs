'use strict';

const assert = require('node:assert/strict');
const issues = require('../tools/check-release.cjs');
const version = '50';
const placeholders = ['GITHUB_USER', 'REPO_NAME', 'MAINTAINER_EMAIL'].map(name => '<' + name + '>');
const removed = ['CHANGED_FILES', 'OPEN_SOURCE_AUDIT', 'RELEASE_CHECKLIST'].map(name => name + '.md');
const old = ['fitstudio-v', '?v=', '缓存版本 ', 'v'].map(prefix => prefix + (Number(version) - 1));
const lines = [placeholders, removed, old];
assert.deepEqual(issues(lines.map(tokens => tokens.join(' ')).join('\r\n'), version),
  lines.flatMap((tokens, i) => tokens.map(token => [i + 1, token])));
assert.deepEqual(issues('fitstudio-v' + version + ' ?v=' + version + ' /rest/v1 actions/checkout@v4', version), []);
console.log('PASS release markers, removed documents, stale cache versions and clean references');

const guides = new Set(['README.md','docs/a b.md','docs/images/example.png','.env.example']);
const markdown = [
  '[readme](../README.md#heading) [env](../.env.example) ![preview](images/example.png)',
  '[space](a%20b.md) [site](https://example.org) [anchor](#here)',
  '[case](../readme.md) [missing](missing.md) [bad](%zz)',
  '```md','[code](missing-in-example.md)','```'
].join('\r\n');
assert.deepEqual(issues.missingLinks('docs/guide.md',markdown,guides),
  [[3,'../readme.md'],[3,'missing.md'],[3,'%zz']]);
console.log('PASS relative links, exact case, images, anchors and fenced examples');
