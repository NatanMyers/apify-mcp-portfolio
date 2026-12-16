# AGENTS.md — Apify Pure-HTTP MCP Portfolio Context & Operating Guide

This file provides complete context for any fresh Cloud Antigravity session or weekly automation working on `NatanMyers/apify-mcp-portfolio`.

## 1. Mission, Strategy & Constraints
- **Goal:** Build and operate a zero-client, hands-off portfolio of passive Apify Actors exposed natively as **MCP tools** (and **x402** agent-payable tools) on the Apify Store, maximizing recurring monthly net revenue with minimal ongoing maintenance.
- **Technical Mandate:**
  - **Pure-HTTP / lightweight Node.js ONLY** (`fetch`, `cheerio`, `node:dns`, `node:tls`, `apify@^4.0.0`).
  - **NO Playwright / Chromium / residential proxies** — keeps compute costs minimal and net margins ~74%–77%.
  - **Strictly TOS-compliant & zero-PII** — public unauthenticated JSON/SSR/open-data endpoints or deterministic utilities only; never bypass login/CAPTCHA/Cloudflare/Radware; never harvest personal contact emails, phones, or vCard PII.
  - **Store Quality Score & MCP Discovery:** Every Actor must ship with clean typed `.actor/input_schema.json`, `.actor/output_schema.json`, Draft-07 `.actor/dataset_schema.json`, `.actor/pay_per_event.json`, and SEO-targeted `README.md`.
- **Owner Profile & Communication Rules:**
  - Owner is a CS student in Israel (Apify username: `nathanmyers`, profile: `https://apify.com/nathanmyers`, payout rail: **Wise**, Israeli Osek Patur / Osek Zair tax-aware).
  - Keep all user updates **short and direct (2–4 lines)**. Act autonomously; only pause for logins/2FA, secrets/KYC, or breaking schema/delete decisions.

## 2. Repository Architecture & Commands
- **GitHub Repo:** `https://github.com/NatanMyers/apify-mcp-portfolio` (`main` branch)
- **Nightly CI Health Check:** `.github/workflows/health-check.yml` (runs daily at `06:00 UTC` via `npm run install:all`, `typecheck:all`, `build:all`, `test:all`, `smoke:all`).
- **Self-Contained Rule:** Every Actor folder `actors/<name>/` MUST be 100% self-contained (`package.json`, `tsconfig.json`, multi-stage `Dockerfile` on `apify/actor-node:22`, `.actor/`, `src/`, `tests/`, `README.md`) with **zero imports outside its own directory**, because Apify subfolder Docker builds only include `actors/<name>/`.
- **Monorepo Root Scripts** (powered by `scripts/run-all.mjs` & `scripts/smoke-all.mjs`):
  ```bash
  npm run install:all
  npm run typecheck:all
  npm run build:all
  npm run test:all
  npm run smoke:all
  ```

## 3. Current 8 Actors Inventory (as of 2026-12-16)
| # | Slug / Name | Apify ID | Folder | PPE Pricing (`actor-start` + Primary) | Status (2026-12-16) |
|---|---|---|---|---|---|
| 1 | `il-gov-tenders-mcp` | `LGrCOsjRK8Z8gGcU0` | `actors/il-gov-tenders-mcp` | `$0.001` + `tender-record` `$0.002` | **Published** (`https://apify.com/nathanmyers/il-gov-tenders-mcp`) |
| 2 | `web-preflight-mcp` | `tJS3iEpmw3fIQtkHf` | `actors/web-preflight-mcp` | `$0.001` + `url-audited` `$0.005` | **Published** (`https://apify.com/nathanmyers/web-preflight-mcp`) |
| 3 | `public-ats-jobs-mcp` | `YPoevft0OcgrT6m0h` | `actors/public-ats-jobs-mcp` | `$0.001` + `job-record` `$0.001` | **Published** (`https://apify.com/nathanmyers/public-ats-jobs-mcp`) |
| 4 | `il-companies-registry-mcp` | `SxU2Yg0XWTK0pdHjz` | `actors/il-companies-registry-mcp` | `$0.001` + `company-record` `$0.002` | **Published** (`https://apify.com/nathanmyers/il-companies-registry-mcp`) |
| 5 | `us-sec-filings-mcp` | `GA8Xf9WU559SmncmK` | `actors/us-sec-filings-mcp` | `$0.001` + `filing-record` `$0.002` | **Published** (`https://apify.com/nathanmyers/us-sec-filings-mcp`) |
| 6 | `eu-vat-gleif-kyb-mcp` | `MFqdtIE0xawAPNCQl` | `actors/eu-vat-gleif-kyb-mcp` | `$0.001` + `kyb-check` `$0.004` | **Built & Monetized** (queued for 24h publish cap reset) |
| 7 | `us-clinical-trials-mcp` | `fgHpmXVHa3T5Q72f9` | `actors/us-clinical-trials-mcp` | `$0.001` + `study-record` `$0.002` | **Built & Monetized** (queued for 24h publish cap reset) |
| 8 | `domain-dns-ssl-intel-mcp` | `XU5It4kEyP2TNHmFb` | `actors/domain-dns-ssl-intel-mcp` | `$0.001` + `domain-checked` `$0.004` | **Built & Monetized** (queued for 24h publish cap reset) |

## 4. Solved Gotchas (Do Not Repeat These Mistakes)
1. **`dataset_schema.json` Draft-07 Wrapper:** `"fields"` MUST be `{ "$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": { ... } }`. Placing dataset columns like `title` or `description` directly under `"fields"` fails Apify cloud build schema validation.
2. **`apify@4.0.0` `Actor.getInput()` & Exit Handling:** `Actor.getInput()` throws `ActorInputError` (`err.code === 'NOT_FOUND'`) when no input is provided — catch `NOT_FOUND` cleanly and fall back to defaults. Always wrap `main.ts` in `try { ... await Actor.exit(); } catch (err) { log.exception(...); await Actor.fail(...); }` rather than `finally { await Actor.exit(); }`, which swallows uncaught exceptions with exit code `0`.
3. **Local Smoke Storage Env Vars (`crawlee@4.0.1` / `apify@4.0.0`):** Local runs read `CRAWLEE_STORAGE_DIR` and `CRAWLEE_PURGE_ON_START=0` (not `APIFY_LOCAL_STORAGE_DIR`).
4. **No Double-Charging on PPE:** All Actors call `safeCharge('actor-start', 1)` explicitly. Always delete Apify Console's default `apify-actor-start` event when setting up Pay-Per-Event pricing so users are never charged twice on Actor start.
5. **Daily Publication Cap:** Apify enforces a limit of **5 Store publications per 24 hours** (`HTTP 429: daily-publication-limit-exceeded`).
6. **Anti-Bot Walls:** `mr.gov.il` uses Radware/ShieldSquare protection — never scrape it directly; use Israel's BudgetKey Open Data API (`https://next.obudget.org/search/tenders`) and `https://data.gov.il/api/3/action/datastore_search`.
7. **Monorepo Script Runner:** `scripts/run-all.mjs` runs across Windows and Linux without Node `DEP0190` warnings; when adding a new Actor, add its folder slug to `actors` in `scripts/run-all.mjs` and add a live validation entry to `scripts/smoke-all.mjs`.

## 5. Active Next Milestone (Do Not Build New Actors Yet)
- The owner is running a **Deep Research report on Apify Store / MCP Actor opportunities** and will paste it into the cloud session next.
- **Wait for that Deep Research report** before building new Actors or unpublishing/replacing existing ones. Once received:
  1. Audit the current 8 Actors against the Deep Research findings (identify any generic/low-ROI Actors to unpublish/replace, and any high-leverage Store SEO/README/pricing upgrades).
  2. Build, test, smoke-test, push, and publish the top-ranked pure-HTTP MCP opportunities (respecting Apify's 5-publications/24h limit).
- Also ensure Actors #6–#8 (`eu-vat-gleif-kyb-mcp`, `us-clinical-trials-mcp`, `domain-dns-ssl-intel-mcp`) are published once the 24h cap resets (unless superseded by the Deep Research audit).

## 6. Weekly Maintenance Automation Scope (`$APIFY_TOKEN`)
When triggered by the weekly Cloud Automation:
- Query Apify REST API using `$APIFY_TOKEN` for all owned Actors: check 30-day run success rates, failed run error logs, Store Quality Scores, and monthly usage/revenue traction.
- Check recent `.github/workflows/health-check.yml` runs and open GitHub Issues on `NatanMyers/apify-mcp-portfolio`.
- **Routine breakages / non-breaking bugs:** Patch code, run `npm run typecheck:all`, `build:all`, `test:all`, and `smoke:all`, commit & push to `main`, trigger an Apify rebuild, and verify with a test run.
- **Escalation boundary:** Do NOT make breaking schema changes or delete/unpublish Actors automatically — flag breaking upstream schema shifts or zero-traction Actors clearly for user approval.
