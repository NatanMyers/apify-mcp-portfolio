Zero-dependency bidirectional **B2B EDI ANSI X12** and **UN/EDIFACT** parser, envelope validator, and generator built for 3PLs, wholesale/retail suppliers, n8n/Make ERP workflows, and MCP agents (`128–256 MB` RAM, **`LIMITED_PERMISSIONS`**, sub-2s 100% deterministic Node.js execution) — giving you roughly **625 EDI interchanges per month on Apify's free `$5` plan**.

## How to Use

1. Click **Try for free** to open the pre-filled ANSI X12 `850` Purchase Order example.
2. Paste any raw X12 or UN/EDIFACT document into **Raw EDI Payload** (`ediText`), switch to **Structured JSON to Generate EDI** (`generatePayload`) to build outbound EDI, or send a batch in `documents`.
3. Keep **Include Full Parsed Segment Array** off for clean ERP-ready JSON summaries, or toggle it on when debugging raw segment tokens.
4. Click **Start** to inspect structured JSON outputs in the **Dataset** tab, check the free **`RUN_SUMMARY`** in Key-Value Store, or invoke synchronously from n8n, Make, REST API, or MCP.

## Sample Output

```json
{
  "name": "primary-edi-document",
  "mode": "generate",
  "standard": "X12",
  "transactionSet": "850",
  "status": "GENERATED",
  "isValid": true,
  "errorCount": 0,
  "segmentCount": 12,
  "summary": {
    "documentType": "Purchase Order (850)",
    "poNumber": "PO-2026-101",
    "currency": "USD",
    "lineItemCount": 1
  }
}
```

## Pay-Per-Event Pricing & Free Tier

Platform compute is **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Blocked HIPAA PHI sets, empty `[]` batches, and invalid/empty texts incur `$0` document charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `edi-interchange` *(primary)* | Valid B2B commerce EDI document parsed/generated | `$0.008` (`$8/1k`) | `$0.0065` (`$6.50/1k`) | `$0.005` (`$5/1k`) |

- **Monthly `$5` Free Plan Yield:** ~625 EDI interchanges parsed or generated per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts (`userIsPaying = false`) are gracefully capped at **50 documents per batch run** without failing runs. Upgrade to any paid Apify plan for larger B2B batch sizes.

## Supported Transaction Sets & Envelope Checks

- **ANSI X12:** `850` (Purchase Order), `855` (PO Acknowledgment), `856` (Advance Ship Notice / ASN), `810` (Invoice), and `997` (Functional Acknowledgment) with strict `ISA`/`IEA`, `GS`/`GE`, and `ST`/`SE` (`SE01` segment count + `SE02` control number) verification.
- **UN/EDIFACT:** `ORDERS`, `ORDRSP`, `DESADV`, and `INVOIC` with 9-character `UNA:+.? '` service string tolerance, `?` release-character unescaping/escaping, and `UNB`/`UNZ` + `UNH`/`UNT` count validation.
- **Delimiter Injection Protection:** Automatically sanitizes/escapes X12 (`*`, `~`, `:`, `^`, control chars) and EDIFACT (`'`, `+`, `:`, `?`) delimiters in generated SKUs, descriptions, and IDs so user fields never corrupt EDI envelopes.
- **Upfront HIPAA PHI Compliance Gate:** Rejects healthcare EDI (`837`, `835`, `270`, `271`, `276`, `277`, `278`, `834`, `275`) across asterisk, pipe, BOM, and caret delimiters prior to parsing, dataset storage, or billing (`REJECTED_HIPAA_PHI_BLOCKED` at `$0`).

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` parses a built-in X12 850 PO and generates a matching X12 997 Functional Acknowledgment in under 2 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `mode` | `"auto"` | Processing mode: `auto`, `parse`, `validate`, or `generate` |
| `ediText` | Sample 850 on `{}` | Raw X12 or UN/EDIFACT interchange text |
| `generatePayload` | Sample 997 on `{}` | Structured JSON `{ standard, transactionSet, documentNumber, items, ... }` |
| `documents` | `[]` | Batch list of raw EDI strings or document objects (`1–500`; Free tier 50/run) |
| `includeRawSegments` | `false` | Set `true` to include full `segments[]` token dump (compact JSON by default) |

- **Key-Value Store Outputs:** Every run writes a free `RUN_SUMMARY` record (`application/json`) summarizing parsed, generated, rejected, and HIPAA-blocked counts.
- **Security & Runtime Specs:** Pure Node.js 22 (`128–256 MB` RAM), `LIMITED_PERMISSIONS`, zero external network calls, zero PII stored.

## n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/commerce-edi-x12-edifact-api`
- **n8n Verified Node (`@apify/n8n-nodes-apify`):** Parse inbound AS2/SFTP X12 850 purchase orders straight to JSON for Shopify/NetSuite/SAP or generate outbound 856 ASNs and 997 ACKs without expensive VAN SaaS subscriptions.
- **Make.com Synchronous REST API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~commerce-edi-x12-edifact-api/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"mode":"generate","generatePayload":{"standard":"X12","transactionSet":"850","documentNumber":"PO-2026-101","currency":"USD","items":[{"quantity":10,"unit":"EA","unitPrice":24.5,"sku":"SKU-100"}]}}'
```

## FAQ & Troubleshooting

### Why was my document blocked with `REJECTED_HIPAA_PHI_BLOCKED`?
This Actor is strictly scoped to commercial supply-chain and retail EDI (purchase orders, invoices, ASNs, acknowledgments). Healthcare HIPAA PHI transaction sets (`837`, `835`, `270`, `271`, `276`, `277`, `278`, `834`, `275`) are blocked upfront before parsing or storage at `$0` charge.

### What happens if product descriptions contain `*`, `~`, `+`, or `'` characters?
When generating X12 or UN/EDIFACT output, the generator strips or escapes reserved EDI delimiters automatically so rogue characters inside SKU names or descriptions cannot inject extra segments or corrupt your envelope.

### Am I charged for empty batches or malformed non-EDI input?
No. Empty `documents: []` runs, unparseable non-EDI strings, and blocked HIPAA payloads return clear diagnostic statuses with `$0` `edi-interchange` event charges.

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
