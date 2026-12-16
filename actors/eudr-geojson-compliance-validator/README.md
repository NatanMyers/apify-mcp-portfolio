# EUDR TRACES GeoJSON Validator, Auto-Fixer & Annex I Checker

Pre-flight compliance validation, geometry repair, and legal applicability checks for **EU Deforestation Regulation (EUDR)** submissions taking full effect on **December 30, 2026**.

100% deterministic Node.js (`256 MB` RAM default, capped at `1024 MB`, **`LIMITED_PERMISSIONS`**, zero browser/proxy overhead) encoding:
- **EC EUDR Information System (TRACES NT) GeoJSON Specification** (all 16 official upload error traps)
- **Consolidated Annex I CN/HS Product Scope** under Regulation (EU) 2023/1115, Regulation (EU) 2025/2650, and **Commission Delegated Regulation (EU) 2026/2102** (in force 18 Sep 2026)
- **Information System Simplifications (Release 8.2)** under **Commission Implementing Regulation (EU) 2026/1565** (supply-chain role rules for `operator`, `micro_small_primary_operator` Simplified Declarations & postal-address eligibility, `downstream_operator`/`trader` exemptions, Art. 8a Statement Grouping, Art. 15a Contingency numbers, and `Y141` transition logic)
- **Country Benchmarking Risk Tiers** under **Implementing Regulation (EU) 2025/1093** (140 low-risk, 4 high-risk, and standard-risk countries)

## What It Catches & Repairs Before TRACES Rejects Your DDS
1. **Coordinate Swap & Country Mismatch:** Detects swapped `[lat, lon]` vs WGS84 `[longitude, latitude]` and flags coordinates outside declared `ProducerCountry` bounds.
2. **6-Decimal Truncation Collapse:** Detects vertices that collapse into duplicates when TRACES truncates to 6 decimal places.
3. **4-Hectare Rule & String `Area` Trap:** Flags quoted `"Area": "3"` strings, missing `Area` defaults (`4 ha`), and non-cattle `Point`/`MultiPoint` plots > 4 ha.
4. **Topology & Size Checks:** Open polygon rings, figure-eight self-intersections, forbidden holes ("doughnuts"), `LineString` rejection, multi-country separation warning (FAQ 7.13), case-sensitive keys (`ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area`), UTF-8 BOM stripping, and `25 MB` / `1,000` / `10,000` limits with Art. 8a Grouping guidance.
5. **One-Click `autoFix` Mode:** Repairs coordinate swaps, 6-decimal rounding, duplicate vertices, open rings, numeric `Area`, property casing, drops unsupported extra keys, strips Z altitude, and exports `FIXED_GEOJSON_*.geojson` in Key-Value Store.
6. **Annex I CN/HS Code Screening:** Supports exact CN8, HS6 trailing-zero (`210111` -> `2101 11 00`), and 4-digit heading (`3401` -> `PARTIAL_HEADING_MATCH`) screening — catching removed codes (`4101/4104/4107` cattle leather, Ch. 49 books, `4010/4016` rubber parts, `1201 10`, `9401 20`), 18 codes starting **30 Dec 2027**, EUTR timber no-deferral, and Reg. 2026/1565 role exemptions.

## Input Parameters
| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `geoJson` / `geoJsonList` / `geoJsonUrls` | object / array | — | Single GeoJSON, batch array, or public HTTPS URLs |
| `variant` | string | `"auto"` | `"auto"`, `"TypeI"`, or `"TypeII"` |
| `commodity` | string | `"auto"` | `"cattle"` allows `Point` > 4 ha; others enforce Polygon > 4 ha |
| `autoFix` | boolean | `false` | Repair fixable errors and save `FIXED_GEOJSON_*.geojson` in KV Store |
| `stripAltitude` | boolean | `true` | Strip Z elevation coordinate during `autoFix` |
| `cnCodes` | array | — | HS/CN codes (strings or objects with exclusions / role overrides) |
| `operatorSize` | string | `"medium_or_large"` | `"medium_or_large"` or `"micro_or_small"` |
| `operatorRole` | string | `"operator"` | `"operator"`, `"micro_small_primary_operator"`, `"downstream_operator"`, or `"trader"` |
| `establishedBefore20241231` | boolean | `true` | Eligibility for June 30, 2027 micro/small deferral |
| `producerCountry` | string | — | Fallback ISO2 country code (e.g. `"BR"`, `"GH"`, `"DE"`) |

## Pricing (Pay-Per-Event)
- **`apify-actor-start`:** `$0.00005` per run (includes 5s free compute; no hidden usage surcharges)
- **`geojson-validated`:** `$0.015` per GeoJSON validated (invalid JSON syntax & empty `[]` inputs incur `$0`)
- **`geojson-autofixed`:** `$0.010` when `autoFix: true` outputs a repaired GeoJSON file
- **`cn-code-checked`:** `$0.005` per valid CN/HS code checked

## n8n / Make / MCP Usage
```bash
curl -X POST "https://api.apify.com/v2/acts/nathanmyers~eudr-geojson-compliance-validator/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cnCodes":["0901 11 00","4104","210111","3401"],"operatorRole":"operator","producerCountry":"BR"}'
```
MCP Server URL: `https://mcp.apify.com?tools=nathanmyers/eudr-geojson-compliance-validator`

## Sample Output
```json
{
  "recordType": "annex1-cn-check",
  "cnCode": "210111",
  "inScope": true,
  "scopeStatus": "ADDED_2027",
  "commodity": "coffee",
  "matchedEntryCode": "2101 11 00",
  "applicableFrom": "2027-12-30",
  "operatorRole": "operator",
  "submissionType": "FULL_DDS",
  "ddsRequired": true,
  "geolocationOptionalPostalAddressAllowed": false,
  "verdictReason": "2101 11 00 (coffee): Added by Delegated Reg. (EU) 2026/2102; obligations start 2027-12-30."
}
```
