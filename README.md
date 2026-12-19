# Apify Pure-HTTP MCP & B2B Compliance Portfolio
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-natanmyers-apify-mcp-portfolio-2c4f10cd/badge.svg)](https://www.tensorblock.co/mcp/servers/github-natanmyers-apify-mcp-portfolio-2c4f10cd)


Companion integration blueprints, Official MCP Registry manifests, n8n/Make/Clay workflows, and automated reliability audits for seven zero-PII, pure-HTTP Pay-Per-Event Apify Actors engineered for **`128–256 MB` RAM**, **`LIMITED_PERMISSIONS`**, and native **MCP + x402** agent execution.

## Portfolio Actors (Pay-Per-Event, No Required Inputs)

| Actor | Focus | Pricing (`FREE & BRONZE` -> `GOLD`) | Apify Store URL |
| --- | --- | --- | --- |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix EC TRACES NT GeoJSON & screen Reg. (EU) 2026/2102 CN codes | `$0.025 -> $0.015` / plot (`$0.005` CN) | [Store](https://apify.com/nathanmyers/eudr-geojson-compliance-validator{{AFFILIATE_FPR}}) |
| **SBOM, End-of-Life & CISA KEV/EPSS CRA Auditor** | CycloneDX/SPDX audit via endoflife.date v1, OSV, CISA KEV & FIRST EPSS | `$0.008 -> $0.005` / component | [Store](https://apify.com/nathanmyers/sbom-eol-kev-epss-auditor{{AFFILIATE_FPR}}) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | `data.gov.il` Companies, Amutot (`ניהול תקין`) & Licensed Contractors KYB | `$0.010 -> $0.006` / entity | [Store](https://apify.com/nathanmyers/israel-companies-kyb-api{{AFFILIATE_FPR}}) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | BudgetKey tenders, sole-source exemptions & `onlyNew` bid alerts | `$0.004 -> $0.0025` / notice | [Store](https://apify.com/nathanmyers/israel-gov-tenders-api{{AFFILIATE_FPR}}) |
| **EU CTIS Clinical Trials API & Change Monitor** | Official `euclinicaltrials.eu` search, `nctNumber` join & delta diffs | `$0.005 -> $0.003` / trial | [Store](https://apify.com/nathanmyers/eu-ctis-clinical-trials{{AFFILIATE_FPR}}) |
| **B2B EDI X12 & EDIFACT Parser & Generator API** | Deterministic X12 (`850/810/856/997`) & EDIFACT (`ORDERS`) + HIPAA gate | `$0.008 -> $0.005` / document | [Store](https://apify.com/nathanmyers/commerce-edi-x12-edifact-api{{AFFILIATE_FPR}}) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Live AWS/GCP/Cloudflare/OpenAI/ClaudeBot/Perplexity IP attribution | `$0.002 -> $0.0012` / IP | [Store](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup{{AFFILIATE_FPR}}) |

> `$0` charged for entity/record events on empty `onlyNew` delta runs, unknown IDs, blocked HIPAA PHI files, invalid inputs, or upstream outages.

## Agentic Payments (Apify AGI / x402) Quickstart

All 7 Actors run under `LIMITED_PERMISSIONS` + Pay-Per-Event pricing, making them automatically callable via [Apify AGI](https://agi.apify.com) (prepaid spend-capped tokens settled with x402 USDC, MPP, Skyfire, or card):

```bash
curl -sS -X POST "https://mcp.apify.com?tools=nathanmyers/eudr-geojson-compliance-validator" \
  -H "Authorization: Bearer $APIFY_AGI_OR_APIFY_TOKEN" \
  -H "MCP-Protocol-Version: 2026-07-28" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Official MCP Registry & Workflow Integrations

- **Official MCP Registry Manifests (`mcp-registry/*.server.json`):** Six per-vertical manifests targeting `https://mcp.apify.com?tools=...` (plus [`glama.json`](./glama.json)).
- **n8n Verified Workflows (`templates/n8n/`):**
  - [`01-eudr-geojson-gate.json`](./templates/n8n/01-eudr-geojson-gate.json)
  - [`02-eu-cra-sbom-kev-alerts.json`](./templates/n8n/02-eu-cra-sbom-kev-alerts.json)
  - [`03-israel-gov-tenders-digest.json`](./templates/n8n/03-israel-gov-tenders-digest.json)
- **Make.com & Clay.com Recipes:** [`templates/make/README.md`](./templates/make/README.md) and [`templates/clay/README.md`](./templates/clay/README.md).
- **Daily CI Audit & Health Checks:** Runs daily at `05:00 UTC` (billing settlement + upstream canaries) and `06:00 UTC` (`typecheck:all`, `build:all`, `test:all`, `smoke:all`).

## Local Verification Commands

```bash
npm run install:all
npm run typecheck:all
npm run build:all
npm run test:all
npm run smoke:all
```

## Compliance Notice

Utilities are technical pre-flight and decision-support tools only—not legal, regulatory, cybersecurity, clinical, or financial advice. Licensed under the [MIT License](./LICENSE).
