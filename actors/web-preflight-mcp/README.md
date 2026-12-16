# Website Preflight Audit & Tech/Privacy/MCP Inspector

An ultra-fast, pure-HTTP Apify Actor and native **MCP tool** (`web-preflight-mcp`) for AI agents, n8n/Make automations, and compliance/lead-scoring pipelines.

Unlike heavy browser scrapers, this Actor parses HTTP headers and raw HTML using `cheerio` — delivering sub-second audits with zero Chromium overhead and built-in **SSRF protection**.

## What It Inspects
- **HTTP & Security Headers:** Final URL after redirects, HTTP status, latency, `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Server`.
- **Tech Stack & Metadata:** Title, meta description, canonical, `lang`/`dir` (including Hebrew RTL), OpenGraph tags, JSON-LD `@type` list, and CMS/frameworks (WordPress, Elementor, Shopify, Wix, Webflow, Next.js, Nuxt, Astro, Cloudflare).
- **Tracking & Privacy Signals:** Pre-loaded analytics/ad pixels (GA4, GTM, Meta Pixel, TikTok, LinkedIn, Hotjar, Clarity, HubSpot, Stripe/Paddle/Polar/Lemon Squeezy), consent/accessibility widgets, privacy & accessibility policy links, and pre-checked marketing consent checkboxes.
- **Static Accessibility Pre-Flight:** Missing `lang`, H1 counts, heading hierarchy skips, missing image `alt`, unlabeled inputs, zoom-disabling viewports, and skip links *(static HTML pre-flight indicator only, not legal certification)*.
- **Robots & AI Readiness:** `/robots.txt` (declared sitemaps + AI crawler rules such as `GPTBot`, `ClaudeBot`, `OAI-SearchBot`), `/sitemap.xml` status, and `/llms.txt` availability.
- **Pricing Signals:** Captures currency/price mentions on pricing pages for automated monitoring.
