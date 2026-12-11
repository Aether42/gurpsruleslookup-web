// GURPS Rules Lookup: serves the static site and a tiny look-up counter at /api.
//   POST /api/hit   body {"rule","book","page"} (text/plain, from navigator.sendBeacon) -> 204
//   GET  /api/top?period=all|month|week|day&limit=200                                -> [{rule, book, page, n}]
// Counts live in Cloudflare D1 (binding DB). Nothing about the visitor is stored: only rule, book, page
// and a count per day. The page only lists entries that match a record in the rules database, so
// made-up entries sent here never appear on the site.

const MAX_FIELD = 200;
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

const clean = (v) => (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, MAX_FIELD) : '';
const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
const json = (data, extra = {}) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', ...extra } });

async function hit(request, env, ctx) {
  // Only accept look-ups sent from this site.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
  let body;
  try { body = JSON.parse((await request.text()).slice(0, 2000)); } catch { return new Response('Bad JSON', { status: 400 }); }
  const rule = clean(body.rule), book = clean(body.book), page = clean(body.page);
  if (!rule || !book) return new Response('Missing rule or book', { status: 400 });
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
  // Drop the cached top lists so the next page load sees this look-up.
  const site = new URL(request.url).origin;
  ctx.waitUntil(Promise.all(Object.keys(PERIOD_DAYS).map((p) => caches.default.delete(new Request(`${site}/api/top?period=${p}&limit=${TOP_MAX}`)))));
  return new Response(null, { status: 204 });
}

async function top(request, env, ctx) {
  const url = new URL(request.url);
  const period = url.searchParams.get('period') in PERIOD_DAYS ? url.searchParams.get('period') : 'all';
  const limit = Math.min(TOP_MAX, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 10));
  // Each list is cached at the edge briefly so page views do not all hit the database.
  const key = new Request(`${url.origin}/api/top?period=${period}&limit=${limit}`);
  const cache = caches.default;
  const cached = await cache.match(key);
  if (cached) return cached;
  await ensureSchema(env.DB);
  const days = PERIOD_DAYS[period];
  const { results } = days
    ? await env.DB.prepare(`SELECT rule, book, page, SUM(n) AS n FROM daily WHERE day >= ?1
        GROUP BY rule, book, page ORDER BY n DESC LIMIT ?2`).bind(utcDay(Date.now() - (days - 1) * 864e5), limit).all()
    : await env.DB.prepare('SELECT rule, book, page, n FROM lookups ORDER BY n DESC, last_at DESC LIMIT ?1').bind(limit).all();
  // Cache for a minute, but never cache an empty list, so the first look-ups show up right away.
  const res = json(results, { 'Cache-Control': results.length ? 'public, max-age=60' : 'no-store' });
  if (results.length) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      if (!env.DB) return new Response('Counter not configured', { status: 503 });
      try {
        if (pathname === '/api/hit' && request.method === 'POST') return await hit(request, env, ctx);
        if (pathname === '/api/top' && request.method === 'GET') return await top(request, env, ctx);
      } catch (e) {
        console.error('Counter error', e);
        return new Response('Counter error', { status: 500 });
      }
      return new Response('Not found', { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
