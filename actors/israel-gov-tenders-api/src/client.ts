import type {
  BudgetKeyRawSource,
  BudgetKeySearchResponse,
  NormalizedAwardee,
  NormalizedTender,
  TenderSearchInput,
  TenderSearchOutcome,
  TenderType,
} from './types.js';

export const BUDGETKEY_TENDERS_ENDPOINT = 'https://next.obudget.org/search/tenders';

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  now?: Date;
}

function cleanText(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanNum(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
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
 * Normalizes a raw BudgetKey tender/exemption record while strictly stripping personal contact PII.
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

  let awardees: NormalizedAwardee[] = Array.isArray(raw.awardees)
    ? raw.awardees
        .filter((a) => a && typeof a.entity_name === 'string' && a.entity_name.trim().length > 0)
        .map((a) => ({
          entityName: a.entity_name!.trim(),
          entityKind: cleanText(a.entity_kind),
          entityId: cleanText(a.entity_id),
          volume: cleanNum(a.volume),
          executed: cleanNum(a.executed),
        }))
    : [];

  if (awardees.length === 0 && typeof raw.entity_name === 'string' && raw.entity_name.trim().length > 0) {
    awardees = [
      {
        entityName: raw.entity_name.trim(),
        entityKind: cleanText(raw.entity_kind),
        entityId: cleanText(raw.entity_id),
        volume: cleanNum(raw.volume),
        executed: cleanNum(raw.contract_executed),
      },
    ];
  }

  return {
    publicationId: raw.publication_id ?? null,
    tenderId: typeof raw.tender_id === 'string' && raw.tender_id !== 'none' ? raw.tender_id : null,
    tenderType: typeof raw.tender_type === 'string' ? raw.tender_type : 'unknown',
    tenderTypeHe: cleanText(raw.tender_type_he),
    pageTitle: typeof raw.page_title === 'string' ? raw.page_title.trim() : '',
    description: cleanText(raw.description),
    publisher: cleanText(raw.publisher),
    publisherUnit: cleanText(raw.publisher_unit),
    subjects: subjectsFromKeywords.length > 0 ? subjectsFromKeywords : subjectsFromString,
    volume: cleanNum(raw.volume),
    contractVolume: cleanNum(raw.contract_volume),
    contractExecuted: cleanNum(raw.contract_executed),
    currency: cleanText(raw.source_currency),
    status: cleanText(raw.status),
    decision: cleanText(raw.simple_decision) ?? cleanText(raw.decision),
    regulation: cleanText(raw.regulation),
    exemptionReason: cleanText(raw.reason),
    approvingLevel: cleanText(raw.approving_level),
    publicationDate: cleanText(raw.publication_date),
    claimDate: cleanText(raw.claim_date),
    startDate: cleanText(raw.start_date),
    endDate: cleanText(raw.end_date),
    lastUpdateDate: cleanText(raw.last_update_date),
    sourceUrl: cleanText(raw.page_url),
    budgetKeyUrl: cleanText(raw['item-url']),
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

  if (input.awardeeEntityId && input.awardeeEntityId.trim().length > 0) {
    const target = input.awardeeEntityId.replace(/\D/g, '').trim() || input.awardeeEntityId.trim();
    const matched = tender.awardees.some((a) => {
      const id = (a.entityId ?? '').replace(/\D/g, '').trim() || (a.entityId ?? '').trim();
      return id === target;
    });
    if (!matched) {
      return false;
    }
  }

  if (input.publishedSince && /^\d{4}-\d{2}-\d{2}$/.test(input.publishedSince)) {
    if (!tender.publicationDate || tender.publicationDate.slice(0, 10) < input.publishedSince) {
      return false;
    }
  }

  if (typeof input.minVolumeIls === 'number' && input.minVolumeIls > 0) {
    const effectiveVolume = tender.volume ?? tender.contractVolume ?? null;
    if (effectiveVolume === null || effectiveVolume < input.minVolumeIls) {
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

  if (input.query && input.query.trim().length > 0) {
    const tokens = input.query
      .trim()
      .toLowerCase()
      .split(/[\s,;:/\\|]+/)
      .filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      const haystack = [
        tender.pageTitle,
        tender.description,
        tender.publisher,
        tender.publisherUnit,
        tender.tenderId,
        tender.publicationId != null ? String(tender.publicationId) : '',
        tender.exemptionReason,
        tender.regulation,
        tender.status,
        tender.decision,
        tender.publicationDate,
        tender.claimDate,
        tender.startDate,
        tender.endDate,
        tender.lastUpdateDate,
        ...tender.subjects,
        ...tender.awardees.flatMap((a) => [a.entityName, a.entityId]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const hasMatch = tokens.some((tok) => {
        if (haystack.includes(tok)) return true;
        if (/^[\u05d4\u05d1\u05dc\u05de\u05d5\u05db\u05e9][\u05d0-\u05ea]{3,}$/.test(tok)) {
          return haystack.includes(tok.slice(1));
        }
        return false;
      });
      if (!hasMatch) {
        return false;
      }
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
          'User-Agent': 'israel-gov-tenders-api/2.0 (Apify Open-Data Actor)',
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

      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) {
        throw new Error('BLOCKED: Upstream BudgetKey returned HTML instead of JSON.');
      }

      const parsed = (await res.json()) as BudgetKeySearchResponse;
      if (!parsed || !Array.isArray(parsed.search_results)) {
        throw new Error('Schema canary failed: BudgetKey response missing search_results array.');
      }
      return parsed;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error('Unknown BudgetKey API failure');
}

export function resolveTenderTypes(input: TenderSearchInput): TenderType[] {
  const base: TenderType[] =
    Array.isArray(input.tenderTypes) && input.tenderTypes.length > 0
      ? [...new Set(input.tenderTypes)]
      : ['office', 'central', 'exemptions'];

  if (input.includeExemptions && !base.includes('exemptions')) {
    base.push('exemptions');
  }
  return base;
}

export async function searchIsraeliTendersDetailed(
  input: TenderSearchInput,
  options: FetchOptions = {},
): Promise<TenderSearchOutcome> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();
  const rawQuery = (input.query ?? '').trim();
  const cleanAwardeeId = input.awardeeEntityId
    ? input.awardeeEntityId.replace(/\D/g, '').trim() || input.awardeeEntityId.trim()
    : '';
  const effectiveQuery =
    rawQuery ||
    (input.publisher?.trim() ?? '') ||
    cleanAwardeeId;
  const searchQuery =
    rawQuery && input.publisher?.trim()
      ? `${rawQuery} ${input.publisher.trim()}`
      : effectiveQuery;
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 500);
  const selectedTypes = resolveTenderTypes(input);

  const useUnfiltered = selectedTypes.length >= 3;
  const categoriesToQuery: Array<TenderType | undefined> = useUnfiltered
    ? [undefined]
    : selectedTypes;

  const items: NormalizedTender[] = [];
  const seenKeys = new Set<string>();
  const pageSize = 50;
  const maxPagesPerCategory = 8;

  let fetchedRawCount = 0;
  let filteredOutCount = 0;
  let hadPartialFetchError = false;
  const warnings: string[] = [];

  for (const category of categoriesToQuery) {
    let offset = 0;
    for (let page = 0; page < maxPagesPerCategory && items.length < maxResults; page++) {
      const url = buildSearchUrl({
        query: searchQuery,
        size: pageSize,
        offset,
        tenderType: category,
      });

      let payload: BudgetKeySearchResponse;
      try {
        payload = await fetchJsonWithRetry(url, fetchImpl);
      } catch (err) {
        if (items.length === 0 && page === 0 && categoriesToQuery.length === 1) {
          throw err;
        }
        hadPartialFetchError = true;
        warnings.push(`Partial fetch failure for category=${category ?? 'all'} offset=${offset}: ${(err as Error).message}`);
        break;
      }

      const rows = payload.search_results ?? [];
      if (rows.length === 0) {
        break;
      }

      for (const row of rows) {
        if (!row?.source) continue;
        fetchedRawCount++;
        const normalized = normalizeTenderRecord(row.source);
        const dedupeKey = `${normalized.publicationId ?? ''}|${normalized.tenderId ?? ''}|${normalized.pageTitle}`;
        if (seenKeys.has(dedupeKey)) continue;

        if (!matchesFilters(normalized, input, now)) {
          filteredOutCount++;
          continue;
        }

        seenKeys.add(dedupeKey);
        items.push(normalized);
        if (items.length >= maxResults) {
          break;
        }
      }

      if (rows.length < pageSize) {
        break;
      }
      offset += pageSize;
    }
  }

  return {
    items,
    fetchedRawCount,
    filteredOutCount,
    hadPartialFetchError,
    warnings,
  };
}

export async function searchIsraeliTenders(
  input: TenderSearchInput,
  options: FetchOptions = {},
): Promise<NormalizedTender[]> {
  const outcome = await searchIsraeliTendersDetailed(input, options);
  return outcome.items;
}
