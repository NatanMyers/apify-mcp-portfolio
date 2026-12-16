import type { EolStatus, EpssScore, KevHit, ParsedComponent } from './types.js';

export const CISA_KEV_URL =
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
export const ENDOFLIFE_V1_BASE = 'https://endoflife.date/api/v1/products';
export const OSV_QUERYBATCH_URL = 'https://api.osv.dev/v1/querybatch';
export const OSV_VULN_BASE = 'https://api.osv.dev/v1/vulns';
export const FIRST_EPSS_URL = 'https://api.first.org/data/v1/epss';

const USER_AGENT = 'sbom-eol-kev-epss-auditor/1.0 (Apify Security Actor)';

export async function loadCisaKevMap(fetchImpl: typeof fetch = fetch): Promise<Map<string, KevHit>> {
  const res = await fetchImpl(CISA_KEV_URL, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`CISA KEV feed returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as { vulnerabilities?: Array<Record<string, unknown>> };
  if (!json || !Array.isArray(json.vulnerabilities) || json.vulnerabilities.length < 500) {
    throw new Error('Schema canary failed: CISA KEV catalog missing expected vulnerabilities.');
  }

  const map = new Map<string, KevHit>();
  for (const v of json.vulnerabilities) {
    const cve = String(v.cveID ?? '').trim().toUpperCase();
    if (!cve) continue;
    map.set(cve, {
      cveId: cve,
      vulnerabilityName: String(v.vulnerabilityName ?? ''),
      dueDate: String(v.dueDate ?? ''),
      knownRansomwareCampaignUse: String(v.knownRansomwareCampaignUse ?? 'Unknown'),
      requiredAction: String(v.requiredAction ?? ''),
    });
  }
  return map;
}

interface EolReleaseRaw {
  name?: string;
  isLts?: boolean;
  isEol?: boolean;
  eolFrom?: string | null;
  isMaintained?: boolean;
  latest?: { name?: string };
}

export async function fetchEolProducts(
  productSlugs: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, EolReleaseRaw[]>> {
  const unique = [...new Set(productSlugs.filter(Boolean))];
  const map = new Map<string, EolReleaseRaw[]>();

  const concurrency = 6;
  for (let i = 0; i < unique.length; i += concurrency) {
    await Promise.all(
      unique.slice(i, i + concurrency).map(async (slug) => {
        try {
          const res = await fetchImpl(`${ENDOFLIFE_V1_BASE}/${encodeURIComponent(slug)}`, {
            headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(10_000),
          });
          if (res.status === 404 || !res.ok) return;
          const json = (await res.json()) as { result?: { releases?: EolReleaseRaw[] } };
          if (Array.isArray(json.result?.releases)) {
            map.set(slug, json.result.releases);
          }
        } catch {
          // Non-fatal: component simply has eolProductMatched = null
        }
      }),
    );
  }

  return map;
}

export function matchEolCycle(
  productSlug: string | null,
  version: string | null,
  releasesMap: Map<string, EolReleaseRaw[]>,
): EolStatus {
  if (!productSlug) {
    return { matchedProduct: null, matchedCycle: null, isEol: null, eolDate: null, isLts: null, latestRelease: null };
  }
  const releases = releasesMap.get(productSlug);
  if (!releases || releases.length === 0) {
    return { matchedProduct: null, matchedCycle: null, isEol: null, eolDate: null, isLts: null, latestRelease: null };
  }

  const latestMaintained = releases.find((r) => r.isMaintained !== false && !r.isEol) ?? releases[0];
  const latestRelease = latestMaintained?.latest?.name ?? latestMaintained?.name ?? null;

  if (!version) {
    return {
      matchedProduct: productSlug,
      matchedCycle: null,
      isEol: null,
      eolDate: null,
      isLts: null,
      latestRelease,
    };
  }

  const cleanVer = version.trim().replace(/^v/i, '');
  const parts = cleanVer.split('.');
  const majorMinor = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : cleanVer;
  const major = parts[0];

  // Try exact -> major.minor -> major prefix match
  const matched =
    releases.find((r) => r.name === cleanVer) ??
    releases.find((r) => r.name === majorMinor) ??
    releases.find((r) => r.name === major) ??
    releases.find((r) => r.name && cleanVer.startsWith(`${r.name}.`));

  if (!matched) {
    return {
      matchedProduct: productSlug,
      matchedCycle: null,
      isEol: null,
      eolDate: null,
      isLts: null,
      latestRelease,
    };
  }

  return {
    matchedProduct: productSlug,
    matchedCycle: matched.name ?? null,
    isEol: typeof matched.isEol === 'boolean' ? matched.isEol : null,
    eolDate: matched.eolFrom ?? null,
    isLts: typeof matched.isLts === 'boolean' ? matched.isLts : null,
    latestRelease,
  };
}

export function buildOsvQueryBody(comp: ParsedComponent): Record<string, unknown> | null {
  if (!comp.billable || !comp.version) return null;
  if (comp.purl) {
    const purlWithoutSuffix = comp.purl.replace(/[?#].*$/, '');
    const lastSlash = purlWithoutSuffix.lastIndexOf('/');
    const hasEmbeddedVersion = purlWithoutSuffix.indexOf('@', lastSlash >= 0 ? lastSlash : 1) > 0;
    return hasEmbeddedVersion
      ? { package: { purl: comp.purl } }
      : { version: comp.version, package: { purl: comp.purl } };
  }
  if (comp.ecosystem) {
    return { version: comp.version, package: { name: comp.name, ecosystem: comp.ecosystem } };
  }
  return null;
}

export async function queryOsvBatch(
  components: ParsedComponent[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  const queryable: Array<{ index: number; body: Record<string, unknown> }> = [];

  components.forEach((comp, idx) => {
    const body = buildOsvQueryBody(comp);
    if (body) {
      queryable.push({ index: idx, body });
    }
  });

  if (queryable.length === 0) return result;

  const chunkSize = 100;
  for (let i = 0; i < queryable.length; i += chunkSize) {
    const chunk = queryable.slice(i, i + chunkSize);
    const res = await fetchImpl(OSV_QUERYBATCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify({ queries: chunk.map((q) => q.body) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new Error(`OSV.dev querybatch returned HTTP ${res.status}`);
    }
    const json = (await res.json()) as { results?: Array<{ vulns?: Array<{ id?: string }> }> };
    if (!json || !Array.isArray(json.results)) {
      throw new Error('Schema canary failed: OSV.dev querybatch missing results array.');
    }
    json.results.forEach((entry, k) => {
      const ids = (entry.vulns ?? []).map((v) => v.id).filter((id): id is string => Boolean(id));
      result.set(chunk[k].index, ids);
    });
  }

  return result;
}

export async function fetchOsvVulnDetails(
  vulnIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, { cveIds: string[]; summary: string | null }>> {
  const unique = [...new Set(vulnIds)];
  const map = new Map<string, { cveIds: string[]; summary: string | null }>();
  const concurrency = 8;

  for (let i = 0; i < unique.length; i += concurrency) {
    const slice = unique.slice(i, i + concurrency);
    await Promise.all(
      slice.map(async (id) => {
        try {
          const res = await fetchImpl(`${OSV_VULN_BASE}/${encodeURIComponent(id)}`, {
            headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) return;
          const json = (await res.json()) as { aliases?: string[]; summary?: string };
          const aliases = Array.isArray(json.aliases) ? json.aliases : [];
          const cveIds = [id, ...aliases]
            .map((a) => String(a).trim().toUpperCase())
            .filter((a) => /^CVE-\d{4}-\d+$/.test(a));
          map.set(id, {
            cveIds: [...new Set(cveIds)],
            summary: typeof json.summary === 'string' ? json.summary.trim() : null,
          });
        } catch {
          // Graceful fallback
        }
      }),
    );
  }

  return map;
}

export async function fetchFirstEpssScores(
  cveIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, EpssScore>> {
  const unique = [...new Set(cveIds.map((c) => c.trim().toUpperCase()).filter((c) => /^CVE-\d{4}-\d+$/.test(c)))];
  const map = new Map<string, EpssScore>();
  if (unique.length === 0) return map;

  const chunks: string[][] = [];
  let current: string[] = [];
  for (const cve of unique) {
    const candidate = [...current, cve];
    if (current.length >= 100 || encodeURIComponent(candidate.join(',')).length > 1800) {
      chunks.push(current);
      current = [cve];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) chunks.push(current);

  for (const chunk of chunks) {
    const url = `${FIRST_EPSS_URL}?cve=${encodeURIComponent(chunk.join(','))}`;
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{ cve?: string; epss?: string | number; percentile?: string | number }>;
      };
      for (const row of json.data ?? []) {
        const cve = String(row.cve ?? '').trim().toUpperCase();
        const epss = Number(row.epss);
        const percentile = Number(row.percentile);
        if (cve && Number.isFinite(epss)) {
          map.set(cve, {
            cveId: cve,
            epss,
            percentile: Number.isFinite(percentile) ? percentile : 0,
          });
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  return map;
}
