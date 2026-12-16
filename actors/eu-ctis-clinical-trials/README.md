# EU Clinical Trials (CTIS) API & Protocol Change Monitor

Query and monitor European Union clinical trials directly from the keyless official **EU Clinical Trials Information System (CTIS)** REST API (`euclinicaltrials.eu`) — engineered for European pharma BI, CRO site-selection teams, and biotech MCP agents (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**).

## Key Capabilities
- **Handles CTIS API Quirks Automatically:** Uses mandatory `POST /ctis-public-api/search`, pre-filters country and date ranges before optional `/retrieve/{ctNumber}` calls, strips multi-language translation bloat, and skips unknown `200 {}` or invalid `400/404` CT numbers cleanly at `$0`.
- **Cross-Referenced & Enriched (`includeFullDetails: true`):** Extracts `nctNumber` (US ClinicalTrials.gov cross-reference), WHO UTN, EudraCT codes, investigational products, orphan drug flags, and per-country recruitment status.
- **Strict Zero-PII Output:** Keeps organization-level sponsor metadata (`businessKey`, `type`, `name`) while stripping investigator/contact names, emails, and phone numbers.
- **Protocol Change Delta Monitor (`onlyNewOrChanged`):** Tracks `ctStatus`, participating member states, `lastPublicationUpdate`, `decisionDateOverall`, and `resultsFirstReceived`, emitting exact `changedFields[]`.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `query` / `condition` / `sponsor` | string | `""` | Search terms (`containAll`), medical condition, or pharma sponsor |
| `countries` | string[] | — | EU/EEA country filter (e.g. `["Germany", "France"]`) |
| `statusCodes` | integer[] | — | CTIS status codes (`2`=Authorised, `4`=Ongoing, `5`=Ended, `8`=Halted) |
| `decisionDateFrom` / `decisionDateTo` | string | — | `YYYY-MM-DD` decision date window |
| `ctNumbers` | string[] | — | Exact CT numbers for direct detail retrieval |
| `includeFullDetails` | boolean | `false` | Fetch `/retrieve/{ctNumber}` for NCT links, products & member-state details |
| `maxResults` | integer | `5` (`{}`) / `25` | Max trials (`1–250`) |
| `onlyNewOrChanged` | boolean | `false` | Emit & bill only new or protocol-changed trials |
| `seenIds` / `stateStoreName` / `stateKey` | — | `"SEEN_STATE"` | Optional delta persistence configuration |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no separate usage fees)
- **`trial-record`:** `$0.007` per trial emitted (`$7.00 / 1,000` trials). **Unknown CT numbers and empty `onlyNewOrChanged` delta runs incur `$0` record charges.**

## n8n / Make / MCP Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~eu-ctis-clinical-trials/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sponsor":"Novartis","countries":["Germany"],"onlyNewOrChanged":true,"stateStoreName":"ctis-novartis-watch","maxResults":20}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/eu-ctis-clinical-trials`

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
