# Changelog

## 2026-12-16
- Added dynamic CKAN `package_show` resource UUID resolution fallback for `data.gov.il` registries plus polite pagination delays and `Source: data.gov.il` attribution.
- Added CKAN `city` query pushdown and multi-branch aggregation (`contractorDetails.branches[]`) for Licensed Contractors (`MISPAR_KABLAN`).
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`25` entities/run), and standardized compliance disclaimer.
