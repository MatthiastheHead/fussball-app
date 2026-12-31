const ROSTER_KEYS = ['training', 'checklists', 'teamGenerator', 'squads'];
const DEFAULT_ORIGINS = new Set([
  'https://squad.kopf.uk', 'https://fussball-app.vercel.app',
  'https://fussball-app-matthias-projects-aba497c7.vercel.app',
  'https://fussball-app-git-main-matthias-projects-aba497c7.vercel.app',
]);
const isAllowedOrigin = (origin, env = process.env) => {
  if (origin === undefined) return true; // CLI/hosting health checks; authentication still applies.
  if (typeof origin !== 'string' || origin === 'null') return false;
  if (DEFAULT_ORIGINS.has(origin)) return true;
  if (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):(5173|4173)$/.test(origin)) return true;
  return String(env.CORS_ALLOWED_ORIGINS || '').split(',').map(v => v.trim()).filter(Boolean).includes(origin);
};
const publicGet = new Set(['/', '/health', '/__health', '/favicon.ico', '/lineup-show/status']);
const publicPost = new Set([
  '/auth/login', '/auth/logout', '/auth/recover-password', '/auth/recover-matthias', '/auth/password-reset-requests',
  '/lineup-show/login', '/lineup-show/mood', '/lineup-show/session', '/lineup-show/answer',
  '/lineup-show/reveal', '/lineup-show/lineup', '/lineup-show/team-feedback', '/lineup-show/lineup-feedback',
]);
function isPublicEndpoint(method, path) {
  path = (String(path || '/').toLowerCase().replace(/\/+$/, '') || '/');
  return (method === 'GET' || method === 'HEAD') ? publicGet.has(path) : method === 'POST' && publicPost.has(path);
}
const hasRosterAccess = auth => Boolean(auth && (auth.isAdmin || ROSTER_KEYS.some(key => auth.permissions?.[key] !== false)));
const normalizeAccount = value => String(value || '').normalize('NFKC').trim().toLowerCase();
const clientIp = req => String(req.ip || req.socket?.remoteAddress || 'unknown');
const SECURITY_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
});
// Token bucket with bounded memory. Independent keys are used for IP and identity.
function createRateLimiter(capacity, windowMs, maxKeys = 10000, clock = Date.now) {
  const buckets = new Map(), fraction = capacity / windowMs;
  let lastPrune = 0;
  return {
    take(key) {
      const now = clock();
      if (now - lastPrune >= windowMs || buckets.size >= maxKeys) {
        for (const [k, v] of buckets) if (now - v.at >= windowMs) buckets.delete(k);
        lastPrune = now;
      }
      let row = buckets.get(key);
      if (!row) {
        if (buckets.size >= maxKeys) return false;
        row = { tokens: capacity, at: now };
      }
      row.tokens = Math.min(capacity, row.tokens + Math.max(0, now - row.at) * fraction);
      row.at = now;
      if (row.tokens < 1) { buckets.set(key, row); return false; }
      row.tokens--;
      buckets.set(key, row);
      return true;
    },
  };
}
module.exports = { isAllowedOrigin, isPublicEndpoint, hasRosterAccess, normalizeAccount, clientIp, createRateLimiter, SECURITY_HEADERS };
