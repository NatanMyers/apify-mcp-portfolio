import { describe, expect, it } from 'vitest';
import {
  normalizeGleifRecord,
  normalizeViesResponse,
  parseEuVatNumber,
  runKybChecks,
} from '../src/kyb.js';

describe('eu-vat-gleif-kyb-mcp', () => {
  it('parses EU VAT strings and rejects invalid formats', () => {
    expect(parseEuVatNumber('IE 6388047V')).toEqual({ countryCode: 'IE', vatNumber: '6388047V' });
    expect(parseEuVatNumber('de-123456789')).toEqual({ countryCode: 'DE', vatNumber: '123456789' });
    expect(parseEuVatNumber('12345')).toBeNull();
  });

  it('normalizes EU VIES and GLEIF LEI records uniformly', () => {
    const vies = normalizeViesResponse('IE6388047V', 'IE', '6388047V', {
      isValid: true,
      name: 'GOOGLE IRELAND LIMITED',
      address: 'GORDON HOUSE, BARROW STREET\nDUBLIN 4',
      userError: 'VALID',
    });
    expect(vies.isValid).toBe(true);
    expect(vies.legalName).toBe('GOOGLE IRELAND LIMITED');
    expect(vies.error).toBeNull();

    const gleif = normalizeGleifRecord('Apple', {
      id: '969500WVQ16LAMI5J506',
      attributes: {
        entity: {
          legalName: { name: 'APPLE TREE' },
          status: 'ACTIVE',
          jurisdiction: 'FR',
          legalAddress: {
            addressLines: ['1 RUE TEST'],
            city: 'PARIS',
            postalCode: '75001',
            country: 'FR',
          },
        },
        registration: { status: 'ISSUED' },
      },
    });
    expect(gleif.isValid).toBe(true);
    expect(gleif.registrationId).toBe('969500WVQ16LAMI5J506');
    expect(gleif.address).toContain('PARIS');
  });

  it('handles invalid VAT formats gracefully alongside valid checks', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ isValid: true, name: 'DEMO LTD', address: 'DUBLIN' }), {
        status: 200,
      });

    const out = await runKybChecks({ vatNumbers: ['BAD', 'IE6388047V'] }, mockFetch);
    expect(out).toHaveLength(2);
    expect(out[0].status).toBe('INVALID_FORMAT');
    expect(out[1].isValid).toBe(true);
  });
});
