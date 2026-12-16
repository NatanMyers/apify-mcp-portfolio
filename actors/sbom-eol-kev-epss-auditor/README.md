# SBOM, End-of-Life & CISA KEV/EPSS Vulnerability Prioritizer

Ingest **CycloneDX / SPDX SBOMs** or software inventories and fuse **4 keyless authoritative security feeds** into a prioritized **EU Cyber Resilience Act (CRA)** and **SOC 2** patch-triage scorecard (`256 MB` RAM, pure HTTP):

1. **endoflife.date v1:** End-of-life status, EOL dates, LTS status, and latest maintained versions across ~500 runtimes, OSes, and databases.
2. **CISA KEV Catalog:** Confirms whether CVEs are **actively exploited in the wild** (and ransomware-linked).
3. **FIRST EPSS:** Live 30-day exploitation probability and percentile for every discovered CVE.
4. **OSV.dev Batch API:** Package vulnerability queries across `npm`, `PyPI`, `Maven`, `Go`, `crates.io`, `NuGet`, `RubyGems`, and `Packagist`.

## Output Scoring
Each component receives a `0–100` `priorityScore`, `riskTier` (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `OK`), `isEol`, `kevCves`, `maxEpss`, and a concrete `recommendedAction`.

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005`
- **`component-audited`:** `$0.006` per valid software component audited (`$6.00 / 1,000` components).
