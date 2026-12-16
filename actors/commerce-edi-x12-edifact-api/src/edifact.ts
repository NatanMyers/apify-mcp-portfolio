import type { EdiMode, EdiResultRecord, ParsedSegment } from './types.js';

interface EdifactDelimiters {
  componentSep: string;
  elementSep: string;
  decimalMark: string;
  releaseChar: string;
  segmentTerm: string;
  bodyStart: number;
}

export function detectEdifactDelimiters(raw: string): EdifactDelimiters {
  const trimmed = raw.trimStart();
  if (trimmed.startsWith('UNA') && trimmed.length >= 9) {
    return {
      componentSep: trimmed[3] || ':',
      elementSep: trimmed[4] || '+',
      decimalMark: trimmed[5] || '.',
      releaseChar: trimmed[6] || '?',
      segmentTerm: trimmed[8] || "'",
      bodyStart: raw.indexOf('UNA') + 9,
    };
  }
  return {
    componentSep: ':',
    elementSep: '+',
    decimalMark: '.',
    releaseChar: '?',
    segmentTerm: "'",
    bodyStart: 0,
  };
}

function splitEscaped(str: string, delimiter: string, releaseChar: string): string[] {
  const out: string[] = [];
  let buf = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === releaseChar && i + 1 < str.length) {
      buf += str[i + 1];
      i++;
    } else if (ch === delimiter) {
      out.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  out.push(buf);
  return out;
}

export function parseAndValidateEdifact(params: {
  rawText: string;
  name: string;
  mode: EdiMode;
  includeRawSegments: boolean;
}): EdiResultRecord {
  const delims = detectEdifactDelimiters(params.rawText);
  const body = params.rawText.slice(delims.bodyStart);
  const rawSegments = splitEscaped(body, delims.segmentTerm, delims.releaseChar)
    .map((s) => s.replace(/^[\r\n]+|[\r\n]+$/g, ''))
    .filter((s) => s.trim().length > 0);

  const segments: ParsedSegment[] = rawSegments.map((raw) => {
    const elements = splitEscaped(raw, delims.elementSep, delims.releaseChar);
    return { tag: (elements[0] ?? '').trim().toUpperCase(), elements, raw };
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  const unb = segments.find((s) => s.tag === 'UNB');
  const unz = segments.find((s) => s.tag === 'UNZ');
  const unhIndices = segments.map((s, idx) => (s.tag === 'UNH' ? idx : -1)).filter((i) => i >= 0);
  const untIndices = segments.map((s, idx) => (s.tag === 'UNT' ? idx : -1)).filter((i) => i >= 0);

  if (!unb) errors.push('Missing UNB Interchange Header segment.');
  if (!unz) errors.push('Missing UNZ Interchange Trailer segment.');
  if (unhIndices.length === 0 || untIndices.length === 0) {
    errors.push('Missing UNH/UNT Message Header/Trailer envelope.');
  }

  const icn = unb?.elements[5]?.trim() ?? null;
  const senderId = unb?.elements[2]?.split(delims.componentSep)[0]?.trim() ?? null;
  const receiverId = unb?.elements[3]?.split(delims.componentSep)[0]?.trim() ?? null;

  if (unb && unz) {
    const unzCtrl = unz.elements[2]?.trim();
    if (icn && unzCtrl && icn !== unzCtrl) {
      errors.push(`UNB interchange ref (${icn}) does not match UNZ02 (${unzCtrl}).`);
    }
    const unzCount = Number(unz.elements[1] ?? NaN);
    if (Number.isFinite(unzCount) && unzCount !== unhIndices.length) {
      errors.push(`UNZ01 message count (${unzCount}) does not match UNH count (${unhIndices.length}).`);
    }
  }

  if (unhIndices.length !== untIndices.length) {
    errors.push(`Unbalanced UNH (${unhIndices.length}) vs UNT (${untIndices.length}) segments.`);
  } else {
    for (let k = 0; k < unhIndices.length; k++) {
      const uH = unhIndices[k];
      const uT = untIndices[k];
      if (uT <= uH) {
        errors.push(`UNT appears before UNH at segment index ${uT}.`);
        continue;
      }
      const expected = uT - uH + 1;
      const declared = Number(segments[uT].elements[1] ?? NaN);
      if (Number.isFinite(declared) && declared !== expected) {
        errors.push(`UNT01 segment count (${declared}) does not match actual UNH..UNT count (${expected}).`);
      }
      const hRef = segments[uH].elements[1]?.trim();
      const tRef = segments[uT].elements[2]?.trim();
      if (hRef && tRef && hRef !== tRef) {
        errors.push(`UNH01 message reference (${hRef}) does not match UNT02 (${tRef}).`);
      }
    }
  }

  const firstUnh = segments.find((s) => s.tag === 'UNH');
  const msgTypeComp = firstUnh?.elements[2]?.split(delims.componentSep)[0]?.trim() ?? null;

  const bgm = segments.find((s) => s.tag === 'BGM');
  const dtm = segments.find((s) => s.tag === 'DTM');
  const nads = segments.filter((s) => s.tag === 'NAD').map((s) => ({
    qualifier: s.elements[1] || null,
    id: s.elements[2]?.split(delims.componentSep)[0] || null,
    name: s.elements[4] || null,
  }));
  const lins = segments.filter((s) => s.tag === 'LIN').map((s, idx) => {
    const qty = segments.filter((q) => q.tag === 'QTY')[idx];
    const qtyParts = qty?.elements[1]?.split(delims.componentSep) ?? [];
    return {
      lineNumber: s.elements[1] || String(idx + 1),
      itemId: s.elements[3]?.split(delims.componentSep)[0] || null,
      quantity: qtyParts[1] ? Number(qtyParts[1]) : null,
      unit: qtyParts[2] || null,
    };
  });
  const moa = segments.find((s) => s.tag === 'MOA')?.elements[1]?.split(delims.componentSep);

  const summary: Record<string, unknown> = {
    documentType: `EDIFACT ${msgTypeComp || 'Unknown'}`,
    documentCode: bgm?.elements[1]?.split(delims.componentSep)[0] || null,
    documentNumber: bgm?.elements[2] || null,
    documentDate: dtm?.elements[1]?.split(delims.componentSep)[1] || null,
    parties: nads,
    lineItems: lins,
    monetaryAmount: moa?.[1] ? Number(moa[1]) : null,
  };

  const isValid = errors.length === 0;
  return {
    name: params.name,
    mode: params.mode,
    standard: 'EDIFACT',
    transactionSet: msgTypeComp,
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
