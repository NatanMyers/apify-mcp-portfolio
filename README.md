# Apify Pure-HTTP Actors & MCP Portfolio

A monorepo of 8 self-contained, TOS-compliant, zero-PII, pure-HTTP TypeScript Apify Actors designed for low compute cost, Pay-Per-Event (PPE) monetization, and automatic exposure as native **MCP tools** on the Apify Store.

## Included Actors (8)

1. **[`actors/il-gov-tenders-mcp`](./actors/il-gov-tenders-mcp/README.md)** — Israel Government Tenders & Exemptions (BudgetKey Open Data)
2. **[`actors/web-preflight-mcp`](./actors/web-preflight-mcp/README.md)** — Website Preflight Audit (Tech, Pixels, Accessibility, Robots, Pricing)
3. **[`actors/public-ats-jobs-mcp`](./actors/public-ats-jobs-mcp/README.md)** — Public ATS Jobs Aggregator (Greenhouse, Lever, Ashby)
4. **[`actors/il-companies-registry-mcp`](./actors/il-companies-registry-mcp/README.md)** — Israel Companies Registry Lookup (`ח.פ.` / `data.gov.il`)
5. **[`actors/us-sec-filings-mcp`](./actors/us-sec-filings-mcp/README.md)** — US SEC EDGAR Filings & XBRL Financials
6. **[`actors/eu-vat-gleif-kyb-mcp`](./actors/eu-vat-gleif-kyb-mcp/README.md)** — EU VAT (VIES) & Global LEI (GLEIF) KYB Verifier
7. **[`actors/us-clinical-trials-mcp`](./actors/us-clinical-trials-mcp/README.md)** — ClinicalTrials.gov v2 & openFDA Drug Recalls
8. **[`actors/domain-dns-ssl-intel-mcp`](./actors/domain-dns-ssl-intel-mcp/README.md)** — Domain DNS, Email Auth (MX/SPF/DMARC), TLS & Zero-PII RDAP Intel

## Monorepo Commands

```bash
npm run install:all
npm run typecheck:all
npm run build:all
npm run test:all
npm run smoke:all
```

Every directory inside `actors/` is 100% self-contained (`package.json`, `Dockerfile`, `.actor/`, `src/`, `tests/`) so Apify can build each Actor directly from its subfolder on GitHub.
