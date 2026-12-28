import type {
  CkanDatastoreResponse,
  CompaniesRegistryInput,
  KybSearchOutcome,
  NormalizedIsraeliEntity,
  RegistryKind,
} from './types.js';

export const IL_COMPANIES_RESOURCE_ID = 'f004176c-b85f-4542-8901-7b3176f9a054';
export const IL_AMUTOT_RESOURCE_ID = 'be5b7935-3922-45d4-9638-08871b17ec95';
export const IL_PROPER_MANAGEMENT_RESOURCE_ID = 'cb12ac14-7429-4268-bc03-460f48157858';
export const IL_CONTRACTORS_RESOURCE_ID = '4eb61bd6-18cf-4e7c-9f9c-e166dfa0a2d8';
export const DATA_GOV_DATASTORE_ENDPOINT = 'https://data.gov.il/api/3/action/datastore_search';

const USER_AGENT = 'israel-companies-kyb-api/2.0 (Apify Open-Data Actor)';

const REGISTRY_RESOURCE_MAP: Record<RegistryKind, string> = {
  companies: IL_COMPANIES_RESOURCE_ID,
  amutot: IL_AMUTOT_RESOURCE_ID,
  contractors: IL_CONTRACTORS_RESOURCE_ID,
};

function cleanStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function cleanNum(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function normalizeCompanyRecord(raw: Record<string, unknown>): NormalizedIsraeliEntity {
  const companyNumber = cleanStr(raw['מספר חברה']) ?? '';
  const status = cleanStr(raw['סטטוס חברה']);
  const violating = cleanStr(raw['מפרה']);
  const govFlag = cleanStr(raw['חברה ממשלתית']);
  const reportYearNum = cleanNum(raw['שנה אחרונה של דוח שנתי (שהוגש)']);

  return {
    registry: 'companies',
    entityNumber: companyNumber,
    companyNumber: companyNumber || null,
    nameHe: cleanStr(raw['שם חברה']) ?? '',
    nameEn: cleanStr(raw['שם באנגלית']),
    status,
    isActive: status === 'פעילה',
    isViolating: violating === 'מפרה',
    registrationDate: cleanStr(raw['תאריך התאגדות']),
    city: cleanStr(raw['שם עיר']),
    postalCode: cleanStr(raw['מיקוד']),
    country: cleanStr(raw['מדינה']) ?? 'ישראל',
    companyDetails: {
      corporationType: cleanStr(raw['סוג תאגיד']),
      isGovernmentCompany: govFlag === 'כן',
      lastAnnualReportYear: reportYearNum !== null ? Math.trunc(reportYearNum) : null,
      purpose: cleanStr(raw['מטרת החברה']),
    },
    amutaDetails: null,
    contractorDetails: null,
  };
}

/**
 * Normalizes a data.gov.il Amutot (nonprofit) record while stripping street & apartment PII.
 */
export function normalizeAmutaRecord(
  raw: Record<string, unknown>,
  properMgmt?: { status: string | null; year: number | null } | null,
): NormalizedIsraeliEntity {
  const amutaNumber = cleanStr(raw['מספר עמותה']) ?? '';
  const status = cleanStr(raw['סטטוס עמותה']);

  return {
    registry: 'amutot',
    entityNumber: amutaNumber,
    companyNumber: amutaNumber || null,
    nameHe: cleanStr(raw['שם עמותה בעברית']) ?? '',
    nameEn: cleanStr(raw['שם עמותה באנגלית']),
    status,
    isActive: status === 'רשומה' || status === 'פעילה',
    isViolating: false,
    registrationDate: cleanStr(raw['תאריך רישום עמותה']),
    city: cleanStr(raw['כתובת - ישוב']),
    postalCode: cleanStr(raw['כתובת - מיקוד']),
    country: 'ישראל',
    companyDetails: null,
    amutaDetails: {
      primaryCategory: cleanStr(raw['סיווג פעילות ענפי']),
      secondaryCategory: cleanStr(raw['תחום פעילות משני']),
      statusUpdatedAt: cleanStr(raw['תאריך עדכון סטטוס']),
      lastFinancialReportYear: cleanNum(raw['שנת דיווח דוח כספי אחרון']),
      revenueIls: cleanNum(raw['מחזור כספי (הכנסות)']),
      expensesIls: cleanNum(raw['סך הוצאות העמותה']),
      volunteersCount: cleanNum(raw['כמות מתנדבים']),
      employeesCount: cleanNum(raw['כמות עובדים']),
      membersCount: cleanNum(raw['מספר חברי עמותה']),
      activityRegions: cleanStr(raw['איזורי פעילות']),
      goals: cleanStr(raw['מטרות עמותה']),
      properManagementStatus: properMgmt?.status ?? null,
      properManagementYear: properMgmt?.year ?? null,
    },
    contractorDetails: null,
  };
}

export function extractContractorBranchSummary(raw: Record<string, unknown>) {
  return {
    branchCode: cleanStr(raw['KOD_ANAF']),
    branchDescription: cleanStr(raw['TEUR_ANAF']),
    group: cleanStr(raw['KVUTZA']),
    classificationTier: cleanStr(raw['SIVUG']),
    classificationDate: cleanStr(raw['TARICH_SUG']),
    financialScopeLimit: cleanStr(raw['HEKEF']),
    note: cleanStr(raw['HEARA']),
  };
}

/**
 * Normalizes a data.gov.il Licensed Contractors record while strictly stripping
 * MISPAR_TEL, EMAIL, OVDIM, SHEM_REHOV, and MISPAR_BAIT PII fields.
 */
export function normalizeContractorRecord(raw: Record<string, unknown>): NormalizedIsraeliEntity {
  const contractorLicense = cleanStr(raw['MISPAR_KABLAN']) ?? '';
  const corporateId = cleanStr(raw['MISPAR_YESHUT']);
  const entityNumber = contractorLicense || corporateId || '';
  const recognized = cleanStr(raw['KABLAN_MUKAR']);
  const primaryBranch = extractContractorBranchSummary(raw);

  return {
    registry: 'contractors',
    entityNumber,
    companyNumber: corporateId,
    nameHe: cleanStr(raw['SHEM_YESHUT']) ?? '',
    nameEn: null,
    status: recognized ?? 'רשום',
    isActive: true,
    isViolating: false,
    registrationDate: cleanStr(raw['TAARICH_KABLAN']),
    city: cleanStr(raw['SHEM_YISHUV']),
    postalCode: null,
    country: 'ישראל',
    companyDetails: null,
    amutaDetails: null,
    contractorDetails: {
      contractorLicenseNumber: contractorLicense,
      corporateEntityNumber: corporateId,
      branchCode: primaryBranch.branchCode,
      branchDescription: primaryBranch.branchDescription,
      group: primaryBranch.group,
      classificationTier: primaryBranch.classificationTier,
      classificationDate: primaryBranch.classificationDate,
      financialScopeLimit: primaryBranch.financialScopeLimit,
      recognizedContractorStatus: recognized,
      note: primaryBranch.note,
      branches: [primaryBranch],
    },
  };
}

function mergeContractorBranch(existing: NormalizedIsraeliEntity, raw: Record<string, unknown>): void {
  if (!existing.contractorDetails) return;
  const branch = extractContractorBranchSummary(raw);
  const existingBranches = existing.contractorDetails.branches ?? [];
  const sig = `${branch.branchCode ?? ''}|${branch.classificationTier ?? ''}|${branch.financialScopeLimit ?? ''}`;
  const alreadyHas = existingBranches.some(
    (b) => `${b.branchCode ?? ''}|${b.classificationTier ?? ''}|${b.financialScopeLimit ?? ''}` === sig,
  );
  if (!alreadyHas) {
    existing.contractorDetails.branches = [...existingBranches, branch];
  }
}

export function buildDatastoreUrl(params: {
  resourceId?: string;
  query?: string;
  filters?: Record<string, string | number>;
  companyNumber?: string;
  sort?: string;
  limit: number;
  offset: number;
}): string {
  const url = new URL(DATA_GOV_DATASTORE_ENDPOINT);
  url.searchParams.set('resource_id', params.resourceId ?? IL_COMPANIES_RESOURCE_ID);
  url.searchParams.set('limit', String(params.limit));
  url.searchParams.set('offset', String(params.offset));

  if (params.sort) {
    url.searchParams.set('sort', params.sort);
  }
  if (params.filters && Object.keys(params.filters).length > 0) {
    url.searchParams.set('filters', JSON.stringify(params.filters));
  } else if (params.companyNumber) {
    url.searchParams.set('filters', JSON.stringify({ 'מספר חברה': params.companyNumber }));
  } else if (params.query && params.query.trim().length > 0) {
    url.searchParams.set('q', params.query.trim());
  }

  return url.toString();
}

export function matchesEntityFilters(
  entity: NormalizedIsraeliEntity,
  input: CompaniesRegistryInput,
): boolean {
  if (input.activeOnly && !entity.isActive) {
    return false;
  }
  if (input.excludeViolating && entity.isViolating) {
    return false;
  }
  if (input.city && input.city.trim().length > 0) {
    const needle = input.city.trim().toLowerCase();
    if (!(entity.city ?? '').toLowerCase().includes(needle)) {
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

      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) {
        throw new Error('BLOCKED: Upstream data.gov.il returned HTML instead of JSON.');
      }

      const parsed = (await res.json()) as CkanDatastoreResponse;
      if (!parsed || parsed.success !== true || !Array.isArray(parsed.result?.records)) {
        throw new Error('Schema canary failed: data.gov.il CKAN payload invalid or success !== true.');
      }
      return parsed;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error('Unknown data.gov.il API failure');
}

const DATA_GOV_PACKAGE_SHOW_ENDPOINT = 'https://data.gov.il/api/3/action/package_show';
const REGISTRY_PACKAGE_META: Record<
  RegistryKind | 'properManagement',
  { packageId: string; resourceNameMatch?: string }
> = {
  companies: { packageId: 'ica_companies' },
  amutot: { packageId: 'moj-amutot', resourceNameMatch: 'עמותות רשומות' },
  contractors: { packageId: 'pinkashakablanim' },
  properManagement: { packageId: 'moj-amutot', resourceNameMatch: 'ניהול תקין' },
};

async function resolveResourceIdViaPackageShow(
  kind: RegistryKind | 'properManagement',
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const meta = REGISTRY_PACKAGE_META[kind];
  try {
    const url = `${DATA_GOV_PACKAGE_SHOW_ENDPOINT}?id=${encodeURIComponent(meta.packageId)}`;
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      result?: { resources?: Array<{ id?: string; name?: string; datastore_active?: boolean }> };
    };
    const resources = json.result?.resources ?? [];
    const active = resources.filter((r) => r.id && r.datastore_active !== false);
    const preferred = meta.resourceNameMatch
      ? active.find((r) => (r.name ?? '').includes(meta.resourceNameMatch!))
      : active[0];
    return preferred?.id ?? active[0]?.id ?? null;
  } catch {
    return null;
  }
}

async function fetchDatastoreWithDynamicFallback(
  kind: RegistryKind | 'properManagement',
  buildParams: Omit<Parameters<typeof buildDatastoreUrl>[0], 'resourceId'>,
  resourceCache: Map<string, string>,
  fetchImpl: typeof fetch,
  retries = 2,
): Promise<CkanDatastoreResponse> {
  const currentId = resourceCache.get(kind) ?? (kind === 'properManagement' ? IL_PROPER_MANAGEMENT_RESOURCE_ID : REGISTRY_RESOURCE_MAP[kind]);
  try {
    return await fetchDatastoreWithRetry(buildDatastoreUrl({ ...buildParams, resourceId: currentId }), fetchImpl, retries);
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes('HTTP 404')) {
      const freshId = await resolveResourceIdViaPackageShow(kind, fetchImpl);
      if (freshId && freshId !== currentId) {
        resourceCache.set(kind, freshId);
        return await fetchDatastoreWithRetry(buildDatastoreUrl({ ...buildParams, resourceId: freshId }), fetchImpl, 1);
      }
    }
    throw err;
  }
}

async function lookupProperManagement(
  amutaNumber: string,
  fetchImpl: typeof fetch,
  resourceCache: Map<string, string>,
): Promise<{ status: string | null; year: number | null } | null> {
  try {
    const payload = await fetchDatastoreWithDynamicFallback(
      'properManagement',
      {
        filters: { 'מספר עמותה': amutaNumber },
        limit: 20,
        offset: 0,
      },
      resourceCache,
      fetchImpl,
      1,
    );
    const records = payload.result?.records ?? [];
    if (records.length === 0) return null;

    let bestYear = -1;
    let bestStatus: string | null = null;
    for (const rec of records) {
      const yr = cleanNum(rec['שנת האישור']) ?? 0;
      const st = cleanStr(rec['האם יש אישור']);
      if (yr >= bestYear) {
        bestYear = yr;
        bestStatus = st;
      }
    }
    return {
      status: bestStatus,
      year: bestYear > 0 ? Math.trunc(bestYear) : null,
    };
  } catch {
    return null;
  }
}

function normalizeRecordForRegistry(
  registry: RegistryKind,
  raw: Record<string, unknown>,
): NormalizedIsraeliEntity {
  if (registry === 'amutot') return normalizeAmutaRecord(raw);
  if (registry === 'contractors') return normalizeContractorRecord(raw);
  return normalizeCompanyRecord(raw);
}

export async function searchIsraeliKybDetailed(
  input: CompaniesRegistryInput,
  fetchImpl: typeof fetch = fetch,
): Promise<KybSearchOutcome> {
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 500);
  const registries: RegistryKind[] =
    Array.isArray(input.registries) && input.registries.length > 0
      ? [...new Set(input.registries)]
      : ['companies'];

  const rawNumbers = [...(input.entityNumbers ?? []), ...(input.companyNumbers ?? [])];
  const exactNumbers = [...new Set(rawNumbers.map((n) => String(n).replace(/\D/g, '').trim()).filter(Boolean))].slice(0, 200);

  const items: NormalizedIsraeliEntity[] = [];
  const seenEntities = new Map<string, NormalizedIsraeliEntity>();
  const resourceCache = new Map<string, string>();
  const includeProperMgmt = input.includeProperManagementCert ?? true;
  const latestFirst = input.latestFirst ?? true;

  let fetchedRawCount = 0;
  let filteredOutCount = 0;
  let hadPartialFetchError = false;
  const warnings: string[] = [];

  if (exactNumbers.length > 0) {
    for (const num of exactNumbers) {
      if (items.length >= maxResults) break;

      for (const reg of registries) {
        if (items.length >= maxResults) break;

        const filterAttempts: Array<Record<string, string | number>> =
          reg === 'companies'
            ? [{ 'מספר חברה': num }]
            : reg === 'amutot'
              ? [{ 'מספר עמותה': num }]
              : num.length >= 7
                ? [{ MISPAR_KABLAN: num }, { MISPAR_YESHUT: num }]
                : [{ MISPAR_KABLAN: num }];

        for (const filters of filterAttempts) {
          if (items.length >= maxResults) break;
          let payload: CkanDatastoreResponse;
          try {
            payload = await fetchDatastoreWithDynamicFallback(
              reg,
              { filters, limit: 25, offset: 0 },
              resourceCache,
              fetchImpl,
            );
          } catch (err) {
            if (items.length === 0 && registries.length === 1 && exactNumbers.length === 1) {
              throw err;
            }
            hadPartialFetchError = true;
            warnings.push(`Exact lookup failed for ${reg}:${num}: ${(err as Error).message}`);
            continue;
          }

          for (const rec of payload.result?.records ?? []) {
            fetchedRawCount++;
            let normalized = normalizeRecordForRegistry(reg, rec);
            const dedupeKey = `${reg}:${normalized.entityNumber}`;
            if (!normalized.entityNumber) continue;

            const existing = seenEntities.get(dedupeKey);
            if (existing) {
              if (reg === 'contractors') {
                mergeContractorBranch(existing, rec);
              }
              continue;
            }

            if (reg === 'amutot' && includeProperMgmt) {
              const pm = await lookupProperManagement(normalized.entityNumber, fetchImpl, resourceCache);
              normalized = normalizeAmutaRecord(rec, pm);
            }

            if (!matchesEntityFilters(normalized, input)) {
              filteredOutCount++;
              continue;
            }
            seenEntities.set(dedupeKey, normalized);
            items.push(normalized);
            if (items.length >= maxResults) break;
          }
        }
      }
    }

    return { items, fetchedRawCount, filteredOutCount, hadPartialFetchError, warnings };
  }

  const pageSize = Math.min(100, Math.max(25, maxResults));
  const rawQuery = input.query?.trim() ?? '';
  const cityPushdown = input.city?.trim() ?? '';
  const effectiveSearchQuery = rawQuery || cityPushdown;

  for (const reg of registries) {
    if (items.length >= maxResults) break;
    let offset = 0;

    for (let page = 0; page < 8 && items.length < maxResults; page++) {
      if (page > 0) await new Promise((r) => setTimeout(r, 150));

      let payload: CkanDatastoreResponse;
      try {
        payload = await fetchDatastoreWithDynamicFallback(
          reg,
          {
            query: effectiveSearchQuery || undefined,
            sort: !effectiveSearchQuery && latestFirst ? '_id desc' : undefined,
            limit: pageSize,
            offset,
          },
          resourceCache,
          fetchImpl,
        );
      } catch (err) {
        if (items.length === 0 && page === 0 && registries.length === 1) {
          throw err;
        }
        hadPartialFetchError = true;
        warnings.push(`Search failed for ${reg} offset=${offset}: ${(err as Error).message}`);
        break;
      }

      const records = payload.result?.records ?? [];
      if (records.length === 0) break;

      for (const rec of records) {
        fetchedRawCount++;
        let normalized = normalizeRecordForRegistry(reg, rec);
        const dedupeKey = `${reg}:${normalized.entityNumber}`;
        if (!normalized.entityNumber) continue;

        const existing = seenEntities.get(dedupeKey);
        if (existing) {
          if (reg === 'contractors') {
            mergeContractorBranch(existing, rec);
          }
          continue;
        }

        if (!matchesEntityFilters(normalized, input)) {
          filteredOutCount++;
          continue;
        }

        if (reg === 'amutot' && includeProperMgmt && items.length < maxResults) {
          const pm = await lookupProperManagement(normalized.entityNumber, fetchImpl, resourceCache);
          normalized = normalizeAmutaRecord(rec, pm);
        }

        seenEntities.set(dedupeKey, normalized);
        items.push(normalized);
        if (items.length >= maxResults) break;
      }

      if (records.length < pageSize) break;
      offset += pageSize;
    }
  }

  return { items, fetchedRawCount, filteredOutCount, hadPartialFetchError, warnings };
}

export async function searchIsraeliCompanies(
  input: CompaniesRegistryInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedIsraeliEntity[]> {
  const outcome = await searchIsraeliKybDetailed(input, fetchImpl);
  return outcome.items;
}
