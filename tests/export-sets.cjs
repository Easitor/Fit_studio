'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const convert = require('../tools/export-sets.cjs');
const sample = require('../examples/training.json');

module.exports = function () {
  const header = 'date,exercise_id,set_index,weight_kg,amount,unit,rpe\r\n';
  const expected = header + '2026-01-05,goblet-squat,1,12.5,8,reps,7\r\n' +
    '2026-01-05,goblet-squat,2,12.5,6,reps,\r\n2026-01-05,plank,1,0,25,seconds,\r\n';
  assert.equal(convert(sample), expected);
  const multi = structuredClone(sample);
  multi.profiles.list.push({id:'other',name:'Private'}, {id:'peer',name:'Peer',cloud:true});
  multi.data.other = { logs: [{ d:'2024-02-29', id:'walk', r:4, pain:true, uid:'private' }] };
  multi.data.peer = multi.data.other;
  assert.throws(() => convert(multi), /choose profile/);
  assert.throws(() => convert(multi,'peer'), /missing profile/);
  assert.equal(convert(multi,'sample'), expected);
  const legacy = {app:'fitstudio',entries:[{profile:multi.profiles.list[1],data:multi.data.other}]};
  assert.equal(convert(legacy), header + '2024-02-29,walk,1,,4,,\r\n');
  const log = multi.data.other.logs[0];
  log.sets = [];
  assert.equal(convert(legacy), header);
  log.sets = [{r:2,unit:'米'}, {r:5,unit:'次/侧'}];
  assert.match(convert(legacy), /meters,\r\n.*reps_per_side,/);
  for (const id of ['-1+2','=1','broken,field','private\ntext']) {
    log.id = id;
    assert.throws(() => convert(legacy));
  }
  const run = (...args) => spawnSync(process.execPath, ['tools/export-sets.cjs', ...args], {encoding:'utf8'});
  const result = run('examples/training.json');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  const original = fs.readFileSync('examples/training.json','utf8');
  const collision = run('examples/training.json','--out','examples/training.json');
  assert.match(collision.stderr,/Output exists/);
  assert.equal(collision.status, 1);
  assert.equal(fs.readFileSync('examples/training.json','utf8'), original);
  console.log('PASS private CSV export, units, legacy records, profile isolation and CLI output protection');
};
