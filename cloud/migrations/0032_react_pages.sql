-- Pages as React drew them. Drawing a page with Next.js costs more processing time than Cloudflare's free plan
-- gives each request, so a page is drawn once and kept until what it is made of changes: the hash is taken
-- from everything the page shows, and a row is only used when the hash still matches.
CREATE TABLE react_pages (
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  hash TEXT NOT NULL,
  html TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (site_id, path)
);
