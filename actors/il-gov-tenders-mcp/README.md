# Israel Government Tenders & Exemptions (Open Data / MCP)

A fast, pure-HTTP Apify Actor and native **MCP tool** for searching Israeli government tenders (`office`), central procurement tenders (`central`), and tender exemptions (`exemptions`) using the public **BudgetKey Open Data** API (`next.obudget.org`).

## Key Features
- **Zero-PII & TOS-Compliant:** Queries public open-data JSON endpoints (no browser automation or anti-bot circumvention) and explicitly strips personal contact fields (`contact`, `contact_email`) from every output record.
- **Hebrew & English Search:** Supports Hebrew procurement terms (`תוכנה`, `סייבר`, `ענן`, `ייעוץ`) or tender IDs (`2026`).
- **Actionable Filtering:** Filter by tender type (`office`, `central`, `exemptions`), ministry/publisher name, open submission deadlines (`activeOnly`), publication date (`publishedSince`), and contract volume (`minVolumeIls`).
- **Pure-HTTP Efficiency:** Lightweight Node.js runtime without Chromium — fast execution and predictable Pay-Per-Event pricing.

## Use with MCP Clients (Claude, ChatGPT, n8n, Make)
Because `.actor/input_schema.json` uses typed fields and clear descriptions, this Actor automatically exposes as an MCP tool through the Apify MCP Server:
- Ask your AI agent: *"Find open Israeli central government tenders for cloud or cybersecurity published in 2026."*

## Output Example
```json
{
  "publicationId": 4000618729,
  "tenderId": "9-2026",
  "tenderType": "central",
  "tenderTypeHe": "מכרז מרכזי",
  "pageTitle": "משרד האוצר: מכרז מרכזי - מכרז 09-2026 לאספקת אמצעי תצוגה למשרדי הממשלה",
  "publisher": "משרד האוצר",
  "subjects": ["ציוד מחשוב"],
  "volume": 2500000,
  "currency": "ILS",
  "status": "פתוח להגשה",
  "publicationDate": "2026-12-01",
  "claimDate": "2027-01-20T13:00:00",
  "sourceUrl": "https://mr.gov.il/ilgstorefront/he/p/...",
  "budgetKeyUrl": "https://next.obudget.org/i/..."
}
```

## Attribution
Data sourced from public Israeli government procurement disclosures indexed by [BudgetKey / Open Budget (הסדנא לידע ציבורי)](https://next.obudget.org).
