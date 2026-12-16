import { ANNEX_1_ENTRIES, type Annex1Entry } from './annex1.js';
import { classifyCountryRisk } from './countryRisk.js';
import type { CnCodeCheckResult, CnCodeInputItem, OperatorSize } from './types.js';

function normalizeCnDigits(code: string): string {
  return code.replace(/[^0-9]/g, '').trim();
}

function findBestAnnex1Match(digits: string): Annex1Entry | null {
  if (!digits || digits.length < 2) return null;

  // Prefer longest prefix match first (e.g. 010221 before 0102, 40129030 before 4012, 12019000 before 1201)
  const sorted = [...ANNEX_1_ENTRIES].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const entry of sorted) {
    if (digits.startsWith(entry.prefix)) {
      return entry;
    }
  }
  return null;
}

export function checkAnnex1CnCode(params: {
  item: CnCodeInputItem;
  defaultOperatorSize?: OperatorSize;
  defaultEstablishedBefore20241231?: boolean;
  defaultCountry?: string;
}): CnCodeCheckResult {
  const obj = typeof params.item === 'string' ? { code: params.item } : params.item;
  const rawCode = String(obj.code ?? '').trim();
  const digits = normalizeCnDigits(rawCode);

  const operatorSize = obj.operatorSize ?? params.defaultOperatorSize ?? 'medium_or_large';
  const establishedBefore = obj.establishedBefore20241231 ?? params.defaultEstablishedBefore20241231 ?? true;
  const cc = (obj.producerCountry ?? params.defaultCountry ?? '').trim().toUpperCase();
  const producerCountryRisk = /^[A-Z]{2}$/.test(cc) ? classifyCountryRisk(cc, 1) : null;

  if (!/^\d{2,10}$/.test(digits)) {
    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode || '(empty)'}`,
      isValid: false,
      billable: false,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: false,
      scopeStatus: 'INVALID_CODE',
      commodity: null,
      matchedEntryCode: null,
      isExCode: false,
      applicableFrom: null,
      ddsRequired: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      exclusionsApplied: [],
      verdictReason: 'Malformed CN/HS code (expected 4–10 numeric digits; not billed).',
    };
  }

  const matched = findBestAnnex1Match(digits);
  if (!matched) {
    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode}`,
      isValid: true,
      billable: true,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: false,
      scopeStatus: 'OUT_OF_SCOPE',
      commodity: null,
      matchedEntryCode: null,
      isExCode: false,
      applicableFrom: null,
      ddsRequired: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      exclusionsApplied: [],
      verdictReason: `CN/HS code ${digits} is NOT listed in consolidated EUDR Annex I (Reg. 2023/1115 as amended by Reg. 2026/2102).`,
    };
  }

  if (matched.status === 'REMOVED') {
    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode}`,
      isValid: true,
      billable: true,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: false,
      scopeStatus: 'REMOVED',
      commodity: matched.commodity,
      matchedEntryCode: matched.displayCode,
      isExCode: matched.isEx,
      applicableFrom: null,
      ddsRequired: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      exclusionsApplied: ['REMOVED_FROM_ANNEX_I'],
      verdictReason: matched.note ?? `Code ${matched.displayCode} was removed from EUDR Annex I (${matched.effectiveDate}).`,
    };
  }

  // Check horizontal exclusions from Delegated Reg. (EU) 2026/2102
  const exclusions: string[] = [];
  if (obj.isSampleOrTest) exclusions.push('Footnote (5) Samples / analysis & testing exclusion');
  if (obj.isWaste && (matched.excludesWasteDirective || matched.commodity === 'wood' || matched.commodity === 'cocoa' || matched.commodity === 'oil_palm' || matched.commodity === 'rubber')) {
    exclusions.push('Waste Framework Directive 2008/98/EC Art. 3(1) waste exclusion');
  }
  if (obj.isUsedOrSecondHand && matched.excludesUsedAndSecondHand) {
    exclusions.push('Used and second-hand product exclusion (Reg. 2026/2102)');
  }
  if (obj.isPackagingCarryingOtherGoods && matched.excludesPackagingSupportingOtherGoods) {
    exclusions.push('Packaging supporting/protecting/carrying another product exclusion (Reg. 2026/2102)');
  }
  if (obj.isMedicinalUse && matched.excludesMedicinalProducts) {
    exclusions.push('Human/veterinary medicinal product manufacture exclusion (Reg. 2026/2102)');
  }
  if (obj.isBambooOrRattan && matched.commodity === 'wood') {
    exclusions.push('Footnote (4) Bamboo, rattan & other woody non-wood material exclusion');
  }
  if (obj.isCorrespondenceOrMarketing && matched.excludesCorrespondenceAndMarketing) {
    exclusions.push('Items of correspondence & free marketing/information material exclusion (Reg. 2026/2102)');
  }
  if (obj.isRecoveredPaperOrPulp && matched.excludesRecoveredMaterial) {
    exclusions.push('Recovered (waste and scrap) pulp/paper exclusion (Reg. 2026/2102)');
  }

  if (exclusions.length > 0) {
    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode}`,
      isValid: true,
      billable: true,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: false,
      scopeStatus: 'EXCLUDED',
      commodity: matched.commodity,
      matchedEntryCode: matched.displayCode,
      isExCode: matched.isEx,
      applicableFrom: null,
      ddsRequired: false,
      subjectToEutrNoDeferral: Boolean(matched.eutrNoDeferral),
      producerCountryRisk,
      exclusionsApplied: exclusions,
      verdictReason: `Exempt under horizontal exclusion: ${exclusions.join('; ')}.`,
    };
  }

  // Compute exact effective legal date
  let applicableFrom = matched.effectiveDate; // '2026-12-30' or '2027-12-30'
  if (matched.status === 'IN_SCOPE') {
    if (operatorSize === 'micro_or_small' && establishedBefore && !matched.eutrNoDeferral) {
      applicableFrom = '2027-06-30';
    } else {
      applicableFrom = '2026-12-30';
    }
  }

  const deferralNote =
    matched.status === 'ADDED_2027'
      ? 'Added by Delegated Reg. (EU) 2026/2102; obligations start 2027-12-30.'
      : matched.eutrNoDeferral && operatorSize === 'micro_or_small'
        ? 'EUTR wood/paper product: NO micro/small deferral (applies 2026-12-30 regardless of company size).'
        : operatorSize === 'micro_or_small' && establishedBefore
          ? 'Eligible for micro/small operator deferral until 2027-06-30 (must have been established by 2024-12-31).'
          : 'General EUDR application date 2026-12-30.';

  const exNote = matched.isEx
    ? ` Leading "ex": covered ONLY when product meets description (${matched.description}).`
    : '';

  return {
    recordType: 'annex1-cn-check',
    name: `CN ${rawCode}`,
    isValid: true,
    billable: true,
    cnCode: rawCode,
    normalizedDigits: digits,
    inScope: true,
    scopeStatus: matched.status,
    commodity: matched.commodity,
    matchedEntryCode: matched.displayCode,
    isExCode: matched.isEx,
    applicableFrom,
    ddsRequired: true,
    subjectToEutrNoDeferral: Boolean(matched.eutrNoDeferral),
    producerCountryRisk,
    exclusionsApplied: [],
    verdictReason: `${matched.displayCode} (${matched.commodity}): ${deferralNote}${exNote}`,
  };
}
