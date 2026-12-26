Audit **CycloneDX and SPDX SBOMs** or software inventories against four authoritative open feeds — **endoflife.date v1**, **OSV.dev batch**, **CISA Known Exploited Vulnerabilities (KEV)**, and **FIRST EPSS** — with prioritized **EU Cyber Resilience Act (CRA) Article 14** 24h/72h reporting flags (enforced since **September 11, 2026**, carrying penalties up to EUR 15M or 2.5% of global annual turnover).

Built in pure-HTTP, zero-PII Node.js 22 (`128–256 MB` RAM, **`LIMITED_PERMISSIONS`**, no browsers or embedded LLMs) for DevSecOps CI/CD gates, MSP/vCISO compliance monitoring, n8n/Make alerting, and MCP agents — giving you roughly **625 audited components per month on Apify's free `$5` plan**.

## How to Use

1. Click **Try for free** to open the pre-filled Node.js 18 + Lodash component inventory example.
2. Edit **Software Components / Runtimes Inventory** (`components`), paste a **CycloneDX or SPDX SBOM JSON** (`sbom`), or point to a public manifest URL (`sbomUrl`).
3. Leave **Max OSV Vuln Detail Lookups per Component** at `6` for sub-5s CI/CD triage, or raise it up to `25` for deep historical CVE audits.
4. Click **Start** to inspect KEV-first prioritized findings in the **Dataset** tab, view the free **`RUN_SUMMARY`** in Key-Value Store, or integrate with GitHub Actions, n8n, Make, or MCP.

## Sample Output

```json
{
  "name": "org.apache.logging.log4j:log4j-core",
  "version": "2.14.1",
  "ecosystem": "Maven",
  "eolProduct": null,
  "isEol": null,
  "osvVulnCount": 4,
  "kevCves": ["CVE-2021-44228"],
  "maxEpss": 0.9432,
  "euCraArticle14Alert": true,
  "priorityScore": 95,
  "riskTier": "CRITICAL",
  "recommendedAction": "URGENT (EU CRA Art. 14 24h/72h & CISA KEV active exploit): Patch CVE-2021-44228 immediately."
}
```

## Pay-Per-Event Pricing & Free Tier

Platform compute and network costs are **included** (`apify-actor-start` stays `$0.00005` with 5 seconds of free compute included). **Empty `[]` batches and unparseable component items incur `$0` audit charges.**

| Event | What It Bills | FREE & BRONZE | SILVER (-20%) | GOLD / PLATINUM / DIAMOND |
| --- | --- | --- | --- | --- |
| `apify-actor-start` | Run startup (includes 5s free compute) | `$0.00005` | `$0.00005` | `$0.00005` |
| `component-audited` *(primary)* | Valid software component audited | `$0.008` (`$8/1k`) | `$0.0064` (`$6.40/1k`) | `$0.005` (`$5/1k`) |

- **Monthly `$5` Free Plan Yield:** ~625 audited components per month.
- **Free-Tier Per-Run Cap:** Unpaid accounts (`userIsPaying = false`) are gracefully capped at **25 components per run** without failing runs. Upgrade to any paid Apify plan for full enterprise SBOM manifests.

## EU CRA Art. 14 & Vulnerability Prioritization Logic

- **CISA KEV Sorted First:** Output rows always place **CISA KEV-listed components first** ahead of pure EPSS scores (`euCraArticle14Alert: true`), ensuring zero-day KEV additions with <1% initial EPSS never get buried under noisy theoretical CVEs.
- **Four Authoritative Keyless Feeds:**
  - **endoflife.date `/api/v1/`:** Evaluates EOL dates, LTS status, and latest release cycles across runtimes/databases (Node.js, Python, PostgreSQL, Nginx, Alpine, Debian, Kubernetes, etc.) via mapped product slugs without spamming 404 requests.
  - **OSV.dev `/v1/querybatch`:** Resolves vulnerabilities across `npm` (including scoped `@scope/pkg` PURLs), `PyPI`, `Maven`, `Go`, `crates.io`, `NuGet`, `RubyGems`, and `Packagist` with clean `purl@version` handling.
  - **CISA KEV Catalog:** Surfaces active exploitation and ransomware campaign associations (`knownRansomwareCampaignUse`) plus federal remediation due dates.
  - **FIRST EPSS API:** Queries batched 30-day exploitation probability scores within URL query bounds (`<= 1,800` chars per batch) for reliable large-SBOM execution.

## Input & Storage Quick Reference

Zero fields are `required` — empty `{}` audits a built-in Node.js / Lodash / PostgreSQL sample stack in ~3 seconds.

| Field | Default | Description |
| --- | --- | --- |
| `components` | Sample stack on `{}` | Array of `{ name, version, ecosystem, product, purl, cveIds }` (pass `[]` for `$0` no-op) |
| `sbom` | — | CycloneDX JSON (`bomFormat: "CycloneDX"`) or SPDX JSON document |
| `sbomUrl` | — | Public HTTPS URL returning a CycloneDX or SPDX JSON manifest |
| `maxVulnLookupsPerComponent` | `6` | Detail OSV lookups per component (`1–25`; keep `<=6` for fast, low-cost runs) |

- **Key-Value Store Outputs:** Every run writes a free `RUN_SUMMARY` record (`application/json`) summarizing total components audited, KEV/EU CRA Article 14 alert counts, EOL detections, and upstream feed status.
- **Security & Runtime Specs:** Pure Node.js 22 (`128–256 MB` RAM), `LIMITED_PERMISSIONS`, zero browsers, zero embedded LLMs, zero PII stored.

## n8n, Make & MCP Integration

- **MCP Server Tool URL:** `https://mcp.apify.com?tools=nathanmyers/sbom-eol-kev-epss-auditor`
- **n8n Verified Node (`@apify/n8n-nodes-apify`):** Pass a CycloneDX JSON from GitHub Releases or S3 into `sbom`, then filter `euCraArticle14Alert === true || isEol === true` to trigger Slack/PagerDuty CRA triage alerts.
- **Make.com Synchronous REST API Call:**
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~sbom-eol-kev-epss-auditor/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"components":[{"name":"nodejs","product":"nodejs","version":"18.19.0","ecosystem":"npm"},{"name":"org.apache.logging.log4j:log4j-core","version":"2.14.1","purl":"pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1"}]}'
```

## FAQ & Troubleshooting

### Why are CISA KEV vulnerabilities ranked above high-EPSS CVEs?
Newly added CISA KEV entries often have `<1%` or missing EPSS scores on listing day even though active exploitation is confirmed in the wild. Under EU CRA Article 14, actively exploited vulnerabilities trigger mandatory 24h early-warning and 72h notification windows, so KEV hits are always sorted to the top with `euCraArticle14Alert: true`.

### Which package ecosystems and SBOM formats are supported?
CycloneDX JSON, SPDX JSON, and custom `components[]` arrays across `npm` (including scoped `@org/pkg` PURLs), `PyPI`, `Maven`, `Go`, `crates.io`, `NuGet`, `RubyGems`, and `Packagist`, plus runtime EOL tracking for Node.js, Python, PostgreSQL, Nginx, Alpine, Debian, Kubernetes, and more.

### How do I audit an SBOM with more than 25 components?
Free-tier accounts are capped at 25 components per run without failing the run. Upgrading to any paid Apify plan unlocks full enterprise SBOM manifests while keeping platform compute included.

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
