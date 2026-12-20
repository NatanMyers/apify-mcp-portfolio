# Install Guide for AI Agents (`llms-install.md`)

This guide lets AI coding agents (Cline, Cursor, Claude Code, VS Code, Windsurf, Gemini CLI) connect to the **5 live, zero-PII pure-HTTP compliance & B2B data MCP tools** hosted on Apify's remote **Streamable HTTP** MCP gateway (`https://mcp.apify.com`).

## Authentication

All remote endpoints below support **two authentication modes** (no local installation or Node runtime required):

1. **OAuth (recommended in MCP clients):** Connect directly to the `streamable-http` URL; your MCP client automatically triggers Apify OAuth sign-in on first use.
2. **Bearer API Token (headless / CI / autonomous agents):** Send `Authorization: Bearer <APIFY_TOKEN>` using a standard [Apify API token](https://console.apify.com/settings/integrations) or a spend-capped prepaid token from [Apify AGI](https://agi.apify.com) (x402 USDC, MPP, Skyfire, or card).

## Available Remote MCP Endpoints (5 Live Actors)

1. **EUDR GeoJSON Validator, Auto-Fixer & Annex I** (`nathanmyers/eudr-geojson-compliance-validator`)
   - Endpoint: `https://mcp.apify.com/?tools=nathanmyers/eudr-geojson-compliance-validator`
   - Store: https://apify.com/nathanmyers/eudr-geojson-compliance-validator
   - Glama: https://glama.ai/mcp/connectors/io.github.NatanMyers/eudr-geojson-compliance-mcp
2. **Israel Government Tenders & Corporate KYB Suite** (`nathanmyers/israel-gov-tenders-api`, `nathanmyers/israel-companies-kyb-api`)
   - Endpoint: `https://mcp.apify.com/?tools=nathanmyers/israel-gov-tenders-api,nathanmyers/israel-companies-kyb-api`
   - Store: https://apify.com/nathanmyers/israel-gov-tenders-api | https://apify.com/nathanmyers/israel-companies-kyb-api
   - Glama: https://glama.ai/mcp/connectors/io.github.NatanMyers/israel-tenders-kyb-mcp
3. **Cloud, CDN & Verified AI Crawler IP Lookup** (`nathanmyers/cloud-ai-crawler-ip-lookup`)
   - Endpoint: `https://mcp.apify.com/?tools=nathanmyers/cloud-ai-crawler-ip-lookup`
   - Store: https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup
   - Glama: https://glama.ai/mcp/connectors/io.github.NatanMyers/cloud-ai-crawler-ip-mcp
4. **EU CTIS Clinical Trials & Protocol Change Monitor** (`nathanmyers/eu-ctis-clinical-trials`)
   - Endpoint: `https://mcp.apify.com/?tools=nathanmyers/eu-ctis-clinical-trials`
   - Store: https://apify.com/nathanmyers/eu-ctis-clinical-trials
   - Glama: https://glama.ai/mcp/connectors/io.github.NatanMyers/eu-ctis-clinical-trials-mcp

## Client Configuration Snippets

### Cline / Cursor / VS Code / Windsurf (`mcp.json`)

Add any subset (or all 4) to your MCP servers config. Omit `"headers"` if your client supports interactive OAuth; otherwise replace `<APIFY_TOKEN>`.

```json
{
  "mcpServers": {
    "eudr-geojson-compliance": {
      "type": "streamable-http",
      "url": "https://mcp.apify.com/?tools=nathanmyers/eudr-geojson-compliance-validator",
      "headers": {
        "Authorization": "Bearer ${APIFY_TOKEN}"
      }
    },
    "israel-tenders-kyb": {
      "type": "streamable-http",
      "url": "https://mcp.apify.com/?tools=nathanmyers/israel-gov-tenders-api,nathanmyers/israel-companies-kyb-api",
      "headers": {
        "Authorization": "Bearer ${APIFY_TOKEN}"
      }
    },
    "cloud-ai-crawler-ip": {
      "type": "streamable-http",
      "url": "https://mcp.apify.com/?tools=nathanmyers/cloud-ai-crawler-ip-lookup",
      "headers": {
        "Authorization": "Bearer ${APIFY_TOKEN}"
      }
    },
    "eu-ctis-clinical-trials": {
      "type": "streamable-http",
      "url": "https://mcp.apify.com/?tools=nathanmyers/eu-ctis-clinical-trials",
      "headers": {
        "Authorization": "Bearer ${APIFY_TOKEN}"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add --transport http eudr-geojson-compliance "https://mcp.apify.com/?tools=nathanmyers/eudr-geojson-compliance-validator"
claude mcp add --transport http israel-tenders-kyb "https://mcp.apify.com/?tools=nathanmyers/israel-gov-tenders-api,nathanmyers/israel-companies-kyb-api"
claude mcp add --transport http cloud-ai-crawler-ip "https://mcp.apify.com/?tools=nathanmyers/cloud-ai-crawler-ip-lookup"
claude mcp add --transport http eu-ctis-clinical-trials "https://mcp.apify.com/?tools=nathanmyers/eu-ctis-clinical-trials"
```

### Gemini CLI

```bash
gemini extensions install https://github.com/NatanMyers/apify-mcp-portfolio
```

## Zero-Argument Smoke Call

Every tool defines safe defaults with zero required parameters — calling any tool with `{}` returns live sample records in under 5 seconds.
