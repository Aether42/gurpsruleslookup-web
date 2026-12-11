# Look-up counter (optional)

The site works without this. Without it, each visitor sees only **Your most looked-up**, kept in their own browser.
With it, the margin also shows **Most looked-up**: the rules opened most often by everyone.

It is a small [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a [D1](https://developers.cloudflare.com/d1/) database. The free plan covers it comfortably (D1 free: 100,000 writes and 5 million reads a day).
It stores only rule, book, page and a count. No IP addresses, cookies or anything else about visitors.

## Set up

```sh
cd counter
npm install -g wrangler        # or use npx wrangler
wrangler login
wrangler d1 create grl-counter # copy the database_id it prints into wrangler.toml
wrangler d1 execute grl-counter --remote --file=schema.sql
wrangler deploy                # prints the worker URL, e.g. https://grl-counter.<you>.workers.dev
```

Then set `COUNTER_URL` near the "most looked-up rules" section of `index.html` to that URL (no trailing slash) and publish the page.

If the site moves to another address, update `ALLOWED_ORIGINS` in `wrangler.toml` and run `wrangler deploy` again.

## Handy commands

```sh
wrangler d1 execute grl-counter --remote --command "SELECT rule, book, page, n FROM lookups ORDER BY n DESC LIMIT 20"
wrangler d1 execute grl-counter --remote --command "DELETE FROM lookups"   # start counting again
```
