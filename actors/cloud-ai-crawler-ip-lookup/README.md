# Cloud, CDN & Verified AI Bot IP Lookup (AWS, GCP, OpenAI, Cloudflare)

Classify batches of up to **10,000 IPv4 and IPv6 addresses** in `<5 seconds` against **19 official machine-published CIDR feeds** — unifying public Cloud providers, CDNs, Search Engines, and Verified AI Crawlers in one fast lookup (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**).

## Supported Official CIDR Sources (Refreshed Live Per Run)
- **Cloud Providers:** Amazon Web Services (AWS), Google Cloud (GCP), Google Services, Oracle Cloud (OCI), DigitalOcean, Akamai / Linode
- **CDNs:** Cloudflare (IPv4 + IPv6), Fastly
- **Verified AI Crawlers:** OpenAI (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`), Perplexity (`PerplexityBot`, `Perplexity-User`), Google User-Triggered Fetchers
- **Verified Search Bots:** Googlebot, Google Special Crawlers, Microsoft Bingbot, Applebot

## Anti-Spoofing & Privacy Architecture
- **Bot Spoof Verification (`checks: [{ ip, claimedBot }]`):** Detects scrapers impersonating `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Googlebot`, `Bingbot`, or `Applebot` (`VERIFIED` vs `SPOOFED` vs `UNVERIFIABLE`).
- **IPv4-Mapped IPv6 Support:** Automatically checks both native IPv6 ranges and underlying IPv4 ranges for `::ffff:a.b.c.d` addresses.
- **Strict Zero-PII Logging:** Caller IP addresses are never logged to stdout or written into `RUN_SUMMARY`.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `ips` | string[] | Sample IPs on `{}` | Up to 10,000 IPv4/IPv6 addresses (pass `[]` for `$0` no-op) |
| `checks` | object[] | — | Array of `{ "ip": "...", "claimedBot": "GPTBot" }` spoof checks |
| `includeProviders` | string[] | All 19 feeds | Optional provider subset (`aws`, `gcp`, `cloudflare`, `openai`, `perplexity`, `googlebot`, `bingbot`) |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no platform usage fees)
- **`ip-classified`:** `$0.003` per valid IPv4/IPv6 address (`$3.00 / 1,000` IPs; malformed IPs and empty `[]` batches incur `$0`).

## n8n / Make / MCP Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~cloud-ai-crawler-ip-lookup/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"checks":[{"ip":"104.210.140.130","claimedBot":"OAI-SearchBot"},{"ip":"3.4.12.4","claimedBot":"GPTBot"}]}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/cloud-ai-crawler-ip-lookup`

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
