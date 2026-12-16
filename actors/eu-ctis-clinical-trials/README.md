# EU Clinical Trials (CTIS) API & Protocol Change Monitor

Query and monitor European Union clinical trials directly from the keyless official **EU Clinical Trials Information System (CTIS)** REST API (`euclinicaltrials.eu`) — engineered for European pharma BI, CRO site-selection teams, and biotech MCP agents.

## Key Capabilities
- **Handles CTIS Quirks Automatically:** Uses mandatory `POST /ctis-public-api/search`, strips repetitive multi-language translation arrays, avoids HTTP 200 `{}` billing on unknown `ctNumber`s, and applies reliable country & date filtering.
- **Cross-Referenced & Enriched (`includeFullDetails: true`):** Extracts `nctNumber` (US ClinicalTrials.gov cross-reference), WHO UTN, EudraCT codes, investigational products, orphan drug flags, and per-country recruitment status.
- **Strict Zero-PII Output:** Sponsor extraction keeps organization names, types, and `businessKey` IDs while stripping investigator/contact names, emails, and phone numbers.
- **Protocol Change Delta Monitor (`onlyNewOrChanged`):** Tracks `ctStatus`, participating member states, `lastPublicationUpdate`, `decisionDateOverall`, and `resultsFirstReceived`, emitting exact `changedFields[]`.

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005`
- **`trial-record`:** `$0.007` per trial emitted (`$7.00 / 1,000` trials). Unknown CT numbers and empty delta runs incur `$0` record charges.
