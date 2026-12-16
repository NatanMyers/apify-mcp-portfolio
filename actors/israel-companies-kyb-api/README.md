# Israel Corporate KYB Suite: Companies (ח.פ.), Nonprofits & Contractors

Verify, enrich, and monitor **Israeli legal entities** across three official `data.gov.il` registries in one pure-HTTP API (`256 MB` RAM, zero browser overhead):

1. **Companies Registrar (רשם החברות — ח.פ.):** ~735,000 Israeli corporations, active status (`פעילה`), **violating-company flags (`חברה מפרה`)**, incorporation dates, annual report years, and newest incorporations feed.
2. **Nonprofits / Amutot Registrar (רשם העמותות — ע"ר):** Registered nonprofits with automatic **Proper Management certificate enrichment (`אישור ניהול תקין`)**, turnover, volunteers/employees, and goals.
3. **Licensed Contractors Registry (פנקס הקבלנים הרשומים):** Contractor license numbers (`MISPAR_KABLAN`), linked corporate `ח.פ.`, branch codes (`ענף`), classification tiers (`סיווג`), and financial limits (`היקף`).

## Features & Compliance
- **Zero-PII Normalized Output:** Personal contact phones (`MISPAR_TEL`), emails (`EMAIL`), employee names (`OVDIM`), and street/apartment details are stripped before dataset storage.
- **Stateful `onlyNew` Delta Monitoring:** Track daily new incorporations or flag alerts when an existing supplier becomes **`חברה מפרה`** or loses **`ניהול תקין`**.
- **Empty-Input Safe:** Works immediately with `{}` (no required fields) for MCP / x402 agents and daily Apify QA checks.

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005` (includes 5s free compute up to 1 GB RAM)
- **`entity-record`:** `$0.004` per normalized KYB entity (`$4.00 / 1,000` records). **Empty delta runs incur `$0` record charges.**

## Quick Input Examples
- **Batch KYB check:** `{ "registries": ["companies", "amutot"], "entityNumbers": ["510000011", "580000016"] }`
- **Daily new incorporations feed:** `{ "registries": ["companies"], "latestFirst": true, "onlyNew": true, "maxResults": 50 }`
- **Licensed contractors search:** `{ "registries": ["contractors"], "city": "תל אביב", "maxResults": 25 }`
