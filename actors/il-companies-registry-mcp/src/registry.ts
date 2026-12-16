import type {
  CkanDatastoreResponse,
  CompaniesRegistryInput,
  NormalizedIsraeliCompany,
} from './types.js';

export const IL_COMPANIES_RESOURCE_ID = 'f004176c-b85f-4542-8901-7b3176f9a054';
export const DATA_GOV_DATASTORE_ENDPOINT = 'https://data.gov.il/api/3/action/datastore_search';

const USER_AGENT = 'il-companies-registry-mcp/1.0 (Apify Open-Data MCP Actor)';

function cleanStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

export function normalizeCompanyRecord(raw: Record<string, unknown>): NormalizedIsraeliCompany {
  const status = cleanStr(raw['סטטוס חברה']);
  const violating = cleanStr(raw['מפרה']);
  const govFlag = cleanStr(raw['חברה ממשלתית']);
  const reportYearRaw = raw['שנה אחרונה של דוח שנתי (שהוגש)'];
  const reportYearNum =
    typeof reportYearRaw === 'number'
      ? reportYearRaw
      : typeof reportYearRaw === 'string' && /^\d{4}$/.test(reportYearRaw.trim())
        ? Number.parseInt(reportYearRaw.trim(), 10)
        : null;

  return {
    companyNumber: cleanStr(raw['מספר חברה']) ?? '',
    nameHe: cleanStr(raw['שם חברה']) ?? '',
    nameEn: cleanStr(raw['שם באנגלית']),
    corporationType: cleanStr(raw['סוג תאגיד']),
    status,
    isActive: status === 'פעילה',
    isViolating: violating === 'מפרה',
    isGovernmentCompany: govFlag === 'כן',
    incorporationDate: cleanStr(raw['תאריך התאגדות']),
    lastAnnualReportYear: Number.isFinite(reportYearNum) ? reportYearNum : null,
    purpose: cleanStr(raw['מטרת החברה']),
    city: cleanStr(raw['שם עיר']),
    postalCode: cleanStr(raw['מיקוד']),
    country: cleanStr(raw['מדינה']),
  };
}

export function buildDatastoreUrl(params: {
  query?: string;
  companyNumber?: string;
  limit: number;
  offset: number;
}): string {
  const url = new URL(DATA_GOV_DATASTORE_ENDPOINT);
  url.searchParams.set('resource_id', IL_COMPANIES_RESOURCE_ID);
  url.searchParams.set('limit', String(params.limit));
  url.searchParams.set('offset', String(params.offset));

  if (params.companyNumber) {
    url.searchParams.set('filters', JSON.stringify({ 'מספר חברה': params.companyNumber }));
  } else if (params.query && params.query.trim().length > 0) {
    url.searchParams.set('q', params.query.trim());
  }

  return url.toString();
}

export function matchesCompanyFilters(
  company: NormalizedIsraeliCompany,
  input: CompaniesRegistryInput,
): boolean {
  if (input.activeOnly && !company.isActive) {
    return false;
  }
  if (input.excludeViolating && company.isViolating) {
    return false;
  }
  if (input.city && input.city.trim().length > 0) {
    const needle = input.city.trim().toLowerCase();
    if (!(company.city ?? '').toLowerCase().includes(needle)) {
      return false;
    }
  }
  return true;
}

async function fetchDatastoreWithRetry(
  url: string,
  fetchImpl: typeof fetch,
  retries = 2,
): Promise<CkanDatastoreResponse> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`data.gov.il API returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`data.gov.il API error: HTTP ${res.status} ${res.statusText}`);
      }
      return (await res.json()) as CkanDatastoreResponse;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error('Unknown data.gov.il API failure');
}

export async function searchIsraeliCompanies(
  input: CompaniesRegistryInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedIsraeliCompany[]> {
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 500);
  const exactNumbers = Array.isArray(input.companyNumbers)
    ? input.companyNumbers
        .map((n) => String(n).replace(/\D/g, '').trim())
        .filter(Boolean)
        .slice(0, 200)
    : [];

  const results: NormalizedIsraeliCompany[] = [];
  const seen = new Set<string>();

  if (exactNumbers.length > 0) {
    for (const num of exactNumbers) {
      if (results.length >= maxResults) break;
      const url = buildDatastoreUrl({ companyNumber: num, limit: 5, offset: 0 });
      const payload = await fetchDatastoreWithRetry(url, fetchImpl);
      for (const rec of payload.result?.records ?? []) {
        const normalized = normalizeCompanyRecord(rec);
        if (!normalized.companyNumber || seen.has(normalized.companyNumber)) continue;
        if (!matchesCompanyFilters(normalized, input)) continue;
        seen.add(normalized.companyNumber);
        results.push(normalized);
        if (results.length >= maxResults) break;
      }
    }
    return results;
  }

  const pageSize = 100;
  let offset = 0;
  for (let page = 0; page < 10 && results.length < maxResults; page++) {
    const url = buildDatastoreUrl({
      query: input.query,
      limit: pageSize,
      offset,
    });
    const payload = await fetchDatastoreWithRetry(url, fetchImpl);
    const records = payload.result?.records ?? [];
    if (records.length === 0) break;

    for (const rec of records) {
      const normalized = normalizeCompanyRecord(rec);
      if (!normalized.companyNumber || seen.has(normalized.companyNumber)) continue;
      if (!matchesCompanyFilters(normalized, input)) continue;
      seen.add(normalized.companyNumber);
      results.push(normalized);
      if (results.length >= maxResults) break;
    }

    if (records.length < pageSize) break;
    offset += pageSize;
  }

  return results;
}
