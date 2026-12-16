# B2B EDI X12 & EDIFACT Parser, Validator & Generator (850/810/856/997)

Zero-dependency bidirectional B2B commerce EDI engine for **n8n, Make, Shopify/NetSuite suppliers, 3PLs, and MCP agents** (`256 MB` RAM default, capped at `512 MB`, **`LIMITED_PERMISSIONS`**, sub-2s deterministic runs).

## Supported Transaction Sets
- **ANSI X12:** `850` (Purchase Order), `855` (PO Acknowledgment), `856` (Advance Ship Notice / ASN), `810` (Invoice), `997` (Functional Acknowledgment)
- **UN/EDIFACT:** `ORDERS`, `DESADV`, `INVOIC`

## Key Features
- **Bidirectional JSON ↔ EDI:** Parse incoming X12/EDIFACT interchanges (with UTF-8 BOM tolerance and automatic separator/UNA detection) into clean typed JSON *or* generate compliant EDI envelopes (with valid `UNA:+.? '` header, EDIFACT `?` character escaping, and exact `SE01`/`UNT01` segment counts).
- **Envelope & Control Validation:** Verifies `ISA`/`IEA`, `GS`/`GE`, `ST`/`SE`, and `UNB`/`UNZ`, `UNH`/`UNT` segment counts, balance, and control-number alignment.
- **Hard Upfront HIPAA PHI Gate:** Immediately rejects healthcare transaction sets (`837`, `835`, `270`, `271`, `276`, `277`, `278`, `834`, `275`) across asterisk, pipe, and caret delimiters before parsing, storing, or billing.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `mode` | string | `"auto"` | `"auto"`, `"parse"`, `"validate"`, or `"generate"` |
| `ediText` | string | — | Raw X12 or UN/EDIFACT interchange to parse/validate |
| `generatePayload` | object | — | Structured JSON `{ standard, transactionSet, documentNumber, items, ... }` |
| `documents` | array | — | Batch list of raw EDI strings or generation objects (pass `[]` for `$0` no-op) |
| `includeRawSegments` | boolean | `true` | Attach full parsed `segments[]` array alongside typed `summary` |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no separate compute surcharges)
- **`edi-interchange`:** `$0.008` per commerce EDI document processed/generated (`$8.00 / 1,000` interchanges). **Blocked HIPAA sets, empty `[]` batches, and unparseable empty texts incur `$0`.**

## n8n / Make / MCP Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~commerce-edi-x12-edifact-api/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"mode":"generate","generatePayload":{"standard":"X12","transactionSet":"850","documentNumber":"PO-2026-101","currency":"USD","items":[{"quantity":10,"unit":"EA","unitPrice":24.5,"sku":"SKU-100"}]}}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/commerce-edi-x12-edifact-api`

## Sample Output
```json
{
  "name": "primary-edi-document",
  "mode": "generate",
  "standard": "X12",
  "transactionSet": "850",
  "status": "GENERATED",
  "isValid": true,
  "errorCount": 0,
  "segmentCount": 12,
  "summary": {
    "documentType": "Purchase Order (850)",
    "poNumber": "PO-2026-101",
    "currency": "USD",
    "lineItemCount": 1
  }
}
```
