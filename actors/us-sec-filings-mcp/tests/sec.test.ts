import { describe, expect, it } from 'vitest';
import {
  buildFilingUrl,
  buildTickerMap,
  extractFinancialHighlights,
  normalizeSubmissions,
  padCik,
} from '../src/sec.js';

describe('us-sec-filings-mcp', () => {
  it('zero-pads CIK numbers and builds official EDGAR document URLs', () => {
    expect(padCik(320193)).toBe('0000320193');
    expect(buildFilingUrl('0000320193', '0000320193-26-000123', 'aapl-20260928.htm')).toBe(
      'https://www.sec.gov/Archives/edgar/data/320193/000032019326000123/aapl-20260928.htm',
    );
  });

  it('maps tickers case-insensitively and normalizes SEC submissions with filters', () => {
    const map = buildTickerMap({ '0': { cik_str: 320193, ticker: 'aapl', title: 'Apple Inc.' } });
    expect(map.get('AAPL')).toBe('0000320193');

    const filings = normalizeSubmissions(
      'AAPL',
      '0000320193',
      {
        name: 'Apple Inc.',
        sic: '3571',
        sicDescription: 'Electronic Computers',
        exchanges: ['Nasdaq'],
        filings: {
          recent: {
            accessionNumber: ['0000320193-26-000001', '0000320193-26-000002', '0000320193-24-000003'],
            filingDate: ['2026-11-01', '2026-10-15', '2024-11-01'],
            reportDate: ['2026-09-30', '2026-09-30', '2024-09-30'],
            form: ['10-K', '4', '10-K'],
            primaryDocument: ['aapl-10k.htm', 'form4.xml', 'old-10k.htm'],
            primaryDocDescription: ['10-K', '4', '10-K'],
          },
        },
      },
      { tickers: ['AAPL'], forms: ['10-K'], filedSince: '2025-01-01', maxFilingsPerTicker: 5 },
    );

    expect(filings).toHaveLength(1);
    expect(filings[0].form).toBe('10-K');
    expect(filings[0].filingDate).toBe('2026-11-01');
    expect(filings[0].filingUrl).toContain('aapl-10k.htm');
  });

  it('extracts latest XBRL US-GAAP highlights', () => {
    const highlights = extractFinancialHighlights({
      facts: {
        'us-gaap': {
          Revenues: {
            units: {
              USD: [
                { val: 100, end: '2025-09-30', form: '10-K', fy: 2025, fp: 'FY' },
                { val: 420, end: '2026-09-30', form: '10-K', fy: 2026, fp: 'FY' },
              ],
            },
          },
          EarningsPerShareDiluted: {
            units: {
              'USD/shares': [{ val: 7.45, end: '2026-09-30', form: '10-K', fy: 2026, fp: 'FY' }],
            },
          },
        },
      },
    });

    expect(highlights.revenues?.value).toBe(420);
    expect(highlights.dilutedEps?.value).toBe(7.45);
    expect(highlights.assets).toBeNull();
  });
});
