Live Apify Store Actors: https://apify.com/nathanmyers/eudr-geojson-compliance-validator | https://apify.com/nathanmyers/israel-gov-tenders-api | https://apify.com/nathanmyers/israel-companies-kyb-api | https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup | https://apify.com/nathanmyers/eu-ctis-clinical-trials

# Apify Pure-HTTP MCP & B2B Compliance Portfolio
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-natanmyers-apify-mcp-portfolio-2c4f10cd/badge.svg)](https://www.tensorblock.co/mcp/servers/github-natanmyers-apify-mcp-portfolio-2c4f10cd)


Companion integration blueprints, Official MCP Registry manifests, Gemini CLI extension (`gemini-extension.json`), agent install instructions (`llms-install.md`), and n8n/Make/Clay workflows for five zero-PII, pure-HTTP Pay-Per-Event Apify Actors engineered for **`128–256 MB` RAM**, **`LIMITED_PERMISSIONS`**, and native **Streamable HTTP MCP + x402** agent execution.

- **Docs & Live Connectors:** https://natanmyers.github.io/apify-mcp-portfolio/ | **Free Browser EUDR GeoJSON Checker:** https://natanmyers.github.io/apify-mcp-portfolio/eudr-checker.html
- **Agent Install Guide:** [`llms-install.md`](./llms-install.md) | **Gemini CLI Extension:** [`gemini-extension.json`](./gemini-extension.json) | **Glama Maintainer Manifest:** [`glama.json`](./glama.json)

## Live Portfolio Actors (Pay-Per-Event, No Required Inputs)

| Actor | Focus | Pricing (`FREE & BRONZE` -> `GOLD`) | Apify Store URL |
| --- | --- | --- | --- |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix EC TRACES NT GeoJSON & screen Reg. (EU) 2026/2102 CN codes | `$0.025 -> $0.015` / plot (`$0.005` CN) | [Store](https://apify.com/nathanmyers/eudr-geojson-compliance-validator{{AFFILIATE_FPR}}) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | BudgetKey tenders, sole-source exemptions & `onlyNew` bid alerts | `$0.004 -> $0.0025` / notice | [Store](https://apify.com/nathanmyers/israel-gov-tenders-api{{AFFILIATE_FPR}}) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | `data.gov.il` Companies, Amutot (`ניהול תקין`) & Licensed Contractors KYB | `$0.010 -> $0.006` / entity | [Store](https://apify.com/nathanmyers/israel-companies-kyb-api{{AFFILIATE_FPR}}) |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Live AWS/GCP/Cloudflare/OpenAI/ClaudeBot/Perplexity IP attribution | `$0.002 -> $0.0012` / IP | [Store](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup{{AFFILIATE_FPR}}) |
| **EU CTIS Clinical Trials API & Change Monitor** | Official `euclinicaltrials.eu` search, `nctNumber` join & delta diffs | `$0.005 -> $0.003` / trial | [Store](https://apify.com/nathanmyers/eu-ctis-clinical-trials{{AFFILIATE_FPR}}) |

> `$0` charged for entity/record events on empty `onlyNew` delta runs, unknown IDs, invalid inputs, or upstream outages.

## Remote MCP Endpoints & Glama Connectors

All 5 live Actors are published to the Official MCP Registry (`v1.0.1`) and indexed on Glama over **Streamable HTTP** (`OAuth` or `Authorization: Bearer <APIFY_TOKEN>`):

| Remote MCP Connector | Streamable HTTP Endpoint | Glama Connector |
| --- | --- | --- |
| **EUDR TRACES GeoJSON Validator & Annex I** | `https://mcp.apify.com/?tools=nathanmyers/eudr-geojson-compliance-validator` | [![EUDR MCP connector](https://glama.ai/mcp/connectors/io.github.NatanMyers/eudr-geojson-compliance-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.NatanMyers/eudr-geojson-compliance-mcp) |
| **Israel Government Tenders & Corporate KYB** | `https://mcp.apify.com/?tools=nathanmyers/israel-gov-tenders-api,nathanmyers/israel-companies-kyb-api` | [![Israel Tenders & KYB MCP connector](https://glama.ai/mcp/connectors/io.github.NatanMyers/israel-tenders-kyb-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.NatanMyers/israel-tenders-kyb-mcp) |
| **Cloud, CDN & Verified AI Crawler IP Lookup** | `https://mcp.apify.com/?tools=nathanmyers/cloud-ai-crawler-ip-lookup` | [![Cloud AI Crawler IP MCP connector](https://glama.ai/mcp/connectors/io.github.NatanMyers/cloud-ai-crawler-ip-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.NatanMyers/cloud-ai-crawler-ip-mcp) |
| **EU CTIS Clinical Trials & Protocol Monitor** | `https://mcp.apify.com/?tools=nathanmyers/eu-ctis-clinical-trials` | [![EU CTIS MCP connector](https://glama.ai/mcp/connectors/io.github.NatanMyers/eu-ctis-clinical-trials-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.NatanMyers/eu-ctis-clinical-trials-mcp) |

### Install in Gemini CLI

```bash
gemini extensions install https://github.com/NatanMyers/apify-mcp-portfolio
```

### Agentic Payments (Apify AGI / x402) Quickstart

All 5 live Actors run under `LIMITED_PERMISSIONS` + Pay-Per-Event pricing, making them automatically callable via [Apify AGI](https://agi.apify.com) (prepaid spend-capped tokens settled with x402 USDC, MPP, Skyfire, or card):

```bash
curl -sS -X POST "https://mcp.apify.com/?tools=nathanmyers/eudr-geojson-compliance-validator" \
  -H "Authorization: Bearer $APIFY_AGI_OR_APIFY_TOKEN" \
  -H "MCP-Protocol-Version: 2026-07-28" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Workflow Integrations & CI

- **n8n Pure-HTTP Workflows ([`templates/n8n/`](./templates/n8n/README.md)):** [`01-eudr-geojson-gate.json`](./templates/n8n/01-eudr-geojson-gate.json), [`03-israel-gov-tenders-digest.json`](./templates/n8n/03-israel-gov-tenders-digest.json), [`04-cloud-ai-bot-waf-verifier.json`](./templates/n8n/04-cloud-ai-bot-waf-verifier.json), [`05-eu-ctis-trial-monitor.json`](./templates/n8n/05-eu-ctis-trial-monitor.json), [`06-israel-companies-kyb-screener.json`](./templates/n8n/06-israel-companies-kyb-screener.json).
- **Make.com & Clay.com Recipes:** [`templates/make/README.md`](./templates/make/README.md) and [`templates/clay/README.md`](./templates/clay/README.md).
- **Daily CI Audit & Health Checks:** Runs daily at `05:00 UTC` (billing settlement + upstream canaries) and `06:00 UTC` (`typecheck:all`, `build:all`, `test:all`, `smoke:all`).

## Compliance Notice

Utilities are technical pre-flight and decision-support tools only—not legal, regulatory, cybersecurity, clinical, or financial advice. Licensed under the [MIT License](./LICENSE).
