// GURPS Rules Lookup: serves the static site and a tiny look-up counter at /api.
//   POST /api/hit   body {"rule","book","page"} (text/plain, from navigator.sendBeacon) -> 204
//   GET  /api/top?period=all|month|week|day&limit=200                                -> [{rule, book, page, n}]
// Counts live in Cloudflare D1 (binding DB). Nothing about the visitor is stored: only rule, book, page
// and a count per day. The page only lists entries that match a record in the rules database, so
// made-up entries sent here never appear on the site.
// Abuse limits: look-ups are rate limited per visitor IP by Workers rate limiting bindings (the IP is only used as
// the limiter's key and is never stored), fields must look like a real rule/book/page, and bodies are size-capped.

const MAX_LEN = { rule: 160, book: 80, page: 12 }; // the longest real values are about 105, 50 and 4 characters
const MAX_BODY = 2000;
const TOP_MAX = 200;
const PERIOD_DAYS = { all: 0, month: 30, week: 7, day: 1 };
const KEEP_DAYS = 400; // per-day rows older than this are pruned; all-time totals are kept separately

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS lookups (rule TEXT NOT NULL, book TEXT NOT NULL, page TEXT NOT NULL,
     n INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (rule, book, page))`,
  `CREATE TABLE IF NOT EXISTS daily (day TEXT NOT NULL, rule TEXT NOT NULL, book TEXT NOT NULL, page TEXT NOT NULL,
     n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, rule, book, page))`,
  `CREATE INDEX IF NOT EXISTS lookups_by_n ON lookups (n DESC)`,
];
let schemaReady = null;
const ensureSchema = (db) => (schemaReady ||= db.batch(SCHEMA.map((q) => db.prepare(q))).catch((e) => { schemaReady = null; throw e; }));

// A field is kept only if it is a short string or number with no control characters; anything else is rejected
// outright (not trimmed to fit), so junk cannot be squeezed into a row.
const clean = (v, max) => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const s = String(v).trim();
  return s.length <= max && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s) ? s : '';
};
const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
// Headers on every /api answer (the static pages get theirs from _headers).
const API_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};
const text = (body, status) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...API_HEADERS } });
const json = (data, extra = {}) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', ...API_HEADERS, ...extra } });
// Rate limiting bindings from wrangler.jsonc. If one is missing (say, in a local dev setup) the check is skipped.
const allowed = async (limiter, key) => !limiter || (await limiter.limit({ key })).success;

async function hit(request, env) {
  // Only accept look-ups sent from this site. Browsers always send Origin with a POST (sendBeacon included);
  // this stops other sites from making their visitors' browsers count look-ups, though a script can still fake it.
  if (request.headers.get('Origin') !== new URL(request.url).origin) return text('Forbidden', 403);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return text('Too large', 413);
  // Per visitor: at most 30 look-ups a minute in all, and the same entry counted at most twice a minute,
  // so one person (or script) cannot quickly pile up counts to push a rule up the "most looked-up" list.
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!(await allowed(env.HIT_LIMIT, ip))) return text('Slow down', 429);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return text('Too large', 413);
    body = JSON.parse(raw);
  } catch { return text('Bad JSON', 400); }
  if (!body || typeof body !== 'object') return text('Bad JSON', 400);
  const rule = clean(body.rule, MAX_LEN.rule), book = clean(body.book, MAX_LEN.book), page = clean(body.page, MAX_LEN.page);
  if (!rule || !book) return text('Missing or invalid rule or book', 400);
  if (!(await allowed(env.SAME_HIT_LIMIT, `${ip}\n${rule}\n${book}\n${page}`))) return text('Already counted', 429);
  const now = Date.now(), day = utcDay(now);
  // Write before answering, so a failure shows up as an error (and in the Worker's logs) instead of vanishing.
  {
    await ensureSchema(env.DB);
    const stmts = [
      env.DB.prepare(`INSERT INTO lookups (rule, book, page, n, last_at) VALUES (?1, ?2, ?3, 1, ?4)
        ON CONFLICT (rule, book, page) DO UPDATE SET n = n + 1, last_at = ?4`).bind(rule, book, page, now),
      env.DB.prepare(`INSERT INTO daily (day, rule, book, page, n) VALUES (?1, ?2, ?3, ?4, 1)
        ON CONFLICT (day, rule, book, page) DO UPDATE SET n = n + 1`).bind(day, rule, book, page),
    ];
    if (Math.random() < 0.01) stmts.push(env.DB.prepare('DELETE FROM daily WHERE day < ?1').bind(utcDay(now - KEEP_DAYS * 864e5)));
    await env.DB.batch(stmts);
  }
  // The cached top lists are not purged here (that let every look-up force fresh database reads); they refresh
  // within a minute, and the visitor's own page already counts their look-up at once.
  return new Response(null, { status: 204, headers: API_HEADERS });
}

async function top(request, env, ctx) {
  const url = new URL(request.url);
  const period = url.searchParams.get('period') in PERIOD_DAYS ? url.searchParams.get('period') : 'all';
  const limit = Math.min(TOP_MAX, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 10));
  // Each list is cached at the edge briefly so page views do not all hit the database.
  const key = new Request(`${url.origin}/api/top?period=${period}&limit=${limit}`);
  const cache = caches.default;
  // Browsers must check back each time (the edge copy below keeps that cheap), so nobody sees a stale list
  // even if the zone's Browser Cache TTL setting would otherwise stretch it to hours.
  const forBrowser = (res) => { const r = new Response(res.body, res); r.headers.set('Cache-Control', 'no-cache'); return r; };
  const cached = await cache.match(key);
  if (cached) return forBrowser(cached);
  await ensureSchema(env.DB);
  const days = PERIOD_DAYS[period];
  const { results } = days
    ? await env.DB.prepare(`SELECT rule, book, page, SUM(n) AS n FROM daily WHERE day >= ?1
        GROUP BY rule, book, page ORDER BY n DESC LIMIT ?2`).bind(utcDay(Date.now() - (days - 1) * 864e5), limit).all()
    : await env.DB.prepare('SELECT rule, book, page, n FROM lookups ORDER BY n DESC, last_at DESC LIMIT ?1').bind(limit).all();
  // Cache for a minute, but never cache an empty list, so the first look-ups show up right away.
  const res = json(results, { 'Cache-Control': results.length ? 'public, max-age=60' : 'no-store' });
  if (results.length) ctx.waitUntil(cache.put(key, res.clone()));
  return results.length ? forBrowser(res) : res;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      if (!env.DB) return text('Counter not configured', 503);
      try {
        if (pathname === '/api/hit' && request.method === 'POST') return await hit(request, env);
        if (pathname === '/api/top' && request.method === 'GET') return await top(request, env, ctx);
      } catch (e) {
        console.error('Counter error', e);
        return text('Counter error', 500);
      }
      return text('Not found', 404);
    }
    return env.ASSETS.fetch(request);
  },
};
