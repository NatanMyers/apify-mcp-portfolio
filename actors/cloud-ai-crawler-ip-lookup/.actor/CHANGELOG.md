# Changelog

## 2026-12-16
- Added live Anthropic crawler IP ranges (`claude.com/crawling/bots.json` / `ClaudeBot`) and OpenAI `adsbot.json` alongside AWS, GCP, Oracle, DigitalOcean, Linode, Cloudflare, Fastly, OpenAI, Perplexity, Googlebot, Bingbot, and Applebot (`sourcesNotLoaded` tracking).
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`200` IPs/run), zero-PII guarantees, and standardized compliance disclaimer.
