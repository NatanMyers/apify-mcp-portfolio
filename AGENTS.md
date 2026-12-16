# AGENTS.md — Apify Pure-HTTP MCP Portfolio Context & Operating Guide

This file provides complete context for any fresh Cloud Antigravity session or weekly automation working on `NatanMyers/apify-mcp-portfolio`.

## 1. Mission, Strategy & Constraints
- **Goal:** Build and operate a zero-client, hands-off portfolio of passive Apify Actors exposed natively as **MCP tools** (and **x402** agent-payable tools) on the Apify Store, maximizing recurring monthly net revenue (`~79%` net margins on `256 MB` HTTP runs) with minimal ongoing maintenance.
- **Technical Mandate:**
  - **Pure-HTTP / deterministic Node.js 22 ONLY** (`fetch`, `node:dns`, `node:tls`, `apify@^4.0.0`).
  - **NO Playwright / Chromium / residential proxies.**
  - **Strictly TOS-compliant & zero-PII** — public unauthenticated JSON/open-data endpoints or deterministic utilities only; never bypass login/CAPTCHA/Cloudflare/Radware; never emit personal contact emails, phones, employee lists, street/house addresses, or log caller IPs; explicitly reject HIPAA PHI EDI sets (`837/835/270/271/...`).
  - **Store SEO & Agent-Readiness Standards:**
    - **No `-mcp` in Store slugs or titles** (`https://mcp.apify.com` exposes every public Actor automatically; keep slugs buyer-intent focused).
    - **Zero `required` fields** in `.actor/input_schema.json` — every Actor must pass empty `{}` runs in `<15s` at `256 MB` RAM so daily Apify QA and empty-body MCP tool calls always succeed.
    - **Synthetic `apify-actor-start` (`$0.00005`) + Honest Billing:** Keep Apify's synthetic `apify-actor-start` active (grants 5 seconds of free compute up to 1 GB RAM) and NEVER call `safeCharge('actor-start', 1)` in code. Charge primary/secondary events only on valid delivered outputs (zero charge on empty `onlyNew` delta runs, unknown IDs, HIPAA-blocked documents, or malformed inputs). Emit a free `RUN_SUMMARY` record to the default Key-Value Store on every run.
    - **`LIMITED_PERMISSIONS` on every Actor** so x402 / AGI prepaid autonomous-agent payments work without manual account-wide approval.
    - **Draft-07 `.actor/dataset_schema.json` + `views.overview`** on every Actor for Store preview and Task Examples.
    - **Stateful `onlyNew` delta monitoring** on registry/feed Actors (safe under `LIMITED_PERMISSIONS`, never overwriting a clean baseline on partial upstream errors).
- **Owner Profile & Autonomy Rules:**
  - Owner is a CS student in Israel (Apify username: `nathanmyers`, profile: `https://apify.com/nathanmyers`, payout rail: **Wise**, Israeli Osek Patur / Osek Zair tax-aware).
  - **Full Portfolio Autonomy:** Keep, cut, unpublish, rename, upgrade, build, and publish whatever maximizes recurring Store net revenue autonomously.
  - Keep all user updates **short and direct (2–3 lines max)**. Only pause for logins/2FA, KYC, or broken secrets.

## 2. Repository Architecture & Commands
- **GitHub Repo:** `https://github.com/NatanMyers/apify-mcp-portfolio` (`main` branch)
- **Nightly CI Health Check:** `.github/workflows/health-check.yml` (runs daily at `06:00 UTC` via `npm run install:all`, `typecheck:all`, `build:all`, `test:all`, `smoke:all`).
- **Self-Contained Rule:** Every Actor folder `actors/<name>/` MUST be 100% self-contained (`package.json`, `tsconfig.json`, multi-stage `Dockerfile` on `apify/actor-node:22`, `.actor/`, `src/`, `tests/`, `README.md`) with **zero imports outside its own directory**.
- **Monorepo Root Scripts** (powered by `scripts/run-all.mjs` & `scripts/smoke-all.mjs`):
  ```bash
  npm run install:all
  npm run typecheck:all
  npm run build:all
  npm run test:all
  npm run smoke:all
  ```

## 3. Pivoted 7-Actor Portfolio Inventory (2026-12-16)
| # | Slug / Folder (`actors/<slug>`) | Apify ID | Primary Event & Price | Status |
|---|---|---|---|---|
| 1 | `israel-gov-tenders-api` | `LGrCOsjRK8Z8gGcU0` | `tender-record` `$0.006` (`$6/1k`) | **Live Upgrade Pending Deploy** |
| 2 | `israel-companies-kyb-api` | `SxU2Yg0XWTK0pdHjz` | `entity-record` `$0.004` (`$4/1k`) | **Live Upgrade Pending Deploy** |
| 3 | `eudr-geojson-compliance-validator` | `tJS3iEpmw3fIQtkHf` | `geojson-validated` `$0.015`, `geojson-autofixed` `$0.010`, `cn-code-checked` `$0.005` | **Live Wave 1 Pending Deploy** |
| 4 | `cloud-ai-crawler-ip-lookup` | `YPoevft0OcgrT6m0h` | `ip-classified` `$0.003` (`$3/1k`) | **Live Wave 1 Pending Deploy** |
| 5 | `eu-ctis-clinical-trials` | `GA8Xf9WU559SmncmK` | `trial-record` `$0.007` (`$7/1k`) | **Live Wave 1 Pending Deploy** |
| 6 | `commerce-edi-x12-edifact-api` | `fgHpmXVHa3T5Q72f9` | `edi-interchange` `$0.008` (`$8/1k`) | **Wave 2 Built (Publish after 24h cap reset)** |
| 7 | `sbom-eol-kev-epss-auditor` | `XU5It4kEyP2TNHmFb` | `component-audited` `$0.006` (`$6/1k`) | **Wave 2 Built (Publish after 24h cap reset)** |

*(Deleted red-ocean Actors: `web-preflight-mcp`, `public-ats-jobs-mcp`, `us-sec-filings-mcp`, `eu-vat-gleif-kyb-mcp` [`MFqdtIE0xawAPNCQl`], `us-clinical-trials-mcp`, `domain-dns-ssl-intel-mcp`.)*

## 4. Solved Gotchas (Do Not Repeat These Mistakes)
1. **`dataset_schema.json` Draft-07 Wrapper & Views:** `"fields"` MUST be `{ "$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": { ... } }`, and `"views": { "overview": ... }` is required for publishing public Task Examples.
2. **`apify@4.0.0` `Actor.getInput()` & Exit Handling:** `Actor.getInput()` throws `ActorInputError` (`err.code === 'NOT_FOUND'`) when no input is provided — catch `NOT_FOUND` cleanly and fall back to zero-arg defaults. Wrap `main.ts` in `try { ... await Actor.exit(); } catch (err) { log.exception(...); await Actor.fail(...); }`.
3. **Never Import `src/main.ts` in Vitest Tests:** `main.ts` executes top-level `await Actor.init() / Actor.exit()`, causing `process.exit(0)` inside Vitest; extract pure logic into helper modules (e.g. `processor.ts`).
4. **Local Smoke Storage Env Vars (`crawlee@4.0.1` / `apify@4.0.0`):** Local runs read `CRAWLEE_STORAGE_DIR` and `CRAWLEE_PURGE_ON_START=0`.
5. **PPE Pricing Update via API (`PUT /v2/acts/:id`):** Must keep prior `pricingInfos` entries and include `createdAt` + `startedAt` on each pricing record (`apify-actor-start` `$0.00005` + custom events).
6. **Daily Publication Cap:** Apify enforces **5 new Store publications per 24h** (`HTTP 429: daily-publication-limit-exceeded`). Renaming/repurposing existing `isPublic: true` 0-run slots does NOT hit the cap, while `fgHpmXVHa3T5Q72f9` and `XU5It4kEyP2TNHmFb` publish after the 24h reset.
7. **Upstream Endpoint Quirks:**
   - `mr.gov.il` uses Radware — use BudgetKey (`next.obudget.org/search/tenders`) & `data.gov.il` CKAN datastores.
   - `mayaapi.tase.co.il` drops connections from datacenter IPs (needs residential/IL proxy — incompatible with pure-HTTP mandate until tested clean).
   - `ec.europa.eu/tools/eudamed/api/...` returns HTTP 429 pointing to SANTE's official Public EUDAMED API (deferred to Wave 3 once SANTE API schema is wired).
   - `euclinicaltrials.eu/ctis-public-api/search` requires `POST` (GET returns 403), ignores unsupported filter keys silently (apply country/date filtering locally), and `/retrieve/{ctNumber}` returns HTTP 200 `{}` on unknown IDs.
8. **Wave 3 Verified Backlog (Pure-HTTP):** EU EUDAMED via official SANTE API, US CRE Site Due Diligence (Census + FEMA + HUD + EPA), US Commercial Utility/EV Screener (OpenEI + NREL), US Effective Import Duty (Census + USITC + CBP CROSS), EU TARIC + EBTI (once CIRCABC/TARIC XML endpoint confirmed).

## 5. Weekly Maintenance Automation Scope (`$APIFY_TOKEN`)
When triggered by weekly Cloud Automation:
- Query Apify REST API using `$APIFY_TOKEN` for all owned Actors: check 30-day runs, errors, Quality Scores, and revenue traction.
- Publish `fgHpmXVHa3T5Q72f9` and `XU5It4kEyP2TNHmFb` if still `isPublic: false` after the 24h cap resets.
- Check recent `.github/workflows/health-check.yml` runs and open GitHub Issues.
- Patch routine upstream breakages, run `typecheck:all`, `build:all`, `test:all`, `smoke:all`, push to `main`, trigger Apify rebuild, and verify with a test run.
