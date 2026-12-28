import { describe, expect, it } from 'vitest';
import {
  buildDatastoreUrl,
  matchesEntityFilters,
  normalizeAmutaRecord,
  normalizeCompanyRecord,
  normalizeContractorRecord,
  searchIsraeliKybDetailed,
} from '../src/registry.js';
import { applyKybDeltaFilter } from '../src/state.js';

describe('israel-companies-kyb-api', () => {
  it('builds exact filter, search, and _id desc sort URLs', () => {
    const exact = new URL(buildDatastoreUrl({ companyNumber: '510000011', limit: 5, offset: 0 }));
    expect(exact.searchParams.get('filters')).toBe('{"מספר חברה":"510000011"}');

    const sorted = new URL(buildDatastoreUrl({ sort: '_id desc', limit: 10, offset: 0 }));
    expect(sorted.searchParams.get('sort')).toBe('_id desc');
  });

  it('normalizes Israeli companies records cleanly', () => {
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
      'מטרת החברה': 'לעסוק בכל עיסוק חוקי',
      'שם עיר': 'תל אביב - יפו',
      'מיקוד': 6350454,
      'מדינה': 'ישראל',
    });

    expect(normalized.registry).toBe('companies');
    expect(normalized.entityNumber).toBe('510000011');
    expect(normalized.isActive).toBe(true);
    expect(normalized.isViolating).toBe(true);
    expect(normalized.companyDetails?.lastAnnualReportYear).toBe(2015);
    expect(normalized.nameEn).toBeNull();
  });

  it('normalizes Amutot with Proper Management status while stripping street/apartment PII', () => {
    const amuta = normalizeAmutaRecord(
      {
        'מספר עמותה': 580000016,
        'תאריך רישום עמותה': '17/05/1981',
        'שם עמותה בעברית': 'עמותה לדוגמה',
        'סטטוס עמותה': 'רשומה',
        'סיווג פעילות ענפי': 'מורשת',
        'כתובת - ישוב': 'תל אביב - יפו',
        'כתובת - רחוב': 'רחוב סודי',
        'כתובת - מספר דירה': '10',
        'כתובת - מיקוד': 6969352,
      },
      { status: 'נחתם אישור', year: 2026 },
    );

    expect(amuta.registry).toBe('amutot');
    expect(amuta.entityNumber).toBe('580000016');
    expect(amuta.isActive).toBe(true);
    expect(amuta.amutaDetails?.properManagementStatus).toBe('נחתם אישור');
    expect(amuta.amutaDetails?.properManagementYear).toBe(2026);
    const serialized = JSON.stringify(amuta);
    expect(serialized).not.toContain('רחוב סודי');
    expect(serialized).not.toContain('מספר דירה');
  });

  it('strictly strips personal phone, email, street, house number, and employee PII from Contractors', () => {
    const contractor = normalizeContractorRecord({
      MISPAR_KABLAN: '6866',
      MISPAR_YESHUT: '510000011',
      SHEM_YESHUT: 'קבלן לדוגמה בע״מ',
      SHEM_YISHUV: 'תל אביב - יפו',
      SHEM_REHOV: 'רחוב פרטי',
      MISPAR_BAIT: '42',
      MISPAR_TEL: '0526955965',
      EMAIL: 'private@example.co.il',
      OVDIM: 'דוד כהן',
      KOD_ANAF: '100',
      TEUR_ANAF: 'בניה',
      KVUTZA: 'ג',
      SIVUG: '1',
      HEKEF: '5332',
      KABLAN_MUKAR: 'לא מוכר',
    });

    expect(contractor.registry).toBe('contractors');
    expect(contractor.entityNumber).toBe('6866');
    expect(contractor.contractorDetails?.branchCode).toBe('100');
    const serialized = JSON.stringify(contractor);
    expect(serialized).not.toContain('0526955965');
    expect(serialized).not.toContain('private@example.co.il');
    expect(serialized).not.toContain('דוד כהן');
    expect(serialized).not.toContain('רחוב פרטי');
  });

  it('tracks breaching-company status flips and new entities in onlyNew delta mode', () => {
    const cleanCo = normalizeCompanyRecord({
      'מספר חברה': '510000011',
      'שם חברה': 'חברה',
      'סטטוס חברה': 'פעילה',
      'מפרה': '',
    });

    const run1 = applyKybDeltaFilter({ items: [cleanCo], onlyNew: true, priorState: {} });
    expect(run1.emitted).toHaveLength(1);
    expect(run1.emitted[0].changeType).toBe('new');

    const violatingCo = { ...cleanCo, isViolating: true };
    const run2 = applyKybDeltaFilter({
      items: [violatingCo],
      onlyNew: true,
      priorState: run1.nextState,
    });
    expect(run2.emitted).toHaveLength(1);
    expect(run2.emitted[0].changeType).toBe('updated');

    const run3 = applyKybDeltaFilter({
      items: [violatingCo],
      onlyNew: true,
      priorState: run2.nextState,
    });
    expect(run3.emitted).toHaveLength(0);
    expect(run3.unchangedSkippedCount).toBe(1);
  });

  it('fails schema canary on malformed CKAN responses', async () => {
    const badFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: false }), { status: 200 });
    await expect(searchIsraeliKybDetailed({ registries: ['companies'] }, badFetch)).rejects.toThrow(/Schema canary/);
  });

  it('applies activeOnly, excludeViolating, and city filters', () => {
    const company = normalizeCompanyRecord({
      'מספר חברה': '510000011',
      'שם חברה': 'חברה',
      'סטטוס חברה': 'פעילה',
      'מפרה': 'מפרה',
      'שם עיר': 'תל אביב - יפו',
    });

    expect(matchesEntityFilters(company, { activeOnly: true, city: 'תל אביב' })).toBe(true);
    expect(matchesEntityFilters(company, { excludeViolating: true })).toBe(false);
    expect(matchesEntityFilters(company, { city: 'חיפה' })).toBe(false);
  });

  it('pushes city into CKAN query and aggregates multiple contractor branch rows into branches[]', async () => {
    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (inputUrl) => {
      requestedUrls.push(String(inputUrl));
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            records: [
              { MISPAR_KABLAN: '23503', MISPAR_YESHUT: '510000100', SHEM_YESHUT: 'קבלן א', SHEM_YISHUV: 'תל אביב -יפו', KOD_ANAF: '131', TEUR_ANAF: 'שיפוצים', SIVUG: '1', HEKEF: '500' },
              { MISPAR_KABLAN: '23503', MISPAR_YESHUT: '510000100', SHEM_YESHUT: 'קבלן א', SHEM_YISHUV: 'תל אביב -יפו', KOD_ANAF: '135', TEUR_ANAF: 'אינסטלציה', SIVUG: '2', HEKEF: '1500' },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const out = await searchIsraeliKybDetailed(
      { registries: ['contractors'], city: 'תל אביב', maxResults: 10 },
      mockFetch,
    );
    const parsedUrl = new URL(requestedUrls[0]);
    expect(parsedUrl.searchParams.get('q')).toBe('תל אביב');
    expect(parsedUrl.searchParams.get('sort')).toBeNull();
    expect(out.items).toHaveLength(1);
    expect(out.items[0].contractorDetails?.branches).toHaveLength(2);
    expect(out.items[0].contractorDetails?.branches?.map((b) => b.branchCode)).toEqual(['131', '135']);
  });

  it('resolves rotated CKAN resource UUID via package_show when datastore_search returns HTTP 404', async () => {
    const requested: string[] = [];
    const mockFetch: typeof fetch = async (inputUrl) => {
      const url = String(inputUrl);
      requested.push(url);
      if (url.includes('resource_id=f004176c-b85f-4542-8901-7b3176f9a054')) {
        return new Response(JSON.stringify({ success: false }), { status: 404, statusText: 'Not Found' });
      }
      if (url.includes('package_show?id=ica_companies')) {
        return new Response(
          JSON.stringify({
            success: true,
            result: { resources: [{ id: 'fresh-uuid-2026', name: 'רשימת החברות', datastore_active: true }] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('resource_id=fresh-uuid-2026')) {
        return new Response(
          JSON.stringify({
            success: true,
            result: { records: [{ 'מספר חברה': '510000011', 'שם חברה': 'חברה מעודכנת בע״מ', 'סטטוס חברה': 'פעילה' }] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('unexpected', { status: 500 });
    };

    const out = await searchIsraeliKybDetailed({ registries: ['companies'], query: 'חברה', maxResults: 5 }, mockFetch);
    expect(out.items).toHaveLength(1);
    expect(out.items[0].entityNumber).toBe('510000011');
    expect(requested.some((u) => u.includes('package_show?id=ica_companies'))).toBe(true);
    expect(requested.some((u) => u.includes('resource_id=fresh-uuid-2026'))).toBe(true);
  });

  it('marks both רשומה (Amutot) and פעילה (חל״צ) as active in moj-amutot while excluding inactive statuses', () => {
    const activePbc = normalizeAmutaRecord({
      'מספר עמותה': '513577742',
      'שם עמותה בעברית': 'חל״צ לדוגמה',
      'סטטוס עמותה': 'פעילה',
    });
    const activeAmuta = normalizeAmutaRecord({
      'מספר עמותה': '580000016',
      'שם עמותה בעברית': 'עמותה לדוגמה',
      'סטטוס עמותה': 'רשומה',
    });
    const inactive = normalizeAmutaRecord({
      'מספר עמותה': '580000999',
      'שם עמותה בעברית': 'עמותה מחוקה',
      'סטטוס עמותה': 'מחוקה',
    });

    expect(activePbc.isActive).toBe(true);
    expect(matchesEntityFilters(activePbc, { activeOnly: true })).toBe(true);
    expect(activeAmuta.isActive).toBe(true);
    expect(inactive.isActive).toBe(false);
    expect(matchesEntityFilters(inactive, { activeOnly: true })).toBe(false);
  });
});
