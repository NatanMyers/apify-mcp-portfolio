# Changelog

## 2026-12-21
- Added `.actor/key_value_store_schema.json` documenting the zero-PII `RUN_SUMMARY` feed-coverage collection.
- Added pre-filled IP attribution & bot spoof checks in `input_schema.json`, updated Store description to reflect all 21 live CIDR feeds, and added How to Use and FAQ sections to README.

## 2026-12-16
- Added live Anthropic crawler IP ranges (`claude.com/crawling/bots.json` / `ClaudeBot`) and OpenAI `adsbot.json` alongside AWS, GCP, Oracle, DigitalOcean, Linode, Cloudflare, Fastly, OpenAI, Perplexity, Googlebot, Bingbot, and Applebot (`sourcesNotLoaded` tracking).
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`200` IPs/run), zero-PII guarantees, and standardized compliance disclaimer.
