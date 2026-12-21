Classify batches of up to **10,000 IPv4 and IPv6 addresses** in under 5 seconds against **21 official machine-published CIDR feeds** refreshed live on every run — unifying Cloud providers, CDNs, Search Engines, and Verified AI Crawlers in one fast lookup.

Built for SecOps/WAF teams, analytics pipelines, Clay/n8n/Make automations, and AI agents via MCP. Runs pure HTTP with strict zero-IP-logging privacy — giving you roughly **2,500 verified IP classifications per month on Apify's free `$5` plan**.

## How to Use

1. Click **Try for free** to open the pre-filled sample classifying a Cloudflare IP, a verified OpenAI `OAI-SearchBot` IP, and a spoofed AWS IP claiming `GPTBot`.
2. Paste raw IPv4/IPv6 addresses into **IPv4 / IPv6 Addresses to Classify** (`ips`), or supply `{ ip, claimedBot }` pairs in **Bot / User-Agent Spoof Checks** (`checks`).
3. Optionally narrow loaded feeds via `includeProviders` (or leave empty to query all 21 official feeds).
4. Click **Start** and export structured JSON/CSV verdicts from the **Dataset** tab or inspect feed health in the free **`RUN_SUMMARY`** Key-Value Store record.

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

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Empty `[]` batches and malformed IP strings incur `$0` lookup charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `ip-classified` *(primary)* | Valid IPv4 / IPv6 address attributed | `$0.002` (`$2/1k`) | `$0.0016` (`$1.60/1k`) | `$0.0012` (`$1.20/1k`) |

- **Monthly `$5` Free Plan Yield:** ~2,500 verified IP classifications per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts are gracefully capped at **200 IPs per run** without failing runs. Upgrade to any paid Apify plan for up to 10,000 IPs per run.

## Live Provider Feeds, Spoof Detection & Zero-PII Logging

- **21 Official Runtime CIDR Sources (Never Hardcoded):**
  - **AI Crawlers:** OpenAI (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `AdsBot`), Anthropic (`ClaudeBot` / `claude.com/crawling/bots.json`), Perplexity (`PerplexityBot`, `Perplexity-User`), Google User-Triggered Fetchers.
  - **Search Engines:** Googlebot, Google Special Crawlers, Microsoft Bingbot, Applebot.
  - **Clouds & CDNs:** Amazon Web Services (AWS), Google Cloud (GCP), Google Services, Oracle Cloud (OCI), Cloudflare (IPv4 + IPv6), Fastly, DigitalOcean, Akamai / Linode.
- **Anti-Spoofing (`checks: [{ ip, claimedBot }]`):** Classifies every bot user-agent claim as `VERIFIED`, `SPOOFED`, or `UNVERIFIABLE` (catching scrapers spoofing `GPTBot`, `ClaudeBot`, or `Googlebot` from residential/cloud IPs), including IPv4-mapped IPv6 (`::ffff:a.b.c.d`) resolution.
- **Resilient Feed Accounting & Strict Zero-PII:** Any timed-out upstream feed is cleanly recorded in `RUN_SUMMARY.sourcesNotLoaded` without aborting the batch, and **caller IP addresses are never written to logs or `RUN_SUMMARY`**.

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` API or MCP calls classify 3 sample IPs across AWS, Cloudflare, and OpenAI in ~3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `ips` | 3 samples on `{}` | Up to 10,000 IPv4/IPv6 addresses (Free tier capped at 200/run; pass `[]` for `$0`) |
| `checks` | `[]` | Array of `{ "ip": "...", "claimedBot": "GPTBot" }` bot-spoof verification pairs |
| `includeProviders` | All 21 feeds | Optional subset filter (`aws`, `gcp`, `cloudflare`, `openai`, `anthropic`, `perplexity`, `googlebot`, `bingbot`) |

- **Key-Value Store Output:** Every run writes a free `RUN_SUMMARY` record (`application/json`) listing loaded CIDR feed counts and `sourcesNotLoaded` with zero IP addresses stored.
- **Security & Runtime Specs:** Pure-HTTP Node.js 22 (`128–256 MB` RAM), `LIMITED_PERMISSIONS`, zero browsers or proxy overhead.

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

## FAQ & Troubleshooting

### Why are CIDR ranges fetched live instead of bundled?
AI crawler operators rotate IP ranges frequently (for example, Anthropic and OpenAI periodically add or retire prefixes). Fetching all 21 official JSON/CSV feeds live guarantees up-to-date verification without stale hardcoded lists.

### What happens if one provider's CIDR endpoint temporarily times out?
The Actor never fails your batch because of a single slow provider. It records the skipped feed name inside `RUN_SUMMARY.sourcesNotLoaded` and completes classification across all remaining loaded feeds.

### Are my submitted IP addresses stored in logs?
No. Caller IP addresses are never written to Actor logs or `RUN_SUMMARY`, and runs execute under `LIMITED_PERMISSIONS`.

## More Zero-PII Compliance & B2B Data APIs

| Actor | Best Recurring Use Case | Apify Store URL |
| --- | --- | --- |
| **Cloud, CDN & Verified AI Bot IP Lookup API** | Attribute AWS/GCP/Cloudflare IPs & catch spoofed GPTBot/ClaudeBot hits | [apify.com/nathanmyers/cloud-ai-crawler-ip-lookup](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) |
| **EUDR GeoJSON Validator, Auto-Fixer & Annex I** | Validate/auto-fix TRACES NT farm GeoJSON & check Reg. (EU) 2026/2102 CN codes | [apify.com/nathanmyers/eudr-geojson-compliance-validator](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) |
| **Israel Gov Tenders & Exemptions (מכרזים)** | Daily delta monitor for tenders, sole-source exemptions & contracts | [apify.com/nathanmyers/israel-gov-tenders-api](https://apify.com/nathanmyers/israel-gov-tenders-api) |
| **Israel Companies KYB (ח.פ.), Amutot & Builders** | Screen Israeli corporations, breaching flags, nonprofits & contractors | [apify.com/nathanmyers/israel-companies-kyb-api](https://apify.com/nathanmyers/israel-companies-kyb-api) |
| **EU CTIS Clinical Trials API & Change Monitor** | Track EU CTIS sponsors, member states, NCT links & protocol changes | [apify.com/nathanmyers/eu-ctis-clinical-trials](https://apify.com/nathanmyers/eu-ctis-clinical-trials) |

## Compliance & Accuracy Disclaimer

Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by OpenAI, Anthropic, Perplexity, Google, Microsoft, AWS, Cloudflare, or any listed provider. Always verify outputs against official provider documentation before firewall or compliance changes.
