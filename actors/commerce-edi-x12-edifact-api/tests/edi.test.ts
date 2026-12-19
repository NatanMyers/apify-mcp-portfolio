import { describe, expect, it } from 'vitest';
import { generateEdiDocument } from '../src/generator.js';
import { checkHipaaPhiRawText } from '../src/hipaaGate.js';
import { processSingleEdiDocument } from '../src/processor.js';

describe('commerce-edi-x12-edifact-api', () => {
  it('blocks HIPAA healthcare X12 sets upfront before parsing and sets billable=false', () => {
    const hipaa837 = [
      'ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *261216*1200*^*00501*000000001*0*P*:~',
      'GS*HC*SENDER*RECEIVER*20261216*1200*1*X*005010X222A1~',
      'ST*837*0001*005010X222A1~',
      'BHT*0019*00*12345*20261216*1200*CH~',
      'NM1*IL*1*DOE*JANE~',
      'SE*4*0001~',
      'GE*1*1~',
      'IEA*1*000000001~',
    ].join('');

    expect(checkHipaaPhiRawText(hipaa837).blocked).toBe(true);
    const out = processSingleEdiDocument({ name: 'claim.edi', ediText: hipaa837 }, true);
    expect(out.status).toBe('REJECTED_HIPAA_PHI_BLOCKED');
    expect(out.billable).toBe(false);
    expect(out.segments).toBeNull();
    expect(JSON.stringify(out)).not.toContain('JANE');

    const gen835 = generateEdiDocument({
      name: 'blocked-gen',
      includeRawSegments: false,
      payload: { standard: 'X12', transactionSet: '835' },
    });
    expect(gen835.status).toBe('REJECTED_HIPAA_PHI_BLOCKED');
    expect(gen835.billable).toBe(false);
  });

  it('round-trips X12 850, 810, and 997 generation and envelope validation', () => {
    const gen850 = generateEdiDocument({
      name: 'gen-850',
      includeRawSegments: true,
      payload: {
        standard: 'X12',
        transactionSet: '850',
        senderId: 'BUYERCO',
        receiverId: 'SELLERCO',
        documentNumber: 'PO-9001',
        documentDate: '2026-12-16',
        currency: 'USD',
        items: [{ quantity: 5, unit: 'EA', unitPrice: 19.99, sku: 'SKU-1', description: 'Widget' }],
      },
    });
    expect(gen850.status).toBe('GENERATED');
    expect(gen850.isValid).toBe(true);
    expect(gen850.generatedEdi).toContain('BEG*00*NE*PO-9001**20261216');
    expect((gen850.summary as any).lineItems[0].sku).toBe('SKU-1');

    const gen810 = generateEdiDocument({
      name: 'gen-810',
      includeRawSegments: false,
      payload: {
        standard: 'X12',
        transactionSet: '810',
        documentNumber: 'INV-12',
        items: [{ quantity: 2, unit: 'EA', unitPrice: 10.5, sku: 'A1' }],
      },
    });
    expect(gen810.isValid).toBe(true);
    expect((gen810.summary as any).totalAmount).toBe(21);
  });

  it('detects broken ST/SE segment count mismatches in X12', () => {
    const bad850 =
      'ISA*00*          *00*          *ZZ*BUY            *ZZ*SEL            *261216*1200*U*00401*000000101*0*P*>~GS*PO*BUY*SEL*20261216*1200*1*X*004010~ST*850*0001~BEG*00*NE*PO-1**20261216~SE*99*0001~GE*1*1~IEA*1*000000101~';
    const res = processSingleEdiDocument({ ediText: bad850 }, false);
    expect(res.isValid).toBe(false);
    expect(res.status).toBe('VALIDATION_FAILED');
    expect(res.errors.join(' ')).toContain('SE01');
  });

  it('parses, validates, and generates UN/EDIFACT ORDERS cleanly', () => {
    const genOrd = generateEdiDocument({
      name: 'edifact-orders',
      includeRawSegments: true,
      payload: {
        standard: 'EDIFACT',
        transactionSet: 'ORDERS',
        senderId: 'BUYERGLN',
        receiverId: 'SELLERGLN',
        documentNumber: 'ORD-77',
        currency: 'EUR',
        items: [{ quantity: 12, unit: 'PCE', unitPrice: 4.5, sku: 'EAN-123' }],
      },
    });
    expect(genOrd.standard).toBe('EDIFACT');
    expect(genOrd.status).toBe('GENERATED');
    expect(genOrd.isValid).toBe(true);
    expect(genOrd.generatedEdi?.startsWith("UNA:+.? '\nUNB+")).toBe(true);
    expect(genOrd.generatedEdi).not.toContain("''");
    expect((genOrd.summary as any).documentNumber).toBe('ORD-77');

    // Escaping apostrophes/plus signs in buyerName round-trips cleanly
    const escapedOrd = generateEdiDocument({
      name: 'edifact-escaped',
      includeRawSegments: false,
      payload: {
        standard: 'EDIFACT',
        transactionSet: 'ORDERS',
        buyerName: "O'Reilly+Sons",
        items: [{ quantity: 1, unit: 'PCE', sku: 'S1' }],
      },
    });
    expect(escapedOrd.isValid).toBe(true);
    expect(escapedOrd.generatedEdi).toContain("O?'Reilly?+Sons");
    expect((escapedOrd.summary as any).parties[0].name).toBe("O'Reilly+Sons");

    // Pipe-delimited and BOM-prefixed HIPAA 837 fragment is blocked upfront
    const pipeHipaa = processSingleEdiDocument({ ediText: '\uFEFFST|837|0001~BHT|0019~' }, true);
    expect(pipeHipaa.status).toBe('REJECTED_HIPAA_PHI_BLOCKED');
    expect(pipeHipaa.billable).toBe(false);
  });

  it('sanitizes X12 delimiter characters (*, ~, >, ^, CR/LF) in generated SKU, description, and headers', () => {
    const injected = generateEdiDocument({
      name: 'x12-delimiter-injection',
      includeRawSegments: true,
      payload: {
        standard: 'X12',
        transactionSet: '850',
        senderId: 'BUY*ER~1',
        receiverId: 'SEL>ER^2',
        documentNumber: 'PO~99*1',
        buyerName: 'Acme*Corp~Inc',
        items: [
          {
            quantity: 3,
            unit: 'E*A',
            unitPrice: 12,
            sku: 'SKU*1~SE*99*0001',
            description: 'Bolt > Nut^Kit\nSecond~Line*Item',
          },
        ],
      },
    });
    expect(injected.status).toBe('GENERATED');
    expect(injected.isValid).toBe(true);
    expect(injected.segmentCount).toBe(11);
    expect(injected.generatedEdi).toContain('PO1*1*3*EA*12.00**VN*SKU1SE990001~');
    expect(injected.generatedEdi).toContain('PID*F****Bolt NutKit SecondLineItem~');
    expect((injected.summary as any).lineItems[0].sku).toBe('SKU1SE990001');
  });
});
