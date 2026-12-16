import { parseAndValidateEdifact } from './edifact.js';
import { generateEdiDocument } from './generator.js';
import { checkHipaaPhiRawText, makeHipaaBlockedRecord } from './hipaaGate.js';
import type { EdiDocumentInput, EdiMode, EdiResultRecord } from './types.js';
import { parseAndValidateX12 } from './x12.js';

export function processSingleEdiDocument(
  doc: EdiDocumentInput,
  includeRawSegments: boolean,
): EdiResultRecord {
  const name = doc.name ?? 'edi-document';
  const mode: EdiMode = doc.mode ?? 'auto';

  if ((mode === 'generate' || (!doc.ediText && doc.generatePayload)) && doc.generatePayload) {
    return generateEdiDocument({ payload: doc.generatePayload, name, includeRawSegments });
  }

  const rawText = (doc.ediText ?? '').replace(/^\uFEFF/, '').trim();
  if (!rawText) {
    return {
      name,
      mode,
      standard: 'UNKNOWN',
      transactionSet: null,
      status: 'UNSUPPORTED_OR_EMPTY',
      billable: false,
      isValid: false,
      errorCount: 1,
      warningCount: 0,
      errors: ['Empty EDI text and no generatePayload provided (not billed).'],
      warnings: [],
      interchangeControlNumber: null,
      senderId: null,
      receiverId: null,
      segmentCount: 0,
      summary: null,
      generatedEdi: null,
      segments: null,
    };
  }

  // Upfront HIPAA PHI compliance gate BEFORE parsing
  const hipaaCheck = checkHipaaPhiRawText(rawText);
  if (hipaaCheck.blocked) {
    return makeHipaaBlockedRecord(name, mode, hipaaCheck.matchedCode!);
  }

  if (rawText.startsWith('UNA') || rawText.startsWith('UNB') || rawText.includes('UNH+')) {
    return parseAndValidateEdifact({ rawText, name, mode, includeRawSegments });
  }
  if (
    rawText.startsWith('ISA') ||
    rawText.includes('ST*') ||
    rawText.includes('GS*') ||
    rawText.includes('ST|') ||
    rawText.includes('GS|')
  ) {
    return parseAndValidateX12({ rawText, name, mode, includeRawSegments });
  }

  return {
    name,
    mode,
    standard: 'UNKNOWN',
    transactionSet: null,
    status: 'UNSUPPORTED_OR_EMPTY',
    billable: false,
    isValid: false,
    errorCount: 1,
    warningCount: 0,
    errors: ['Unrecognized EDI format (expected ANSI X12 ISA/GS/ST or UN/EDIFACT UNA/UNB/UNH; not billed).'],
    warnings: [],
    interchangeControlNumber: null,
    senderId: null,
    receiverId: null,
    segmentCount: 0,
    summary: null,
    generatedEdi: null,
    segments: null,
  };
}
