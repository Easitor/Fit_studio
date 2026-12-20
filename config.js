'use strict';

function httpsEndpoint(value) {
  if (!value) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Expected an HTTPS service URL without credentials, query or fragment');
  }
  return url.href.replace(/\/+$/, '');
}

function loadConfig(env) {
  const port = Number(env.PORT || 8081);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');
  const dbUrl = httpsEndpoint(env.SUPABASE_URL);
  const secretKey = env.FIT_SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  const localFile = env.FIT_ACCOUNT_FILE;
  const authSecret = env.FIT_AUTH_SECRET;
  const syncSecret = env.SYNC_SECRET;
  const apiKey = env.FIT_AI_API_KEY || env.OPENAI_API_KEY;
  const limit = env.FIT_AI_MAX_CALLS_24H ?? '100';
  if (!/^\d+$/.test(limit) || !Number.isSafeInteger(Number(limit))) throw new Error('Invalid FIT_AI_MAX_CALLS_24H');
  const remote = Boolean(dbUrl && secretKey);
  if (remote && localFile) throw new Error('Select one account store: SQLite or Supabase');
  const keys = [authSecret, syncSecret].filter(Boolean);
  if (keys.some(key => key.trim().length < 32 || [secretKey, env.SUPABASE_ANON_KEY, apiKey].includes(key)) ||
      new Set(keys).size !== keys.length) throw new Error('Use independent signing secrets of at least 32 characters');
  return Object.freeze({
    port, host: env.HOST || '127.0.0.1', dbUrl, secretKey, remote, localFile, authSecret, syncSecret,
    cloudReady: Boolean(remote && syncSecret),
    accountsReady: Boolean(authSecret && (remote || localFile)),
    apiKey, aiMaxCalls: Number(limit), model: env.FIT_AI_MODEL || 'gpt-4.1-mini',
    baseUrl: httpsEndpoint(env.FIT_AI_BASE_URL || 'https://api.openai.com/v1')
  });
}

module.exports = { config: loadConfig(process.env), loadConfig };
