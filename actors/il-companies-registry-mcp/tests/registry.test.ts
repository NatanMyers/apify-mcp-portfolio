import { describe, expect, it } from 'vitest';
import {
  buildDatastoreUrl,
  matchesCompanyFilters,
  normalizeCompanyRecord,
  searchIsraeliCompanies,
} from '../src/registry.js';

describe('il-companies-registry-mcp', () => {
  it('builds exact filter URLs for companyNumbers and query searches', () => {
    const exact = new URL(buildDatastoreUrl({ companyNumber: '510000011', limit: 5, offset: 0 }));
    expect(exact.searchParams.get('filters')).toBe('{"מספר חברה":"510000011"}');

    const search = new URL(buildDatastoreUrl({ query: 'טכנולוגיה', limit: 25, offset: 0 }));
    expect(search.searchParams.get('q')).toBe('טכנולוגיה');
  });

  it('normalizes data.gov.il Hebrew company records cleanly', () => {
    const normalized = normalizeCompanyRecord({
      'מספר חברה': 510000011,
      'שם חברה': 'אולימפיה אוטו בע~מ',
      'שם באנגלית': '',
      'סוג תאגיד': 'ישראלית חברה פרטית',
      'סטטוס חברה': 'פעילה',
      'חברה ממשלתית': 'לא',
      'מפרה': 'מפרה',
      'תאריך התאגדות': '13/09/1936',
      'שנה אחרונה של דוח שנתי (שהוגש)': 2015,
      'מטרת החברה': 'לעסוק בסוגי עיסוק שפורטו בתקנון',
      'שם עיר': 'תל אביב - יפו',
      'מיקוד': 6350454,
      'מדינה': 'ישראל',
    });

    expect(normalized.companyNumber).toBe('510000011');
    expect(normalized.isActive).toBe(true);
    expect(normalized.isViolating).toBe(true);
    expect(normalized.isGovernmentCompany).toBe(false);
    expect(normalized.lastAnnualReportYear).toBe(2015);
    expect(normalized.nameEn).toBeNull();
    expect(normalized.city).toBe('תל אביב - יפו');
  });

  it('applies activeOnly, excludeViolating, and city filters', () => {
    const company = normalizeCompanyRecord({
      'מספר חברה': '510000011',
      'שם חברה': 'חברה',
      'סטטוס חברה': 'פעילה',
      'מפרה': 'מפרה',
      'שם עיר': 'תל אביב - יפו',
    });

    expect(matchesCompanyFilters(company, { activeOnly: true, city: 'תל אביב' })).toBe(true);
    expect(matchesCompanyFilters(company, { excludeViolating: true })).toBe(false);
    expect(matchesCompanyFilters(company, { city: 'חיפה' })).toBe(false);
  });

  it('fetches exact companyNumbers via mock fetch', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            records: [
              {
                'מספר חברה': '510000011',
                'שם חברה': 'אולימפיה אוטו בע~מ',
                'סטטוס חברה': 'פעילה',
                'שם עיר': 'תל אביב - יפו',
              },
            ],
          },
        }),
        { status: 200 },
      );

    const out = await searchIsraeliCompanies({ companyNumbers: ['510-000-011'] }, mockFetch);
    expect(out).toHaveLength(1);
    expect(out[0].companyNumber).toBe('510000011');
  });
});
