# Pure-HTTP n8n Workflow Templates (Zero Community-Node Install)

Every workflow below uses n8n's built-in **HTTP Request** node (`n8n-nodes-base.httpRequest`) with a single **Header Auth** credential (`Apify Bearer Auth` -> `Authorization: Bearer <YOUR_APIFY_TOKEN>`), `retryOnFail: false` on paid synchronous runs to prevent timeout double-billing, and explicit error/unknown branches so nothing fails silently.

| Template | Use Case | Target Apify Store Actor | Status |
| --- | --- | --- | --- |
| [`01-eudr-geojson-gate.json`](./01-eudr-geojson-gate.json) | Hash-first EUDR TRACES GeoJSON pre-flight gate with URL snapshot freeze, duplicate-hash skip (`$0`), immutable originals, and 3-way review routing | [EUDR GeoJSON Validator, Auto-Fixer & Annex I](https://apify.com/nathanmyers/eudr-geojson-compliance-validator) | **Live** |
| [`03-israel-gov-tenders-digest.json`](./03-israel-gov-tenders-digest.json) | Daily Hebrew/English Israeli tenders & sole-source exemptions digest with stateful `onlyNew` (`$0` on unchanged runs) | [Israel Gov Tenders & Exemptions (מכרזים)](https://apify.com/nathanmyers/israel-gov-tenders-api) | **Live** |
| [`04-cloud-ai-bot-waf-verifier.json`](./04-cloud-ai-bot-waf-verifier.json) | Real-time WAF/SIEM webhook verifying GPTBot/ClaudeBot/PerplexityBot/Googlebot IPs to block spoofed scrapers | [Cloud, CDN & Verified AI Bot IP Lookup API](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup) | **Live** |
| [`05-eu-ctis-trial-monitor.json`](./05-eu-ctis-trial-monitor.json) | Weekly EU CTIS clinical trial & protocol change monitor with NCT join keys and `$0` quiet-week skipping | [EU CTIS Clinical Trials API & Change Monitor](https://apify.com/nathanmyers/eu-ctis-clinical-trials) | **Live** |
| [`06-israel-companies-kyb-screener.json`](./06-israel-companies-kyb-screener.json) | Vendor KYB onboarding gate checking Israeli Companies (`ח.פ.`), breaching flags (`חברה מפרה`), Amutot, and Licensed Contractors | [Israel Companies KYB (ח.פ.), Amutot & Builders](https://apify.com/nathanmyers/israel-companies-kyb-api) | **Live** |
| [`02-eu-cra-sbom-kev-alerts.json`](./02-eu-cra-sbom-kev-alerts.json) | Daily EU CRA Article 14 SBOM / CISA KEV / EPSS / EOL triage workflow | `nathanmyers/sbom-eol-kev-epss-auditor` | **Staged (Wave 2)** |

## Quick Setup in n8n (60 Seconds)
1. Download any `.json` file above and click **Import from File** in n8n.
2. Create one **Header Auth** credential named `Apify Bearer Auth`:
   - **Name:** `Authorization`
   - **Value:** `Bearer <YOUR_APIFY_TOKEN>`
3. Connect Slack, Email, Jira, or your ERP/CRM node to the terminal output branches.

## Production EUDR Hash Audit Log (Postgres DDL)

`01-eudr-geojson-gate.json` uses n8n workflow static data out of the box so you can import and test it in 60 seconds with zero database setup. For multi-supplier production pipelines (surviving workflow edits/re-imports, handling concurrent executions, and persisting `VALIDATION_UNKNOWN` timeouts), swap the static-data lookup/write nodes for a Postgres/Supabase table keyed on `file_sha256`:

```sql
CREATE TABLE IF NOT EXISTS eudr_validation_audit (
  file_sha256      CHAR(64) PRIMARY KEY,
  status           TEXT NOT NULL CHECK (status IN (
                     'TRACES_READY',
                     'NEEDS_SUPPLIER_REVIEW',
                     'SUPPLIER_FIX_REQUIRED',
                     'VALIDATION_UNKNOWN'
                   )),
  first_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  original_sha256  CHAR(64),
  fixed_sha256     CHAR(64),
  original_kv_key  TEXT,
  fixed_kv_key     TEXT,
  verdict_reason   TEXT
);
```

- **Before calling Apify:** `INSERT INTO eudr_validation_audit (file_sha256, status) VALUES ($1, 'VALIDATION_UNKNOWN') ON CONFLICT (file_sha256) DO NOTHING RETURNING file_sha256;` — if `0` rows return, treat as a duplicate hash (or existing `VALIDATION_UNKNOWN` requiring inspection) without billing a second run.
- **After Apify responds:** `UPDATE eudr_validation_audit SET status = $2, updated_at = NOW(), original_sha256 = $3, fixed_sha256 = $4, original_kv_key = $5, fixed_kv_key = $6, verdict_reason = $7 WHERE file_sha256 = $1;`

