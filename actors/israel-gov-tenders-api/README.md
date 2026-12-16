# Israel Government Tenders, Exemptions & Contracts API (מכרזים ופטורים)

Monitor and search Israeli government procurement notices — **office tenders (מכרז משרדי)**, **central procurement tenders (מכרז מרכזי)**, **sole-source exemptions (פטור ממכרז)**, **contract award volumes**, and **winning supplier ח.פ. IDs** — via BudgetKey Open Data (`next.obudget.org`).

Built in pure-HTTP Node.js (`256 MB` RAM, zero browser/proxy overhead) for scheduled **n8n / Make / Slack bid alerts** and **MCP / x402** AI agents.

## What Sets This Apart
- **Sole-Source Exemptions & Contract Awards:** Unlike `mr.gov.il`-only scrapers, pulls BudgetKey enriched fields (`regulation`, `exemptionReason`, `approvingLevel`, `contractVolume`, `contractExecuted`, and winning supplier `awardees[].entityId` ח.פ.).
- **Stateful `onlyNew` Delta Monitoring:** Schedule daily runs and emit (and pay for) only genuinely **new** or **status/volume-updated** tenders and exemptions — zero charges on empty runs.
- **Strict Zero-PII Output:** Personal contact names and emails (`contact`, `contact_email`) are explicitly stripped before dataset storage.
- **Empty-Input Safe:** Works out of the box with `{}` (no required parameters) for instant MCP tool calls.

## Input Highlights
| Field | Type | Description |
| --- | --- | --- |
| `query` | string | Hebrew or English keywords (e.g. `סייבר`, `ענן`, `תוכנה`, `בינוי`) |
| `tenderTypes` | string[] | `office`, `central`, `exemptions` (defaults to all 3) |
| `includeExemptions` | boolean | Guarantee sole-source exemptions (`פטור ממכרז`) are included |
| `publisher` | string | Substring filter on publishing ministry (`משרד הבריאות`, `משרד האוצר`) |
| `awardeeEntityId` | string | Filter by winning supplier company/nonprofit number (ח.פ. / ע"ר) |
| `activeOnly` | boolean | Only tenders with open `claimDate` / `endDate` deadlines |
| `minVolumeIls` | number | Minimum reported tender or contract value in ILS (₪) |
| `onlyNew` | boolean | Emit & bill only new or changed notices vs. `seenIds` / `stateStoreName` |
| `maxResults` | integer | `1–500` (defaults to `10` on empty input, `25` otherwise) |

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005` (includes 5 seconds of free compute up to 1 GB RAM)
- **`tender-record`:** `$0.006` per emitted tender/exemption (`$6.00 / 1,000` notices). **Empty delta runs incur `$0` record charges.**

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
