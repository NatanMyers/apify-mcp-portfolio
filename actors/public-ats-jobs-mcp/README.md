# Public ATS Jobs Aggregator (Greenhouse, Lever, Ashby / MCP)

A fast, pure-HTTP Apify Actor and native **MCP tool** (`public-ats-jobs-mcp`) that aggregates live job openings directly from official unauthenticated public JSON endpoints across **Greenhouse**, **Lever**, and **Ashby**.

## Why Use This Actor?
- **Official Public JSON APIs Only:** No brittle HTML scraping, no headless browsers, no logins, and no anti-bot bypass.
- **Auto-Detection:** Pass `greenhouse:stripe`, `lever:palantir`, `ashby:linear`, or even a bare company slug (`linear`) and the Actor probes all 3 ATS endpoints in parallel.
- **Agent & Automation Ready:** Clean normalized output schema with keyword, location, and `remoteOnly` filters, plus optional HTML-stripped job descriptions.
