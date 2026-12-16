import { describe, expect, it } from 'vitest';
import {
  buildSearchUrl,
  matchesFilters,
  normalizeTenderRecord,
  searchIsraeliTendersDetailed,
} from '../src/client.js';
import { applyTenderDeltaFilter } from '../src/state.js';
import type { BudgetKeyRawSource } from '../src/types.js';

describe('israel-gov-tenders-api', () => {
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

  it('extracts exemptions, contracts, and awardee ח.פ. while strictly stripping personal contact PII', () => {
    const raw: BudgetKeyRawSource = {
      publication_id: 4000618729,
      tender_id: '9-2026',
      tender_type: 'exemptions',
      tender_type_he: 'פטור ממכרז',
      page_title: '  משרד האוצר: פטור ממכרז שירותי ענן  ',
      publisher: 'משרד האוצר',
      subjects: 'מחשוב;ענן',
      volume: 1500000,
      contract_volume: 1500000,
      contract_executed: 450000,
      source_currency: 'ILS',
      regulation: 'תקנה 3(29) - ספק יחיד',
      reason: 'ספק יחיד טכנולוגי',
      approving_level: 'ועדת פטור משרדית',
      publication_date: '2026-12-01',
      claim_date: '2027-01-20T13:00:00',
      last_update_date: '2026-12-10',
      page_url: 'https://mr.gov.il/ilgstorefront/he/p/4000618729',
      'item-url': 'https://next.obudget.org/i/test',
      contact: 'ישראל ישראלי',
      contact_email: 'private@gov.il',
      awardees: [
        {
          entity_name: 'חברה לדוגמה בע״מ',
          entity_kind: 'company',
          entity_id: '510000011',
          volume: 1500000,
          executed: 450000,
        },
      ],
    };

    const normalized = normalizeTenderRecord(raw);
    expect(normalized.pageTitle).toBe('משרד האוצר: פטור ממכרז שירותי ענן');
    expect(normalized.regulation).toBe('תקנה 3(29) - ספק יחיד');
    expect(normalized.exemptionReason).toBe('ספק יחיד טכנולוגי');
    expect(normalized.approvingLevel).toBe('ועדת פטור משרדית');
    expect(normalized.contractVolume).toBe(1500000);
    expect(normalized.contractExecuted).toBe(450000);
    expect(normalized.awardees[0].entityId).toBe('510000011');
    expect(normalized.awardees[0].executed).toBe(450000);
    expect('contact' in normalized).toBe(false);
    expect('contact_email' in normalized).toBe(false);
    expect(JSON.stringify(normalized)).not.toContain('private@gov.il');
    expect(JSON.stringify(normalized)).not.toContain('ישראל ישראלי');
  });

  it('filters by awardeeEntityId, publisher, activeOnly, publishedSince, and minVolumeIls', () => {
    const base = normalizeTenderRecord({
      publication_id: 1,
      tender_id: '1-2026',
      tender_type: 'office',
      page_title: 'Test Tender',
      publisher: 'משרד הבריאות',
      publication_date: '2026-11-15',
      claim_date: '2026-12-25T12:00:00',
      volume: 250000,
      awardees: [{ entity_name: 'Acme', entity_id: '510000011', volume: 250000 }],
    });

    const fixedNow = new Date('2026-12-16T10:00:00Z');
    expect(
      matchesFilters(
        base,
        {
          publisher: 'הבריאות',
          awardeeEntityId: '510-000-011',
          activeOnly: true,
          publishedSince: '2026-11-01',
          minVolumeIls: 100000,
        },
        fixedNow,
      ),
    ).toBe(true);

    expect(matchesFilters(base, { awardeeEntityId: '599999999' }, fixedNow)).toBe(false);
    expect(matchesFilters(base, { minVolumeIls: 500000 }, fixedNow)).toBe(false);
  });

  it('fails loudly on HTML soft-block or schema canary failure', async () => {
    const htmlFetch: typeof fetch = async () =>
      new Response('<html>Blocked</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    await expect(searchIsraeliTendersDetailed({ maxResults: 5 }, { fetchImpl: htmlFetch })).rejects.toThrow(/BLOCKED/);

    const badJsonFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    await expect(searchIsraeliTendersDetailed({ maxResults: 5 }, { fetchImpl: badJsonFetch })).rejects.toThrow(/Schema canary/);
  });

  it('applies onlyNew delta tracking for new vs updated vs unchanged tenders', () => {
    const t1 = normalizeTenderRecord({
      publication_id: 101,
      tender_type: 'office',
      page_title: 'Tender 101',
      status: 'פתוח',
      volume: 100000,
    });
    const t2 = normalizeTenderRecord({
      publication_id: 102,
      tender_type: 'exemptions',
      page_title: 'Exemption 102',
      status: 'אושר',
      volume: 250000,
    });

    const run1 = applyTenderDeltaFilter({ items: [t1], onlyNew: true, priorState: {} });
    expect(run1.emitted).toHaveLength(1);
    expect(run1.emitted[0].changeType).toBe('new');

    const t1Updated = { ...t1, status: 'סגור' };
    const run2 = applyTenderDeltaFilter({
      items: [t1Updated, t2],
      onlyNew: true,
      priorState: run1.nextState,
    });
    expect(run2.emitted).toHaveLength(2);
    expect(run2.emitted.find((x) => x.publicationId === 101)?.changeType).toBe('updated');
    expect(run2.emitted.find((x) => x.publicationId === 102)?.changeType).toBe('new');

    const run3 = applyTenderDeltaFilter({
      items: [t1Updated, t2],
      onlyNew: true,
      priorState: run2.nextState,
    });
    expect(run3.emitted).toHaveLength(0);
    expect(run3.unchangedSkippedCount).toBe(2);
  });

  it('pushes publisher filter into BudgetKey search query when query is empty', async () => {
    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (inputUrl) => {
      requestedUrls.push(String(inputUrl));
      return new Response(
        JSON.stringify({
          search_results: [
            {
              source: {
                publication_id: 9001,
                tender_type: 'office',
                page_title: 'Health IT Tender',
                publisher: 'משרד הבריאות',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const out = await searchIsraeliTendersDetailed(
      { publisher: 'משרד הבריאות', maxResults: 5 },
      { fetchImpl: mockFetch },
    );
    expect(out.items).toHaveLength(1);
    const parsedUrl = new URL(requestedUrls[0]);
    expect(parsedUrl.searchParams.get('q')).toBe('משרד הבריאות');
  });

  it('rejects BudgetKey fuzzy fallback noise while allowing relevant query tokens and Hebrew prefix inflections', () => {
    const sample = normalizeTenderRecord({
      publication_id: 4000999,
      tender_id: '42-2026',
      tender_type: 'exemptions',
      page_title: 'משרד האוצר: פטור ממכרז - הגנת סייבר בענן AWS',
      description: 'רכש שירותי ענן וסייבר',
      publisher: 'משרד האוצר',
      subjects: 'מחשוב;ענן',
      publication_date: '2026-11-20',
      awardees: [{ entity_name: 'CyberCo Ltd', entity_id: '519999999' }],
    });

    expect(matchesFilters(sample, { query: 'zzzz_no_such_tender_99999' })).toBe(false);
    expect(matchesFilters(sample, { query: '510000011' })).toBe(false);
    expect(matchesFilters(sample, { query: 'ענן' })).toBe(true);
    expect(matchesFilters(sample, { query: 'הסייבר' })).toBe(true);
    expect(matchesFilters(sample, { query: '2026' })).toBe(true);
    expect(matchesFilters(sample, { query: 'aws' })).toBe(true);
  });
});
