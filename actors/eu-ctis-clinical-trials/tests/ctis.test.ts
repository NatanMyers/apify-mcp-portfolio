import { describe, expect, it } from 'vitest';
import { matchesCtisFilters, normalizeCtisTrial, searchCtisTrialsDetailed } from '../src/client.js';
import { applyCtisDeltaFilter } from '../src/state.js';

describe('eu-ctis-clinical-trials', () => {
  it('flattens CTIS search + detail payload, extracts NCT/products/org-only sponsors, and strips personal investigator PII', () => {
    const searchRow = {
      ctNumber: '2026-525995-25-00',
      ctStatus: 2,
      ctTitle: 'Phase II Study',
      shortTitle: 'VAYHIT-P',
      conditions: 'Immune thrombocytopenia',
      trialCountries: ['Italy:2', 'France:2'],
      decisionDateOverall: '15/12/2026',
      sponsor: 'Novartis Pharma AG',
      sponsorType: 'Pharmaceutical company',
      trialPhase: 'Therapeutic exploratory (Phase II)',
      totalNumberEnrolled: '60',
      lastUpdated: '15/12/2026',
      lastPublicationUpdate: '16/12/2026',
    };

    const detail = {
      ctNumber: '2026-525995-25-00',
      ctStatus: 2,
      authorizedApplication: {
        authorizedPartI: {
          trialDetails: {
            clinicalTrialIdentifiers: {
              fullTitle: 'A phase 2 open-label study',
              fullTitleTranslations: [{ languageDescription: 'Czech', attributeTranslation: 'Otevřené...' }],
              publicTitle: 'Public Trial Title',
              shortTitle: 'VAYHIT-P',
              secondaryIdentifyingNumbers: {
                nctNumber: 'NCT06123456',
                whoUniversalTrialNumber: { number: 'U1111-1336-8745' },
              },
            },
          },
          sponsors: [
            {
              primary: true,
              publicContacts: [
                {
                  functionalName: 'Jane Investigator',
                  functionalEmailAddress: 'jane.private@pharma.example',
                  telephone: '+33123456789',
                  organisation: {
                    name: 'Novartis Pharma AG',
                    type: 'Pharmaceutical company',
                    businessKey: 'ORG-100001234',
                  },
                },
              ],
            },
          ],
          products: [
            {
              productName: 'ELTROMBOPAG',
              jsonActiveSubstanceNames: 'eltrombopag',
              orphanDrugEdit: true,
              productDictionaryInfo: { pharmForm: 'FILM-COATED TABLET' },
            },
          ],
          medicalConditions: [{ medicalCondition: 'Primary ITP' }],
        },
        memberStatesConcerned: [
          { mscName: 'Italy', mscId: 101, mscPublicStatusCode: 2, lastDecisionDate: '2026-12-15' },
        ],
        authorizedPartsII: [{ mscId: 101, mscInfo: { trialStatus: 'Authorised', hasRecruitmentStarted: true } }],
        eudraCt: { eudraCtCode: '2022-001122-33' },
      },
    };

    const norm = normalizeCtisTrial(searchRow, detail)!;
    expect(norm.ctNumber).toBe('2026-525995-25-00');
    expect(norm.ctStatusLabel).toBe('Authorised');
    expect(norm.decisionDateOverall).toBe('2026-12-15');
    expect(norm.nctNumber).toBe('NCT06123456');
    expect(norm.whoUniversalTrialNumber).toBe('U1111-1336-8745');
    expect(norm.eudraCtNumber).toBe('2022-001122-33');
    expect(norm.products[0]).toMatchObject({ name: 'ELTROMBOPAG', orphanDrug: true });
    expect(norm.sponsorOrgs[0].name).toBe('Novartis Pharma AG');

    const serialized = JSON.stringify(norm);
    expect(serialized).not.toContain('Jane Investigator');
    expect(serialized).not.toContain('jane.private@pharma.example');
    expect(serialized).not.toContain('+33123456789');
  });

  it('skips HTTP 200 {} empty objects on unknown ctNumber without throwing or billing', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });

    const out = await searchCtisTrialsDetailed({ ctNumbers: ['2099-999999-99-00'] }, mockFetch);
    expect(out.items).toHaveLength(0);
    expect(out.skippedNotFoundCount).toBe(1);
  });

  it('tracks protocol and member-state delta changes accurately', () => {
    const base = normalizeCtisTrial(
      {
        ctNumber: '2026-500001-10-00',
        ctStatus: 2,
        trialCountries: ['France:2'],
        decisionDateOverall: '10/12/2026',
        lastPublicationUpdate: '11/12/2026',
        resultsFirstReceived: 'No',
      },
      null,
    )!;

    const r1 = applyCtisDeltaFilter({ items: [base], onlyNewOrChanged: true, priorState: {} });
    expect(r1.emitted).toHaveLength(1);
    expect(r1.emitted[0].changeType).toBe('new');

    const movedPhase = {
      ...base,
      ctStatus: 4,
      countries: [...base.countries, { country: 'Germany', statusCode: 2, statusLabel: 'Authorised', decisionDate: null, recruitmentStarted: null }],
    };
    const r2 = applyCtisDeltaFilter({
      items: [movedPhase],
      onlyNewOrChanged: true,
      priorState: r1.nextState,
    });
    expect(r2.emitted).toHaveLength(1);
    expect(r2.emitted[0].changeType).toBe('updated');
    expect(r2.emitted[0].changedFields).toEqual(expect.arrayContaining(['ctStatus', 'countries']));

    const r3 = applyCtisDeltaFilter({
      items: [movedPhase],
      onlyNewOrChanged: true,
      priorState: r2.nextState,
    });
    expect(r3.emitted).toHaveLength(0);
    expect(r3.unchangedSkippedCount).toBe(1);
  });

  it('filters by countries and decisionDate range', () => {
    const t = normalizeCtisTrial(
      {
        ctNumber: '2026-500001-10-00',
        ctStatus: 2,
        trialCountries: ['France:2', 'Spain:4'],
        decisionDateOverall: '15/12/2026',
        conditions: 'Prostate cancer',
      },
      null,
    )!;

    expect(matchesCtisFilters(t, { countries: ['France'], decisionDateFrom: '2026-12-01' })).toBe(true);
    expect(matchesCtisFilters(t, { countries: ['Germany'] })).toBe(false);
    expect(matchesCtisFilters(t, { decisionDateFrom: '2026-12-20' })).toBe(false);
  });

  it('skips HTTP 400 invalid ctNumber unbilled and pre-filters countries before /retrieve enrichment', async () => {
    const mockErrFetch: typeof fetch = async () => new Response('CT number invalid', { status: 400 });
    const invalidOut = await searchCtisTrialsDetailed({ ctNumbers: ['BAD-CT-ID'] }, mockErrFetch);
    expect(invalidOut.items).toHaveLength(0);
    expect(invalidOut.skippedNotFoundCount).toBe(1);

    const calledUrls: string[] = [];
    const filterFetch: typeof fetch = async (inputUrl) => {
      const url = String(inputUrl);
      calledUrls.push(url);
      if (url.endsWith('/search')) {
        return new Response(
          JSON.stringify({
            data: [
              { ctNumber: '2026-000001-00-00', ctStatus: 2, trialCountries: ['Spain:2'], decisionDateOverall: '15/12/2026' },
              { ctNumber: '2026-000002-00-00', ctStatus: 2, trialCountries: ['Germany:2'], decisionDateOverall: '15/12/2026' },
            ],
            pagination: { nextPage: false },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ ctNumber: '2026-000002-00-00', ctStatus: 2 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const filtered = await searchCtisTrialsDetailed(
      { countries: ['Germany'], includeFullDetails: true, maxResults: 5 },
      filterFetch,
    );
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0].ctNumber).toBe('2026-000002-00-00');
    expect(calledUrls.some((u) => u.includes('2026-000001-00-00'))).toBe(false);
    expect(calledUrls.some((u) => u.includes('2026-000002-00-00'))).toBe(true);
  });
});
