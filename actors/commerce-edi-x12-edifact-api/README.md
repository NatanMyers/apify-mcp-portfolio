# B2B EDI X12 & EDIFACT Parser, Validator & Generator (850/810/856/997)

Zero-dependency bidirectional B2B commerce EDI engine for **n8n, Make, Shopify/NetSuite suppliers, 3PLs, and MCP agents** (`256 MB` RAM, sub-2-second runs, zero external API calls).

## Supported Transaction Sets
- **ANSI X12:** `850` (Purchase Order), `855` (PO Acknowledgment), `856` (Advance Ship Notice / ASN), `810` (Invoice), `997` (Functional Acknowledgment)
- **UN/EDIFACT:** `ORDERS`, `DESADV`, `INVOIC`

## Key Features
- **Bidirectional JSON ↔ EDI:** Parse incoming X12/EDIFACT interchanges into clean typed JSON *or* generate compliant EDI envelopes (with exact `SE01`/`UNT01` segment counts and control numbers) from JSON.
- **Envelope & Control Validation:** Verifies `ISA`/`IEA`, `GS`/`GE`, `ST`/`SE`, and `UNB`/`UNZ`, `UNH`/`UNT` segment counts, balance, and control-number alignment.
- **Hard Upfront HIPAA PHI Gate:** Immediately rejects healthcare transaction sets (`837`, `835`, `270`, `271`, `276`, `277`, `278`, `834`, `275`) before parsing, storing, or billing.

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005`
- **`edi-interchange`:** `$0.008` per commerce EDI document processed/generated (`$8.00 / 1,000` interchanges; blocked HIPAA or empty inputs are not billed).
