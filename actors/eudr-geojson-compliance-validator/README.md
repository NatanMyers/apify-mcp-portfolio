# EUDR TRACES GeoJSON Validator, Auto-Fixer & Annex I Checker

Pre-flight compliance validation and automatic geometry repair for **EU Deforestation Regulation (EUDR)** submissions ahead of the **December 30, 2026** application deadline.

100% deterministic Node.js (`256 MB` RAM, zero browser/proxy overhead) encoding:
- **EC EUDR Information System (TRACES NT) GeoJSON Specification** (all 16 official upload error traps)
- **Consolidated Annex I CN/HS Product Scope** under Regulation (EU) 2023/1115, Regulation (EU) 2025/2650, and **Commission Delegated Regulation (EU) 2026/2102** (in force 18 Sep 2026)
- **Country Benchmarking Risk Tiers** under **Implementing Regulation (EU) 2025/1093** (140 low-risk, 4 high-risk, and standard-risk countries)

## What It Catches Before TRACES Rejects Your DDS
1. **Coordinate Swap & Country Mismatch:** Detects swapped `[lat, lon]` vs WGS84 `[longitude, latitude]` and flags coordinates falling outside declared `ProducerCountry` bounds.
2. **6-Decimal Truncation Collapse:** Detects vertices that appear distinct at 10 decimals but collapse into duplicate points when TRACES truncates to 6 decimal places.
3. **4-Hectare Rule & String `Area` Trap:** Flags quoted strings (`"Area": "3"` evaluated as 0), missing `Area` defaults (`4 ha`), and non-cattle `Point`/`MultiPoint` plots exceeding 4 hectares.
4. **Topology & Size Checks:** Open polygon rings (`<4` pairs or `first !== last`), figure-eight self-intersections, forbidden holes ("doughnuts"), zero-area straight lines, `LineString` rejection, case-sensitive keys (`ProducerName`, `ProducerCountry`, `ProductionPlace`, `Area`), and the `25 MB` / `1,000` / `10,000` plot limits.
5. **One-Click `autoFix` Mode:** Rounds coordinates to 6 decimals, deduplicates collapsed vertices, closes open rings, fixes `[lat, lon]` swaps, coerces numeric `Area`, normalizes property casing, strips Z altitude, and stores `FIXED_GEOJSON_*.geojson` in Key-Value Store.
6. **Annex I CN Code Screening:** Flags deleted codes (cattle leather `4101/4104/4107`, Chapter 49 books, `4010` belts, `4016` rubber parts, `1201 10` soy seed, vehicle/aircraft seats), 18 codes deferred to **30 December 2027** (soluble coffee `2101 11 00`, palm-based soaps & oleochemicals), EUTR timber/paper no-deferral rules, and horizontal exclusions (packaging, samples, waste, used goods, medicinal use).

## Pricing (Pay-Per-Event)
- **Actor start:** `$0.00005`
- **`geojson-validated`:** `$0.015` per GeoJSON file validated (invalid JSON syntax is **not billed**)
- **`geojson-autofixed`:** `$0.010` when `autoFix: true` outputs a cleaned GeoJSON artifact
- **`cn-code-checked`:** `$0.005` per CN/HS code screened
