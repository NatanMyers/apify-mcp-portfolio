# Israel Government Tenders, Exemptions & Contracts API (מכרזים ופטורים)

Monitor and search Israeli government procurement notices — **office tenders (מכרז משרדי)**, **central procurement tenders (מכרז מרכזי)**, **sole-source exemptions (פטור ממכרז)**, **contract award volumes**, and **winning supplier ח.פ. IDs** — via BudgetKey Open Data (`next.obudget.org`).

Built in pure-HTTP Node.js (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**, zero browser/proxy overhead) for scheduled **n8n / Make / Slack bid alerts** and **MCP / x402** AI agents.

## What Sets This Apart
- **Sole-Source Exemptions & Contract Awards:** Unlike `mr.gov.il`-only scrapers, pulls BudgetKey enriched fields (`regulation`, `exemptionReason`, `approvingLevel`, `contractVolume`, `contractExecuted`, and winning supplier `awardees[].entityId` ח.פ.).
- **Smart Ministry & Supplier Query Pushdown:** Searching by `publisher` or `awardeeEntityId` without `query` pushes straight to BudgetKey search before local exact filtering for high recall.
- **Stateful `onlyNew` Delta Monitoring:** Schedule daily runs and emit (and pay for) only genuinely **new** or **status/volume-updated** tenders and exemptions — **zero record charges on empty delta runs**.
- **Strict Zero-PII & Empty-Input Safe:** Strips personal contact fields (`contact`, `contact_email`) and works out of the box with `{}` (`<3s`).

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `query` | string | `""` | Hebrew or English keywords (e.g. `סייבר`, `ענן`, `תוכנה`, `בינוי`) |
| `tenderTypes` | string[] | `["office","central","exemptions"]` | `office`, `central`, `exemptions` |
| `includeExemptions` | boolean | `true` | Guarantee sole-source exemptions (`פטור ממכרז`) are included |
| `publisher` | string | — | Ministry/agency filter (`משרד הבריאות`, `משרד האוצר`) |
| `awardeeEntityId` | string | — | Filter by winning supplier ח.פ. / עמותה ID |
| `activeOnly` | boolean | `false` | Only open tenders whose `claimDate` or `endDate` >= today |
| `publishedSince` | string | — | Minimum publication date (`YYYY-MM-DD`) |
| `minVolumeIls` | number | — | Minimum reported tender or contract value in ILS (₪) |
| `maxResults` | integer | `10` (`{}`) / `25` | Maximum records to return (`1–500`) |
| `onlyNew` | boolean | `false` | Emit & bill only new or changed notices vs. `seenIds` / `stateStoreName` |
| `seenIds` | string[] | — | Optional prior notice keys from n8n/Make |
| `stateStoreName` | string | — | Optional Apify Key-Value Store name for cross-run delta baseline |
| `stateKey` | string | `"SEEN_STATE"` | Key name in `stateStoreName` / default KV store |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute up to 1 GB RAM; platform compute/proxy usage is NOT billed separately)
- **`tender-record`:** `$0.006` per normalized notice emitted (`$6.00 / 1,000` notices). **Empty `onlyNew` delta runs and zero-match searches incur `$0` record charges.**

## n8n / Make / REST Integration
Call synchronously and get dataset items directly:
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~israel-gov-tenders-api/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query":"סייבר","onlyNew":true,"stateStoreName":"il-cyber-tenders","maxResults":25}'
```
MCP Server tool URL: `https://mcp.apify.com?tools=nathanmyers/israel-gov-tenders-api`

## Sample Output
```json
{
  "publicationId": 4000618729,
  "tenderId": "9-2026",
  "tenderType": "exemptions",
  "tenderTypeHe": "פטור ממכרז",
  "pageTitle": "משרד האוצר: פטור ממכרז לשירותי ענן",
  "publisher": "משרד האוצר",
  "volume": 1500000,
  "contractVolume": 1500000,
  "contractExecuted": 450000,
  "currency": "ILS",
  "regulation": "תקנה 3(29) - ספק יחיד",
  "approvingLevel": "ועדת פטור משרדית",
  "awardees": [
    { "entityName": "חברה לדוגמה בע״מ", "entityKind": "company", "entityId": "510000011", "volume": 1500000, "executed": 450000 }
  ],
  "changeType": "new",
  "sourceUrl": "https://mr.gov.il/ilgstorefront/he/p/4000618729"
}
```
