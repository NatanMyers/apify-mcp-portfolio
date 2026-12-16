import type {
  CtisInput,
  CtisSearchOutcome,
  NormalizedCountryStatus,
  NormalizedCtisTrial,
  NormalizedProductSummary,
  NormalizedSponsorOrg,
} from './types.js';

export const CTIS_SEARCH_ENDPOINT = 'https://euclinicaltrials.eu/ctis-public-api/search';
export const CTIS_RETRIEVE_BASE = 'https://euclinicaltrials.eu/ctis-public-api/retrieve';

const USER_AGENT = 'eu-ctis-clinical-trials/1.0 (Apify Open-Data Actor)';

export const CTIS_STATUS_LABELS: Record<number, string> = {
  1: 'Under evaluation',
  2: 'Authorised',
  3: 'Not authorised',
  4: 'Ongoing',
  5: 'Ended',
  6: 'Expired',
  7: 'Revoked',
  8: 'Temporarily halted / Suspended',
  9: 'Restarted',
  10: 'Transitioned',
  11: 'Withdrawn',
  12: 'Not started',
};

export function mapCtisStatusLabel(code: number | null | undefined): string | null {
  if (typeof code !== 'number' || !Number.isFinite(code)) return null;
  return CTIS_STATUS_LABELS[code] ?? `Status ${code}`;
}

export function normalizeCtisDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  // DD/MM/YYYY -> YYYY-MM-DD
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  return s;
}

function cleanStr(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const t = val.trim();
  return t.length > 0 ? t : null;
}

export function parseSearchCountries(rawList: unknown): NormalizedCountryStatus[] {
  if (!Array.isArray(rawList)) return [];
  const out: NormalizedCountryStatus[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const colon = item.lastIndexOf(':');
    if (colon > 0) {
      const country = item.slice(0, colon).trim();
      const codeNum = Number.parseInt(item.slice(colon + 1).trim(), 10);
      const statusCode = Number.isFinite(codeNum) ? codeNum : null;
      out.push({
        country,
        statusCode,
        statusLabel: mapCtisStatusLabel(statusCode),
        decisionDate: null,
        recruitmentStarted: null,
      });
    } else if (item.trim()) {
      out.push({
        country: item.trim(),
        statusCode: null,
        statusLabel: null,
        decisionDate: null,
        recruitmentStarted: null,
      });
    }
  }
  return out;
}

function extractNctNumber(secIds: Record<string, unknown> | undefined): string | null {
  if (!secIds) return null;
  const direct = secIds.nctNumber;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  if (direct && typeof direct === 'object' && 'number' in direct) {
    const n = (direct as { number?: unknown }).number;
    if (typeof n === 'string' && n.trim()) return n.trim();
  }
  const addRegs = Array.isArray(secIds.additionalRegistries) ? secIds.additionalRegistries : [];
  for (const reg of addRegs) {
    if (!reg || typeof reg !== 'object') continue;
    const r = reg as Record<string, unknown>;
    const num = String(r.registryNumber ?? r.number ?? r.identifier ?? '').trim();
    if (/^NCT\d{6,}$/i.test(num)) return num.toUpperCase();
  }
  return null;
}

function extractWhoUtn(secIds: Record<string, unknown> | undefined): string | null {
  if (!secIds) return null;
  const who = secIds.whoUniversalTrialNumber;
  if (typeof who === 'string' && who.trim()) return who.trim();
  if (who && typeof who === 'object' && 'number' in who) {
    const n = (who as { number?: unknown }).number;
    if (typeof n === 'string' && n.trim()) return n.trim();
  }
  return null;
}

/**
 * Normalizes a CTIS search item optionally enriched with /retrieve/{ctNumber}.
 * Strictly strips investigator/contact PII (functionalName, functionalEmailAddress, telephone).
 */
export function normalizeCtisTrial(
  searchRow: Record<string, unknown> | null,
  detailPayload?: Record<string, unknown> | null,
): NormalizedCtisTrial | null {
  const ctNumber =
    cleanStr(searchRow?.ctNumber) ?? cleanStr(detailPayload?.ctNumber);
  if (!ctNumber) return null;

  const ctStatusRaw =
    typeof searchRow?.ctStatus === 'number'
      ? searchRow.ctStatus
      : typeof detailPayload?.ctStatus === 'number'
        ? detailPayload.ctStatus
        : typeof detailPayload?.ctPublicStatusCode === 'number'
          ? detailPayload.ctPublicStatusCode
          : null;

  const authApp = (detailPayload?.authorizedApplication ?? {}) as Record<string, unknown>;
  const partI = (authApp.authorizedPartI ?? {}) as Record<string, unknown>;
  const trialDetails = (partI.trialDetails ?? {}) as Record<string, unknown>;
  const ids = (trialDetails.clinicalTrialIdentifiers ?? {}) as Record<string, unknown>;
  const secIds = (ids.secondaryIdentifyingNumbers ?? {}) as Record<string, unknown>;

  // Extract organization-only sponsor info (NEVER extract publicContacts/scientificContacts PII)
  const rawSponsors = Array.isArray(partI.sponsors) ? partI.sponsors : [];
  const sponsorOrgs: NormalizedSponsorOrg[] = [];
  const seenOrgs = new Set<string>();
  for (const sp of rawSponsors) {
    if (!sp || typeof sp !== 'object') continue;
    const s = sp as Record<string, unknown>;
    const directOrg = (s.organisation && typeof s.organisation === 'object' ? s.organisation : null) as Record<string, unknown> | null;
    const fallbackContactOrg =
      !directOrg && Array.isArray(s.publicContacts) && s.publicContacts[0] && typeof s.publicContacts[0] === 'object'
        ? ((s.publicContacts[0] as Record<string, unknown>).organisation as Record<string, unknown> | undefined)
        : undefined;
    const org = directOrg ?? fallbackContactOrg;
    const orgName = cleanStr(org?.name);
    if (!orgName || seenOrgs.has(orgName)) continue;
    seenOrgs.add(orgName);
    sponsorOrgs.push({
      name: orgName,
      type: cleanStr(org?.type),
      businessKey: cleanStr(org?.businessKey),
      primary: Boolean(s.primary),
    });
  }

  const searchSponsor = cleanStr(searchRow?.sponsor);
  if (sponsorOrgs.length === 0 && searchSponsor) {
    sponsorOrgs.push({
      name: searchSponsor,
      type: cleanStr(searchRow?.sponsorType),
      businessKey: null,
      primary: true,
    });
  }

  // Conditions
  const condSet = new Set<string>();
  const searchCond = cleanStr(searchRow?.conditions);
  if (searchCond) {
    for (const part of searchCond.split(';')) {
      if (part.trim()) condSet.add(part.trim());
    }
  }
  const detailConds = Array.isArray(partI.medicalConditions) ? partI.medicalConditions : [];
  for (const c of detailConds) {
    if (c && typeof c === 'object') {
      const name = cleanStr((c as Record<string, unknown>).medicalCondition);
      if (name) condSet.add(name);
    }
  }

  // Products
  const products: NormalizedProductSummary[] = [];
  const rawProducts = Array.isArray(partI.products) ? partI.products : [];
  const seenProd = new Set<string>();
  for (const p of rawProducts) {
    if (!p || typeof p !== 'object') continue;
    const pr = p as Record<string, unknown>;
    const dict = (pr.productDictionaryInfo ?? {}) as Record<string, unknown>;
    const name = cleanStr(pr.productName) ?? cleanStr(dict.prodName);
    if (!name || seenProd.has(name)) continue;
    seenProd.add(name);
    products.push({
      name,
      activeSubstance: cleanStr(pr.jsonActiveSubstanceNames) ?? cleanStr(dict.activeSubstanceName),
      pharmaceuticalForm: cleanStr(dict.pharmForm),
      orphanDrug: Boolean(pr.orphanDrugEdit),
    });
  }

  // Member states concerned
  let countries = parseSearchCountries(searchRow?.trialCountries);
  const mscs = Array.isArray(authApp.memberStatesConcerned) ? authApp.memberStatesConcerned : [];
  const partsII = Array.isArray(authApp.authorizedPartsII) ? authApp.authorizedPartsII : [];
  if (mscs.length > 0) {
    const part2ByMsc = new Map<number, Record<string, unknown>>();
    for (const p2 of partsII) {
      if (p2 && typeof p2 === 'object') {
        const rec = p2 as Record<string, unknown>;
        if (typeof rec.mscId === 'number') part2ByMsc.set(rec.mscId, rec);
      }
    }
    countries = mscs
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => {
        const mscId = typeof m.mscId === 'number' ? m.mscId : -1;
        const p2 = part2ByMsc.get(mscId);
        const mscInfo = (p2?.mscInfo ?? {}) as Record<string, unknown>;
        const code = typeof m.mscPublicStatusCode === 'number' ? m.mscPublicStatusCode : null;
        return {
          country: cleanStr(m.mscName) ?? 'Unknown',
          statusCode: code,
          statusLabel: cleanStr(mscInfo.trialStatus) ?? mapCtisStatusLabel(code),
          decisionDate: normalizeCtisDate(m.lastDecisionDate ?? m.firstDecisionDate),
          recruitmentStarted: typeof mscInfo.hasRecruitmentStarted === 'boolean' ? mscInfo.hasRecruitmentStarted : null,
        };
      });
  }

  const therapeuticAreas = Array.isArray(searchRow?.therapeuticAreas)
    ? searchRow.therapeuticAreas.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  return {
    ctNumber,
    ctStatus: ctStatusRaw,
    ctStatusLabel: mapCtisStatusLabel(ctStatusRaw),
    shortTitle: cleanStr(ids.shortTitle) ?? cleanStr(searchRow?.shortTitle),
    publicTitle: cleanStr(ids.publicTitle),
    fullTitle: cleanStr(ids.fullTitle) ?? cleanStr(searchRow?.ctTitle),
    conditions: [...condSet],
    therapeuticAreas,
    trialPhase: cleanStr(searchRow?.trialPhase),
    sponsor: sponsorOrgs[0]?.name ?? searchSponsor,
    sponsorType: sponsorOrgs[0]?.type ?? cleanStr(searchRow?.sponsorType),
    sponsorOrgs,
    countries,
    totalNumberEnrolled:
      typeof searchRow?.totalNumberEnrolled === 'number' || typeof searchRow?.totalNumberEnrolled === 'string'
        ? searchRow.totalNumberEnrolled
        : typeof partI.rowSubjectCount === 'number'
          ? partI.rowSubjectCount
          : null,
    decisionDateOverall: normalizeCtisDate(searchRow?.decisionDateOverall ?? detailPayload?.decisionDate),
    lastUpdated: normalizeCtisDate(searchRow?.lastUpdated),
    lastPublicationUpdate: normalizeCtisDate(searchRow?.lastPublicationUpdate ?? detailPayload?.publishDate),
    resultsFirstReceived: cleanStr(searchRow?.resultsFirstReceived),
    nctNumber: extractNctNumber(secIds),
    whoUniversalTrialNumber: extractWhoUtn(secIds),
    eudraCtNumber: cleanStr((authApp.eudraCt as Record<string, unknown> | undefined)?.eudraCtCode),
    products,
    ctisUrl: `https://euclinicaltrials.eu/search-for-clinical-trials/?lang=en&EUCT=${encodeURIComponent(ctNumber)}`,
  };
}

export function matchesCtisFilters(trial: NormalizedCtisTrial, input: CtisInput): boolean {
  if (input.condition && input.condition.trim().length > 0) {
    const needle = input.condition.trim().toLowerCase();
    const hay = [
      ...trial.conditions,
      trial.shortTitle ?? '',
      trial.publicTitle ?? '',
      trial.fullTitle ?? '',
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(needle)) return false;
  }

  if (Array.isArray(input.countries) && input.countries.length > 0) {
    const wanted = input.countries.map((c) => c.trim().toLowerCase()).filter(Boolean);
    const hasCountry = trial.countries.some((c) =>
      wanted.some((w) => c.country.toLowerCase().includes(w)),
    );
    if (!hasCountry) return false;
  }

  if (input.decisionDateFrom && /^\d{4}-\d{2}-\d{2}$/.test(input.decisionDateFrom)) {
    if (!trial.decisionDateOverall || trial.decisionDateOverall < input.decisionDateFrom) {
      return false;
    }
  }
  if (input.decisionDateTo && /^\d{4}-\d{2}-\d{2}$/.test(input.decisionDateTo)) {
    if (!trial.decisionDateOverall || trial.decisionDateOverall > input.decisionDateTo) {
      return false;
    }
  }

  return true;
}

async function postSearchWithRetry(
  body: Record<string, unknown>,
  fetchImpl: typeof fetch,
  retries = 2,
): Promise<{ data?: Array<Record<string, unknown>>; pagination?: { totalRecords?: number; nextPage?: boolean } }> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(CTIS_SEARCH_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`EU CTIS search returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`EU CTIS search error: HTTP ${res.status} ${res.statusText}`);
      }
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) {
        throw new Error('BLOCKED: EU CTIS search returned HTML shell instead of JSON.');
      }
      const parsed = (await res.json()) as { data?: Array<Record<string, unknown>>; pagination?: { totalRecords?: number; nextPage?: boolean } };
      if (!parsed || !Array.isArray(parsed.data)) {
        throw new Error('Schema canary failed: EU CTIS search response missing data array.');
      }
      return parsed;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError ?? new Error('Unknown EU CTIS search error');
}

async function fetchRetrieveDetail(
  ctNumber: string,
  fetchImpl: typeof fetch,
  retries = 2,
): Promise<Record<string, unknown> | null> {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(`${CTIS_RETRIEVE_BASE}/${encodeURIComponent(ctNumber)}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(15_000),
      });
      // Malformed / non-existent CT numbers return HTTP 400/404 cleanly without crashing runs
      if (res.status === 400 || res.status === 404) {
        return null;
      }
      if (res.status === 429 || res.status >= 500) {
        throw new Error(`EU CTIS retrieve returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`EU CTIS retrieve error for ${ctNumber}: HTTP ${res.status}`);
      }
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) {
        throw new Error('BLOCKED: EU CTIS retrieve returned HTML shell instead of JSON.');
      }
      const json = (await res.json()) as Record<string, unknown>;
      // CTIS quirk: unknown valid-format ctNumber returns HTTP 200 {}
      if (!json || typeof json !== 'object' || Object.keys(json).length === 0 || !json.ctNumber) {
        return null;
      }
      return json;
    } catch (err) {
      lastError = err as Error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError ?? new Error(`Unknown EU CTIS retrieve error for ${ctNumber}`);
}

export async function searchCtisTrialsDetailed(
  input: CtisInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CtisSearchOutcome> {
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 250);
  const includeDetails = Boolean(input.includeFullDetails);

  const items: NormalizedCtisTrial[] = [];
  const seen = new Set<string>();
  let fetchedRawCount = 0;
  let filteredOutCount = 0;
  let skippedNotFoundCount = 0;
  let hadPartialFetchError = false;
  const warnings: string[] = [];

  const ctNumbers = Array.isArray(input.ctNumbers)
    ? [...new Set(input.ctNumbers.map((s) => String(s).trim()).filter(Boolean))].slice(0, 100)
    : [];

  if (ctNumbers.length > 0) {
    for (const ctNum of ctNumbers) {
      if (items.length >= maxResults) break;
      try {
        const detail = await fetchRetrieveDetail(ctNum, fetchImpl);
        if (!detail) {
          skippedNotFoundCount++;
          continue;
        }
        fetchedRawCount++;
        const normalized = normalizeCtisTrial(null, detail);
        if (!normalized || seen.has(normalized.ctNumber)) continue;
        if (!matchesCtisFilters(normalized, input)) {
          filteredOutCount++;
          continue;
        }
        seen.add(normalized.ctNumber);
        items.push(normalized);
      } catch (err) {
        if (ctNumbers.length === 1 && items.length === 0) throw err;
        hadPartialFetchError = true;
        warnings.push(`Retrieve failed for ${ctNum}: ${(err as Error).message}`);
      }
    }
    return { items, fetchedRawCount, filteredOutCount, skippedNotFoundCount, hadPartialFetchError, warnings };
  }

  const searchCriteria: Record<string, unknown> = {};
  const containText = [input.query?.trim(), input.condition?.trim()].filter(Boolean).join(' ').trim();
  if (containText) searchCriteria.containAll = containText;
  if (input.sponsor && input.sponsor.trim()) searchCriteria.sponsor = input.sponsor.trim();
  if (Array.isArray(input.statusCodes) && input.statusCodes.length > 0) {
    searchCriteria.status = input.statusCodes.filter((n) => Number.isInteger(n));
  }

  const pageSize = Math.min(50, Math.max(10, maxResults));
  const maxPages = 10;

  for (let page = 1; page <= maxPages && items.length < maxResults; page++) {
    let payload: { data?: Array<Record<string, unknown>>; pagination?: { nextPage?: boolean } };
    try {
      payload = await postSearchWithRetry(
        {
          pagination: { page, size: pageSize },
          sort: { property: 'decisionDate', direction: 'DESC' },
          searchCriteria,
        },
        fetchImpl,
      );
    } catch (err) {
      if (page === 1 && items.length === 0) throw err;
      hadPartialFetchError = true;
      warnings.push(`Search failed on page ${page}: ${(err as Error).message}`);
      break;
    }

    const rows = payload.data ?? [];
    if (rows.length === 0) break;

    for (const row of rows) {
      fetchedRawCount++;
      const ctNum = cleanStr(row.ctNumber);
      if (!ctNum || seen.has(ctNum)) continue;

      // Pre-filter countries & decisionDate on search metadata before slow /retrieve/{ctNumber} calls
      const preliminary = normalizeCtisTrial(row, null);
      if (!preliminary) continue;
      if (!matchesCtisFilters(preliminary, { ...input, condition: undefined })) {
        filteredOutCount++;
        continue;
      }
      if (!includeDetails && !matchesCtisFilters(preliminary, input)) {
        filteredOutCount++;
        continue;
      }

      let detail: Record<string, unknown> | null = null;
      if (includeDetails) {
        try {
          detail = await fetchRetrieveDetail(ctNum, fetchImpl);
        } catch (err) {
          hadPartialFetchError = true;
          warnings.push(`Detail enrichment skipped for ${ctNum}: ${(err as Error).message}`);
        }
      }

      const normalized = detail ? normalizeCtisTrial(row, detail) : preliminary;
      if (!normalized) continue;
      if (!matchesCtisFilters(normalized, input)) {
        filteredOutCount++;
        continue;
      }

      seen.add(normalized.ctNumber);
      items.push(normalized);
      if (items.length >= maxResults) break;
    }

    if (!payload.pagination?.nextPage || rows.length < pageSize) break;
  }

  return { items, fetchedRawCount, filteredOutCount, skippedNotFoundCount, hadPartialFetchError, warnings };
}
