# Make.com Synchronous Integration Blueprints

Every Actor in this portfolio runs on **pure-HTTP Node.js 22 (`256 MB` RAM)** with **zero Playwright browsers** and completes normal single/small-batch lookups in **2–10 seconds**—comfortably inside Make.com's `40–120s` synchronous HTTP/Apify module timeout window.

> Add your approved FirstPromoter referral tag once granted using `node scripts/stamp-affiliate.mjs <fprCode>` (updates every `{{AFFILIATE_FPR}}` link below).

## Standard 3-Step Make.com Recipe (All 7 Actors)

1. **Trigger:** Webhook, Google Sheets ("Watch New Rows"), HubSpot, Gmail attachment, or Schedule module.
2. **Apify: Run an Actor** *(or Make HTTP Request module calling `run-sync-get-dataset-items`)*:
   - Set **Run synchronously:** `Yes`
   - **Memory (MB):** `256` (optional `512` only for 10–25 MB EUDR GeoJSON files)
   - Paste the Actor ID/Slug and JSON input body from the table below.
3. **Router / Downstream Action:** Filter on dataset fields and push validated outputs into Slack, Google Sheets, Airtable, ERP webhook, or Jira.

## Copy-Paste Make.com Payloads & Endpoints

| Vertical | Actor Store Link | Synchronous Make HTTP Endpoint (`POST`) | Sample Input JSON |
| --- | --- | --- | --- |
| **EUDR GeoJSON & Annex I** | [Store Listing](https://apify.com/nathanmyers/eudr-geojson-compliance-validator{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~eudr-geojson-compliance-validator/run-sync-get-dataset-items` | `{"autoFix":true,"commodity":"coffee","cnCodes":["0901","4104"],"geoJson":{"type":"FeatureCollection","features":[]}}` |
| **EU CRA SBOM / KEV / EPSS** | [Store Listing](https://apify.com/nathanmyers/sbom-eol-kev-epss-auditor{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~sbom-eol-kev-epss-auditor/run-sync-get-dataset-items` | `{"sbomUrl":"https://example.com/bom.json","maxVulnLookupsPerComponent":6}` |
| **Israel Tenders Monitor** | [Store Listing](https://apify.com/nathanmyers/israel-gov-tenders-api{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~israel-gov-tenders-api/run-sync-get-dataset-items` | `{"query":"סייבר","onlyNew":true,"stateStoreName":"make-il-tenders","maxResults":25}` |
| **Israel Companies KYB** | [Store Listing](https://apify.com/nathanmyers/israel-companies-kyb-api{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~israel-companies-kyb-api/run-sync-get-dataset-items` | `{"registries":["companies"],"entityNumbers":["510000011"],"activeOnly":true}` |
| **EU CTIS Clinical Trials** | [Store Listing](https://apify.com/nathanmyers/eu-ctis-clinical-trials{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~eu-ctis-clinical-trials/run-sync-get-dataset-items` | `{"sponsor":"Novartis","countries":["Germany"],"onlyNewOrChanged":true,"stateStoreName":"make-ctis","maxResults":20}` |
| **Commerce EDI X12 / EDIFACT** | [Store Listing](https://apify.com/nathanmyers/commerce-edi-x12-edifact-api{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~commerce-edi-x12-edifact-api/run-sync-get-dataset-items` | `{"mode":"auto","ediText":"{{1.ediPayload}}","includeRawSegments":false}` |
| **Cloud & AI Bot IP Lookup** | [Store Listing](https://api.apify.com/nathanmyers/cloud-ai-crawler-ip-lookup{{AFFILIATE_FPR}}) | `https://api.apify.com/v2/acts/nathanmyers~cloud-ai-crawler-ip-lookup/run-sync-get-dataset-items` | `{"checks":[{"ip":"{{1.clientIp}}","claimedBot":"{{1.userAgent}}"}]}` |

### Auth & Timeout Tips in Make HTTP Module
- Add header `Authorization: Bearer {{env.APIFY_TOKEN}}` and `Content-Type: application/json`.
- If querying `run-sync-get-dataset-items`, you only pay for valid output items (`$0` on upstream errors, empty `onlyNew` runs, or blocked HIPAA EDI files).
