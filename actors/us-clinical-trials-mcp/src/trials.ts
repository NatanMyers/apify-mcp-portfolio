import type { ClinicalTrialsInput, NormalizedBioRecord } from './types.js';

const USER_AGENT = 'us-clinical-trials-mcp/1.0 (Apify Bio Open-Data MCP Actor)';

export function buildClinicalTrialsUrl(input: ClinicalTrialsInput, pageToken?: string): string {
  const url = new URL('https://clinicaltrials.gov/api/v2/studies');
  if (input.condition?.trim()) url.searchParams.set('query.cond', input.condition.trim());
  if (input.intervention?.trim()) url.searchParams.set('query.intr', input.intervention.trim());
  if (input.sponsor?.trim()) url.searchParams.set('query.spons', input.sponsor.trim());
  if (Array.isArray(input.statuses) && input.statuses.length > 0) {
    url.searchParams.set('filter.overallStatus', input.statuses.map((s) => s.trim()).filter(Boolean).join(','));
  }
  const pageSize = Math.min(Math.max(input.maxResults ?? 25, 1), 100);
  url.searchParams.set('pageSize', String(pageSize));
  if (pageToken) url.searchParams.set('pageToken', pageToken);
  return url.toString();
}

export function normalizeClinicalStudy(raw: Record<string, unknown>): NormalizedBioRecord {
  const ps = (raw.protocolSection ?? {}) as Record<string, unknown>;
  const idMod = (ps.identificationModule ?? {}) as Record<string, unknown>;
  const statusMod = (ps.statusModule ?? {}) as Record<string, unknown>;
  const sponsorMod = (ps.sponsorCollaboratorsModule ?? {}) as Record<string, unknown>;
  const leadSponsor = (sponsorMod.leadSponsor ?? {}) as Record<string, unknown>;
  const designMod = (ps.designModule ?? {}) as Record<string, unknown>;
  const enrollmentInfo = (designMod.enrollmentInfo ?? {}) as Record<string, unknown>;
  const condMod = (ps.conditionsModule ?? {}) as Record<string, unknown>;
  const armsMod = (ps.armsInterventionsModule ?? {}) as Record<string, unknown>;
  const descMod = (ps.descriptionModule ?? {}) as Record<string, unknown>;
  const locMod = (ps.contactsLocationsModule ?? {}) as Record<string, unknown>;

  // Strictly extract ONLY aggregate country names — never individual investigator/contact PII
  const countriesSet = new Set<string>();
  if (Array.isArray(locMod.locations)) {
    for (const loc of locMod.locations as Array<{ country?: string }>) {
      if (typeof loc?.country === 'string' && loc.country.trim()) {
        countriesSet.add(loc.country.trim());
      }
    }
  }

  const interventions = Array.isArray(armsMod.interventions)
    ? (armsMod.interventions as Array<{ name?: string; type?: string }>)
        .map((i) => (i?.name ? `${i.type ? `${i.type}: ` : ''}${i.name}`.trim() : ''))
        .filter(Boolean)
    : [];

  const nctId = typeof idMod.nctId === 'string' ? idMod.nctId : '';
  const startStruct = (statusMod.startDateStruct ?? {}) as { date?: string };
  const compStruct = (statusMod.primaryCompletionDateStruct ?? statusMod.completionDateStruct ?? {}) as {
    date?: string;
  };
  const briefSummary = typeof descMod.briefSummary === 'string' ? descMod.briefSummary.trim() : null;

  return {
    recordType: 'clinical-trials',
    recordId: nctId,
    title:
      typeof idMod.briefTitle === 'string'
        ? idMod.briefTitle.trim()
        : typeof idMod.officialTitle === 'string'
          ? idMod.officialTitle.trim()
          : '',
    status: typeof statusMod.overallStatus === 'string' ? statusMod.overallStatus : null,
    sponsorOrFirm: typeof leadSponsor.name === 'string' ? leadSponsor.name.trim() : null,
    phases: Array.isArray(designMod.phases)
      ? designMod.phases.filter((p): p is string => typeof p === 'string')
      : [],
    conditions: Array.isArray(condMod.conditions)
      ? condMod.conditions.filter((c): c is string => typeof c === 'string')
      : [],
    interventions,
    countries: [...countriesSet].slice(0, 30),
    enrollmentCount: typeof enrollmentInfo.count === 'number' ? enrollmentInfo.count : null,
    startDate: typeof startStruct.date === 'string' ? startStruct.date : null,
    completionOrReportDate: typeof compStruct.date === 'string' ? compStruct.date : null,
    reasonOrSummary:
      briefSummary && briefSummary.length > 600
        ? `${briefSummary.slice(0, 597)}...`
        : briefSummary,
    sourceUrl: nctId ? `https://clinicaltrials.gov/study/${nctId}` : null,
  };
}

export function normalizeFdaRecall(raw: Record<string, unknown>): NormalizedBioRecord {
  const recallNumber = typeof raw.recall_number === 'string' ? raw.recall_number : '';
  const classification = typeof raw.classification === 'string' ? raw.classification : '';
  const status = typeof raw.status === 'string' ? raw.status : '';
  const desc = typeof raw.product_description === 'string' ? raw.product_description.trim() : '';

  return {
    recordType: 'fda-recalls',
    recordId: recallNumber,
    title: desc.length > 220 ? `${desc.slice(0, 217)}...` : desc,
    status: [classification, status].filter(Boolean).join(' / ') || null,
    sponsorOrFirm: typeof raw.recalling_firm === 'string' ? raw.recalling_firm.trim() : null,
    phases: [],
    conditions: [],
    interventions: typeof raw.product_type === 'string' ? [raw.product_type] : [],
    countries: typeof raw.country === 'string' ? [raw.country] : [],
    enrollmentCount: null,
    startDate: typeof raw.recall_initiation_date === 'string' ? raw.recall_initiation_date : null,
    completionOrReportDate: typeof raw.report_date === 'string' ? raw.report_date : null,
    reasonOrSummary:
      typeof raw.reason_for_recall === 'string' ? raw.reason_for_recall.trim() : null,
    sourceUrl: 'https://open.fda.gov/apis/drug/enforcement/',
  };
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstream API returned HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchClinicalOrFda(
  input: ClinicalTrialsInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedBioRecord[]> {
  const mode = input.mode ?? 'clinical-trials';
  const maxResults = Math.min(Math.max(input.maxResults ?? 25, 1), 250);

  if (mode === 'fda-recalls') {
    const url = new URL('https://api.fda.gov/drug/enforcement.json');
    if (input.recallQuery?.trim()) {
      url.searchParams.set('search', input.recallQuery.trim());
    }
    url.searchParams.set('limit', String(Math.min(maxResults, 100)));
    const payload = (await fetchJson(url.toString(), fetchImpl)) as {
      results?: Array<Record<string, unknown>>;
    };
    return (payload.results ?? []).slice(0, maxResults).map(normalizeFdaRecall);
  }

  const wantedPhases = new Set(
    (input.phases ?? []).map((p) => p.trim().toUpperCase()).filter(Boolean),
  );
  const results: NormalizedBioRecord[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 5 && results.length < maxResults; page++) {
    const url = buildClinicalTrialsUrl(input, pageToken);
    const payload = (await fetchJson(url, fetchImpl)) as {
      studies?: Array<Record<string, unknown>>;
      nextPageToken?: string;
    };

    const studies = payload.studies ?? [];
    if (studies.length === 0) break;

    for (const study of studies) {
      const normalized = normalizeClinicalStudy(study);
      if (
        wantedPhases.size > 0 &&
        !normalized.phases.some((ph) => wantedPhases.has(ph.toUpperCase()))
      ) {
        continue;
      }
      results.push(normalized);
      if (results.length >= maxResults) break;
    }

    pageToken = payload.nextPageToken;
    if (!pageToken) break;
  }

  return results;
}
