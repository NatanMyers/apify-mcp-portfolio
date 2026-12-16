import { describe, expect, it } from 'vitest';
import {
  buildClinicalTrialsUrl,
  normalizeClinicalStudy,
  normalizeFdaRecall,
  searchClinicalOrFda,
} from '../src/trials.js';

describe('us-clinical-trials-mcp', () => {
  it('builds ClinicalTrials.gov v2 query URLs', () => {
    const url = new URL(
      buildClinicalTrialsUrl({
        condition: 'diabetes',
        intervention: 'semaglutide',
        statuses: ['RECRUITING', 'COMPLETED'],
        maxResults: 15,
      }),
    );
    expect(url.searchParams.get('query.cond')).toBe('diabetes');
    expect(url.searchParams.get('query.intr')).toBe('semaglutide');
    expect(url.searchParams.get('filter.overallStatus')).toBe('RECRUITING,COMPLETED');
    expect(url.searchParams.get('pageSize')).toBe('15');
  });

  it('normalizes studies while strictly stripping personal contact PII', () => {
    const normalized = normalizeClinicalStudy({
      protocolSection: {
        identificationModule: { nctId: 'NCT01234567', briefTitle: 'Diabetes Study' },
        statusModule: { overallStatus: 'RECRUITING', startDateStruct: { date: '2026-01-10' } },
        sponsorCollaboratorsModule: { leadSponsor: { name: 'Example Pharma' } },
        designModule: { phases: ['PHASE3'], enrollmentInfo: { count: 400 } },
        conditionsModule: { conditions: ['Type 2 Diabetes'] },
        armsInterventionsModule: { interventions: [{ type: 'DRUG', name: 'Drug X' }] },
        contactsLocationsModule: {
          centralContacts: [{ name: 'Dr. Secret', email: 'secret@example.com', phone: '555-1234' }],
          locations: [{ country: 'United States' }, { country: 'Israel' }],
        },
      },
    });

    expect(normalized.recordId).toBe('NCT01234567');
    expect(normalized.countries).toEqual(['United States', 'Israel']);
    expect(JSON.stringify(normalized)).not.toContain('secret@example.com');
    expect(JSON.stringify(normalized)).not.toContain('Dr. Secret');
  });

  it('normalizes openFDA recall records and filters phases', async () => {
    const recall = normalizeFdaRecall({
      recall_number: 'D-321-2026',
      classification: 'Class II',
      status: 'Ongoing',
      recalling_firm: 'Demo Labs',
      product_description: 'Sample Tablet 10mg',
      reason_for_recall: 'Labeling issue',
      recall_initiation_date: '20260501',
    });
    expect(recall.recordType).toBe('fda-recalls');
    expect(recall.recordId).toBe('D-321-2026');

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          studies: [
            {
              protocolSection: {
                identificationModule: { nctId: 'NCT1', briefTitle: 'P1' },
                designModule: { phases: ['PHASE1'] },
              },
            },
            {
              protocolSection: {
                identificationModule: { nctId: 'NCT2', briefTitle: 'P3' },
                designModule: { phases: ['PHASE3'] },
              },
            },
          ],
        }),
        { status: 200 },
      );

    const out = await searchClinicalOrFda({ phases: ['PHASE3'] }, mockFetch);
    expect(out).toHaveLength(1);
    expect(out[0].recordId).toBe('NCT2');
  });
});
