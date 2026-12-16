# Changelog

## 2026-12-16
- Added pre-filtering for countries and decision dates prior to `/retrieve/{ctNumber}` calls, HTTP 400/404 unbilled skips, and 429/5xx exponential backoff retries.
- Pinned container RAM (`128–256 MB`), pre-flight charge clamping, graceful Free-tier cap (`50` trials/run), and standardized compliance disclaimer.
