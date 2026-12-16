import { exit } from 'node:process';

const API_BASE = 'https://api.apify.com/v2';
const TOKEN = process.env.APIFY_TOKEN;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY;
const CHECK_MCP = process.env.CHECK_MCP === '1';
const SKIP_SETTLEMENT_WAIT = process.env.SKIP_SETTLEMENT_WAIT === '1';

if (!TOKEN) {
  console.error('Missing APIFY_TOKEN environment variable.');
  exit(1);
}

const ACTORS = [
  { id: 'LGrCOsjRK8Z8gGcU0', slug: 'israel-gov-tenders-api', primaryEvent: 'tender-record' },
  { id: 'SxU2Yg0XWTK0pdHjz', slug: 'israel-companies-kyb-api', primaryEvent: 'entity-record' },
  { id: 'tJS3iEpmw3fIQtkHf', slug: 'eudr-geojson-compliance-validator', primaryEvent: 'geojson-validated' },
  { id: 'YPoevft0OcgrT6m0h', slug: 'cloud-ai-crawler-ip-lookup', primaryEvent: 'ip-classified' },
  { id: 'GA8Xf9WU559SmncmK', slug: 'eu-ctis-clinical-trials', primaryEvent: 'trial-record' },
  { id: 'fgHpmXVHa3T5Q72f9', slug: 'commerce-edi-x12-edifact-api', primaryEvent: 'edi-interchange' },
  { id: 'XU5It4kEyP2TNHmFb', slug: 'sbom-eol-kev-epss-auditor', primaryEvent: 'component-audited' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function apifyFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, json };
}

const failures = [];
const actorReports = [];

// Step A & B: Run Actors in waves <=3 (respects 5-concurrent-run Free-tier cap), assert empty-body HTTP 201 and <120s SUCCEEDED + valid first JSON item
const completedRuns = [];
const WAVE_SIZE = 3;

for (let i = 0; i < ACTORS.length; i += WAVE_SIZE) {
  const wave = ACTORS.slice(i, i + WAVE_SIZE);
  const pendingWave = [];

  for (const actor of wave) {
    const meta = await apifyFetch(`/acts/${actor.id}`);
    if (!meta.ok) {
      failures.push(`[${actor.slug}] GET /acts/${actor.id} failed: HTTP ${meta.status}`);
      continue;
    }
    const perm = meta.json?.data?.actorPermissionLevel;
    if (perm !== 'LIMITED_PERMISSIONS') {
      failures.push(`[${actor.slug}] actorPermissionLevel=${perm} (expected LIMITED_PERMISSIONS)`);
    }

    // Empty-body POST (no Content-Type, no body) to verify MCP/agent zero-arg compatibility
    const runStart = await apifyFetch(`/acts/${actor.id}/runs`, { method: 'POST' });
    if (runStart.status !== 201 || !runStart.json?.data?.id) {
      failures.push(`[${actor.slug}] Empty-body POST /runs returned HTTP ${runStart.status} (expected 201): ${JSON.stringify(runStart.json)}`);
      continue;
    }

    pendingWave.push({
      ...actor,
      runId: runStart.json.data.id,
      defaultDatasetId: runStart.json.data.defaultDatasetId,
    });
  }

  const waveCompleted = await Promise.all(
    pendingWave.map(async (item) => {
      const deadline = Date.now() + 120_000;
      let runData = null;
      while (Date.now() < deadline) {
        const check = await apifyFetch(`/actor-runs/${item.runId}`);
        if (check.ok) {
          runData = check.json?.data;
          if (runData && ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(runData.status)) {
            break;
          }
        }
        await sleep(3_000);
      }

      const dsId = runData?.defaultDatasetId || item.defaultDatasetId;
      const report = {
        slug: item.slug,
        id: item.id,
        runId: item.runId,
        defaultDatasetId: dsId,
        status: runData?.status ?? 'POLL_TIMEOUT',
        durationSecs: runData?.stats?.durationMillis ? Number((runData.stats.durationMillis / 1000).toFixed(2)) : null,
        itemCount: 0,
        firstItemsCount: 0,
        chargedPrimaryCount: 0,
        primaryEvent: item.primaryEvent,
      };

      if (!runData || runData.status !== 'SUCCEEDED') {
        failures.push(`[${item.slug}] Run ${item.runId} ended with status ${report.status} (<120s required)`);
        actorReports.push(report);
        return report;
      }

      const dsItems = await apifyFetch(`/datasets/${dsId}/items?limit=1`);
      const firstItems = Array.isArray(dsItems.json) ? dsItems.json : [];
      const firstItem = firstItems[0] ?? null;
      report.firstItemsCount = firstItems.length;

      if (firstItems.length < 1 || !firstItem || typeof firstItem !== 'object' || Array.isArray(firstItem)) {
        failures.push(`[${item.slug}] Run ${item.runId} dataset ${dsId} items?limit=1 empty or invalid JSON`);
      }

      if (SKIP_SETTLEMENT_WAIT) {
        const dsMeta = await apifyFetch(`/datasets/${dsId}`);
        report.itemCount = Math.max(Number(dsMeta.json?.data?.itemCount ?? 0), firstItems.length);
        if (report.itemCount < 1) {
          failures.push(`[${item.slug}] Run ${item.runId} dataset ${dsId} itemCount=${report.itemCount} (<1)`);
        }
      }

      actorReports.push(report);
      return report;
    }),
  );

  completedRuns.push(...waveCompleted);
}

// Step C: Wait 60s once for PPE & dataset metadata settlement, verify itemCount >= 1 and chargedEventCounts[primaryEvent] >= 1
if (completedRuns.length > 0 && !SKIP_SETTLEMENT_WAIT) {
  await sleep(60_000);
  await Promise.all(
    completedRuns.map(async (report) => {
      const [settled, settledDs] = await Promise.all([
        apifyFetch(`/actor-runs/${report.runId}`),
        apifyFetch(`/datasets/${report.defaultDatasetId}`),
      ]);
      if (!settled.ok) {
        failures.push(`[${report.slug}] Re-fetch settled run ${report.runId} failed: HTTP ${settled.status}`);
        return;
      }
      report.itemCount = Math.max(Number(settledDs.json?.data?.itemCount ?? 0), report.firstItemsCount);
      if (report.itemCount < 1) {
        failures.push(`[${report.slug}] Run ${report.runId} dataset ${report.defaultDatasetId} itemCount=${report.itemCount} (<1)`);
      }

      const counts = settled.json?.data?.chargedEventCounts ?? {};
      const charged = Number(counts[report.primaryEvent] ?? 0);
      report.chargedPrimaryCount = charged;
      report.chargedEventCounts = counts;
      if (charged < 1) {
        failures.push(`[${report.slug}] Run ${report.runId} settled chargedEventCounts['${report.primaryEvent}']=${charged} (<1)`);
      }
    }),
  );
}

// Step D: Direct upstream HTTP canary probes
const CANARIES = [
  {
    name: 'data.gov.il package_show (ica_companies)',
    url: 'https://data.gov.il/api/3/action/package_show?id=ica_companies',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Boolean(json?.success && Array.isArray(json?.result?.resources) && json.result.resources.length > 0),
  },
  {
    name: 'BudgetKey tenders search',
    url: 'https://next.obudget.org/search/tenders?q=2026&size=1',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Array.isArray(json?.search_results) && json.search_results.length >= 1,
  },
  {
    name: 'EMA CTIS POST search',
    url: 'https://euclinicaltrials.eu/ctis-public-api/search',
    init: {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pagination: { page: 1, size: 1 }, searchCriteria: {} }),
    },
    validate: (json) => Array.isArray(json?.data) && json.data.length >= 1,
  },
  {
    name: 'endoflife.date v1 nodejs',
    url: 'https://endoflife.date/api/v1/products/nodejs',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Boolean(json?.result?.releases?.length > 0 || json?.releases?.length > 0 || json?.schema_version),
  },
  {
    name: 'OSV.dev querybatch',
    url: 'https://api.osv.dev/v1/querybatch',
    init: {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries: [{ package: { purl: 'pkg:npm/lodash@4.17.20' } }] }),
    },
    validate: (json) => Array.isArray(json?.results) && (json.results[0]?.vulns?.length ?? 0) >= 1,
  },
  {
    name: 'FIRST EPSS API',
    url: 'https://api.first.org/data/v1/epss?cve=CVE-2021-44228',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Array.isArray(json?.data) && json.data.length >= 1,
  },
  {
    name: 'OpenAI gptbot.json',
    url: 'https://openai.com/gptbot.json',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Array.isArray(json?.prefixes) && json.prefixes.length >= 1,
  },
  {
    name: 'Anthropic bots.json',
    url: 'https://claude.com/crawling/bots.json',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Array.isArray(json?.prefixes) && json.prefixes.length >= 1,
  },
  {
    name: 'Perplexity perplexitybot.json',
    url: 'https://www.perplexity.ai/perplexitybot.json',
    init: { headers: { Accept: 'application/json' } },
    validate: (json) => Array.isArray(json?.prefixes) && json.prefixes.length >= 1,
  },
];

const canaryResults = await Promise.all(
  CANARIES.map(async (c) => {
    try {
      const res = await fetch(c.url, { ...c.init, signal: AbortSignal.timeout(15_000) });
      const text = await res.text();
      const json = JSON.parse(text);
      const ok = res.ok && c.validate(json);
      if (!ok) {
        failures.push(`[Canary:${c.name}] Validation failed (HTTP ${res.status})`);
      }
      return { name: c.name, ok, status: res.status };
    } catch (err) {
      failures.push(`[Canary:${c.name}] Request error: ${(err).message}`);
      return { name: c.name, ok: false, error: err.message };
    }
  }),
);

// Step E: Optional MCP gateway tools/list check
let mcpCheck = { skipped: !CHECK_MCP };
if (CHECK_MCP) {
  try {
    const res = await fetch('https://mcp.apify.com?tools=nathanmyers/eudr-geojson-compliance-validator', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2026-07-28',
        'Mcp-Method': 'tools/list',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let payload = null;
    if (text.trim().startsWith('{')) {
      payload = JSON.parse(text);
    } else {
      const dataLine = text
        .split('\n')
        .find((l) => l.startsWith('data:'));
      if (dataLine) {
        payload = JSON.parse(dataLine.replace(/^data:\s*/, ''));
      }
    }
    const toolsCount = payload?.result?.tools?.length ?? 0;
    mcpCheck = { skipped: false, status: res.status, toolsCount };
    if (!res.ok || toolsCount < 1) {
      failures.push(`[MCP] tools/list failed or empty (HTTP ${res.status}, toolsCount=${toolsCount})`);
    }
  } catch (err) {
    mcpCheck = { skipped: false, error: err.message };
    failures.push(`[MCP] tools/list error: ${err.message}`);
  }
}

const summary = {
  auditedAt: new Date().toISOString(),
  ok: failures.length === 0,
  failureCount: failures.length,
  failures,
  actors: actorReports,
  canaries: canaryResults,
  mcpCheck,
};

console.log(JSON.stringify(summary, null, 2));

// Step F: Deduplicated GitHub Issue lifecycle if running inside GitHub Actions
async function syncGitHubIssue() {
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) return;
  const ghHeaders = {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const base = `https://api.github.com/repos/${GITHUB_REPOSITORY}`;

  const openIssuesRes = await fetch(`${base}/issues?labels=actor-failure&state=open`, { headers: ghHeaders });
  const openIssues = openIssuesRes.ok ? await openIssuesRes.json() : [];
  const existing = Array.isArray(openIssues) && openIssues.length > 0 ? openIssues[0] : null;

  if (failures.length > 0) {
    await fetch(`${base}/labels`, {
      method: 'POST',
      headers: ghHeaders,
      body: JSON.stringify({ name: 'actor-failure', color: 'd73a4a', description: 'Daily Apify portfolio settlement or canary failure' }),
    }).catch(() => {});

    const body = [
      `Daily portfolio audit detected **${failures.length}** issue(s) at \`${summary.auditedAt}\`.`,
      '',
      '### Failures',
      ...failures.map((f) => `- ${f}`),
      '',
      '<details><summary>Full Audit JSON</summary>',
      '',
      '```json',
      JSON.stringify(summary, null, 2),
      '```',
      '',
      '</details>',
    ].join('\n');

    if (existing) {
      await fetch(`${base}/issues/${existing.number}`, {
        method: 'PATCH',
        headers: ghHeaders,
        body: JSON.stringify({ body }),
      });
    } else {
      await fetch(`${base}/issues`, {
        method: 'POST',
        headers: ghHeaders,
        body: JSON.stringify({
          title: '[Audit] Daily Apify portfolio settlement or canary check failed',
          body,
          labels: ['actor-failure'],
        }),
      });
    }
  } else if (existing) {
    await fetch(`${base}/issues/${existing.number}/comments`, {
      method: 'POST',
      headers: ghHeaders,
      body: JSON.stringify({
        body: `Recovered at \`${summary.auditedAt}\`: all 7 Actors returned HTTP 201 on empty-body invocation, succeeded in <120s with non-empty datasets, verified >=1 primary PPE billing event after settlement, and passed all upstream HTTP canaries.`,
      }),
    });
    await fetch(`${base}/issues/${existing.number}`, {
      method: 'PATCH',
      headers: ghHeaders,
      body: JSON.stringify({ state: 'closed' }),
    });
  }
}

await syncGitHubIssue();

if (failures.length > 0) {
  exit(1);
}
