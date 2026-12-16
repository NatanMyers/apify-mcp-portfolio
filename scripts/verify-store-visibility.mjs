import { exit } from 'node:process';

const API_BASE = 'https://api.apify.com/v2';
const TOKEN = process.env.APIFY_TOKEN;
const strict = process.argv.includes('--strict');

if (!TOKEN) {
  console.error('Missing APIFY_TOKEN environment variable.');
  exit(1);
}

const PORTFOLIO_ACTORS = [
  { id: 'tJS3iEpmw3fIQtkHf', slug: 'eudr-geojson-compliance-validator' },
  { id: 'XU5It4kEyP2TNHmFb', slug: 'sbom-eol-kev-epss-auditor' },
  { id: 'SxU2Yg0XWTK0pdHjz', slug: 'israel-companies-kyb-api' },
  { id: 'LGrCOsjRK8Z8gGcU0', slug: 'israel-gov-tenders-api' },
  { id: 'GA8Xf9WU559SmncmK', slug: 'eu-ctis-clinical-trials' },
  { id: 'fgHpmXVHa3T5Q72f9', slug: 'commerce-edi-x12-edifact-api' },
  { id: 'YPoevft0OcgrT6m0h', slug: 'cloud-ai-crawler-ip-lookup' },
];

async function apiGet(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`GET ${path} failed: HTTP ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

const [defaultStore, unrunnableStore, ...actorResponses] = await Promise.all([
  apiGet('/store?username=nathanmyers&responseFormat=agent&limit=50'),
  apiGet('/store?username=nathanmyers&responseFormat=agent&includeUnrunnableActors=true&limit=50'),
  ...PORTFOLIO_ACTORS.map((a) => apiGet(`/acts/${a.id}`)),
]);

const defaultItems = defaultStore?.data?.items ?? [];
const unrunnableItems = unrunnableStore?.data?.items ?? [];
const defaultSlugs = new Set(defaultItems.map((i) => i.name));
const unrunnableSlugs = new Set(unrunnableItems.map((i) => i.name));

const actors = PORTFOLIO_ACTORS.map((a, idx) => {
  const data = actorResponses[idx]?.data ?? {};
  return {
    id: a.id,
    slug: a.slug,
    title: data.title ?? null,
    isPublic: Boolean(data.isPublic),
    actorPermissionLevel: data.actorPermissionLevel ?? null,
    totalUsers: data.stats?.totalUsers ?? 0,
    totalRuns: data.stats?.totalRuns ?? 0,
    inDefaultStoreSearch: defaultSlugs.has(a.slug),
    inUnrunnableStoreSearch: unrunnableSlugs.has(a.slug),
  };
});

const summary = {
  checkedAt: new Date().toISOString(),
  defaultStoreCount: defaultItems.length,
  unrunnableStoreCount: unrunnableItems.length,
  allSevenLimitedPermissions: actors.every((a) => a.actorPermissionLevel === 'LIMITED_PERMISSIONS'),
  allSevenPublic: actors.every((a) => a.isPublic),
  actors,
};

console.log(JSON.stringify(summary, null, 2));

if (strict && (defaultItems.length < 7 || !summary.allSevenLimitedPermissions || !summary.allSevenPublic)) {
  exit(1);
}
