import type { KybInput, NormalizedKybRecord } from './types.js';

const USER_AGENT = 'eu-vat-gleif-kyb-mcp/1.0 (Apify KYB Open-Data MCP Actor)';

export function parseEuVatNumber(raw: string): { countryCode: string; vatNumber: string } | null {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleaned.length < 4) return null;
  const countryCode = cleaned.slice(0, 2);
  const vatNumber = cleaned.slice(2);
  if (!/^[A-Z]{2}$/.test(countryCode) || vatNumber.length < 2) return null;
  return { countryCode, vatNumber };
}

export function normalizeViesResponse(
  query: string,
  countryCode: string,
  vatNumber: string,
  payload: Record<string, unknown>,
  nowIso = new Date().toISOString(),
): NormalizedKybRecord {
  const name = typeof payload.name === 'string' && payload.name !== '---' ? payload.name.trim() : null;
  const address =
    typeof payload.address === 'string' && payload.address !== '---'
      ? payload.address.replace(/\s+/g, ' ').trim()
      : null;

  return {
    checkType: 'eu-vat',
    query,
    isValid: payload.isValid === true,
    legalName: name,
    countryCode,
    registrationId: `${countryCode}${vatNumber}`,
    status: payload.isValid === true ? 'VALID' : 'INVALID',
    jurisdiction: countryCode,
    address,
    checkedAt: nowIso,
    error: typeof payload.userError === 'string' && payload.userError !== 'VALID' ? payload.userError : null,
  };
}

export function normalizeGleifRecord(
  query: string,
  raw: Record<string, unknown>,
  nowIso = new Date().toISOString(),
): NormalizedKybRecord {
  const attrs = (raw.attributes ?? {}) as Record<string, unknown>;
  const entity = (attrs.entity ?? {}) as Record<string, unknown>;
  const legalNameObj = (entity.legalName ?? {}) as Record<string, unknown>;
  const legalAddr = (entity.legalAddress ?? {}) as Record<string, unknown>;
  const reg = (attrs.registration ?? {}) as Record<string, unknown>;

  const addrParts = [
    ...(Array.isArray(legalAddr.addressLines) ? legalAddr.addressLines : []),
    legalAddr.city,
    legalAddr.postalCode,
    legalAddr.country,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  const entityStatus = typeof entity.status === 'string' ? entity.status : null;
  const regStatus = typeof reg.status === 'string' ? reg.status : null;

  return {
    checkType: 'gleif-lei',
    query,
    isValid: entityStatus === 'ACTIVE',
    legalName: typeof legalNameObj.name === 'string' ? legalNameObj.name.trim() : null,
    countryCode: typeof legalAddr.country === 'string' ? legalAddr.country : null,
    registrationId: typeof raw.id === 'string' ? raw.id : typeof attrs.lei === 'string' ? attrs.lei : null,
    status: regStatus ? `${entityStatus ?? 'UNKNOWN'} / ${regStatus}` : entityStatus,
    jurisdiction: typeof entity.jurisdiction === 'string' ? entity.jurisdiction : null,
    address: addrParts.length > 0 ? addrParts.join(', ') : null,
    checkedAt: nowIso,
    error: null,
  };
}

async function fetchJsonSafe(url: string, fetchImpl: typeof fetch): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function runKybChecks(
  input: KybInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedKybRecord[]> {
  const results: NormalizedKybRecord[] = [];
  const nowIso = new Date().toISOString();

  const vatNumbers = (input.vatNumbers ?? []).map((v) => v.trim()).filter(Boolean).slice(0, 100);
  for (const rawVat of vatNumbers) {
    const parsed = parseEuVatNumber(rawVat);
    if (!parsed) {
      results.push({
        checkType: 'eu-vat',
        query: rawVat,
        isValid: false,
        legalName: null,
        countryCode: null,
        registrationId: null,
        status: 'INVALID_FORMAT',
        jurisdiction: null,
        address: null,
        checkedAt: nowIso,
        error: 'VAT number must begin with a 2-letter EU country code followed by alphanumeric characters.',
      });
      continue;
    }

    try {
      const url = `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${parsed.countryCode}/vat/${encodeURIComponent(parsed.vatNumber)}`;
      const res = await fetchJsonSafe(url, fetchImpl);
      if (res.ok && res.data && typeof res.data === 'object') {
        results.push(
          normalizeViesResponse(
            rawVat,
            parsed.countryCode,
            parsed.vatNumber,
            res.data as Record<string, unknown>,
            nowIso,
          ),
        );
      } else {
        results.push({
          checkType: 'eu-vat',
          query: rawVat,
          isValid: false,
          legalName: null,
          countryCode: parsed.countryCode,
          registrationId: `${parsed.countryCode}${parsed.vatNumber}`,
          status: 'API_ERROR',
          jurisdiction: parsed.countryCode,
          address: null,
          checkedAt: nowIso,
          error: `EU VIES API returned HTTP ${res.status}`,
        });
      }
    } catch (err) {
      results.push({
        checkType: 'eu-vat',
        query: rawVat,
        isValid: false,
        legalName: null,
        countryCode: parsed.countryCode,
        registrationId: `${parsed.countryCode}${parsed.vatNumber}`,
        status: 'ERROR',
        jurisdiction: parsed.countryCode,
        address: null,
        checkedAt: nowIso,
        error: (err as Error).message,
      });
    }
  }

  const leiCodes = (input.leiCodes ?? [])
    .map((c) => c.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
    .filter(Boolean)
    .slice(0, 100);

  for (const lei of leiCodes) {
    try {
      const res = await fetchJsonSafe(
        `https://api.gleif.org/api/v1/lei-records/${encodeURIComponent(lei)}`,
        fetchImpl,
      );
      const record = (res.data as { data?: Record<string, unknown> })?.data;
      if (res.ok && record) {
        results.push(normalizeGleifRecord(lei, record, nowIso));
      } else {
        results.push({
          checkType: 'gleif-lei',
          query: lei,
          isValid: false,
          legalName: null,
          countryCode: null,
          registrationId: lei,
          status: 'NOT_FOUND',
          jurisdiction: null,
          address: null,
          checkedAt: nowIso,
          error: `GLEIF API returned HTTP ${res.status}`,
        });
      }
    } catch (err) {
      results.push({
        checkType: 'gleif-lei',
        query: lei,
        isValid: false,
        legalName: null,
        countryCode: null,
        registrationId: lei,
        status: 'ERROR',
        jurisdiction: null,
        address: null,
        checkedAt: nowIso,
        error: (err as Error).message,
      });
    }
  }

  const companyNames = (input.companyNames ?? []).map((n) => n.trim()).filter(Boolean).slice(0, 50);
  const maxLeiPerName = Math.min(Math.max(input.maxLeiPerName ?? 3, 1), 20);

  for (const name of companyNames) {
    try {
      const url = new URL('https://api.gleif.org/api/v1/lei-records');
      url.searchParams.set('filter[entity.legalName]', name);
      url.searchParams.set('page[size]', String(maxLeiPerName));
      const res = await fetchJsonSafe(url.toString(), fetchImpl);
      const items = (res.data as { data?: Array<Record<string, unknown>> })?.data;
      if (res.ok && Array.isArray(items) && items.length > 0) {
        for (const item of items) {
          results.push(normalizeGleifRecord(name, item, nowIso));
        }
      } else {
        results.push({
          checkType: 'gleif-lei',
          query: name,
          isValid: false,
          legalName: null,
          countryCode: null,
          registrationId: null,
          status: 'NOT_FOUND',
          jurisdiction: null,
          address: null,
          checkedAt: nowIso,
          error: res.ok ? 'No matching GLEIF LEI records found.' : `GLEIF API returned HTTP ${res.status}`,
        });
      }
    } catch (err) {
      results.push({
        checkType: 'gleif-lei',
        query: name,
        isValid: false,
        legalName: null,
        countryCode: null,
        registrationId: null,
        status: 'ERROR',
        jurisdiction: null,
        address: null,
        checkedAt: nowIso,
        error: (err as Error).message,
      });
    }
  }

  return results;
}
