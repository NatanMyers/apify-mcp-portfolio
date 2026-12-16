Monitor and search Israeli government procurement notices — **office tenders (מכרז משרדי)**, **central procurement tenders (מכרז מרכזי)**, **sole-source exemptions (פטור ממכרז)**, **contract award volumes**, and **winning supplier ח.פ. entity IDs** — via BudgetKey Open Data (`next.obudget.org`) and `data.gov.il`.

Built in pure-HTTP, zero-PII Node.js 22 (`128–256 MB` RAM, **`LIMITED_PERMISSIONS`**, zero browser/proxy overhead) for recurring **n8n / Make / Slack bid alerts** and **MCP / x402** AI agents.

Source: data.gov.il / BudgetKey (next.obudget.org)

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
- **Free-Tier Per-Run Cap:** Unpaid accounts (`userIsPaying = false`) are gracefully capped at **50 notices per run** without failing runs. Upgrade to any paid Apify plan for up to 500 notices per run.

## Key Advantages Over Raw `mr.gov.il` Scrapers

- **Sole-Source Exemptions & Contract Awards:** Returns `regulation`, `exemptionReason`, `approvingLevel`, `contractVolume`, `contractExecuted`, and winning supplier `awardees[].entityId` (`ח.פ.`), pairing directly with **Israel Companies KYB (`israel-companies-kyb-api`)** to verify supplier status.
- **Zero-Noise Query Relevance Filter:** Eliminates low-score unrelated fuzzy matches on BudgetKey so narrow Hebrew/English searches never charge callers for irrelevant notices.
- **Stateful `onlyNew` Delta Monitoring:** Schedule daily runs with `stateStoreName` or `seenIds` to emit (and pay for) only genuinely new or updated notices.
- **Strict Zero-PII Output:** Strips personal procurement officer names and emails before writing dataset records.

## Input Quick Reference

Zero fields are `required` — empty `{}` returns 10 recent tenders and exemptions in under 3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `query` | `""` | Hebrew or English keywords (`סייבר`, `ענן`, `תוכנה`, `בינוי`) |
| `tenderTypes` | `["office","central","exemptions"]` | Notice categories: `office`, `central`, `exemptions` |
| `publisher` / `awardeeEntityId` | — | Filter by ministry/agency (`משרד הבריאות`) or winning supplier ח.פ. |
| `activeOnly` / `minVolumeIls` | `false` / — | Only open tenders or minimum contract value in ILS (₪) |
| `maxResults` | `10` (`{}`) / `25` | Maximum notices (`1–500`; Free tier capped at 50/run) |
| `onlyNew` / `stateStoreName` | `false` / — | Emit & bill only new or changed notices across scheduled runs |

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

## More Zero-PII Compliance & B2B Data APIs

| Actor | Best Recurring Use Case | Apify Store URL |
| --- | --- | --- |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix TRACES NT farm GeoJSON & check Reg. (EU) 2026/2102 CN codes | [apify.com/nathanmyers/eudr-geojson-compliance-validator](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) |
| **SBOM, End-of-Life & CISA KEV/EPSS CRA Auditor** | CycloneDX/SPDX vulnerability triage, EOL & EU CRA Art. 14 alerts | [apify.com/nathanmyers/sbom-eol-kev-epss-auditor](https://apify.com/nathanmyers/sbom-eol-kev-epss-auditor) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | Screen Israeli corporations, breaching flags, nonprofits & contractors | [apify.com/nathanmyers/israel-companies-kyb-api](https://apify.com/nathanmyers/israel-companies-kyb-api) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | Daily delta monitor for tenders, sole-source exemptions & contracts | [apify.com/nathanmyers/israel-gov-tenders-api](https://apify.com/nathanmyers/israel-gov-tenders-api) |
| **EU CTIS Clinical Trials API & Change Monitor** | Track EU CTIS sponsors, member states, NCT links & protocol changes | [apify.com/nathanmyers/eu-ctis-clinical-trials](https://apify.com/nathanmyers/eu-ctis-clinical-trials) |
| **B2B EDI X12 & EDIFACT Parser & Generator API** | Bidirectional JSON/CSV ↔ X12 (850/810/856/997) & EDIFACT (`ORDERS`) | [apify.com/nathanmyers/commerce-edi-x12-edifact-api](https://apify.com/nathanmyers/commerce-edi-x12-edifact-api) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Attribute AWS/GCP/Cloudflare IPs & catch spoofed GPTBot/ClaudeBot hits | [apify.com/nathanmyers/cloud-ai-crawler-ip-lookup](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) |

## Compliance & Accuracy Disclaimer

Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.
