'use strict';

const fs = require('node:fs');
const { parseArgs } = require('node:util');
const Backup = require('../js/backup.js');
const usage = 'node tools/export-sets.cjs BACKUP.json [--profile ID] [--out FILE.csv]';

function convert(input, profile) {
  const backup = Backup.normalizeBackup(input);
  if (backup?.app !== 'fit-studio' || Backup.backupIssue(backup)) throw new Error('invalid backup');
  const local = backup.profiles.list.filter(Backup.validProfile);
  if (profile === undefined && local.length !== 1) throw new Error('choose profile');
  const id = profile ?? local[0].id;
  if (!local.some(p => p.id === id) || !Object.hasOwn(backup.data, id)) throw new Error('missing profile');
  return Backup.setsCSV(backup.data[id]);
}

if (require.main === module) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { profile: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean' } }
    });
    if (values.help) console.log(usage);
    else {
      if (positionals.length !== 1) throw new Error('usage');
      const input = JSON.parse(fs.readFileSync(positionals[0], 'utf8').replace(/^\uFEFF/, ''));
      const csv = convert(input, values.profile);
      if (values.out === undefined) process.stdout.write(csv);
      else fs.writeFileSync(values.out, csv, { flag: 'wx', mode: 0o600 });
    }
  } catch (error) {
    const reason = error.code === 'EEXIST' ? 'Output exists. Choose a new file.' :
      error.message === 'choose profile' ? 'Multiple profiles. Specify --profile ID.' :
      'Cannot export. Check backup format, local profile ID and file permissions.';
    console.error(reason + '\n' + usage);
    process.exitCode = 1;
  }
}

module.exports = convert;
