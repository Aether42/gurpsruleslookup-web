// Look-up counter for GURPS Rules Lookup: a Cloudflare Worker with a D1 (SQLite) database.
//   POST /hit   body {"rule","book","page"} (sent as text/plain by navigator.sendBeacon) -> 204
//   GET  /top?limit=30                                                                -> [{rule, book, page, n}]
// Nothing about the visitor is stored. The page only shows entries that match a record in the
// rules database, so made-up entries sent here never appear on the site.

const MAX_FIELD = 200;
const TOP_MAX = 50;

function cors(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return {
    ok,
    headers: ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : { Vary: 'Origin' },
  };
}

const clean = (v) => (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, MAX_FIELD) : '';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { ok, headers } = cors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers });

    if (url.pathname === '/hit' && request.method === 'POST') {
      if (!ok) return new Response('Forbidden', { status: 403, headers });
      let body;
      try { body = JSON.parse((await request.text()).slice(0, 2000)); } catch { return new Response('Bad JSON', { status: 400, headers }); }
      const rule = clean(body.rule), book = clean(body.book), page = clean(body.page);
      if (!rule || !book) return new Response('Missing rule or book', { status: 400, headers });
      ctx.waitUntil(env.DB.prepare(
        `INSERT INTO lookups (rule, book, page, n, last_at) VALUES (?1, ?2, ?3, 1, ?4)
         ON CONFLICT (rule, book, page) DO UPDATE SET n = n + 1, last_at = ?4`
      ).bind(rule, book, page, Date.now()).run());
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === '/top' && request.method === 'GET') {
      // Cache the top list at the edge for 5 minutes so page views do not hit the database.
      const cache = caches.default;
      const limit = Math.min(TOP_MAX, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 10));
      const key = new Request(`${url.origin}/top?limit=${limit}`);
      let res = await cache.match(key);
      if (!res) {
        const { results } = await env.DB.prepare('SELECT rule, book, page, n FROM lookups ORDER BY n DESC, last_at DESC LIMIT ?1').bind(limit).all();
        res = new Response(JSON.stringify(results), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } });
        ctx.waitUntil(cache.put(key, res.clone()));
      }
      res = new Response(res.body, res);
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    }

    return new Response('Not found', { status: 404, headers });
  },
};
