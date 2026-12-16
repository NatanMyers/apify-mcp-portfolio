# Cloud, CDN & Verified AI Bot IP Lookup (AWS, GCP, OpenAI, Cloudflare)

Classify batches of up to **10,000 IPv4 and IPv6 addresses** in `<3 seconds` against **19 official machine-published CIDR feeds** — unifying public Cloud providers, CDNs, Search Engines, and Verified AI Crawlers in one zero-latency lookup.

## Supported Official CIDR Sources (Refreshed Live Per Run)
- **Cloud Providers:** Amazon Web Services (AWS), Google Cloud (GCP), Google Services, Oracle Cloud (OCI), DigitalOcean, Akamai / Linode
- **CDNs:** Cloudflare (IPv4 + IPv6), Fastly
- **Verified AI Crawlers:** OpenAI (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`), Perplexity (`PerplexityBot`, `Perplexity-User`), Google User-Triggered Fetchers
- **Verified Search Bots:** Googlebot, Google Special Crawlers, Microsoft Bingbot, Applebot

## Anti-Spoofing & Privacy Architecture
- **Bot Spoof Verification (`checks: [{ ip, claimedBot }]`):** Detects scrapers impersonating `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Googlebot`, `Bingbot`, or `Applebot` (`VERIFIED` vs `SPOOFED` vs `UNVERIFIABLE`).
- **Strict Zero-PII Logging:** Caller IP addresses are never logged to stdout or written into `RUN_SUMMARY`.
- **Zero Per-IP External Lookups:** Builds an in-memory BigInt binary radix trie across all loaded CIDR ranges in pure Node.js (`256 MB` RAM).

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005`
- **`ip-classified`:** `$0.003` per valid IPv4/IPv6 address (`$3.00 / 1,000` IPs; malformed inputs are not billed).
