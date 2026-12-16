# Apify Pure-HTTP Actors & MCP Portfolio

A monorepo of 7 self-contained, TOS-compliant, zero-PII, pure-HTTP TypeScript Apify Actors (`256 MB` RAM, `LIMITED_PERMISSIONS`, empty-input safe, Pay-Per-Event monetization, and automatic exposure as native **MCP / x402** tools on the Apify Store).

## Portfolio Actors (7)

### Wave 1 — Live on Apify Store
1. **[`actors/israel-gov-tenders-api`](./actors/israel-gov-tenders-api/README.md)** — Israel Government Tenders, Sole-Source Exemptions & Contracts API (`מכרזים ופטורים`) via BudgetKey Open Data
2. **[`actors/israel-companies-kyb-api`](./actors/israel-companies-kyb-api/README.md)** — Israel Corporate KYB Suite: Companies (`ח.פ.`), Nonprofits (`עמותות + ניהול תקין`) & Licensed Contractors (`פנקס הקבלנים`)
3. **[`actors/eudr-geojson-compliance-validator`](./actors/eudr-geojson-compliance-validator/README.md)** — EUDR TRACES GeoJSON Validator, Auto-Fixer & Amended Annex I Checker (`Reg. 2026/2102` + `2025/1093`)
4. **[`actors/cloud-ai-crawler-ip-lookup`](./actors/cloud-ai-crawler-ip-lookup/README.md)** — Cloud, CDN & Verified AI Bot IP Lookup (AWS, GCP, Oracle, Cloudflare, Fastly, OpenAI, Perplexity, Googlebot, Bingbot)
5. **[`actors/eu-ctis-clinical-trials`](./actors/eu-ctis-clinical-trials/README.md)** — EU Clinical Trials (CTIS) API & Protocol Change Monitor (`euclinicaltrials.eu`)

### Wave 2 — Built & Ready to Publish (24h Publication Cap Reset)
6. **[`actors/commerce-edi-x12-edifact-api`](./actors/commerce-edi-x12-edifact-api/README.md)** — B2B EDI X12 & EDIFACT Bidirectional Parser, Validator & Generator (`850/855/856/810/997`, `ORDERS/DESADV/INVOIC`)
7. **[`actors/sbom-eol-kev-epss-auditor`](./actors/sbom-eol-kev-epss-auditor/README.md)** — SBOM, End-of-Life (`endoflife.date`) & CISA KEV / FIRST EPSS / OSV.dev Vulnerability Prioritizer

## Monorepo Commands

```bash
npm run install:all
npm run typecheck:all
npm run build:all
npm run test:all
npm run smoke:all
```

Every directory inside `actors/` is 100% self-contained (`package.json`, `Dockerfile`, `.actor/`, `src/`, `tests/`) so Apify builds each Actor cleanly from its subfolder on GitHub.
