'use strict';

const { createHash } = require('node:crypto');
const day = () => Math.floor((Date.now() + 8 * 3600000) / 86400000);

// One row per consenting browser. No account, exercise or client date is accepted.
function createPilot(file, today = day) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS pilot (
      id TEXT PRIMARY KEY, joined INTEGER NOT NULL, started INTEGER DEFAULT 0,
      firstSet INTEGER, returned INTEGER DEFAULT 0
    )`);
  const purge = () => db.prepare('DELETE FROM pilot WHERE joined <= ?').run(today() - 45);
  function summary() {
    purge();
    const stats = db.prepare(`SELECT count(*) joined, count(*) FILTER (WHERE started=1) started,
      count(firstSet) firstSets, count(*) FILTER (WHERE firstSet <= ?) eligible,
      count(*) FILTER (WHERE firstSet <= ? AND returned=1) revisited FROM pilot`).get(today() - 14, today() - 14);
    // Avoid individually identifiable follow-up results in very small cohorts.
    if (stats.eligible < 5) stats.revisited = null;
    return { ...stats, retention: stats.revisited === null ? null : stats.revisited / stats.eligible };
  }
  function record({ token, event, ...extra }) {
    if (Object.keys(extra).length || typeof token !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token) ||
        !['join','start','set','visit','leave'].includes(event)) return 400;
    const id = createHash('sha256').update(token).digest('hex');
    const d = today();
    purge();
    if (event === 'leave') {
      db.prepare('DELETE FROM pilot WHERE id=?').run(id);
      return 200;
    }
    if (event === 'join') {
      db.prepare('INSERT OR IGNORE INTO pilot(id,joined) SELECT ?,? WHERE (SELECT count(*) FROM pilot)<200').run(id,d);
      return db.prepare('SELECT 1 FROM pilot WHERE id=?').get(id) ? 200 : 429;
    }
    const row = db.prepare('SELECT joined,firstSet FROM pilot WHERE id=?').get(id);
    if (!row) return 410;
    if (row.firstSet === null && d < row.joined + 7 && (event === 'start' || event === 'set')) {
      db.prepare('UPDATE pilot SET started=1, firstSet=? WHERE id=?').run(event === 'set' ? d : null, id);
    }
    if (row.firstSet !== null && d >= row.firstSet + 7 && d < row.firstSet + 14) {
      db.prepare('UPDATE pilot SET returned=1 WHERE id=?').run(id);
    }
    return 200;
  }
  return { record, summary, purge, close: () => db.close() };
}

let pilot;
async function handle(req, res, readBody, json) {
  const file = process.env.FIT_PILOT_FILE || (process.env.WEBSITE_SITE_NAME === 'easitor-fit-studio' && '/home/data/fit-studio-pilot.sqlite');
  if (!file) return json(res, 404, { error: 'disabled' });
  try {
    if (!pilot) {
      if (file !== ':memory:') require('node:fs').mkdirSync(require('node:path').dirname(file), { recursive:true });
      pilot = createPilot(file);
      setInterval(() => { try { pilot.purge(); } catch { /* retry on next access */ } }, 3600000).unref();
    }
    if (req.method === 'GET') return json(res, 200, pilot.summary());
    if (req.method !== 'POST') return json(res, 405, { error:'method' });
    const status = pilot.record(await readBody(req, 256));
    return json(res, status, { ok: status === 200 });
  } catch (err) {
    return json(res, [400,413].includes(err.status) ? err.status : 503, { ok:false });
  }
}

module.exports = { createPilot, handle };
