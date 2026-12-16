# Israel Corporate KYB Suite: Companies (ח.פ.), Nonprofits & Contractors

Verify, enrich, and monitor **Israeli legal entities** across three official `data.gov.il` registries in one pure-HTTP API (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**, zero browser overhead):

1. **Companies Registrar (רשם החברות — ח.פ.):** ~735,000 Israeli corporations, active status (`פעילה`), **violating-company flags (`חברה מפרה`)**, incorporation dates, annual report years, and newest incorporations feed.
2. **Nonprofits / Amutot Registrar (רשם העמותות — ע"ר):** Registered nonprofits with automatic **Proper Management certificate enrichment (`אישור ניהול תקין`)**, turnover, volunteers/employees, and goals.
3. **Licensed Contractors Registry (פנקס הקבלנים הרשומים):** Contractor license numbers (`MISPAR_KABLAN`), linked corporate `ח.פ.`, primary + aggregated multi-branch classifications (`branches[]`), tiers (`סיווג`), and financial limits (`היקף`).

## Features & Compliance
- **Zero-PII Normalized Output:** Personal phones (`MISPAR_TEL`), emails (`EMAIL`), employee names (`OVDIM`), and street/apartment details are stripped before dataset storage.
- **Stateful `onlyNew` Delta Monitoring:** Track daily new incorporations or flag alerts when an existing vendor becomes **`חברה מפרה`** or loses **`ניהול תקין`**.
- **Empty-Input Safe:** Works immediately with `{}` (no required fields) for MCP / x402 agents and daily Apify QA checks.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `registries` | string[] | `["companies"]` | `companies`, `amutot`, and/or `contractors` |
| `query` | string | `""` | Free-text Hebrew/English keyword |
| `entityNumbers` | string[] | — | Exact `ח.פ.`, Amuta ע"ר, or contractor license numbers (up to 200) |
| `activeOnly` | boolean | `false` | Keep only active/registered entities |
| `excludeViolating` | boolean | `false` | Exclude companies flagged `חברה מפרה` |
| `includeProperManagementCert` | boolean | `true` | Cross-check `אישור ניהול תקין` for Amutot |
| `city` | string | — | City filter (automatically pushed to CKAN search when `query` is empty) |
| `latestFirst` | boolean | `true` | Sort newest registrations first when browsing without `query` |
| `maxResults` | integer | `10` (`{}`) / `25` | Max KYB entity records (`1–500`) |
| `onlyNew` | boolean | `false` | Emit & bill only new or status-changed entities |
| `seenIds` / `stateStoreName` / `stateKey` | — | `"SEEN_STATE"` | Optional delta state persistence options |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no separate platform usage fees)
- **`entity-record`:** `$0.004` per normalized KYB entity (`$4.00 / 1,000` records). **Empty `onlyNew` delta runs and unknown IDs incur `$0` record charges.**

## n8n / Make / MCP Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~israel-companies-kyb-api/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"registries":["companies","amutot","contractors"],"entityNumbers":["510000011","580000016","6866"]}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/israel-companies-kyb-api`

## Sample Output
```json
{
  "registry": "contractors",
  "entityNumber": "23503",
  "companyNumber": "510000100",
  "nameHe": "קבלן לדוגמה בע\"מ",
  "status": "רשום",
  "isActive": true,
  "isViolating": false,
  "city": "תל אביב -יפו",
  "contractorDetails": {
    "contractorLicenseNumber": "23503",
    "branchCode": "131",
    "classificationTier": "1",
    "branches": [
      { "branchCode": "131", "branchDescription": "שיפוצים", "classificationTier": "1" },
      { "branchCode": "135", "branchDescription": "אינסטלציה", "classificationTier": "2" }
    ]
  },
  "changeType": "snapshot"
}
```
