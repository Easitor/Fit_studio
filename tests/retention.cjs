'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createPilot } = require('../pilot-server');

module.exports = function () {
  let d = 100;
  const pilot = createPilot(':memory:', () => d);
  const ids = Array.from({ length:6 }, () => randomUUID());
  const send = (i, event) => pilot.record({ token: ids[i], event });
  assert.equal(send(0,'set'), 410);
  assert.equal(pilot.record({ token:ids[0], event:'join', weight:80 }), 400);
  assert.equal(pilot.record({ token:'bad', event:'join' }), 400);
  for (const i of ids.keys()) {
    assert.equal(send(i,'join'), 200);
    send(i,'join');
    send(i,'start');
  }
  d++;
  for (let i=0; i<5; i++) send(i,'set');
  d = 107;
  send(5,'set'); // late activation
  send(0,'visit'); // D6
  d++;
  send(1,'visit'); send(1,'visit');
  d = 114;
  send(2,'visit');
  assert.deepEqual(pilot.summary(), {joined:6,started:6,firstSets:5,eligible:0,revisited:null,retention:null});
  d++;
  send(3,'visit'); // D14
  assert.deepEqual(pilot.summary(), {joined:6,started:6,firstSets:5,eligible:5,revisited:2,retention:0.4});
  send(1,'leave');
  assert.equal(send(1,'visit'), 410);
  assert.equal(pilot.summary().retention, null);
  d = 145;
  assert.equal(pilot.summary().joined, 0);
  pilot.close();
  console.log('PASS consent, idempotency, D7-13, maturity, minimum cohort, withdrawal and expiry');
};
