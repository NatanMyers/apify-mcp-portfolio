Monitor and search Israeli government procurement notices — **office tenders (מכרז משרדי)**, **central procurement tenders (מכרז מרכזי)**, **sole-source exemptions (פטור ממכרז)**, **contract award volumes**, and **winning supplier ח.פ. entity IDs** — via BudgetKey Open Data (`next.obudget.org`) and `data.gov.il`.

Built for B2B GovCon vendors, law/procurement teams, scheduled **n8n / Make / Slack bid alerts**, and AI agents via MCP — giving you roughly **1,250 normalized tender and exemption records per month on Apify's free `$5` plan**.

Source: data.gov.il / BudgetKey (next.obudget.org)

## How to Use

1. Click **Try for free** to open the pre-filled Hebrew cybersecurity tender query (`סייבר`).
2. Customize your Hebrew or English keywords in **Search Query** (`query`), choose procurement types (`office`, `central`, `exemptions`), and optionally filter by ministry (`publisher`), supplier `ח.פ.` (`awardeeEntityId`), open deadline (`activeOnly`), or minimum contract volume (`minVolumeIls`).
3. Turn on **Delta Mode** (`onlyNew: true`) with a **Named Key-Value Store** (`stateStoreName`) to schedule daily alerts that emit and charge only for genuinely new or updated notices.
4. Click **Start** and download structured JSON/CSV from **Dataset**, inspect free run metrics in **`RUN_SUMMARY`**, or pipe directly into n8n, Make, Slack, or MCP.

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

## Pay-Per-Event Pricing & Free Tier

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Empty `onlyNew` delta runs and zero-match searches incur `$0` record charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `tender-record` *(primary)* | Normalized tender/exemption record emitted | `$0.004` (`$4/1k`) | `$0.0032` (`$3.20/1k`) | `$0.0025` (`$2.50/1k`) |

- **Monthly `$5` Free Plan Yield:** ~1,250 tender/exemption records per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts are gracefully capped at **50 notices per run** without failing runs. Upgrade to any paid Apify plan for up to 500 notices per run.

## Key Advantages Over Raw `mr.gov.il` Scrapers

- **Sole-Source Exemptions & Contract Awards:** Returns `regulation`, `exemptionReason`, `approvingLevel`, `contractVolume`, `contractExecuted`, and winning supplier `awardees[].entityId` (`ח.פ.`), pairing directly with **Israel Companies KYB (`israel-companies-kyb-api`)** to verify supplier status.
- **Zero-Noise Query Relevance Filter:** Eliminates low-score unrelated fuzzy matches on BudgetKey so narrow Hebrew/English searches never charge callers for irrelevant notices.
- **Stateful `onlyNew` Delta Monitoring:** Schedule daily runs with `stateStoreName` or `seenIds` to emit (and pay for) only genuinely new or updated notices.
- **Strict Zero-PII Output:** Strips personal procurement officer names and emails before writing dataset records.

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` API or MCP calls return 10 recent tenders and exemptions in under 3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `query` | `""` | Hebrew or English keywords (`סייבר`, `ענן`, `תוכנה`, `בינוי`) |
| `tenderTypes` | `["office","central","exemptions"]` | Notice categories: `office`, `central`, `exemptions` |
| `publisher` / `awardeeEntityId` | — | Filter by ministry/agency (`משרד הבריאות`) or winning supplier ח.פ. |
| `activeOnly` / `minVolumeIls` | `false` / — | Only open tenders or minimum contract value in ILS (₪) |
| `maxResults` | `10` (`{}`) / `25` | Maximum notices (`1–500`; Free tier capped at 50/run) |
| `onlyNew` / `stateStoreName` | `false` / — | Emit & bill only new or changed notices across scheduled runs |

- **Key-Value Store Outputs:** Every run saves a free `RUN_SUMMARY` record (`application/json`) and writes delta baselines to `SEEN_STATE` (plus your named `stateStoreName` when set).
- **Security & Runtime Specs:** Pure-HTTP Node.js 22 (`128–256 MB` RAM), `LIMITED_PERMISSIONS`, zero browsers or proxy overhead.

## n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/israel-gov-tenders-api`
- **n8n Verified Node (`@apify/n8n-nodes-apify`):** Run daily on a Schedule Trigger with `onlyNew: true` and `stateStoreName`, route new notices into Slack, and enrich `awardees[].entityId` via `israel-companies-kyb-api`.
- **Make.com Synchronous REST API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~israel-gov-tenders-api/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query":"סייבר","onlyNew":true,"stateStoreName":"il-cyber-tenders","maxResults":25}'
```

## FAQ & Troubleshooting

### How do I avoid paying twice for the same tenders on a daily schedule?
Enable `onlyNew: true` and set a persistent `stateStoreName` (for example, `il-cyber-tenders`). On subsequent scheduled runs, unchanged notices are skipped and empty delta runs incur `$0` record charges.

### Why did a very specific Hebrew query return 0 results?
We apply local token-relevance filtering on top of BudgetKey search so unrelated low-score fuzzy matches are filtered out rather than billed. Try shortening the phrase or broadening `tenderTypes` to `["office","central","exemptions"]`.

### Can I verify the winning supplier's company status automatically?
Yes — pass `awardees[].entityId` (`ח.פ.`) directly into [Israel Companies KYB API](https://apify.com/nathanmyers/israel-companies-kyb-api) to check active status, violating-company (`חברה מפרה`) flags, or contractor licenses.

## More Zero-PII Compliance & B2B Data APIs

| Actor | Best Recurring Use Case | Apify Store URL |
| --- | --- | --- |
| **Israel Gov Tenders & Exemptions (מכרזים)** | Daily delta monitor for tenders, sole-source exemptions & contracts | [apify.com/nathanmyers/israel-gov-tenders-api](https://apify.com/nathanmyers/israel-gov-tenders-api) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | Screen Israeli corporations, breaching flags, nonprofits & contractors | [apify.com/nathanmyers/israel-companies-kyb-api](https://apify.com/nathanmyers/israel-companies-kyb-api) |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix TRACES NT farm GeoJSON & check Reg. (EU) 2026/2102 CN codes | [apify.com/nathanmyers/eudr-geojson-compliance-validator](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) |
| **EU CTIS Clinical Trials API & Change Monitor** | Track EU CTIS sponsors, member states, NCT links & protocol changes | [apify.com/nathanmyers/eu-ctis-clinical-trials](https://apify.com/nathanmyers/eu-ctis-clinical-trials) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Attribute AWS/GCP/Cloudflare IPs & catch spoofed GPTBot/ClaudeBot hits | [apify.com/nathanmyers/cloud-ai-crawler-ip-lookup](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) |

## Compliance & Accuracy Disclaimer

Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the Government of Israel or BudgetKey. Always verify outputs against official portals (mr.gov.il, data.gov.il) before bid submissions or commercial commitments.
