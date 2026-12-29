const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Accounts = require('./account-server');
const { storeIssue, syncLimit } = require('./js/backup');
const Advisor = require('./advisor-server');

const { config } = require('./config');
const { port: PORT, host: HOST, dbUrl: SB_URL, secretKey: SB_KEY, cloudReady, syncSecret: SECRET } = config;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

/* ---------- PostgREST ---------- */
async function pg(table, opts = {}) {
  const { method = 'GET', query = '', body, prefer } = opts;
  const res = await fetch(`${SB_URL}/rest/v1/${table}${query}`, {
    method, redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: {
      apikey: SB_KEY,
      ...(SB_KEY.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + SB_KEY }),
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (!res.ok) throw new Error('Space storage unavailable');
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

const genCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[crypto.randomInt(chars.length)];
  return s;
};
const validCode = c => typeof c === 'string' && /^[A-Z0-9]{8}$/.test(c);

/* ---------- 成员鉴权 ----------
 * 身份 = 设备 id（不是昵称）：同一空间里两台设备即使昵称相同也互不覆盖。
 * 令牌 = HMAC(空间码 | 设备id | 角色)，密钥只存在于服务端运行时，无需额外数据表。
 * 创建者持 owner 角色，加入者持 member 角色；删除空间仅 owner 可为。
 * 档案主键命名空间 = 设备id~本地档案id，从根本上消除两人同名档案互相覆盖。
 */
// The browser keeps its random seed private. Only the space-specific ID is shared.
const deviceFor = (code, seed) => crypto.createHmac('sha256', SECRET)
  .update('device:' + code + ':' + seed).digest('hex').slice(0, 32);
const NS = '~';
const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sign = (code, device, role) =>
  b64url(crypto.createHmac('sha256', SECRET).update(`${code}|${device}|${role}`).digest());
const validDevice = d => typeof d === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(d);
const validPid = pid => typeof pid === 'string' && pid.length <= 80 &&
  /^[A-Za-z0-9_-]{6,40}~[A-Za-z0-9_.:-]{1,40}$/.test(pid);
const pidOwner = pid => pid.split(NS)[0];

function roleOf(code, device, token) {
  if (!SECRET || !validDevice(device) || typeof token !== 'string' || token.length > 200) return null;
  for (const role of ['owner', 'member']) {
    const a = Buffer.from(sign(code, device, role));
    const b = Buffer.from(token);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return role;
  }
  return null;
}
const auth = (req, code) => {
  const device = req.headers['x-sync-device'];
  const role = roleOf(code, device, req.headers['x-sync-token']);
  return role ? { device, role } : null;
};
const unauth = res => json(res, 401, { error: 'unauthorized', message: '同步令牌缺失或已失效，请重新创建/加入空间' });

async function readBody(req, limit = syncLimit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('请求内容过大。'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  }
  catch { throw Object.assign(new Error('请求格式有误。'), { status: 400 }); }
}
const json = (res, status, obj) => {
  const s = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(s);
};

async function spaceExists(code) {
  const rows = await pg('spaces', { query: `?code=eq.${code}&select=code` });
  return rows && rows.length > 0;
}

/* ---------- API ---------- */
async function handleApi(req, res, url) {
  const p = url.pathname;
  if (req.method !== 'GET') {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if ((origin && origin !== 'https://' + host && origin !== 'http://' + host) ||
        ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) {
      return json(res, 403, { message: '请在本站操作。' });
    }
    if (['POST', 'PUT'].includes(req.method) && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return json(res, 415, { message: '请求应使用 JSON。' });
    }
  }
  if (req.method === 'GET' && p === '/api/ping') return json(res, 200, { ok: true, cloud: cloudReady, sync: 3, accounts: Accounts.ready, ai: Advisor.ready });
  if (p === '/api/pilot') {
    if (!Accounts.allowed('pilot:' + req.socket.remoteAddress, 120, 60000, res)) return json(res, 429, { ok:false });
    return require('./pilot-server').handle(req, res, readBody, json);
  }
  if (p.startsWith('/api/account/')) return Accounts.handle(req, res, p, readBody, json);
  if (p === '/api/plan-advisor' && req.method === 'POST') return Advisor.handle(req, res, readBody, json);
  if (!/^\/api\/(?:spaces(?:\/|$)|join$)/.test(p)) return json(res, 404, { error: 'not-found' });
  if (!cloudReady) return json(res, 503, { error: 'cloud-unavailable', message: '本地离线版不支持云同步，请使用线上版' });
  if (req.method === 'POST' && !Accounts.allowed('spaces:' + req.socket.remoteAddress, 20, 300000, res)) {
    return json(res, 429, { message: '操作过于频繁，请稍后再试。' });
  }
  try {
    if (req.method === 'POST' && p === '/api/spaces') {
      const { nickname, deviceSeed } = await readBody(req, 2048);
      if (typeof deviceSeed !== 'string' || !/^[a-f0-9]{32}$/.test(deviceSeed)) return json(res, 400, { error: 'bad-device' });
      let code = null;
      for (let i = 0; i < 5 && !code; i++) {
        const c = genCode();
        if (!(await spaceExists(c))) code = c;
      }
      if (!code) return json(res, 500, { error: 'code-exhausted' });
      await pg('spaces', { method: 'POST', body: { code, nickname: String(nickname || '').slice(0, 40) }, prefer: 'return=minimal' });
      const deviceId = deviceFor(code, deviceSeed);
      return json(res, 200, { code, deviceId, token: sign(code, deviceId, 'owner'), role: 'owner' });
    }
    if (req.method === 'POST' && p === '/api/join') {
      const { code, deviceSeed } = await readBody(req, 2048);
      if (!validCode(code)) return json(res, 400, { error: 'bad-code' });
      if (typeof deviceSeed !== 'string' || !/^[a-f0-9]{32}$/.test(deviceSeed)) return json(res, 400, { error: 'bad-device' });
      if (!(await spaceExists(code))) return json(res, 404, { error: 'space-not-found' });
      const deviceId = deviceFor(code, deviceSeed);
      return json(res, 200, { code, deviceId, token: sign(code, deviceId, 'member'), role: 'member' });
    }
    const m = p.match(/^\/api\/spaces\/([A-Z0-9]{8})\/profiles(?:\/([^/]+))?$/);
    if (m) {
      const code = m[1], pid = m[2] && decodeURIComponent(m[2]);
      const me = auth(req, code);
      if (!me) return unauth(res);
      if (!(await spaceExists(code))) return json(res, 404, { error: 'space-not-found' });
      if (req.method === 'GET' && !pid) {
        const rows = await pg('profiles', { query: `?space_code=eq.${code}&select=profile_id,name,kind,owner,data,updated_at` });
        /* 旧版无命名空间的档案是两人互相覆盖的产物，不再下发（不删除，仍留在库里） */
        return json(res, 200, { profiles: (rows || []).filter(r => validPid(r.profile_id)) });
      }
      if (req.method === 'PUT' && pid) {
        if (!validPid(pid)) return json(res, 400, { error: 'bad-id' });
        if (pidOwner(pid) !== me.device) return json(res, 403, { error: 'not-your-profile', message: '只能写入自己设备的档案' });
        const b = await readBody(req);
        const issue = storeIssue(b.data);
        if (issue) return json(res, 400, { error: 'bad-data', message: '档案格式有误 · ' + issue });
        const doc = {
          space_code: code, profile_id: pid,
          name: String(b.name || '').slice(0, 60),
          kind: String(b.kind || 'custom').slice(0, 20),
          owner: String(b.owner || '').slice(0, 60),
          data: b.data,
          updated_at: Date.now()
        };
        await pg('profiles', {
          method: 'POST', query: '?on_conflict=space_code,profile_id',
          body: doc, prefer: 'resolution=merge-duplicates,return=minimal'
        });
        return json(res, 200, { ok: true, profile_id: pid, updated_at: doc.updated_at });
      }
    }
    const dm = p.match(/^\/api\/spaces\/([A-Z0-9]{8})$/);
    if (req.method === 'DELETE' && dm) {
      const code = dm[1];
      const me = auth(req, code);
      if (!me) return unauth(res);
      if (me.role !== 'owner') return json(res, 403, { error: 'owner-only', message: '只有空间创建者可以删除整个空间' });
      await pg('profiles', { method: 'DELETE', query: `?space_code=eq.${code}`, prefer: 'return=minimal' });
      await pg('spaces', { method: 'DELETE', query: `?code=eq.${code}`, prefer: 'return=minimal' });
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'not-found' });
  } catch (e) {
    if (e instanceof URIError) return json(res, 400, { error: 'bad-id' });
    if ([400, 413].includes(e.status)) return json(res, e.status, { message: e.message });
    return json(res, 503, { message: '同步服务暂时不可用。' });
  }
}

/* ---------- 静态资源 ---------- */
function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  if (!/^\/(?:index\.html|sw\.js|manifest\.json|js\/[a-zA-Z0-9_-]+\.js|css\/[a-zA-Z0-9_-]+\.css|icons\/[a-zA-Z0-9_-]+\.(?:png|jpg))$/.test(rel)) {
    res.writeHead(404); return res.end();
  }
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404');
    }
    const ext = path.extname(file).toLowerCase();
    /* 离线缓存交给 service worker；HTTP 层不再长缓存，
     * 否则发布新版后浏览器/SW 安装期仍可能拿到旧资源 */
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch { return json(res, 400, { error: 'bad-url' }); }
  if (url.pathname.startsWith('/api/')) {
    res.once('finish', () => {
      if (res.statusCode >= 500) console.warn('API', req.method, res.statusCode);
    });
    try { return await handleApi(req, res, url); }
    catch {
      if (!res.headersSent) return json(res, 500, { message: '服务暂时不可用。' });
      return res.destroy();
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, url);
});
if (require.main === module) {
  server.listen(PORT, HOST, () => console.log('Fit Studio listening on', HOST, server.address().port));
}
module.exports = server;
