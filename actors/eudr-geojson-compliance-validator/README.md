Validate and auto-fix **EUDR TRACES NT GeoJSON geolocation plots** (WGS84 / EPSG:4326) and screen **Harmonized System / Combined Nomenclature (CN) codes** under **Regulation (EU) 2023/1115**, **Regulation (EU) 2025/2650**, **Delegated Regulation (EU) 2026/2102**, and **Implementing Regulation (EU) 2026/1565** ahead of the **December 30, 2026** legal application date (no grace period; fines of at least 4% of EU annual turnover).

Built for EU importers, coffee/cocoa/soy/wood compliance pipelines, n8n/Make automations, and AI agents via MCP. Runs 100% deterministically with zero browsers, zero external AI calls, and strict zero-PII privacy — giving you roughly **200 GeoJSON validations or 1,000 CN code checks per month on Apify's free `$5` plan**.

## How to Use

1. Click **Try for free** to open the pre-filled cocoa farm GeoJSON and Annex I CN code example.
2. Paste your supplier GeoJSON into **GeoJSON Payload** (or supply a batch via `geoJsonList` / `geoJsonUrls`) and add any HS/CN codes in `cnCodes`.
3. Enable **Auto-Fix & Export Clean GeoJSON** (`autoFix: true`) if you want repaired TRACES-ready files saved automatically to Key-Value Store (`FIXED_GEOJSON_*.geojson`).
4. Click **Start** and download your pass/fail verdicts from the **Dataset** tab, inspect the free **`RUN_SUMMARY`** in Key-Value Store, or connect directly to n8n, Make, REST API, or MCP.

## Sample Output (`geojson-validation` + `annex1-cn-check`)

```json
{
  "recordType": "geojson-validation",
  "name": "sample-fixable-ghana-plot.geojson",
  "isValid": false,
  "billable": true,
  "variantChecked": "TypeII",
  "featureCount": 1,
  "errorCount": 2,
  "warningCount": 1,
  "totalComputedHectares": 12.14,
  "autoFixed": true,
  "fixedIsValid": true,
  "fixedKvKey": "FIXED_GEOJSON_2.geojson",
  "countryRiskSummary": [
    { "countryCode": "GH", "riskTier": "standard", "checkRatePercent": 3, "simplifiedDueDiligenceEligible": false, "featureCount": 1 }
  ],
  "verdictReason": "Auto-fixed GeoJSON passes all EC TRACES NT geometry, precision, and property checks."
}
```

## Pay-Per-Event Pricing & Free Tier

Platform compute and storage are **included** (`apify-actor-start` stays `$0.00005` per run and grants 5 seconds of free compute up to 1 GB RAM). **Malformed payloads, invalid CN codes, and unreachable URLs incur `$0` validation charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `geojson-validated` *(primary)* | Validated GeoJSON payload / file | `$0.025` (`$25/1k`) | `$0.020` (`$20/1k`) | `$0.015` (`$15/1k`) |
| `geojson-autofixed` | Cleaned TRACES GeoJSON artifact generated | `$0.015` (`$15/1k`) | `$0.012` (`$12/1k`) | `$0.009` (`$9/1k`) |
| `cn-code-checked` | Valid CN/HS SKU evaluated vs. Annex I | `$0.005` (`$5/1k`) | `$0.004` (`$4/1k`) | `$0.003` (`$3/1k`) |

- **Monthly `$5` Free Plan Yield:** ~200 GeoJSON plot validations (or 1,000 Annex I CN code checks) per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts are gracefully capped at **20 combined GeoJSON/CN items per run** without failing the run. Upgrade to any paid Apify plan for large supplier batch runs.

## Late-2026 EUDR Rules & EC TRACES Geometry Checks

- **EC TRACES NT GeoJSON Spec (API V4 v1.3 / Aug 2026):** Enforces WGS84 `[longitude, latitude]` coordinate order with swapped lat/lon detection, 6-decimal truncation checks (catching vertices that collapse after TRACES rounds coordinates to 6 decimals), `DUPLICATE_PLOT_DETECTED` checks across features, unclosed rings, forbidden holes/doughnuts, self-intersecting rings, strict 4-property metadata (`ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area`), 4-hectare polygon requirement with explicit **cattle establishment Point exemption**, and `25 MB` / 1,000-plot / 10,000-plot ceilings.
- **Optional Auto-Fix Mode (`autoFix: true`) with Immutable Original & Coordinate Diff Audit Trail:** Emits a byte-exact `originalSha256` on every validated payload so verdicts bind to a specific file version. When `autoFix: true` runs, saves the untouched supplier file as `ORIGINAL_GEOJSON_N.geojson` (`originalKvKey`) alongside the repaired `FIXED_GEOJSON_N.geojson` (`fixedKvKey`, `fixedSha256`), plus structured **`autoFixSummary`** and **`coordinateDiffs`** (`before` / `after` coordinates & change reasons) so compliance teams can review mutations with suppliers before TRACES upload.
- **Amended Annex I & Operator Obligations (`cnCodes`):** Implements **Delegated Regulation (EU) 2026/2102** (September 17, 2026 removal of cattle leather/hides `4104` and addition of new Annex I wood/coffee/oilseed entries) and **Implementing Regulation (EU) 2026/1565** across `operator`, `micro_small_primary_operator` (one-time Simplified Declaration + postal address in low-risk countries + TARIC `Y141`), and `downstream_operator` / `trader` roles alongside **Regulation (EU) 2025/1093** country risk benchmarking (`low`, `standard`, `high`).

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` API or MCP calls validate two built-in cocoa/soy sample GeoJSON files plus three CN codes in under 2 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `geoJson` / `geoJsonList` / `geoJsonUrls` | Built-in samples on `{}` | GeoJSON object/string, batch list, or up to 50 public HTTPS URLs |
| `autoFix` | `false` | Repair TRACES precision/ring/winding issues and export `FIXED_GEOJSON_*.geojson` alongside immutable `ORIGINAL_GEOJSON_*.geojson` |
| `stripAltitude` | `true` | Strip Z elevation values from `[lon, lat, z]` vertices during auto-fix |
| `variant` / `commodity` | `"auto"` | TRACES Type I / Type II rules and commodity context (`cattle`, `cocoa`, `coffee`, `oil_palm`, `rubber`, `soya`, `wood`) |
| `cnCodes` | `[]` | List of 4–8 digit HS/CN codes (or detailed exemption objects) |
| `operatorRole` / `operatorSize` | `"operator"` / `"medium_or_large"` | Operator obligation tier under Regulation (EU) 2025/2650 |
| `producerCountry` / `establishedBefore20241231` | — / `true` | ISO2 country risk context and Dec 31, 2024 SME cutoff eligibility |

- **Key-Value Store Outputs:** Every run writes a free `RUN_SUMMARY` record (`application/json`). When `autoFix: true` repairs an invalid payload, the Actor archives both the untouched supplier file (`ORIGINAL_GEOJSON_N.geojson`) and the repaired file (`FIXED_GEOJSON_N.geojson`) with matching `originalSha256` and `fixedSha256` hashes.
- **Security & Runtime Specs:** Pure Node.js 22 (`128–512 MB` RAM), `LIMITED_PERMISSIONS`, zero external AI calls, zero PII stored.

## n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/eudr-geojson-compliance-validator`
- **n8n Verified Node (`@apify/n8n-nodes-apify`):** Select Actor `nathanmyers/eudr-geojson-compliance-validator`, pass `geoJson` and `autoFix: true`, route `isValid === false && fixedIsValid !== true` to supplier rejection Slack/email alerts.
- **Make.com Synchronous Webhook / HTTP Module:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~eudr-geojson-compliance-validator/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"autoFix":true,"commodity":"coffee","cnCodes":["0901","4104","21011100"]}'
```

## FAQ & Troubleshooting

### Why did a valid-looking GeoJSON fail with a 6-decimal truncation error?
EC TRACES NT automatically truncates coordinates to 6 decimal places upon upload, which can collapse closely spaced vertices into duplicate points or self-intersecting rings. Re-run with `autoFix: true` to deduplicate vertices and export a TRACES-safe `FIXED_GEOJSON_*.geojson` file.

### Am I charged if a supplier sends malformed JSON or an invalid CN code?
No. Unparseable GeoJSON payloads, unreachable URLs, and invalid CN codes are reported with clear error reasons at `$0` validation charge.

### How do I run more than 20 plots or CN codes in one batch?
Free-tier accounts are capped at 20 combined items per run so testing never exhausts your quota unexpectedly. Upgrading to any paid Apify plan removes the 20-item per-run cap while keeping platform compute included.

## More Zero-PII Compliance & B2B Data APIs

| Actor | Best Recurring Use Case | Apify Store URL |
| --- | --- | --- |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix TRACES NT farm GeoJSON & check Reg. (EU) 2026/2102 CN codes | [apify.com/nathanmyers/eudr-geojson-compliance-validator](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | Daily delta monitor for tenders, sole-source exemptions & contracts | [apify.com/nathanmyers/israel-gov-tenders-api](https://apify.com/nathanmyers/israel-gov-tenders-api) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | Screen Israeli corporations, breaching flags, nonprofits & contractors | [apify.com/nathanmyers/israel-companies-kyb-api](https://apify.com/nathanmyers/israel-companies-kyb-api) |
| **EU CTIS Clinical Trials API & Change Monitor** | Track EU CTIS sponsors, member states, NCT links & protocol changes | [apify.com/nathanmyers/eu-ctis-clinical-trials](https://apify.com/nathanmyers/eu-ctis-clinical-trials) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Attribute AWS/GCP/Cloudflare IPs & catch spoofed GPTBot/ClaudeBot hits | [apify.com/nathanmyers/cloud-ai-crawler-ip-lookup](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) |

## Compliance & Accuracy Disclaimer

Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.
