import type { EdiMode, EdiResultRecord, ParsedSegment } from './types.js';

export interface X12Delimiters {
  elementSep: string;
  subElementSep: string;
  segmentTerm: string;
}

export function detectX12Delimiters(raw: string): X12Delimiters {
  const trimmed = raw.trimStart();
  if (trimmed.startsWith('ISA') && trimmed.length >= 106) {
    const elementSep = trimmed[3];
    const subElementSep = trimmed[104] || ':';
    const segmentTerm = trimmed[105] || '~';
    return { elementSep, subElementSep, segmentTerm };
  }
  const elementSep = trimmed.includes('*') ? '*' : '|';
  const segmentTerm = trimmed.includes('~') ? '~' : '\n';
  return { elementSep, subElementSep: ':', segmentTerm };
}

function summarizeX12Transaction(
  txSet: string,
  segments: ParsedSegment[],
  errors: string[],
  warnings: string[],
): Record<string, unknown> {
  const byTag = (tag: string) => segments.filter((s) => s.tag === tag);
  const firstTag = (tag: string) => byTag(tag)[0];

  const parties = byTag('N1').map((s) => ({
    qualifier: s.elements[1] || null,
    name: s.elements[2] || null,
    idQualifier: s.elements[3] || null,
    id: s.elements[4] || null,
  }));

  const refs = byTag('REF').map((s) => ({
    qualifier: s.elements[1] || null,
    value: s.elements[2] || null,
  }));

  if (txSet === '850') {
    const beg = firstTag('BEG');
    if (!beg) errors.push('X12 850 missing required BEG segment.');
    const po1s = byTag('PO1');
    if (po1s.length === 0) warnings.push('X12 850 contains no PO1 line items.');
    const pids = byTag('PID');
    const lineItems = po1s.map((s, idx) => ({
      lineNumber: s.elements[1] || String(idx + 1),
      quantity: Number(s.elements[2] || 0),
      unit: s.elements[3] || null,
      unitPrice: Number(s.elements[4] || 0),
      idQualifier: s.elements[6] || null,
      sku: s.elements[7] || null,
      description: pids[idx]?.elements[5] || null,
    }));
    const ctt = firstTag('CTT');
    if (ctt && ctt.elements[1] && Number(ctt.elements[1]) !== po1s.length) {
      errors.push(`CTT01 line count (${ctt.elements[1]}) does not match PO1 count (${po1s.length}).`);
    }
    return {
      documentType: 'Purchase Order (850)',
      purposeCode: beg?.elements[1] || null,
      orderType: beg?.elements[2] || null,
      poNumber: beg?.elements[3] || null,
      poDate: beg?.elements[5] || null,
      currency: firstTag('CUR')?.elements[2] || null,
      parties,
      references: refs,
      lineItems,
      lineItemCount: lineItems.length,
    };
  }

  if (txSet === '855') {
    const bak = firstTag('BAK');
    if (!bak) errors.push('X12 855 missing required BAK segment.');
    const acks = byTag('ACK').map((s) => ({
      statusCode: s.elements[1] || null,
      quantity: s.elements[2] ? Number(s.elements[2]) : null,
      unit: s.elements[3] || null,
    }));
    return {
      documentType: 'Purchase Order Acknowledgment (855)',
      purposeCode: bak?.elements[1] || null,
      ackType: bak?.elements[2] || null,
      poNumber: bak?.elements[3] || null,
      ackDate: bak?.elements[4] || null,
      acknowledgments: acks,
      parties,
    };
  }

  if (txSet === '856') {
    const bsn = firstTag('BSN');
    if (!bsn) errors.push('X12 856 missing required BSN segment.');
    const hls = byTag('HL');
    const items = byTag('LIN').map((s, i) => {
      const sn1 = byTag('SN1')[i];
      return {
        sku: s.elements[3] || s.elements[2] || null,
        quantityShipped: sn1?.elements[2] ? Number(sn1.elements[2]) : null,
        unit: sn1?.elements[3] || null,
      };
    });
    return {
      documentType: 'Advance Ship Notice (856)',
      purposeCode: bsn?.elements[1] || null,
      shipmentId: bsn?.elements[2] || null,
      shipDate: bsn?.elements[3] || null,
      shipTime: bsn?.elements[4] || null,
      hierarchyLevels: hls.length,
      items,
      parties,
    };
  }

  if (txSet === '810') {
    const big = firstTag('BIG');
    const tds = firstTag('TDS');
    if (!big) errors.push('X12 810 missing required BIG segment.');
    if (!tds) errors.push('X12 810 missing required TDS segment.');
    const items = byTag('IT1').map((s, idx) => ({
      lineNumber: s.elements[1] || String(idx + 1),
      quantity: Number(s.elements[2] || 0),
      unit: s.elements[3] || null,
      unitPrice: Number(s.elements[4] || 0),
      sku: s.elements[7] || null,
    }));
    const rawCents = Number(tds?.elements[1] ?? NaN);
    return {
      documentType: 'Invoice (810)',
      invoiceDate: big?.elements[1] || null,
      invoiceNumber: big?.elements[2] || null,
      poNumber: big?.elements[4] || null,
      totalAmount: Number.isFinite(rawCents) ? Number((rawCents / 100).toFixed(2)) : null,
      currency: firstTag('CUR')?.elements[2] || null,
      items,
      parties,
    };
  }

  if (txSet === '997') {
    const ak1 = firstTag('AK1');
    const ak9 = firstTag('AK9');
    if (!ak1) errors.push('X12 997 missing required AK1 segment.');
    if (!ak9) errors.push('X12 997 missing required AK9 segment.');
    return {
      documentType: 'Functional Acknowledgment (997)',
      functionalIdCode: ak1?.elements[1] || null,
      groupControlNumber: ak1?.elements[2] || null,
      ackStatus: ak9?.elements[1] || null,
      includedSetsCount: ak9?.elements[2] ? Number(ak9.elements[2]) : null,
      receivedSetsCount: ak9?.elements[3] ? Number(ak9.elements[3]) : null,
      acceptedSetsCount: ak9?.elements[4] ? Number(ak9.elements[4]) : null,
    };
  }

  return {
    documentType: `X12 ${txSet || 'Unknown'}`,
    parties,
    references: refs,
  };
}

export function parseAndValidateX12(params: {
  rawText: string;
  name: string;
  mode: EdiMode;
  includeRawSegments: boolean;
}): EdiResultRecord {
  const { elementSep, segmentTerm } = detectX12Delimiters(params.rawText);
  const rawSegments = params.rawText
    .split(segmentTerm)
    .map((s) => s.replace(/^[\r\n]+|[\r\n]+$/g, ''))
    .filter((s) => s.trim().length > 0);

  const segments: ParsedSegment[] = rawSegments.map((raw) => {
    const parts = raw.split(elementSep);
    return { tag: (parts[0] ?? '').trim().toUpperCase(), elements: parts, raw };
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  const isa = segments.find((s) => s.tag === 'ISA');
  const iea = segments.find((s) => s.tag === 'IEA');
  const gs = segments.find((s) => s.tag === 'GS');
  const ge = segments.find((s) => s.tag === 'GE');
  const stIndices = segments.map((s, idx) => (s.tag === 'ST' ? idx : -1)).filter((i) => i >= 0);
  const seIndices = segments.map((s, idx) => (s.tag === 'SE' ? idx : -1)).filter((i) => i >= 0);

  if (!isa) errors.push('Missing ISA Interchange Control Header segment.');
  if (!iea) errors.push('Missing IEA Interchange Control Trailer segment.');
  if (!gs) errors.push('Missing GS Functional Group Header segment.');
  if (!ge) errors.push('Missing GE Functional Group Trailer segment.');
  if (stIndices.length === 0 || seIndices.length === 0) {
    errors.push('Missing ST/SE Transaction Set envelope.');
  }

  const icn = isa?.elements[13]?.trim() ?? null;
  const senderId = isa?.elements[6]?.trim() ?? gs?.elements[2]?.trim() ?? null;
  const receiverId = isa?.elements[8]?.trim() ?? gs?.elements[3]?.trim() ?? null;

  if (isa && iea) {
    const ieaCtrl = iea.elements[2]?.trim();
    if (icn && ieaCtrl && icn !== ieaCtrl) {
      errors.push(`ISA13 (${icn}) does not match IEA02 (${ieaCtrl}).`);
    }
    const gsCount = segments.filter((s) => s.tag === 'GS').length;
    const ieaCount = Number(iea.elements[1] ?? NaN);
    if (Number.isFinite(ieaCount) && ieaCount !== gsCount) {
      errors.push(`IEA01 group count (${ieaCount}) does not match GS count (${gsCount}).`);
    }
  }

  if (gs && ge) {
    const gsCtrl = gs.elements[6]?.trim();
    const geCtrl = ge.elements[2]?.trim();
    if (gsCtrl && geCtrl && gsCtrl !== geCtrl) {
      errors.push(`GS06 (${gsCtrl}) does not match GE02 (${geCtrl}).`);
    }
    const geCount = Number(ge.elements[1] ?? NaN);
    if (Number.isFinite(geCount) && geCount !== stIndices.length) {
      errors.push(`GE01 transaction count (${geCount}) does not match ST count (${stIndices.length}).`);
    }
  }

  if (stIndices.length !== seIndices.length) {
    errors.push(`Unbalanced ST (${stIndices.length}) vs SE (${seIndices.length}) segments.`);
  } else {
    for (let k = 0; k < stIndices.length; k++) {
      const stIdx = stIndices[k];
      const seIdx = seIndices[k];
      if (seIdx <= stIdx) {
        errors.push(`SE appears before ST at segment index ${seIdx}.`);
        continue;
      }
      const stSeg = segments[stIdx];
      const seSeg = segments[seIdx];
      const expectedCount = seIdx - stIdx + 1;
      const declaredCount = Number(seSeg.elements[1] ?? NaN);
      if (Number.isFinite(declaredCount) && declaredCount !== expectedCount) {
        errors.push(`SE01 segment count (${declaredCount}) does not match actual ST..SE count (${expectedCount}).`);
      }
      const stCtrl = stSeg.elements[2]?.trim();
      const seCtrl = seSeg.elements[2]?.trim();
      if (stCtrl && seCtrl && stCtrl !== seCtrl) {
        errors.push(`ST02 control number (${stCtrl}) does not match SE02 (${seCtrl}).`);
      }
    }
  }

  const firstSt = segments.find((s) => s.tag === 'ST');
  const txSet = firstSt?.elements[1]?.trim() ?? null;

  const summary = summarizeX12Transaction(txSet ?? '', segments, errors, warnings);
  const isValid = errors.length === 0;

  return {
    name: params.name,
    mode: params.mode,
    standard: 'X12',
    transactionSet: txSet,
    status: isValid ? 'PROCESSED' : 'VALIDATION_FAILED',
    billable: segments.length > 0,
    isValid,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
    interchangeControlNumber: icn,
    senderId,
    receiverId,
    segmentCount: segments.length,
    summary,
    generatedEdi: null,
    segments: params.includeRawSegments ? segments : null,
  };
}
