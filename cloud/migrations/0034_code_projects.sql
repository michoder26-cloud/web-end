-- Code projects (React, Next.js) that an AI sent through the MCP. They wait here until the owner opens the link,
-- because only a browser can turn them into pages (public/build-room.js). Old ones are cleared as new ones arrive.
CREATE TABLE code_projects (
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  files TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
