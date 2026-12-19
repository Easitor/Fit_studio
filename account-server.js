'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const { config } = require('./config');
const { dbUrl, secretKey, authSecret: secret, remote, localFile, accountsReady: ready } = config;
const lifetime = 30 * 86400;
const cookieName = 'fit_session';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const requests = new Map();
let local;

function allowed(key, maximum, duration, res) {
  const now = Date.now();
  for (const [id, record] of requests) if (record.until <= now) requests.delete(id);
  const record = requests.get(key) || { count: 0, until: now + duration };
  if (record.count >= maximum || (!requests.has(key) && requests.size >= 10000)) {
    res?.setHeader('Retry-After', Math.ceil((record.until - now) / 1000));
    return false;
  }
  record.count++;
  requests.set(key, record);
  return true;
}

async function database(method, query, body) {
  const headers = { apikey: secretKey, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (!secretKey.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + secretKey;
  const response = await fetch(new URL('/rest/v1/fit_accounts' + query, dbUrl), {
    method, headers, redirect: 'error', body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000)
  });
  if (response.status === 409) return [];
  if (!response.ok) throw new Error('account storage unavailable');
  return response.json();
}

function disk() {
  if (!local) {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(localFile);
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS fit_accounts (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 0, document TEXT NOT NULL DEFAULT '{}'
      );`);
    try {
      migrate(db);
      local = db;
    } catch (error) {
      db.close();
      throw error;
    }
  }
  return local;
}
function migrate(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const names = db.prepare('PRAGMA table_info(fit_accounts)').all().map(col => col.name);
    if (!names.includes('sessions')) db.exec("ALTER TABLE fit_accounts ADD COLUMN sessions TEXT NOT NULL DEFAULT '[]'");
    if (!names.includes('auth_version')) db.exec('ALTER TABLE fit_accounts ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0');
    if (!names.includes('recovery_hash')) db.exec('ALTER TABLE fit_accounts ADD COLUMN recovery_hash TEXT');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

async function find(field, value) {
  if (remote) return (await database('GET', `?${field}=eq.${encodeURIComponent(value)}&limit=1`))[0];
  const row = disk().prepare(field === 'email' ? 'SELECT * FROM fit_accounts WHERE email = ?' :
    'SELECT * FROM fit_accounts WHERE id = ?').get(value);
  return row && { ...row, document: JSON.parse(row.document) };
}
async function create(email, password_hash) {
  const id = crypto.randomUUID();
  if (remote) return (await database('POST', '', { id, email, password_hash }))[0];
  const result = disk().prepare('INSERT INTO fit_accounts (id,email,password_hash) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING')
    .run(id, email, password_hash);
  return result.changes ? await find('id', id) : null;
}
async function write({ id, auth_version }, revision, document) {
  if (remote) return (await database('PATCH', `?id=eq.${id}&auth_version=eq.${auth_version}&revision=eq.${revision}`, {
    revision: revision + 1, document
  }))[0];
  const result = disk().prepare('UPDATE fit_accounts SET document=?, revision=revision+1 WHERE id=? AND auth_version=? AND revision=?')
    .run(JSON.stringify(document), id, auth_version, revision);
  return result.changes ? { revision: revision + 1, document } : null;
}


async function updateAuth(row, change) {
  const { id, auth_version } = row;
  if (!Number.isSafeInteger(auth_version)) throw new Error('Account migration required');
  const next = change && {
    password_hash: row.password_hash, recovery_hash: row.recovery_hash, sessions: row.sessions,
    ...change, auth_version: auth_version + 1
  };
  if (remote) {
    const query = '?id=eq.' + id + '&auth_version=eq.' + auth_version;
    return (await database(next ? 'PATCH' : 'DELETE', query, next || undefined)).length === 1;
  }
  const result = next ? disk().prepare(
    'UPDATE fit_accounts SET password_hash=?, recovery_hash=?, sessions=?, auth_version=? WHERE id=? AND auth_version=?'
  ).run(next.password_hash, next.recovery_hash, next.sessions, next.auth_version, id, auth_version) :
    disk().prepare('DELETE FROM fit_accounts WHERE id=? AND auth_version=?').run(id, auth_version);
  return result.changes === 1;
}

async function passwordHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
async function matches(password, stored) {
  const valid = typeof stored === 'string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const salt = valid ? stored.slice(0, 32) : '0'.repeat(32);
  const candidate = await scrypt(password, salt, 64);
  const hash = valid ? Buffer.from(stored.slice(33), 'hex') : Buffer.alloc(64);
  return hash.length === candidate.length && crypto.timingSafeEqual(candidate, hash) && valid;
}
const validPassword = value => typeof value === 'string' && value.length >= 10 && value.length <= 128;
const recoveryHash = value => crypto.createHash('sha256').update(value).digest('hex');
function matchesRecovery(code, stored) {
  if (typeof code !== 'string' || typeof stored !== 'string' || !/^[a-f0-9]{64}$/i.test(stored)) return false;
  return crypto.timingSafeEqual(Buffer.from(recoveryHash(code.trim()), 'hex'), Buffer.from(stored, 'hex'));
}
function active(row) {
  let sessions;
  try { sessions = JSON.parse(row.sessions); } catch { return []; }
  if (!Array.isArray(sessions)) return [];
  const now = Date.now() / 1000;
  return sessions.filter(s => typeof s?.sid === 'string' && uuid.test(s.sid) &&
    Number.isSafeInteger(s.until) && s.until > now);
}
const sign = value => crypto.createHmac('sha256', secret).update('fit-session:' + value).digest('base64url');
async function session(req) {
  if (!ready) return null;
  const token = (req.headers.cookie || '').split(/;\s*/).find(item => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!token) return null;
  const [id, sid, digest, extra] = token.split('.');
  if (extra !== undefined || !uuid.test(id) || !uuid.test(sid) || !/^[A-Za-z0-9_-]{43}$/.test(digest || '')) return null;
  if (!crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(sign(id + '.' + sid)))) return null;
  const row = await find('id', id);
  return row && active(row).some(s => s.sid === sid) ? { row, sid } : null;
}
async function sessionId(req) {
  return (await session(req))?.row.id || null;
}
function setSession(req, res, id, sid) {
  const value = id ? id + '.' + sid : '';
  const devHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
  const secure = !devHost || req.socket.encrypted;
  res.setHeader('Set-Cookie', `${cookieName}=${id ? value + '.' + sign(value) : ''}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${id ? lifetime : 0}${secure ? '; Secure' : ''}`);
}
const publicDoc = row => ({ revision: row.revision, document: row.document });
const profileKey = /^fitstudio_(v1|profiles|data_[a-zA-Z0-9_-]{1,80})$/;
const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

async function handle(req, res, path, readBody, json) {
  if (!ready) return json(res, 503, { message: '个人账号服务尚未配置。' });
  const conflict = () => json(res, 409, { message: '账号状态已变化，请重试。' });
  const denied = () => json(res, 401, { message: '身份验证失败，请检查输入或重新登录。' });
  const limited = () => json(res, 429, { message: '尝试过于频繁，请稍后再试。' });
  try {
    if (req.method === 'POST' && ['/api/account/register', '/api/account/login', '/api/account/reset'].includes(path)) {
      if (!allowed('auth:' + req.socket.remoteAddress, 35, 300000, res)) return limited();
      const { email, password, recoveryCode } = await readBody(req, 8192);
      const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(address) || address.length > 160 ||
          !validPassword(password)) {
        return json(res, 400, { message: '请输入有效的邮箱和 10–128 字符的密码。' });
      }
      if (!allowed('email:' + address, 12, 300000, res)) return limited();
      let row;
      if (path.endsWith('/register')) {
        row = await create(address, await passwordHash(password));
        if (!row) return json(res, 409, { message: '这个邮箱已经注册，请直接登录。' });
      } else {
        row = await find('email', address);
        if (path.endsWith('/reset')) {
          if (!matchesRecovery(recoveryCode, row?.recovery_hash)) return denied();
          if (!await updateAuth(row, { password_hash: await passwordHash(password), recovery_hash: null, sessions: '[]' })) return conflict();
          return json(res, 200, { ok: true });
        }
        if (!await matches(password, row?.password_hash)) return denied();
      }
      const sid = crypto.randomUUID();
      const sessions = active(row).slice(-11);
      sessions.push({ sid, until: Math.floor(Date.now() / 1000) + lifetime });
      if (!await updateAuth(row, { sessions: JSON.stringify(sessions) })) return conflict();
      setSession(req, res, row.id, sid);
      return json(res, 200, { id: row.id, email: row.email, ...publicDoc(row) });
    }

    const current = await session(req);
    if (req.method === 'POST' && path === '/api/account/logout') {
      if (current) {
        const sessions = active(current.row).filter(s => s.sid !== current.sid);
        if (!await updateAuth(current.row, { sessions: JSON.stringify(sessions) })) return conflict();
      }
      setSession(req, res, null);
      return json(res, 200, { ok: true });
    }
    if (!current) return denied();
    const { row: account } = current;
    const { id } = account;
    if (req.method === 'POST' && ['/api/account/recovery', '/api/account/password',
        '/api/account/revoke', '/api/account/delete'].includes(path)) {
      if (!allowed('manage:' + id, 12, 300000, res) ||
          !allowed('manage-ip:' + req.socket.remoteAddress, 35, 300000, res)) return limited();
      const body = await readBody(req, 8192);
      if (body.accountId !== id || !validPassword(body.password) ||
          !await matches(body.password, account.password_hash)) return denied();
      if (path.endsWith('/recovery')) {
        const recoveryCode = crypto.randomBytes(24).toString('base64url');
        const sessions = JSON.stringify(active(account));
        if (!await updateAuth(account, { recovery_hash: recoveryHash(recoveryCode), sessions })) return conflict();
        return json(res, 200, { recoveryCode });
      }
      let changes = { sessions: '[]' };
      if (path.endsWith('/password')) {
        if (!validPassword(body.newPassword)) return json(res, 400, { message: '新密码应为 10–128 字符。' });
        changes = { ...changes, password_hash: await passwordHash(body.newPassword), recovery_hash: null };
      }
      if (path.endsWith('/delete')) {
        if (body.confirm !== 'DELETE') return json(res, 400, { message: '请输入 DELETE 确认注销。' });
        changes = null;
      }
      if (!await updateAuth(account, changes)) return conflict();
      setSession(req, res, null);
      return json(res, 200, { ok: true });
    }
    if (path === '/api/account/data' && req.method === 'GET') {
      return json(res, 200, { id, email: account.email, ...publicDoc(account) });
    }
    if (path === '/api/account/data' && req.method === 'PUT') {
      const { accountId, revision, document } = await readBody(req);
      if (accountId !== id) return json(res, 401, { message: '登录账号已切换，请重新登录。' });
      const registry = document?.fitstudio_profiles;
      if ((registry !== undefined && (!Array.isArray(registry?.list) ||
          registry.list.some(p => !p || typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(p.id) || p.cloud))) ||
          !Number.isSafeInteger(revision) || revision < 0 || !isObject(document) ||
          Object.entries(document).some(([key, value]) => !profileKey.test(key) || !isObject(value))) {
        return json(res, 400, { message: '训练数据格式有误。' });
      }
      const row = await write(account, revision, document);
      return row ? json(res, 200, publicDoc(row)) : json(res, 409, { message: '云端有新改动，即将重新同步。' });
    }
    return json(res, 404, { message: '接口不存在。' });
  } catch (error) {
    return json(res, error.status || 503, { message: error.status ? error.message : '个人账号服务暂时不可用。' });
  }
}

module.exports = { ready, handle, sessionId, allowed, migrate, matches };
