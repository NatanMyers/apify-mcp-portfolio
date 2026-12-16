import { describe, expect, it } from 'vitest';
import {
  buildSearchUrl,
  matchesFilters,
  normalizeTenderRecord,
  searchIsraeliTenders,
} from '../src/client.js';
import type { BudgetKeyRawSource } from '../src/types.js';

describe('il-gov-tenders-mcp client', () => {
  it('builds valid BudgetKey URLs with optional tender_type filter', () => {
    const url = buildSearchUrl({
      query: 'סייבר',
      size: 25,
      offset: 50,
      tenderType: 'central',
    });
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://next.obudget.org/search/tenders');
    expect(parsed.searchParams.get('q')).toBe('סייבר');
    expect(parsed.searchParams.get('size')).toBe('25');
    expect(parsed.searchParams.get('offset')).toBe('50');
    expect(parsed.searchParams.get('filter')).toBe('[{"tender_type":"central"}]');
  });

  it('strictly strips personal contact PII during normalization', () => {
    const raw: BudgetKeyRawSource = {
      publication_id: 4000618729,
      tender_id: '9-2026',
      tender_type: 'central',
      tender_type_he: 'מכרז מרכזי',
      page_title: '  מכרז מרכזי לאספקת שירותי ענן  ',
      publisher: 'משרד האוצר',
      subjects: 'מחשוב;ענן',
      volume: 1500000,
      source_currency: 'ILS',
      publication_date: '2026-12-01',
      claim_date: '2027-01-20T13:00:00',
      page_url: 'https://mr.gov.il/ilgstorefront/he/p/4000618729',
      'item-url': 'https://next.obudget.org/i/test',
      contact: 'ישראל ישראלי',
      contact_email: 'private@gov.il',
      awardees: [
        {
          entity_name: 'חברה לדוגמה בע״מ',
          entity_kind: 'company',
          entity_id: '510000000',
          volume: 1500000,
        },
      ],
    };

    const normalized = normalizeTenderRecord(raw);
    expect(normalized.pageTitle).toBe('מכרז מרכזי לאספקת שירותי ענן');
    expect(normalized.subjects).toEqual(['מחשוב', 'ענן']);
    expect(normalized.awardees).toHaveLength(1);
    expect('contact' in normalized).toBe(false);
    expect('contact_email' in normalized).toBe(false);
    expect(JSON.stringify(normalized)).not.toContain('private@gov.il');
    expect(JSON.stringify(normalized)).not.toContain('ישראל ישראלי');
  });

  it('applies activeOnly, publisher, publishedSince, and minVolumeIls filters accurately', () => {
    const base = normalizeTenderRecord({
      publication_id: 1,
      tender_id: '1-2026',
      tender_type: 'office',
      page_title: 'Test Tender',
      publisher: 'משרד הבריאות',
      publication_date: '2026-11-15',
      claim_date: '2026-12-25T12:00:00',
      volume: 250000,
    });

    const fixedNow = new Date('2026-12-16T10:00:00Z');
    expect(
      matchesFilters(
        base,
        {
          publisher: 'הבריאות',
          activeOnly: true,
          publishedSince: '2026-11-01',
          minVolumeIls: 100000,
        },
        fixedNow,
      ),
    ).toBe(true);

    expect(matchesFilters(base, { minVolumeIls: 500000 }, fixedNow)).toBe(false);
    expect(matchesFilters(base, { publishedSince: '2026-12-01' }, fixedNow)).toBe(false);
    expect(
      matchesFilters(
        { ...base, claimDate: '2026-12-01T12:00:00' },
        { activeOnly: true },
        fixedNow,
      ),
    ).toBe(false);
  });

  it('deduplicates and respects maxResults across multiple tenderTypes', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          search_results: [
            {
              source: {
                publication_id: 101,
                tender_id: '101-2026',
                tender_type: 'central',
                page_title: 'Central Tender A',
              },
            },
            {
              source: {
                publication_id: 101,
                tender_id: '101-2026',
                tender_type: 'central',
                page_title: 'Central Tender A',
              },
            },
            {
              source: {
                publication_id: 102,
                tender_id: '102-2026',
                tender_type: 'office',
                page_title: 'Office Tender B',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const results = await searchIsraeliTenders(
      { tenderTypes: ['central', 'office'], maxResults: 2 },
      { fetchImpl: mockFetch },
    );

    expect(results).toHaveLength(2);
    expect(results[0].publicationId).toBe(101);
    expect(results[1].publicationId).toBe(102);
  });
});
