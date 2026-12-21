Search, normalize, and monitor European Union clinical trials from the keyless official **EMA Clinical Trials Information System (CTIS)** REST API (`euclinicaltrials.eu`) — engineered for European pharma competitive intelligence, CRO site-selection pipelines, Clay enrichment, and biotech AI agents via MCP.

Runs fast pure-HTTP queries with zero browsers and strict zero-PII sponsor filtering — giving you roughly **1,000 normalized EU CTIS trial lookups per month on Apify's free `$5` plan**.

## How to Use

1. Click **Try for free** to open the pre-filled EU oncology clinical trials query.
2. Filter by keyword (`query`), pharmaceutical sponsor (`sponsor`), medical condition (`condition`), EU/EEA countries (`countries`), status codes (`statusCodes`), decision dates, or exact EU CT numbers (`ctNumbers`).
3. Leave `includeFullDetails: false` for fast summary sweeps, or enable `includeFullDetails: true` to fetch ClinicalTrials.gov `nctNumber` join keys, investigational products, and full member-state recruitment details.
4. Click **Start** to export normalized trials from **Dataset**, inspect free run metrics in **`RUN_SUMMARY`**, or enable `onlyNewOrChanged: true` with `stateStoreName` for scheduled protocol-change alerts.

## Sample Output

```json
{
  "ctNumber": "2026-525995-25-00",
  "ctStatus": 2,
  "ctStatusLabel": "Authorised",
  "shortTitle": "VAYHIT-P",
  "sponsor": "Novartis Pharma AG",
  "nctNumber": "NCT06123456",
  "trialPhase": "Therapeutic exploratory (Phase II)",
  "countries": [
    { "country": "Germany", "statusCode": 2, "statusLabel": "Authorised", "decisionDate": "2026-12-15", "recruitmentStarted": true }
  ],
  "changeType": "new",
  "changedFields": []
}
```

## Pay-Per-Event Pricing & Free Tier

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Unknown `ctNumber` lookups and empty `onlyNewOrChanged` delta runs incur `$0` trial charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `trial-record` *(primary)* | Normalized EU CTIS trial emitted | `$0.005` (`$5/1k`) | `$0.004` (`$4/1k`) | `$0.003` (`$3/1k`) |

- **Monthly `$5` Free Plan Yield:** ~1,000 CTIS trial lookups per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts are gracefully capped at **50 trials per run** without failing runs. Upgrade to any paid Apify plan for up to 200 trials per run.

## Built Around EMA CTIS API Quirks

- **Handles CTIS Protocol Traps Automatically:** Enforces `POST /ctis-public-api/search`, asserts JSON responses (failing loudly instead of silently returning HTML shells), treats HTTP `200 {}` on unknown IDs as `skippedNotFoundCount` (`$0`), pre-filters countries/dates before `/retrieve/{ctNumber}` calls, normalizes search vs. retrieve schemas, and strips ~220 KB multi-language translation bloat.
- **ClinicalTrials.gov Join Key (`nctNumber`):** When `includeFullDetails: true`, extracts `secondaryIdentifyingNumbers.nctNumber`, WHO UTN, EudraCT codes, investigational products, and per-country recruitment status.
- **Strict Zero-PII Filtering:** Retains sponsor entity metadata (`businessKey`, `type`, `name`) while omitting investigator and functional contact emails, phone numbers, and names.
- **Protocol Delta Alerts (`onlyNewOrChanged`):** Diffs `ctStatus`, participating member states, `lastPublicationUpdate`, `decisionDateOverall`, and `resultsFirstReceived`, returning exact `changedFields[]`.

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` API or MCP calls fetch the 5 latest trials in under 3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `query` / `sponsor` / `condition` | `""` | Keyword (`containAll`), pharma sponsor, or medical condition |
| `countries` / `statusCodes` | — | EU/EEA countries and CTIS status codes (`2`=Authorised, `4`=Ongoing, `5`=Ended, `8`=Halted) |
| `decisionDateFrom` / `decisionDateTo` | — | ISO `YYYY-MM-DD` decision date window |
| `ctNumbers` | — | Exact CT numbers for direct retrieval (`1–100`) |
| `includeFullDetails` | `false` | Set `true` for `nctNumber` join keys, products & full country recruitment array (slower) |
| `maxResults` | `5` (`{}`) / `25` | Max trials (`1–200`; Free tier capped at 50/run) |
| `onlyNewOrChanged` / `stateStoreName` | `false` / — | Emit & bill only newly published or protocol-changed trials |

- **Key-Value Store Outputs:** Every run saves a free `RUN_SUMMARY` record (`application/json`) and writes protocol delta baselines to `SEEN_STATE` (plus your named `stateStoreName` when set).
- **Security & Runtime Specs:** Pure-HTTP Node.js 22 (`128–256 MB` RAM), `LIMITED_PERMISSIONS`, zero browsers or proxy overhead.

## Clay, n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/eu-ctis-clinical-trials`
- **Clay.com CRO / Sponsor Enrichment Body:**
```json
{
  "sponsor": "{{Company_Name}}",
  "countries": ["Germany", "France"],
  "includeFullDetails": false,
  "maxResults": 10
}
```
- **Make.com / n8n Synchronous API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~eu-ctis-clinical-trials/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sponsor":"Novartis","countries":["Germany"],"onlyNewOrChanged":true,"stateStoreName":"ctis-novartis-watch","maxResults":20}'
```

## FAQ & Troubleshooting

### Why is `nctNumber` null on fast summary searches?
EMA CTIS only exposes `secondaryIdentifyingNumbers.nctNumber`, full product lists, and detailed member-state recruitment flags on the per-trial `/retrieve/{ctNumber}` endpoint. Set `includeFullDetails: true` whenever you need ClinicalTrials.gov cross-references.

### How do I monitor a sponsor's trials without re-paying for unchanged records?
Set `onlyNewOrChanged: true` and provide a persistent `stateStoreName` (such as `ctis-novartis-watch`). Subsequent scheduled runs emit and bill only newly published trials or trials whose status, member states, or dates changed — returning `$0` on quiet days.

### Am I billed if I pass an invalid or non-existent EU CT number?
No. Unknown CT numbers (where CTIS returns an empty `{}` object) are tracked in `RUN_SUMMARY.skippedNotFoundCount` at `$0` charge.

## More Zero-PII Compliance & B2B Data APIs

| Actor | Best Recurring Use Case | Apify Store URL |
| --- | --- | --- |
| **EU CTIS Clinical Trials API & Change Monitor** | Track EU CTIS sponsors, member states, NCT links & protocol changes | [apify.com/nathanmyers/eu-ctis-clinical-trials](https://apify.com/nathanmyers/eu-ctis-clinical-trials) |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix TRACES NT farm GeoJSON & check Reg. (EU) 2026/2102 CN codes | [apify.com/nathanmyers/eudr-geojson-compliance-validator](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | Daily delta monitor for tenders, sole-source exemptions & contracts | [apify.com/nathanmyers/israel-gov-tenders-api](https://apify.com/nathanmyers/israel-gov-tenders-api) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | Screen Israeli corporations, breaching flags, nonprofits & contractors | [apify.com/nathanmyers/israel-companies-kyb-api](https://apify.com/nathanmyers/israel-companies-kyb-api) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Attribute AWS/GCP/Cloudflare IPs & catch spoofed GPTBot/ClaudeBot hits | [apify.com/nathanmyers/cloud-ai-crawler-ip-lookup](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) |

## Compliance & Accuracy Disclaimer

Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Medicines Agency (EMA) or the European Commission. Always verify outputs against the official EU CTIS portal (euclinicaltrials.eu) before regulatory or clinical decisions.
