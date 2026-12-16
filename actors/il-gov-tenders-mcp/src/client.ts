import type {
  BudgetKeyRawSource,
  BudgetKeySearchResponse,
  NormalizedTender,
  TenderSearchInput,
  TenderType,
} from './types.js';

export const BUDGETKEY_TENDERS_ENDPOINT = 'https://next.obudget.org/search/tenders';

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  now?: Date;
}

export function buildSearchUrl(params: {
  query: string;
  size: number;
  offset: number;
  tenderType?: TenderType;
}): string {
  const url = new URL(BUDGETKEY_TENDERS_ENDPOINT);
  url.searchParams.set('q', params.query);
  url.searchParams.set('size', String(params.size));
  url.searchParams.set('offset', String(params.offset));
  if (params.tenderType) {
    url.searchParams.set('filter', JSON.stringify([{ tender_type: params.tenderType }]));
  }
  return url.toString();
}

/**
 * Normalizes a raw BudgetKey tender record while strictly stripping personal contact PII.
 */
export function normalizeTenderRecord(raw: BudgetKeyRawSource): NormalizedTender {
  const subjectsFromKeywords = Array.isArray(raw.subject_list_keywords)
    ? raw.subject_list_keywords.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];
  const subjectsFromString =
    subjectsFromKeywords.length === 0 && typeof raw.subjects === 'string'
      ? raw.subjects
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const awardees = Array.isArray(raw.awardees)
    ? raw.awardees
        .filter((a) => a && typeof a.entity_name === 'string' && a.entity_name.trim().length > 0)
        .map((a) => ({
          entityName: a.entity_name!.trim(),
          entityKind: typeof a.entity_kind === 'string' ? a.entity_kind : null,
          entityId: typeof a.entity_id === 'string' ? a.entity_id : null,
          volume: typeof a.volume === 'number' && Number.isFinite(a.volume) ? a.volume : null,
        }))
    : [];

  return {
    publicationId: raw.publication_id ?? null,
    tenderId: typeof raw.tender_id === 'string' && raw.tender_id !== 'none' ? raw.tender_id : null,
    tenderType: typeof raw.tender_type === 'string' ? raw.tender_type : 'unknown',
    tenderTypeHe: typeof raw.tender_type_he === 'string' ? raw.tender_type_he : null,
    pageTitle: typeof raw.page_title === 'string' ? raw.page_title.trim() : '',
    description: typeof raw.description === 'string' ? raw.description.trim() : null,
    publisher: typeof raw.publisher === 'string' ? raw.publisher.trim() : null,
    publisherUnit: typeof raw.publisher_unit === 'string' ? raw.publisher_unit.trim() : null,
    subjects: subjectsFromKeywords.length > 0 ? subjectsFromKeywords : subjectsFromString,
    volume: typeof raw.volume === 'number' && Number.isFinite(raw.volume) ? raw.volume : null,
    currency: typeof raw.source_currency === 'string' ? raw.source_currency : null,
    status: typeof raw.status === 'string' ? raw.status : null,
    decision: typeof raw.simple_decision === 'string'
      ? raw.simple_decision
      : typeof raw.decision === 'string'
        ? raw.decision
        : null,
    publicationDate: typeof raw.publication_date === 'string' ? raw.publication_date : null,
    claimDate: typeof raw.claim_date === 'string' ? raw.claim_date : null,
    startDate: typeof raw.start_date === 'string' ? raw.start_date : null,
    endDate: typeof raw.end_date === 'string' ? raw.end_date : null,
    sourceUrl: typeof raw.page_url === 'string' ? raw.page_url : null,
    budgetKeyUrl: typeof raw['item-url'] === 'string' ? raw['item-url'] : null,
    awardees,
  };
}

export function matchesFilters(
  tender: NormalizedTender,
  input: TenderSearchInput,
  now: Date = new Date(),
): boolean {
  if (input.publisher && input.publisher.trim().length > 0) {
    const needle = input.publisher.trim().toLowerCase();
    const pub = (tender.publisher ?? '').toLowerCase();
    const unit = (tender.publisherUnit ?? '').toLowerCase();
    if (!pub.includes(needle) && !unit.includes(needle)) {
      return false;
    }
  }

  if (input.publishedSince && /^\d{4}-\d{2}-\d{2}$/.test(input.publishedSince)) {
    if (!tender.publicationDate || tender.publicationDate.slice(0, 10) < input.publishedSince) {
      return false;
    }
  }

  if (typeof input.minVolumeIls === 'number' && input.minVolumeIls > 0) {
    if (tender.volume === null || tender.volume < input.minVolumeIls) {
      return false;
    }
  }

  if (input.activeOnly) {
    const todayIso = now.toISOString().slice(0, 10);
    const deadline = (tender.claimDate ?? tender.endDate ?? '').slice(0, 10);
    if (!deadline || deadline < todayIso) {
      return false;
    }
  }

  return true;
}

async function fetchJsonWithRetry(
  url: string,
  fetchImpl: typeof fetch,
  retries = 2,
): Promise<BudgetKeySearchResponse> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'il-gov-tenders-mcp/1.0 (Apify Open-Data MCP Actor)',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`BudgetKey API returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`BudgetKey API error: HTTP ${res.status} ${res.statusText}`);
      }
      return (await res.json()) as BudgetKeySearchResponse;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error('Unknown BudgetKey API failure');
}

export async function searchIsraeliTenders(
  input: TenderSearchInput,
  options: FetchOptions = {},
): Promise<NormalizedTender[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();
  const query = (input.query ?? '').trim();
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 500);
  const selectedTypes: TenderType[] =
    Array.isArray(input.tenderTypes) && input.tenderTypes.length > 0
      ? input.tenderTypes
      : ['office', 'central'];

  const useUnfiltered = selectedTypes.length >= 3;
  const categoriesToQuery: Array<TenderType | undefined> = useUnfiltered
    ? [undefined]
    : selectedTypes;

  const results: NormalizedTender[] = [];
  const seenKeys = new Set<string>();
  const pageSize = 50;
  const maxPagesPerCategory = 8;

  for (const category of categoriesToQuery) {
    let offset = 0;
    for (let page = 0; page < maxPagesPerCategory && results.length < maxResults; page++) {
      const url = buildSearchUrl({
        query,
        size: pageSize,
        offset,
        tenderType: category,
      });

      const payload = await fetchJsonWithRetry(url, fetchImpl);
      const rows = payload.search_results ?? [];
      if (rows.length === 0) {
        break;
      }

      for (const row of rows) {
        if (!row?.source) continue;
        const normalized = normalizeTenderRecord(row.source);
        const dedupeKey = `${normalized.publicationId ?? ''}|${normalized.tenderId ?? ''}|${normalized.pageTitle}`;
        if (seenKeys.has(dedupeKey)) continue;

        if (!matchesFilters(normalized, input, now)) continue;

        seenKeys.add(dedupeKey);
        results.push(normalized);
        if (results.length >= maxResults) {
          break;
        }
      }

      if (rows.length < pageSize) {
        break;
      }
      offset += pageSize;
    }
  }

  return results;
}
