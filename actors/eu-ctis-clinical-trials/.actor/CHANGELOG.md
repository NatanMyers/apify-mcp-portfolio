# Changelog

## 2026-12-21
- Added `.actor/key_value_store_schema.json` documenting `RUN_SUMMARY` and `SEEN_STATE` protocol delta collections.
- Aligned `maxResults` schema ceiling (`200`) with runtime behavior, grouped Console inputs into sections with pre-filled oncology query, and added How to Use and FAQ sections to README.

## 2026-12-16
- Added pre-filtering for countries and decision dates prior to `/retrieve/{ctNumber}` calls, HTTP 400/404 unbilled skips, and 429/5xx exponential backoff retries.
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`50` trials/run), and standardized compliance disclaimer.
