# Apify Pure-HTTP Actors & MCP Portfolio

A monorepo of self-contained, TOS-compliant, zero-PII, pure-HTTP TypeScript Apify Actors designed for low compute cost, Pay-Per-Event (PPE) monetization, and automatic exposure as native **MCP tools** on the Apify Store.

## Included Actors

1. **[`actors/il-gov-tenders-mcp`](./actors/il-gov-tenders-mcp/README.md)** — **Israel Government Tenders & Exemptions (Open Data / MCP)**
   - Queries live Israeli government tenders, central procurement tenders, and exemptions via the public BudgetKey Open Data API (`next.obudget.org`).
   - Strictly strips any contact PII (`contact`, `contact_email`) and normalizes deadlines, volumes, and publishers.
2. **[`actors/web-preflight-mcp`](./actors/web-preflight-mcp/README.md)** — **Web Preflight Audit (Tech, Pixels, Accessibility, Robots, Pricing)**
   - Pure-HTTP HTML/header analyzer using `cheerio` (zero headless browser overhead) with built-in SSRF protection.
   - Extracts CMS/frameworks, pre-consent tracking scripts, static accessibility basics, `robots.txt` / `sitemap.xml` / `llms.txt` readiness, and pricing mentions.
3. **[`actors/public-ats-jobs-mcp`](./actors/public-ats-jobs-mcp/README.md)** — **Public ATS Jobs Aggregator (Greenhouse, Lever, Ashby)**
   - Queries official unauthenticated public JSON job-board APIs across Greenhouse, Lever, and Ashby, with auto-detection for bare company slugs and keyword/remote filtering.

## Monorepo Commands

```bash
npm run install:all
npm run typecheck:all
npm run build:all
npm run test:all
npm run smoke:all
```

Every directory inside `actors/` is 100% self-contained (`package.json`, `Dockerfile`, `.actor/`, `src/`, `tests/`) so Apify can build each Actor directly from its subfolder on GitHub. See [DEPLOY_CHECKLIST.md](./DEPLOY_CHECKLIST.md) for the one-time GitHub + Apify publish steps.
