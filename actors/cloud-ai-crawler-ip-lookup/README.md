Classify batches of up to **10,000 IPv4 and IPv6 addresses** in `<5 seconds` against **21 official machine-published CIDR feeds** refreshed live on every run — unifying Cloud providers, CDNs, Search Engines, and Verified AI Crawlers in one fast lookup (`128–256 MB` RAM, **`LIMITED_PERMISSIONS`**, zero browser/proxy overhead).

## Sample Output

```json
{
  "ip": "104.210.140.130",
  "ipVersion": 4,
  "isValidIp": true,
  "primaryCategory": "ai_crawler",
  "primaryProvider": "OpenAI",
  "isVerifiedAiCrawler": true,
  "isCloudOrCdn": false,
  "claimedBot": "OAI-SearchBot",
  "botVerificationStatus": "VERIFIED",
  "matches": [
    { "cidr": "104.210.140.128/28", "category": "ai_crawler", "provider": "OpenAI", "service": "OAI-SearchBot", "region": null }
  ]
}
```

## Pay-Per-Event Pricing & Free Tier

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Empty `[]` batches and malformed IP inputs incur `$0` lookup charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `ip-classified` *(primary)* | Valid IPv4 / IPv6 address attributed | `$0.002` (`$2/1k`) | `$0.0016` (`$1.60/1k`) | `$0.0012` (`$1.20/1k`) |

- **Monthly `$5` Free Plan Yield:** ~2,500 verified IP classifications per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts (`userIsPaying = false`) are gracefully capped at **200 IPs per run** without failing runs. Upgrade to any paid Apify plan for up to 10,000 IPs per run.

## Live Provider Feeds, Spoof Detection & Zero-PII Logging

- **21 Official Runtime CIDR Sources (Never Hardcoded):**
  - **AI Crawlers:** OpenAI (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `AdsBot`), Anthropic (`ClaudeBot` / `claude.com/crawling/bots.json`), Perplexity (`PerplexityBot`, `Perplexity-User`), Google User-Triggered Fetchers.
  - **Search Engines:** Googlebot, Google Special Crawlers, Microsoft Bingbot, Applebot.
  - **Clouds & CDNs:** Amazon Web Services (AWS), Google Cloud (GCP), Google Services, Oracle Cloud (OCI), Cloudflare (IPv4 + IPv6), Fastly, DigitalOcean, Akamai / Linode.
- **Anti-Spoofing (`checks: [{ ip, claimedBot }]`):** Classifies every bot user-agent claim as `VERIFIED`, `SPOOFED`, or `UNVERIFIABLE` (catching scrapers spoofing `GPTBot`, `ClaudeBot`, or `Googlebot` from residential/cloud IPs), including IPv4-mapped IPv6 (`::ffff:a.b.c.d`) resolution.
- **Resilient Feed Accounting & Strict Zero-PII:** Any timed-out upstream feed is cleanly recorded in `RUN_SUMMARY.sourcesNotLoaded` without aborting the batch, and **caller IP addresses are never written to logs or `RUN_SUMMARY`**.

## Input Quick Reference

Zero fields are `required` — empty `{}` classifies 3 sample IPs across AWS, Cloudflare, and OpenAI in ~3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `ips` | 3 samples on `{}` | Up to 10,000 IPv4/IPv6 addresses (Free tier capped at 200/run; pass `[]` for `$0`) |
| `checks` | `[]` | Array of `{ "ip": "...", "claimedBot": "GPTBot" }` bot-spoof verification pairs |
| `includeProviders` | All 21 feeds | Optional subset filter (`aws`, `gcp`, `cloudflare`, `openai`, `anthropic`, `perplexity`, `googlebot`, `bingbot`) |

## Clay, n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/cloud-ai-crawler-ip-lookup`
- **Clay.com SIEM / WAF IP Enrichment Body:**
```json
{
  "checks": [{ "ip": "{{Client_IP}}", "claimedBot": "{{User_Agent}}" }]
}
```
- **Make.com / n8n Synchronous API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~cloud-ai-crawler-ip-lookup/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"checks":[{"ip":"104.210.140.130","claimedBot":"OAI-SearchBot"},{"ip":"3.4.12.4","claimedBot":"GPTBot"}]}'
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
