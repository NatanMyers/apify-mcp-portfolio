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

function splitPreservingEscapes(str: string, delimiter: string, releaseChar: string): string[] {
  const out: string[] = [];
  let buf = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === releaseChar && i + 1 < str.length) {
      buf += ch + str[i + 1];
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

function unescapeEdifact(str: string, releaseChar: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === releaseChar && i + 1 < str.length) {
      out += str[i + 1];
      i++;
    } else {
      out += ch;
    }
  }
  return out;
}

function splitAndUnescape(str: string, delimiter: string, releaseChar: string): string[] {
  return splitPreservingEscapes(str, delimiter, releaseChar).map((part) => unescapeEdifact(part, releaseChar));
}

export function parseAndValidateEdifact(params: {
  rawText: string;
  name: string;
  mode: EdiMode;
  includeRawSegments: boolean;
}): EdiResultRecord {
  const delims = detectEdifactDelimiters(params.rawText);
  const body = params.rawText.slice(delims.bodyStart);
  const rawSegments = splitPreservingEscapes(body, delims.segmentTerm, delims.releaseChar)
    .map((s) => s.replace(/^[\r\n]+|[\r\n]+$/g, ''))
    .filter((s) => s.trim().length > 0);

  const parsedEntries = rawSegments.map((raw) => {
    const rawElements = splitPreservingEscapes(raw, delims.elementSep, delims.releaseChar);
    const elements = rawElements.map((el) => unescapeEdifact(el, delims.releaseChar));
    const segment: ParsedSegment = {
      tag: (elements[0] ?? '').trim().toUpperCase(),
      elements,
      raw,
    };
    return { segment, rawElements };
  });
  const segments: ParsedSegment[] = parsedEntries.map((entry) => entry.segment);

  const errors: string[] = [];
  const warnings: string[] = [];

  const unbEntry = parsedEntries.find((entry) => entry.segment.tag === 'UNB');
  const unzEntry = parsedEntries.find((entry) => entry.segment.tag === 'UNZ');
  const unhIndices = segments.map((s, idx) => (s.tag === 'UNH' ? idx : -1)).filter((i) => i >= 0);
  const untIndices = segments.map((s, idx) => (s.tag === 'UNT' ? idx : -1)).filter((i) => i >= 0);

  if (!unbEntry) errors.push('Missing UNB Interchange Header segment.');
  if (!unzEntry) errors.push('Missing UNZ Interchange Trailer segment.');
  if (unhIndices.length === 0 || untIndices.length === 0) {
    errors.push('Missing UNH/UNT Message Header/Trailer envelope.');
  }

  const icn = unbEntry?.segment.elements[5]?.trim() ?? null;
  const senderId =
    splitAndUnescape(unbEntry?.rawElements[2] ?? '', delims.componentSep, delims.releaseChar)[0]?.trim() || null;
  const receiverId =
    splitAndUnescape(unbEntry?.rawElements[3] ?? '', delims.componentSep, delims.releaseChar)[0]?.trim() || null;

  if (unbEntry && unzEntry) {
    const unzCtrl = unzEntry.segment.elements[2]?.trim();
    if (icn && unzCtrl && icn !== unzCtrl) {
      errors.push(`UNB interchange ref (${icn}) does not match UNZ02 (${unzCtrl}).`);
    }
    const unzCount = Number(unzEntry.segment.elements[1] ?? NaN);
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

  const firstUnhEntry = parsedEntries.find((entry) => entry.segment.tag === 'UNH');
  const msgTypeComp =
    splitAndUnescape(firstUnhEntry?.rawElements[2] ?? '', delims.componentSep, delims.releaseChar)[0]?.trim() || null;

  const bgmEntry = parsedEntries.find((entry) => entry.segment.tag === 'BGM');
  const dtmEntry = parsedEntries.find((entry) => entry.segment.tag === 'DTM');
  const nads = parsedEntries
    .filter((entry) => entry.segment.tag === 'NAD')
    .map((entry) => ({
      qualifier: entry.segment.elements[1] || null,
      id: splitAndUnescape(entry.rawElements[2] ?? '', delims.componentSep, delims.releaseChar)[0] || null,
      name: entry.segment.elements[4] || null,
    }));
  const qtyEntries = parsedEntries.filter((entry) => entry.segment.tag === 'QTY');
  const lins = parsedEntries
    .filter((entry) => entry.segment.tag === 'LIN')
    .map((entry, idx) => {
      const qtyEntry = qtyEntries[idx];
      const qtyParts = splitAndUnescape(qtyEntry?.rawElements[1] ?? '', delims.componentSep, delims.releaseChar);
      return {
        lineNumber: entry.segment.elements[1] || String(idx + 1),
        itemId: splitAndUnescape(entry.rawElements[3] ?? '', delims.componentSep, delims.releaseChar)[0] || null,
        quantity: qtyParts[1] ? Number(qtyParts[1]) : null,
        unit: qtyParts[2] || null,
      };
    });
  const moaEntry = parsedEntries.find((entry) => entry.segment.tag === 'MOA');
  const moa = splitAndUnescape(moaEntry?.rawElements[1] ?? '', delims.componentSep, delims.releaseChar);

  const summary: Record<string, unknown> = {
    documentType: `EDIFACT ${msgTypeComp || 'Unknown'}`,
    documentCode: splitAndUnescape(bgmEntry?.rawElements[1] ?? '', delims.componentSep, delims.releaseChar)[0] || null,
    documentNumber: bgmEntry?.segment.elements[2] || null,
    documentDate: splitAndUnescape(dtmEntry?.rawElements[1] ?? '', delims.componentSep, delims.releaseChar)[1] || null,
    parties: nads,
    lineItems: lins,
    monetaryAmount: moa[1] ? Number(moa[1]) : null,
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
