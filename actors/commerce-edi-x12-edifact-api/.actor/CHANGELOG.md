# Changelog

## 2026-12-26
- Grouped Console inputs into sections with a pre-filled ANSI X12 `850` Purchase Order sample, added How to Use and FAQ sections to README, and documented `RUN_SUMMARY` Key-Value Store output ahead of Store launch.

## 2026-12-21
- Added `.actor/key_value_store_schema.json` documenting `RUN_SUMMARY` and delimiter sanitization in EDI generator.

## 2026-12-16
- Fixed UN/EDIFACT `UNA:+.? '` 9-char delimiter string, preserved multi-pass `?` release escaping across segments and elements, and added BOM + pipe-delimited HIPAA PHI blocking.
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`50` documents/run), and standardized compliance disclaimer.
