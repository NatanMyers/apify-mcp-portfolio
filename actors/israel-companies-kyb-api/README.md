Verify, enrich, and monitor **Israeli legal entities** across three official `data.gov.il` registries — **Companies Registrar (רשם החברות — ח.פ.)**, **Registered Nonprofits / Amutot (רשם העמותות — ע"ר)** with **Proper Management certificates (אישור ניהול תקין)**, and **Licensed Contractors Registry (פנקס הקבלנים הרשומים)** — in one pure-HTTP, zero-PII KYB API (`128–256 MB` RAM, **`LIMITED_PERMISSIONS`**, zero browser/proxy overhead).

Source: data.gov.il

## Sample Output (`contractors` Registry with Multi-Branch Merge)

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

## Pay-Per-Event Pricing & Free Tier

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Empty `onlyNew` delta runs and unknown IDs incur `$0` entity charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `entity-record` *(primary)* | Normalized Israeli KYB entity record | `$0.010` (`$10/1k`) | `$0.008` (`$8/1k`) | `$0.006` (`$6/1k`) |

- **Monthly `$5` Free Plan Yield:** ~500 KYB entity lookups per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts (`userIsPaying = false`) are gracefully capped at **25 entities per run** without failing runs. Upgrade to any paid Apify plan for up to 500 records per run.

## Registry Scope, Limitations & Resilience

- **Three Official Registries in One API:**
  - **`companies` (רשם החברות):** ~735,000 Israeli corporations, English/Hebrew normalized names, active status (`פעילה`), **violating-company flag (`חברה מפרה`)**, incorporation dates, annual report years, and newest incorporations feed.
  - **`amutot` (רשם העמותות):** Registered nonprofits with optional live **Proper Management (`אישור ניהול תקין`)** status/year enrichment (`includeProperManagementCert: true`).
  - **`contractors` (פנקס הקבלנים):** Contractor license numbers (`MISPAR_KABLAN`), linked corporate `ח.פ.`, primary classification tier, and full aggregated `branches[]`.
- **Dynamic CKAN UUID Recovery:** Automatically queries `data.gov.il` `package_show` if a ministry rotates a dataset `resource_id`, preventing silent 404 failures.
- **Strict Zero-PII & Data Boundary Disclosure:** Personal phones (`MISPAR_TEL`), emails (`EMAIL`), employee counts/names (`OVDIM`), and private street/apartment numbers are excluded before storage. Note that the official `data.gov.il` public Corporations Authority dataset **does not include VAT/dealer numbers (עוסק מורשה), directors/officers, or shareholders**.

## Input Quick Reference

Zero fields are `required` — empty `{}` returns the 10 newest registered companies in under 3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `registries` | `["companies"]` | Target registries: `companies`, `amutot`, `contractors` |
| `entityNumbers` | `[]` | Exact 9-digit `ח.פ.`, ע"ר, or contractor license numbers (up to 200) |
| `query` / `city` | `""` | Free-text Hebrew/English keyword or city filter (`תל אביב`, `חיפה`) |
| `activeOnly` / `excludeViolating` | `false` / `false` | Filter to active entities and exclude `חברה מפרה` companies |
| `includeProperManagementCert` | `false` | Set `true` for Amutot `ניהול תקין` lookup (extra CKAN call per Amuta) |
| `maxResults` | `10` (`{}`) / `25` | Maximum KYB records (`1–500`; Free tier capped at 25/run) |
| `onlyNew` / `stateStoreName` | `false` / — | Emit & bill only new incorporations or status/`חברה מפרה` changes |

## Clay, n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/israel-companies-kyb-api`
- **Clay.com "Run Apify Actor" Enrichment Body:**
```json
{
  "registries": ["companies"],
  "entityNumbers": ["{{Company_ChetPeh}}"],
  "maxResults": 1
}
```
- **Make.com / n8n Synchronous API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~israel-companies-kyb-api/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"registries":["companies","amutot","contractors"],"entityNumbers":["510000011","580000016","6866"]}'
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
