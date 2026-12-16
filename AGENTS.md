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
- **Distribution & Publication Tooling:**
  - `templates/n8n/*.json`: Three import-ready n8n workflow templates (`israel-tenders-daily-slack-alert.json`, `eudr-geojson-supplier-preflight-webhook.json`, `eu-ctis-pharma-pipeline-weekly-monitor.json`).
  - `mcp/server.bundles.json`: Three keyword-optimized vertical bundle definitions targeting `https://mcp.apify.com?tools=...` for official MCP Registry publishing.
  - `scripts/publish-wave2.mjs`: Idempotent Wave-2 publisher that checks `LIMITED_PERMISSIONS`, publishes both Wave-2 Actors (`fgHpmXVHa3T5Q72f9`, `XU5It4kEyP2TNHmFb`), handles HTTP `429` gracefully, and promotes their 6 pre-staged draft Task Examples to `isPublic: true`.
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
All 7 Actors enforce `LIMITED_PERMISSIONS`, `minimalMaxTotalChargeUsd` (`$0.05` EUDR, `$0.02` others), platform usage included (`isPPEPlatformUsagePaidByUser` unset/`false`), `apify-actor-start: $0.00005`, bounded charge caps in `src/billing.ts` (`getRemainingChargeableCount`), and tiered Store discounts (**Bronze `-10%`**, **Silver `-20%`**, **Gold/Platinum/Diamond `-30%`** vs base `FREE` rates):

| # | Slug / Store URL (`actors/<slug>`) | Apify ID | Latest Build, RAM Cap & Cloud `{}` Run | Primary Event & `FREE` Price | Status |
|---|---|---|---|---|---|
| 1 | [`israel-gov-tenders-api`](https://apify.com/nathanmyers/israel-gov-tenders-api) | `LGrCOsjRK8Z8gGcU0` | `0.0.5` · `256–512 MB` · `2.4s` (`25` items) | `tender-record` `$0.006` (`$6/1k`) | **Live on Store (3 Public Tasks)** |
| 2 | [`israel-companies-kyb-api`](https://apify.com/nathanmyers/israel-companies-kyb-api) | `SxU2Yg0XWTK0pdHjz` | `0.0.3` · `256–512 MB` · `1.9s` (`25` items) | `entity-record` `$0.004` (`$4/1k`) | **Live on Store (3 Public Tasks)** |
| 3 | [`eudr-geojson-compliance-validator`](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) | `tJS3iEpmw3fIQtkHf` | `0.0.4` · `256–1024 MB` · `1.9s` (`5` items) | `geojson-validated` `$0.015`, `geojson-autofixed` `$0.010`, `cn-code-checked` `$0.005` | **Live on Store (3 Public Tasks)** |
| 4 | [`cloud-ai-crawler-ip-lookup`](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) | `YPoevft0OcgrT6m0h` | `0.0.4` · `256–512 MB` · `1.6s` (`3` items) | `ip-classified` `$0.003` (`$3/1k`) | **Live on Store (3 Public Tasks)** |
| 5 | [`eu-ctis-clinical-trials`](https://apify.com/nathanmyers/eu-ctis-clinical-trials) | `GA8Xf9WU559SmncmK` | `0.0.3` · `256–512 MB` · `1.7s` (`25` items) | `trial-record` `$0.007` (`$7/1k`) | **Live on Store (3 Public Tasks)** |
| 6 | [`commerce-edi-x12-edifact-api`](https://apify.com/nathanmyers/commerce-edi-x12-edifact-api) | `fgHpmXVHa3T5Q72f9` | `0.0.3` · `256–512 MB` · `1.4s` (`2` items) | `edi-interchange` `$0.008` (`$8/1k`) | **Built, Verified & 3 Draft Tasks Staged — Publish via `scripts/publish-wave2.mjs` after 24h cap resets** |
| 7 | [`sbom-eol-kev-epss-auditor`](https://apify.com/nathanmyers/sbom-eol-kev-epss-auditor) | `XU5It4kEyP2TNHmFb` | `0.0.3` · `256–512 MB` · `2.6s` (`3` items) | `component-audited` `$0.006` (`$6/1k`) | **Built, Verified & 3 Draft Tasks Staged — Publish via `scripts/publish-wave2.mjs` after 24h cap resets** |

*Published Wave-1 Task Examples (`15/15` verified `isPublic: true`, key tasks refreshed after rebuild):*
- `israel-gov-tenders-api`: `il-tenders-cyber-cloud-monitor`, `il-sole-source-exemptions-over-1m-ils`, `il-ministry-of-health-active-tenders`
- `israel-companies-kyb-api`: `il-daily-new-company-incorporations`, `il-amutot-proper-management-kyb`, `il-licensed-contractors-registry-lookup`
- `eudr-geojson-compliance-validator`: `eudr-coffee-cocoa-geojson-preflight`, `eudr-amended-annex1-cn-sku-screener`, `eudr-brazil-soy-cattle-country-risk-check`
- `cloud-ai-crawler-ip-lookup`: `verify-openai-perplexity-googlebot-crawlers`, `bulk-cloud-cdn-ip-attribution`, `soc-siem-bot-defense-ip-triage`
- `eu-ctis-clinical-trials`: `eu-ctis-sponsor-pipeline-monitor`, `eu-ctis-authorised-oncology-trials`, `eu-ctis-germany-france-trial-tracker`

*Staged Wave-2 Draft Task Examples (`6/6` created `isPublic: false` and verified `SUCCEEDED` — auto-published by `scripts/publish-wave2.mjs`):*
- `commerce-edi-x12-edifact-api`: `edi-x12-850-po-to-json-parser`, `edi-x12-997-ack-generator`, `edi-edifact-orders-invoic-translator`
- `sbom-eol-kev-epss-auditor`: `sbom-cyclonedx-kev-epss-cra-audit`, `runtime-eol-nodejs-postgres-python-check`, `spdx-npm-maven-active-exploit-triage`

*(Deleted red-ocean Actors: `web-preflight-mcp`, `public-ats-jobs-mcp`, `us-sec-filings-mcp`, `eu-vat-gleif-kyb-mcp` [`MFqdtIE0xawAPNCQl`], `us-clinical-trials-mcp`, `domain-dns-ssl-intel-mcp`.)*

## 4. Solved Gotchas (Do Not Repeat These Mistakes)
1. **`dataset_schema.json` Draft-07 Wrapper & Views:** `"fields"` MUST be `{ "$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": { ... } }`, and `"views": { "overview": ... }` is required for publishing public Task Examples.
2. **`apify@4.0.0` `Actor.getInput()` & Exit Handling:** `Actor.getInput()` throws `ActorInputError` (`err.code === 'NOT_FOUND'`) when no input is provided — catch `NOT_FOUND` cleanly and fall back to zero-arg defaults. Wrap `main.ts` in `try { ... await Actor.exit(); } catch (err) { log.exception(...); await Actor.fail(...); }`.
3. **Never Import `src/main.ts` in Vitest Tests:** `main.ts` executes top-level `await Actor.init() / Actor.exit()`, causing `process.exit(0)` inside Vitest; extract pure logic into helper modules (e.g. `processor.ts`).
4. **Local Smoke Storage Env Vars (`crawlee@4.0.1` / `apify@4.0.0`):** Local runs read `CRAWLEE_STORAGE_DIR` and `CRAWLEE_PURGE_ON_START=0`.
5. **PPE Pricing & Tiered Discounts via API (`PUT /v2/acts/:id`):** Must keep prior `pricingInfos` entries and include `createdAt` + `startedAt`. Use flat `eventPriceUsd: 0.00005` on `apify-actor-start` and `eventTieredPricingUsd` (`FREE`, `BRONZE`, `SILVER`, `GOLD`, `PLATINUM`, `DIAMOND`) + `minimalMaxTotalChargeUsd` + `isPPEPlatformUsagePaidByUser: false` on custom events; keep `FREE` equal to prior flat rates to avoid 14-day future price-increase notices.
6. **Daily Publication Cap:** Apify enforces **5 new Store publications per 24h** (`HTTP 429: daily-publication-limit-exceeded`). Renaming/repurposing existing `isPublic: true` 0-run slots does NOT hit the cap, while `fgHpmXVHa3T5Q72f9` and `XU5It4kEyP2TNHmFb` publish cleanly via `node scripts/publish-wave2.mjs` after the 24h reset.
7. **`LIMITED_PERMISSIONS` Named KV Store Delta State:** Verified live in Apify Cloud (`2026-12-16`) that owner runs on `israel-gov-tenders-api`, `israel-companies-kyb-api`, and `eu-ctis-clinical-trials` read/write `stateStoreName` named Key-Value Stores under `LIMITED_PERMISSIONS` (`warnings: []`, Run 2 emits `0` items and `0` billed), while `seenIds` + default `SEEN_STATE` remain a zero-permission fallback.
8. **Upstream & Parser Quirks:**
   - `mr.gov.il` uses Radware — use BudgetKey (`next.obudget.org/search/tenders`) & `data.gov.il` CKAN datastores. **BudgetKey fuzzy-fallback quirk:** `/search/tenders` returns up to ~10 low-score (`~3–40`) unrelated fallback rows for non-existent queries; `israel-gov-tenders-api` enforces local query-token relevance filtering (`matchesFilters`) so misses return `0` records (`$0`).
   - `data.gov.il` Contractors Registry (`contractors`) spreads multi-branch classifications across rows sharing `MISPAR_KABLAN`; `israel-companies-kyb-api` aggregates all branches into `contractorDetails.branches[]` and pushes `city` into CKAN search.
   - `mayaapi.tase.co.il` drops connections from datacenter IPs (needs residential/IL proxy — incompatible with pure-HTTP mandate until tested clean).
   - `ec.europa.eu/tools/eudamed/api/...` returns HTTP 429 pointing to SANTE's official Public EUDAMED API (deferred to Wave 3 once SANTE API schema is wired).
   - `euclinicaltrials.eu/ctis-public-api/search` requires `POST` (GET returns 403), ignores unsupported filter keys silently (pre-filter countries/dates from search summaries before `/retrieve`), `/retrieve/{ctNumber}` returns HTTP 200 `{}` on unknown `2099-...` IDs and HTTP 400 on malformed IDs (`skippedNotFoundCount`, unbilled).
   - `api.osv.dev/v1/querybatch` rejects `{ package: { purl }, version }` with HTTP 400 when PURL already carries `@version`; omit top-level `version` when `purl` contains `@version`, decode scoped npm PURLs (`%40scope%2Fpkg`), and cap `endoflife.date` lookups to mapped product slugs only.
   - EUDR late-2026 rules (`eudr-geojson-compliance-validator`): supports Delegated Reg. `(EU) 2026/2102` (105 Annex I entries, HS6/4-digit matching) and Implementing Reg. `(EU) 2026/1565` (`operator`, `micro_small_primary_operator` with one-time Simplified Declaration + postal address in low-risk countries + TARIC `Y141`, `downstream_operator`/`trader` 0-DDS exemption, Art. 8a/15a notes).
   - UN/EDIFACT `UNA:+.? '` service string takes 9 chars total (single `'` segment terminator), requires `?` release-char escaping preserved across segment/element splits, and blocks pipe/BOM-delimited HIPAA PHI sets (`837/835/270/...`) upfront.
9. **Wave 3 Verified Backlog (Pure-HTTP):** EU EUDAMED via official SANTE API, US CRE Site Due Diligence (Census + FEMA + HUD + EPA), US Commercial Utility/EV Screener (OpenEI + NREL), US Effective Import Duty (Census + USITC + CBP CROSS), EU TARIC + EBTI (once CIRCABC/TARIC XML endpoint confirmed).

## 5. Weekly Maintenance Automation Scope (`$APIFY_TOKEN`)
When triggered by weekly Cloud Automation:
- Query Apify REST API using `$APIFY_TOKEN` for all owned Actors: check 30-day runs, errors, Quality Scores, and revenue traction.
- Run `node scripts/publish-wave2.mjs` to publish Wave-2 Actors (`fgHpmXVHa3T5Q72f9` `commerce-edi-x12-edifact-api`, `XU5It4kEyP2TNHmFb` `sbom-eol-kev-epss-auditor`) and their 6 Task Examples if still `isPublic: false` after the 24h cap resets.
- Check recent `.github/workflows/health-check.yml` runs and open GitHub Issues.
- Patch routine upstream breakages, run `typecheck:all`, `build:all`, `test:all`, `smoke:all`, push to `main`, trigger Apify rebuild, and verify with a test run.
