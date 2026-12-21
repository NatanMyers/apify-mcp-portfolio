# Changelog

## 2026-12-21
- Added `.actor/key_value_store_schema.json` documenting `RUN_SUMMARY` and `SEEN_STATE` delta-state collections.
- Grouped Console inputs into sections with pre-filled Hebrew query sample, added How to Use and FAQ sections to README, and aligned Store metadata.

## 2026-12-16
- Added local BudgetKey query-token relevance filtering so impossible or non-matching queries return `0` items and `$0` instead of fuzzy fallback noise, plus `publisher` and `awardeeEntityId` query pushdown.
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`50` notices/run), and standardized compliance disclaimer.
