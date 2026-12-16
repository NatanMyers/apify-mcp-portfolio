# SBOM, End-of-Life & CISA KEV/EPSS Vulnerability Prioritizer

Ingest **CycloneDX / SPDX SBOMs** or software inventories and fuse **4 keyless authoritative security feeds** into a prioritized **EU Cyber Resilience Act (CRA)** and **SOC 2** patch-triage scorecard (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**, pure HTTP):

1. **endoflife.date v1:** End-of-life status, EOL dates, LTS status, and latest maintained versions across runtimes, OSes, frameworks, and databases (without spamming 404 lookups on ordinary packages).
2. **CISA KEV Catalog:** Confirms whether CVEs are **actively exploited in the wild** (and ransomware-linked).
3. **FIRST EPSS:** Live 30-day exploitation probability and percentile for every discovered CVE.
4. **OSV.dev Batch API:** Package vulnerability queries across `npm` (including scoped `@scope/pkg` PURLs), `PyPI`, `Maven`, `Go`, `crates.io`, `NuGet`, `RubyGems`, and `Packagist`.

## Output Scoring
Each component receives a `0–100` `priorityScore`, `riskTier` (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `OK`), `isEol`, `kevCves`, `maxEpss`, and an actionable `recommendedAction`.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `sbom` | object / string | — | CycloneDX (`bomFormat: "CycloneDX"`) or SPDX JSON document |
| `sbomUrl` | string | — | Public HTTPS URL returning a CycloneDX or SPDX JSON document |
| `components` | array | Sample stack on `{}` | List of `{ name, version, ecosystem, product, purl, cveIds }` (pass `[]` for `$0` no-op) |
| `maxVulnLookupsPerComponent` | integer | `6` | Cap per-component OSV detail lookups (`1–25`) |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no separate platform usage fees)
- **`component-audited`:** `$0.006` per valid software component audited (`$6.00 / 1,000` components; unparseable items & empty `[]` batches incur `$0`).

## n8n / Make / CI Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~sbom-eol-kev-epss-auditor/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"components":[{"name":"nodejs","product":"nodejs","version":"18.19.0","ecosystem":"npm"},{"name":"org.apache.logging.log4j:log4j-core","version":"2.14.1","purl":"pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1"}]}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/sbom-eol-kev-epss-auditor`

## Sample Output
```json
{
  "name": "org.apache.logging.log4j:log4j-core",
  "version": "2.14.1",
  "ecosystem": "Maven",
  "riskTier": "CRITICAL",
  "priorityScore": 95,
  "osvVulnCount": 4,
  "kevCves": ["CVE-2021-44228"],
  "maxEpss": 0.9432,
  "recommendedAction": "URGENT (CISA KEV / EU CRA active exploit): Patch CVE-2021-44228 immediately."
}
```
