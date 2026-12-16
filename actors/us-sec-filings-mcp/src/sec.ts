import type {
  FinancialHighlights,
  FinancialMetricSnapshot,
  NormalizedSecFiling,
  SecFilingsInput,
} from './types.js';

export const SEC_USER_AGENT = 'us-sec-filings-mcp/1.0 (contact@apify-mcp-portfolio.example)';
export const SEC_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';

export function padCik(cik: string | number): string {
  const digits = String(cik).replace(/\D/g, '');
  return digits.padStart(10, '0');
}

export function buildFilingUrl(cik: string, accessionNumber: string, primaryDocument: string | null): string {
  const cikNum = String(Number.parseInt(cik, 10));
  const accNoDashes = accessionNumber.replace(/-/g, '');
  if (primaryDocument) {
    return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDashes}/${primaryDocument}`;
  }
  return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDashes}/${accessionNumber}-index.htm`;
}

export function buildTickerMap(payload: Record<string, { cik_str?: number | string; ticker?: string; title?: string }>): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of Object.values(payload)) {
    if (entry && typeof entry.ticker === 'string' && entry.cik_str !== undefined) {
      map.set(entry.ticker.toUpperCase().trim(), padCik(entry.cik_str));
    }
  }
  return map;
}

interface XbrlFactItem {
  val?: number;
  end?: string;
  form?: string;
  fy?: number;
  fp?: string;
  filed?: string;
}

function pickLatestConcept(
  usGaap: Record<string, { units?: Record<string, XbrlFactItem[]> }> | undefined,
  concepts: string[],
  preferredUnit: string,
): FinancialMetricSnapshot | null {
  if (!usGaap) return null;

  for (const concept of concepts) {
    const units = usGaap[concept]?.units;
    if (!units) continue;
    const unitKey = units[preferredUnit] ? preferredUnit : Object.keys(units)[0];
    if (!unitKey || !Array.isArray(units[unitKey]) || units[unitKey].length === 0) continue;

    const annualOrQuarterly = units[unitKey].filter(
      (item) => typeof item.val === 'number' && (item.form === '10-K' || item.form === '10-Q' || item.form === '20-F'),
    );
    const pool = annualOrQuarterly.length > 0 ? annualOrQuarterly : units[unitKey];
    const sorted = [...pool].sort((a, b) => (b.end ?? '').localeCompare(a.end ?? '') || (b.filed ?? '').localeCompare(a.filed ?? ''));
    const best = sorted[0];
    if (best && typeof best.val === 'number') {
      return {
        value: best.val,
        unit: unitKey,
        endDate: best.end ?? null,
        form: best.form ?? null,
        fiscalYear: typeof best.fy === 'number' ? best.fy : null,
        fiscalPeriod: best.fp ?? null,
      };
    }
  }

  return null;
}

export function extractFinancialHighlights(companyFactsPayload: unknown): FinancialHighlights {
  const facts = (companyFactsPayload as { facts?: { 'us-gaap'?: Record<string, { units?: Record<string, XbrlFactItem[]> }> } })?.facts;
  const usGaap = facts?.['us-gaap'];

  return {
    revenues: pickLatestConcept(
      usGaap,
      ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
      'USD',
    ),
    netIncome: pickLatestConcept(usGaap, ['NetIncomeLoss', 'ProfitLoss'], 'USD'),
    assets: pickLatestConcept(usGaap, ['Assets'], 'USD'),
    cash: pickLatestConcept(usGaap, ['CashAndCashEquivalentsAtCarryingValue'], 'USD'),
    dilutedEps: pickLatestConcept(usGaap, ['EarningsPerShareDiluted'], 'USD/shares'),
  };
}

export function normalizeSubmissions(
  ticker: string,
  cik: string,
  submissionsPayload: unknown,
  input: SecFilingsInput,
  highlights?: FinancialHighlights | null,
): NormalizedSecFiling[] {
  const data = submissionsPayload as {
    name?: string;
    sic?: string;
    sicDescription?: string;
    exchanges?: string[];
    filings?: {
      recent?: {
        accessionNumber?: string[];
        filingDate?: string[];
        reportDate?: string[];
        form?: string[];
        primaryDocument?: string[];
        primaryDocDescription?: string[];
      };
    };
  };

  const recent = data?.filings?.recent;
  if (!recent || !Array.isArray(recent.accessionNumber)) {
    return [];
  }

  const allowedForms = new Set(
    (input.forms ?? []).map((f) => f.trim().toUpperCase()).filter(Boolean),
  );
  const filedSince = input.filedSince && /^\d{4}-\d{2}-\d{2}$/.test(input.filedSince) ? input.filedSince : null;
  const maxPerTicker = Math.min(Math.max(input.maxFilingsPerTicker ?? 10, 1), 100);

  const out: NormalizedSecFiling[] = [];
  const total = recent.accessionNumber.length;

  for (let i = 0; i < total && out.length < maxPerTicker; i++) {
    const form = (recent.form?.[i] ?? '').trim();
    const filingDate = (recent.filingDate?.[i] ?? '').trim();
    const accessionNumber = (recent.accessionNumber?.[i] ?? '').trim();
    if (!form || !filingDate || !accessionNumber) continue;

    if (allowedForms.size > 0 && !allowedForms.has(form.toUpperCase())) continue;
    if (filedSince && filingDate < filedSince) continue;

    const primaryDocument = recent.primaryDocument?.[i]?.trim() || null;
    const item: NormalizedSecFiling = {
      ticker: ticker.toUpperCase(),
      cik,
      companyName: (data.name ?? ticker).trim(),
      sic: data.sic ? String(data.sic) : null,
      sicDescription: data.sicDescription ?? null,
      exchanges: Array.isArray(data.exchanges) ? data.exchanges : [],
      form,
      filingDate,
      reportDate: recent.reportDate?.[i]?.trim() || null,
      accessionNumber,
      primaryDocument,
      primaryDocDescription: recent.primaryDocDescription?.[i]?.trim() || null,
      filingUrl: buildFilingUrl(cik, accessionNumber, primaryDocument),
    };

    if (highlights !== undefined && out.length === 0) {
      item.financialHighlights = highlights;
    }

    out.push(item);
  }

  return out;
}

async function fetchSecJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': SEC_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`SEC EDGAR returned HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSecFilings(
  input: SecFilingsInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedSecFiling[]> {
  const tickers = (input.tickers ?? [])
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 25);

  if (tickers.length === 0) return [];

  const tickersRaw = (await fetchSecJson(SEC_TICKERS_URL, fetchImpl)) as Record<
    string,
    { cik_str?: number | string; ticker?: string; title?: string }
  >;
  const tickerMap = buildTickerMap(tickersRaw);

  const results: NormalizedSecFiling[] = [];

  for (const ticker of tickers) {
    const cik = tickerMap.get(ticker);
    if (!cik) continue;

    // Respect SEC 10 req/sec fair-access guideline
    await new Promise((r) => setTimeout(r, 150));
    const submissions = await fetchSecJson(`https://data.sec.gov/submissions/CIK${cik}.json`, fetchImpl);

    let highlights: FinancialHighlights | null | undefined;
    if (input.includeFinancialHighlights) {
      await new Promise((r) => setTimeout(r, 150));
      try {
        const facts = await fetchSecJson(
          `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`,
          fetchImpl,
        );
        highlights = extractFinancialHighlights(facts);
      } catch {
        highlights = null;
      }
    }

    results.push(...normalizeSubmissions(ticker, cik, submissions, input, highlights));
  }

  return results;
}
