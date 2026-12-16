import type { EdiMode, EdiResultRecord } from './types.js';

export const HIPAA_X12_TRANSACTION_SETS = new Set([
  '837', // Health Care Claim
  '835', // Health Care Claim Payment/Advice
  '270', // Eligibility Benefit Inquiry
  '271', // Eligibility Benefit Information
  '276', // Health Care Claim Status Request
  '277', // Health Care Claim Status Notification
  '278', // Health Care Services Review
  '834', // Benefit Enrollment and Maintenance
  '275', // Patient Information
]);

export const HIPAA_X12_FUNCTIONAL_GROUPS = new Set(['HC', 'HP', 'HS', 'HN', 'HI', 'BE', 'HR']);

export const HIPAA_X12_VERSION_MARKERS = ['005010X22', '005010X23', '005010X279', '005010X212', '004010X09'];

export function checkHipaaPhiRawText(rawText: string): { blocked: boolean; matchedCode: string | null } {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { blocked: false, matchedCode: null };

  // Detect X12 separator if ISA header is present, otherwise match common X12 separators
  const sepClass =
    trimmed.startsWith('ISA') && trimmed.length > 4
      ? trimmed[3].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      : '[*|^\x1d]';

  const stPattern = new RegExp(
    `(?:^|[~\\r\\n\\x1c\\x1e])${'ST'}${sepClass}(837|835|270|271|276|277|278|834|275)(?:${sepClass}|\\b)`,
    'i',
  );
  const stMatch = trimmed.match(stPattern);
  if (stMatch) {
    return { blocked: true, matchedCode: `X12 ST*${stMatch[1]}` };
  }

  const gsPattern = new RegExp(
    `(?:^|[~\\r\\n\\x1c\\x1e])GS${sepClass}(HC|HP|HS|HN|HI|BE|HR)${sepClass}`,
    'i',
  );
  const gsMatch = trimmed.match(gsPattern);
  if (gsMatch) {
    return { blocked: true, matchedCode: `X12 GS*${gsMatch[1].toUpperCase()}` };
  }

  for (const marker of HIPAA_X12_VERSION_MARKERS) {
    if (trimmed.includes(marker)) {
      return { blocked: true, matchedCode: `HIPAA Implementation Guide ${marker}` };
    }
  }

  return { blocked: false, matchedCode: null };
}

export function checkHipaaPhiTransactionSet(transactionSet: string | undefined): {
  blocked: boolean;
  matchedCode: string | null;
} {
  const clean = String(transactionSet ?? '').trim().toUpperCase();
  if (HIPAA_X12_TRANSACTION_SETS.has(clean)) {
    return { blocked: true, matchedCode: `X12 ${clean}` };
  }
  return { blocked: false, matchedCode: null };
}

export function makeHipaaBlockedRecord(name: string, mode: EdiMode, matchedCode: string): EdiResultRecord {
  return {
    name,
    mode,
    standard: 'X12',
    transactionSet: matchedCode,
    status: 'REJECTED_HIPAA_PHI_BLOCKED',
    billable: false,
    isValid: false,
    errorCount: 1,
    warningCount: 0,
    errors: [
      `HIPAA compliance gate triggered (${matchedCode}). Healthcare/PHI EDI transaction sets (837, 835, 270, 271, 276, 277, 278, 834, 275) are blocked upfront; zero content parsed or billed.`,
    ],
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
