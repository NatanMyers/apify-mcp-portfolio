# Changelog

## 2026-12-26
- Added byte-exact `originalSha256` on every GeoJSON validation record so compliance verdicts always bind to the exact incoming file version.
- When `autoFix: true` repairs a payload, archived the untouched original supplier file in Key-Value Store (`ORIGINAL_GEOJSON_N.geojson` / `originalKvKey`) alongside the repaired `FIXED_GEOJSON_N.geojson` and its matching `fixedSha256` for end-to-end diff auditability.

## 2026-12-22
- Added `autoFixSummary` (`geometryModified`, `propertiesModified`, per-reason counts, `propertyChanges`) and `coordinateDiffs` (bounded before/after coordinate pairs for swapped lat/lon, 6-decimal rounding, stripped altitude, deduplicated vertices, collinear simplification, and closed rings) so compliance teams can review every mutation with suppliers before TRACES upload.

## 2026-12-21
- Added `.actor/key_value_store_schema.json` documenting `RUN_SUMMARY` and `FIXED_GEOJSON_*` Key-Value Store collections.
- Grouped Console inputs into sections with pre-filled sample GeoJSON & CN codes, added How to Use and FAQ sections to README, and aligned Store metadata.

## 2026-12-16
- Added Implementing Regulation (EU) 2026/1565 role obligations (`operator`, `micro_small_primary_operator` Simplified Declaration + postal address + `Y141`, `downstream_operator`/`trader` 0-DDS exemption), Art. 8a Statement Grouping, Art. 15a Contingency notes, and duplicate-plot detection.
- Added HS6 trailing-zero (`210111`) and 4-digit heading (`3401`) Annex I screening under Delegated Regulation (EU) 2026/2102.
- Pinned container RAM bounds (`128–512 MB`), pre-flight charge budget clamping, graceful Free-tier per-run cap (`20` items), and standardized compliance disclaimer.
