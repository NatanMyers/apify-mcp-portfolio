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
- **Owner Profile, Communication & Autonomy Rules:**
  - Owner is a CS student in Israel (Apify username: `nathanmyers`, profile: `https://apify.com/nathanmyers`, payout rail: **Wise**, Israeli Osek Patur / Osek Zair tax-aware).
  - **Communication Preference:** Write concise, plain-English updates from a business-owner perspective—prioritize revenue/growth impact, current status, and anything genuinely needing a manual click; skip technical details unless they directly affect a business decision. Keep final audit replies concise (<10 lines max).
  - **Full Portfolio Autonomy:** Keep, cut, unpublish, rename, upgrade, build, and publish whatever maximizes recurring Store net revenue autonomously. Only pause for logins/2FA, KYC, or broken secrets.

## 2. Repository Architecture & Commands
- **GitHub Repo:** `https://github.com/NatanMyers/apify-mcp-portfolio` (`main` branch, public MIT companion integration repository; keep Actor source code private on Apify Store).
- **Automated Audits & Health CI:**
  - `.github/workflows/health-check.yml`: Runs daily at `06:00 UTC` via `npm run install:all`, `typecheck:all`, `build:all`, `test:all`, `smoke:all`.
  - `.github/workflows/daily-portfolio-audit.yml` (`scripts/daily-portfolio-audit.mjs`): Runs daily at `05:00 UTC` (`~$0.09/mo`) verifying empty-body `POST /v2/acts/:id/runs` returns HTTP `201`, prefill runs succeed `<120s` with `>=1` row, `60s`-settled `chargedEventCounts[primaryEvent] >= 1`, live upstream HTTP canaries, optional MCP `tools/list` (`CHECK_MCP=1`), and opens/updates a deduplicated `actor-failure` GitHub Issue on failure.
- **Distribution & Publication Tooling:**
  - `templates/n8n/*.json`: Creator Hub-grade n8n templates using verified `@apify/n8n-nodes-apify.apify` nodes (`01-eudr-geojson-gate.json`, `02-eu-cra-sbom-kev-alerts.json`, `03-israel-gov-tenders-digest.json`).
  - `templates/make/README.md` & `templates/clay/README.md`: Copy-paste synchronous Make & Clay enrichment blueprints with `{{AFFILIATE_FPR}}` referral placeholders (`scripts/stamp-affiliate.mjs` stamps `?fpr=<code>` cleanly once FirstPromoter approves).
  - `mcp-registry/*.server.json` & `glama.json`: Six per-vertical Official MCP Registry `server.json` manifests (schema `2025-12-11`, keyword-rich `name` fields targeting `https://mcp.apify.com?tools=...`); publish via `mcp-publisher validate` then `mcp-publisher publish` (never pass `--dry-run`, and keep `.mcpregistry_*_token` in `.gitignore`).
  - `scripts/publish-wave2.mjs` & `scripts/verify-store-visibility.mjs`: Wave-2 auto-publisher (handles HTTP `429` daily 5-publish cap + publishes pre-staged Tasks) and post-KYC Store/MCP visibility checker (`GET /v2/store?username=nathanmyers&responseFormat=agent`).
- **Self-Contained Rule:** Every Actor folder `actors/<name>/` MUST be 100% self-contained (`package.json`, `tsconfig.json`, multi-stage `Dockerfile` on `apify/actor-node:22`, `.actor/`, `src/`, `tests/`, `README.md`) with **zero imports outside its own directory**.
- **Monorepo Root Scripts** (powered by `scripts/run-all.mjs` & `scripts/smoke-all.mjs`):
  ```bash
  npm run install:all
  npm run typecheck:all
  npm run build:all
  npm run test:all
  npm run smoke:all
  ```

## 3. Permanent Playbook Standards (Every Current & Future Actor)
1. **Architecture, Memory & Permissions:** Pure-HTTP, deterministic, zero-PII Node.js 22 ONLY (zero embedded LLM calls to avoid EU AI Act Section 6 provider/deployer warranties). Always enforce `actorPermissionLevel: "LIMITED_PERMISSIONS"` and `apify >= 3.4.4`. Never call `GET /v2/users/me` inside an Actor (HTTP 403 under Limited Permissions); read paying status strictly via `Actor.configuration.userIsPaying` in `apify@^4.0.0` (`APIFY_USER_IS_PAYING`). Pin `.actor/actor.json` RAM to `"minMemoryMbytes": 128`, `"defaultMemoryMbytes": 256`, `"maxMemoryMbytes": 256` (`512` max only for `<=25 MB` file/GeoJSON parsers) and wire `"changelog": "./CHANGELOG.md"`.
2. **MCP Schema & Agent-Readiness Contract:** Zero `required` arrays in `input_schema.json` (define both `default` and `prefill`, plus fast live-data fallback inside `main.ts` so empty-body `POST /v2/acts/:id/runs` returns HTTP `201`). Write every numeric bound, ceiling, and cost/speed trade-off inside field `description` prose (Apify MCP strips JSON Schema `minimum`/`maximum`). Prefer `enum` over open codes and default expensive enrichments to `false`. Declare `output_schema.json` and `dataset_schema.json` (`<64 KB`, camelCase fields, `["type", "null"]` unions on every nullable property) and run schema validation before every build.
3. **PPE Pricing, Free Caps & Billing Safety:** Keep platform usage included (`isPPEPlatformUsagePaidByUser: false`), `apify-actor-start: $0.00005` enabled (5s free compute), and `apify-default-dataset-item` absent/deleted when using custom primary events. Set `FREE === BRONZE`, `SILVER -20%`, and `GOLD/PLATINUM/DIAMOND -35% to -40%` max (Apify pays promotional-credit runs at the lowest configured tier). Lock `minimalMaxTotalChargeUsd` (`$0.01–$0.05`) while zero paying users exist (editing after first paying user triggers a 14-day/monthly lockout). Clamp loops via `ChargingManager.calculateMaxEventChargeCountWithinLimit(event)` before upstream fetches; call `Actor.pushData()` BEFORE `Actor.charge()`; break on `eventChargeLimitReached`; charge `$0` on upstream errors or zero-match misses. Clamp free-tier runs (`userIsPaying === false`) gracefully via `Actor.setStatusMessage(...)` without throwing errors. Defer multi-tenant Server Actor mode until an Actor exceeds `$200/mo` single-lookup paid revenue.
4. **Reliability, Store SEO & Legal Hygiene:** `prefill` must succeed `<30s` with `>=1` row; assert HTTP JSON content-types/schema canaries and throw loudly on soft-blocks or unresolved 429/5xx. Mirror verbatim B2B terminology across `title` (`40–50` chars), `seoTitle` (`40–50` chars), `seoDescription` (`140–156` chars), schemas, and `README.md` (H2/H3 headings only; first screen covers value, sample output, exact pricing, `$5` free yield; cross-links all 7 Store Actors; excludes off-platform upsells; includes compliance disclaimer + `"Source: data.gov.il"` on IL open-data Actors). Answer public Issues within 14 days, Apify inquiries within 3 business days, and maintain Wise/PayPal payouts (`$20` min) inside Days 11–14 to avoid 12-month forfeiture.

## 4. Pivoted 7-Actor Portfolio Inventory (2026-12-16)
All 7 Actors enforce `LIMITED_PERMISSIONS`, `minimalMaxTotalChargeUsd` (`$0.01–$0.05`), platform usage included, `apify-actor-start: $0.00005`, bounded `ChargingManager` caps, `FREE === BRONZE` pricing, `SILVER -20%`, `GOLD/PLATINUM/DIAMOND -35% to -40%`:

| # | Slug / Store URL (`actors/<slug>`) | Apify ID | Latest Build & RAM Cap | Primary Event & `FREE/BRONZE` -> `GOLD` | Status |
|---|---|---|---|---|---|
| 1 | [`israel-gov-tenders-api`](https://apify.com/nathanmyers/israel-gov-tenders-api) | `LGrCOsjRK8Z8gGcU0` | `0.0.8` · `128–256 MB` | `tender-record` `$0.004 -> $0.0025` (`minMax $0.02`, free cap `50`) | **Live on Store (Default Search + 7 FAQ Tasks)** |
| 2 | [`israel-companies-kyb-api`](https://apify.com/nathanmyers/israel-companies-kyb-api) | `SxU2Yg0XWTK0pdHjz` | `0.0.6` · `128–256 MB` | `entity-record` `$0.010 -> $0.006` (`minMax $0.02`, free cap `25`) | **Live on Store (Default Search + 7 FAQ Tasks)** |
| 3 | [`eudr-geojson-compliance-validator`](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) | `tJS3iEpmw3fIQtkHf` | `0.0.7` · `128–512 MB` | `geojson-validated` `$0.025 -> $0.015`, `autofixed` `$0.015 -> $0.009`, `cn` `$0.005 -> $0.003` (`minMax $0.05`, free cap `20`) | **Live on Store (Default Search + 7 FAQ Tasks)** |
| 4 | [`cloud-ai-crawler-ip-lookup`](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) | `YPoevft0OcgrT6m0h` | `0.0.6` · `128–256 MB` | `ip-classified` `$0.002 -> $0.0012` (`minMax $0.01`, free cap `200`) | **Live on Store (Default Search + 7 FAQ Tasks)** |
| 5 | [`eu-ctis-clinical-trials`](https://apify.com/nathanmyers/eu-ctis-clinical-trials) | `GA8Xf9WU559SmncmK` | `0.0.6` · `128–256 MB` | `trial-record` `$0.005 -> $0.003` (`minMax $0.02`, free cap `50`) | **Live on Store (Default Search + 7 FAQ Tasks)** |
| 6 | [`commerce-edi-x12-edifact-api`](https://apify.com/nathanmyers/commerce-edi-x12-edifact-api) | `fgHpmXVHa3T5Q72f9` | `0.0.5` · `128–256 MB` | `edi-interchange` `$0.008 -> $0.005` (`minMax $0.02`, free cap `50`) | **Private / Held (5-Actor/mo Store cap; 3 Draft FAQ Tasks Staged)** |
| 7 | [`sbom-eol-kev-epss-auditor`](https://apify.com/nathanmyers/sbom-eol-kev-epss-auditor) | `XU5It4kEyP2TNHmFb` | `0.0.4` · `128–256 MB` | `component-audited` `$0.008 -> $0.005` (`minMax $0.05`, free cap `25`) | **Private / Held (5-Actor/mo Store cap; 3 Draft FAQ Tasks Staged)** |

*Published Wave-1 Task Examples (`35/35` verified `isPublic: true` — 7 per live Actor):*
- `israel-gov-tenders-api`: `il-tenders-cyber-cloud-monitor`, `il-sole-source-exemptions-over-1m-ils`, `il-ministry-of-health-active-tenders`, `il-construction-infrastructure-tenders`, `il-software-ai-gov-tenders`, `il-ministry-of-finance-exemptions`, `il-open-active-gov-tenders-feed`
- `israel-companies-kyb-api`: `il-daily-new-company-incorporations`, `il-amutot-proper-management-kyb`, `il-licensed-contractors-registry-lookup`, `il-violating-company-status-check`, `il-tel-aviv-active-companies-search`, `il-construction-contractors-by-city`, `il-nonprofits-amutot-directory-search`
- `eudr-geojson-compliance-validator`: `eudr-coffee-cocoa-geojson-preflight`, `eudr-amended-annex1-cn-sku-screener`, `eudr-brazil-soy-cattle-country-risk-check`, `eudr-timber-wood-geojson-validator`, `eudr-palm-oil-rubber-geojson-autofix`, `eudr-downstream-trader-dds-checker`, `eudr-cattle-leather-annex1-checker`
- `cloud-ai-crawler-ip-lookup`: `verify-openai-perplexity-googlebot-crawlers`, `bulk-cloud-cdn-ip-attribution`, `soc-siem-bot-defense-ip-triage`, `verify-anthropic-claudebot-ip-spoofing`, `verify-googlebot-bingbot-applebot-ips`, `detect-aws-gcp-oracle-cloud-ips`, `verify-cloudflare-fastly-cdn-ips`
- `eu-ctis-clinical-trials`: `eu-ctis-sponsor-pipeline-monitor`, `eu-ctis-authorised-oncology-trials`, `eu-ctis-germany-france-trial-tracker`, `eu-ctis-phase3-recruiting-trials`, `eu-ctis-rare-disease-orphan-trials`, `eu-ctis-nct-cross-reference-lookup`, `eu-ctis-spain-italy-trial-tracker`

*Staged Wave-2 Draft Task Examples (`6/6` created `isPublic: false` and verified `SUCCEEDED` — auto-published by `scripts/publish-wave2.mjs`):*
- `commerce-edi-x12-edifact-api`: `edi-x12-850-po-to-json-parser`, `edi-x12-997-ack-generator`, `edi-edifact-orders-invoic-translator`
- `sbom-eol-kev-epss-auditor`: `sbom-cyclonedx-kev-epss-cra-audit`, `runtime-eol-nodejs-postgres-python-check`, `spdx-npm-maven-active-exploit-triage`

*(Deleted red-ocean Actors: `web-preflight-mcp`, `public-ats-jobs-mcp`, `us-sec-filings-mcp`, `eu-vat-gleif-kyb-mcp` [`MFqdtIE0xawAPNCQl`], `us-clinical-trials-mcp`, `domain-dns-ssl-intel-mcp`.)*

## 5. Solved Gotchas (Do Not Repeat These Mistakes)
1. **`dataset_schema.json` Draft-07 Wrapper & Views:** `"fields"` MUST be `{ "$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": { ... } }`, and `"views": { "overview": ... }` is required for publishing public Task Examples; every nullable property must declare explicit `["type", "null"]` unions.
2. **`apify@4.0.0` `Actor.getInput()` & Exit Handling:** `Actor.getInput()` throws `ActorInputError` (`err.code === 'NOT_FOUND'`) when no input is provided — catch `NOT_FOUND` cleanly and fall back to zero-arg defaults. Wrap `main.ts` in `try { ... await Actor.exit(); } catch (err) { log.exception(...); await Actor.fail(...); }`.
3. **Never Import `src/main.ts` in Vitest Tests:** `main.ts` executes top-level `await Actor.init() / Actor.exit()`, causing `process.exit(0)` inside Vitest; extract pure logic into helper modules (e.g. `processor.ts`).
4. **Local Smoke Storage Env Vars (`crawlee@4.0.1` / `apify@4.0.0`):** Local runs read `CRAWLEE_STORAGE_DIR` and `CRAWLEE_PURGE_ON_START=0`.
5. **PPE Pricing & Tiered Discounts via API (`PUT /v2/acts/:id`):** Must keep prior `pricingInfos` entries and include `createdAt` + `startedAt`. Use flat `eventPriceUsd: 0.00005` on `apify-actor-start` and `eventTieredPricingUsd` (`FREE === BRONZE`, `SILVER -20%`, `GOLD/PLATINUM/DIAMOND -35% to -40%`) + `minimalMaxTotalChargeUsd` + `isPPEPlatformUsagePaidByUser: false` on custom events while zero paying users exist (note owner billing verification checks `chargedEventCounts[primaryEvent]` after settlement, NOT `eventUsage`).
6. **KYC & Daily Publication Gates:** While KYC is pending, unverified accounts stay excluded from default `GET /v2/store` (`includeUnrunnableActors=false`); verify visibility with `node scripts/verify-store-visibility.mjs` post-KYC. Apify also enforces **5 new Store publications per 24h** (`HTTP 429`), handled idempotently by `node scripts/publish-wave2.mjs`.
7. **`LIMITED_PERMISSIONS` Named KV Store Delta State:** Verified live in Apify Cloud (`2026-12-16`) that owner runs on `israel-gov-tenders-api`, `israel-companies-kyb-api`, and `eu-ctis-clinical-trials` read/write `stateStoreName` named Key-Value Stores under `LIMITED_PERMISSIONS` (`warnings: []`, Run 2 emits `0` items and `0` billed), while `seenIds` + default `SEEN_STATE` remain a zero-permission fallback.
8. **Upstream & Parser Quirks:**
   - `mr.gov.il` uses Radware — use BudgetKey (`next.obudget.org/search/tenders`) & `data.gov.il` CKAN datastores. **BudgetKey fuzzy-fallback quirk:** `/search/tenders` returns up to ~10 low-score (`~3–40`) unrelated fallback rows for non-existent queries; `israel-gov-tenders-api` enforces local query-token relevance filtering (`matchesFilters`) so misses return `0` records (`$0`).
   - `data.gov.il` Contractors Registry (`contractors`) spreads multi-branch classifications across rows sharing `MISPAR_KABLAN`; `israel-companies-kyb-api` aggregates all branches into `contractorDetails.branches[]`, pushes `city` into CKAN search, and dynamically resolves CKAN UUIDs via `package_show` on HTTP 404.
   - `euclinicaltrials.eu/ctis-public-api/search` requires `POST` (GET returns 403), ignores unsupported filter keys silently (pre-filter countries/dates from search summaries before `/retrieve`), `/retrieve/{ctNumber}` returns HTTP 200 `{}` on unknown `2099-...` IDs and HTTP 400 on malformed IDs (`skippedNotFoundCount`, unbilled).
   - `api.osv.dev/v1/querybatch` rejects `{ package: { purl }, version }` with HTTP 400 when PURL already carries `@version`; omit top-level `version` when `purl` contains `@version`, decode scoped npm PURLs (`%40scope%2Fpkg`), cap `endoflife.date` lookups to mapped product slugs, batch EPSS URLs `<=1800` chars, and sort CISA KEV hits first with EU CRA Art. 14 flags.
   - EUDR late-2026 rules (`eudr-geojson-compliance-validator`): supports Delegated Reg. `(EU) 2026/2102` (105 Annex I entries, HS6/4-digit matching) and Implementing Reg. `(EU) 2026/1565` (`operator`, `micro_small_primary_operator` with one-time Simplified Declaration + postal address in low-risk countries + TARIC `Y141`, `downstream_operator`/`trader` 0-DDS exemption, duplicate-plot warnings, Art. 8a/15a notes).
   - UN/EDIFACT `UNA:+.? '` service string takes 9 chars total (single `'` segment terminator), requires `?` release-char escaping preserved across segment/element splits, and blocks pipe/BOM-delimited HIPAA PHI sets (`837/835/270/...`) upfront.
   - `cloud-ai-crawler-ip-lookup` fetches live feeds including AWS, GCP, Oracle, Cloudflare, Fastly, DigitalOcean, Linode, OpenAI (`gptbot`, `searchbot`, `chatgpt-user`, `adsbot`), Anthropic (`claude.com/crawling/bots.json`), Perplexity, Googlebot, Bingbot, and Applebot (records missing feeds in `sourcesNotLoaded` without failing runs).
9. **Wave 3 Verified Backlog (Post-KYC Only):** EU EUDAMED via official SANTE API, US CRE Site Due Diligence (Census + FEMA + HUD + EPA), US Commercial Utility/EV Screener (OpenEI + NREL), US Effective Import Duty (Census + USITC + CBP CROSS), EU TARIC + EBTI.

## 6. Weekly Maintenance Automation Scope (`$APIFY_TOKEN`)
When triggered by weekly Cloud Automation:
- Query Apify REST API using `$APIFY_TOKEN` for all owned Actors: check 30-day runs, errors, Quality Scores, Store visibility (`verify-store-visibility.mjs`), and revenue traction.
- Run `node scripts/publish-wave2.mjs` to publish Wave-2 Actors (`fgHpmXVHa3T5Q72f9` `commerce-edi-x12-edifact-api`, `XU5It4kEyP2TNHmFb` `sbom-eol-kev-epss-auditor`) and their 6 Task Examples if still `isPublic: false` after the 24h cap resets.
- Check recent `.github/workflows/daily-portfolio-audit.yml` & `health-check.yml` runs and open GitHub Issues (respond within 14 days).
- Patch routine upstream breakages, run `typecheck:all`, `build:all`, `test:all`, `smoke:all`, push to `main`, trigger Apify rebuild, and verify `chargedEventCounts[primaryEvent]` with `node scripts/daily-portfolio-audit.mjs`.
