import { ANNEX_1_ENTRIES, type Annex1Entry } from './annex1.js';
import { classifyCountryRisk } from './countryRisk.js';
import type { CnCodeCheckResult, CnCodeInputItem, OperatorRole, OperatorSize, SubmissionType } from './types.js';

function normalizeCnDigits(code: string): string {
  return code.replace(/[^0-9]/g, '').trim();
}

function findAnnex1Match(digits: string): {
  direct: Annex1Entry | null;
  candidates: Annex1Entry[];
} {
  if (!digits || digits.length < 2) {
    return { direct: null, candidates: [] };
  }

  // Prefer longest prefix match first (e.g. 010221 before 0102, 40129030 before 4012, 12019000 before 1201)
  const sorted = [...ANNEX_1_ENTRIES].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const entry of sorted) {
    if (digits.startsWith(entry.prefix)) {
      return { direct: entry, candidates: [] };
    }
    // Support 6-digit HS6 lookups for CN8 entries ending in '00' (e.g. 210111 -> 21011100, 120190 -> 12019000)
    if (digits.length === 6 && entry.prefix === `${digits}00`) {
      return { direct: entry, candidates: [] };
    }
  }

  // For 4-to-6-digit headings/subheadings (e.g. '3401', '9401', '0206', '2101'), surface active child CN codes
  if (digits.length >= 4 && digits.length <= 6) {
    const candidates = ANNEX_1_ENTRIES.filter(
      (e) => (e.status === 'IN_SCOPE' || e.status === 'ADDED_2027') && e.prefix.startsWith(digits),
    );
    if (candidates.length > 0) {
      return { direct: null, candidates };
    }
  }

  return { direct: null, candidates: [] };
}

export function checkAnnex1CnCode(params: {
  item: CnCodeInputItem;
  defaultOperatorSize?: OperatorSize;
  defaultOperatorRole?: OperatorRole;
  defaultEstablishedBefore20241231?: boolean;
  defaultCountry?: string;
}): CnCodeCheckResult {
  const obj = typeof params.item === 'string' ? { code: params.item } : params.item;
  const rawCode = String(obj.code ?? '').trim();
  const digits = normalizeCnDigits(rawCode);

  const operatorSize = obj.operatorSize ?? params.defaultOperatorSize ?? 'medium_or_large';
  const operatorRole: OperatorRole = obj.operatorRole ?? params.defaultOperatorRole ?? 'operator';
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
      operatorRole,
      submissionType: 'NONE_OUT_OF_SCOPE',
      ddsRequired: false,
      geolocationOptionalPostalAddressAllowed: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      candidateSubheadings: [],
      exclusionsApplied: [],
      informationSystemNotes: [],
      verdictReason: 'Malformed CN/HS code (expected 4–10 numeric digits; not billed).',
    };
  }

  const { direct, candidates } = findAnnex1Match(digits);

  // Partial 4-6 digit heading match (e.g. '3401', '9401', '0206')
  if (!direct && candidates.length > 0) {
    const earliestDate = candidates.some((c) => c.status === 'IN_SCOPE')
      ? candidates.some((c) => c.eutrNoDeferral) || operatorSize === 'medium_or_large' || !establishedBefore
        ? '2026-12-30'
        : '2027-06-30'
      : '2027-12-30';
    const hasEutr = candidates.some((c) => c.eutrNoDeferral);
    const commodities = [...new Set(candidates.map((c) => c.commodity))];
    const candidateLabels = candidates.slice(0, 10).map((c) => `${c.displayCode} (${c.effectiveDate})`);

    let submissionType: SubmissionType = 'FULL_DDS';
    let ddsRequired = true;
    let postalAllowed = false;
    const infoNotes: string[] = [
      `Partial HS heading ${digits} spans specific in-scope Annex I subheadings; validate the full 8-digit TARIC/CN code before filing.`,
    ];

    if (operatorRole === 'downstream_operator' || operatorRole === 'trader') {
      submissionType = 'NONE_DOWNSTREAM_EXEMPT';
      ddsRequired = false;
      infoNotes.push(
        'Impl. Reg. (EU) 2026/1565: Downstream operators and traders do not file DDS; retain upstream reference numbers / SD identifiers.',
      );
    } else if (operatorRole === 'micro_small_primary_operator') {
      if (producerCountryRisk && producerCountryRisk.riskTier !== 'low') {
        infoNotes.push(
          `Country ${producerCountryRisk.countryCode} is '${producerCountryRisk.riskTier}' risk: Art. 4a Simplified Declaration is restricted to low-risk countries, so full DDS applies.`,
        );
      } else {
        submissionType = 'SIMPLIFIED_DECLARATION';
        ddsRequired = false;
        postalAllowed = true;
        infoNotes.push(
          'Impl. Reg. (EU) 2026/1565 Art. 4a: Eligible micro/small primary operators in low-risk countries file a one-time Simplified Declaration (postal address permitted).',
        );
      }
    }

    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode}`,
      isValid: true,
      billable: true,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: true,
      scopeStatus: 'PARTIAL_HEADING_MATCH',
      commodity: commodities.length === 1 ? commodities[0] : candidates[0].commodity,
      matchedEntryCode: `${digits} (${candidates.length} Annex I subheading(s))`,
      isExCode: true,
      applicableFrom: operatorRole === 'downstream_operator' || operatorRole === 'trader' ? '2026-12-30' : earliestDate,
      operatorRole,
      submissionType,
      ddsRequired,
      geolocationOptionalPostalAddressAllowed: postalAllowed,
      subjectToEutrNoDeferral: hasEutr,
      producerCountryRisk,
      candidateSubheadings: candidateLabels,
      exclusionsApplied: [],
      informationSystemNotes: infoNotes,
      verdictReason: `Heading ${digits} is partially covered in amended Annex I (${candidateLabels.join(', ')}). Confirm exact 8-digit CN code.`,
    };
  }

  if (!direct) {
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
      operatorRole,
      submissionType: 'NONE_OUT_OF_SCOPE',
      ddsRequired: false,
      geolocationOptionalPostalAddressAllowed: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      candidateSubheadings: [],
      exclusionsApplied: [],
      informationSystemNotes: [],
      verdictReason: `CN/HS code ${digits} is NOT listed in consolidated EUDR Annex I (Reg. 2023/1115 as amended by Reg. 2026/2102).`,
    };
  }

  if (direct.status === 'REMOVED') {
    const activeExceptionNote =
      direct.prefix === '4012'
        ? ['Exception: CN ex 4012 90 30 (tyre treads of rubber) remains in EUDR scope.']
        : [];
    return {
      recordType: 'annex1-cn-check',
      name: `CN ${rawCode}`,
      isValid: true,
      billable: true,
      cnCode: rawCode,
      normalizedDigits: digits,
      inScope: false,
      scopeStatus: 'REMOVED',
      commodity: direct.commodity,
      matchedEntryCode: direct.displayCode,
      isExCode: direct.isEx,
      applicableFrom: null,
      operatorRole,
      submissionType: 'NONE_OUT_OF_SCOPE',
      ddsRequired: false,
      geolocationOptionalPostalAddressAllowed: false,
      subjectToEutrNoDeferral: false,
      producerCountryRisk,
      candidateSubheadings: direct.prefix === '4012' ? ['ex 4012 90 30 (IN_SCOPE)'] : [],
      exclusionsApplied: ['REMOVED_FROM_ANNEX_I'],
      informationSystemNotes: activeExceptionNote,
      verdictReason: direct.note ?? `Code ${direct.displayCode} was removed from EUDR Annex I (${direct.effectiveDate}).`,
    };
  }

  // Check horizontal exclusions from Delegated Reg. (EU) 2026/2102
  const exclusions: string[] = [];
  if (obj.isSampleOrTest) exclusions.push('Footnote (5) Samples / analysis & testing exclusion');
  if (
    obj.isWaste &&
    (direct.excludesWasteDirective ||
      direct.commodity === 'wood' ||
      direct.commodity === 'cocoa' ||
      direct.commodity === 'oil_palm' ||
      direct.commodity === 'rubber')
  ) {
    exclusions.push('Waste Framework Directive 2008/98/EC Art. 3(1) waste exclusion');
  }
  if (obj.isUsedOrSecondHand && direct.excludesUsedAndSecondHand) {
    exclusions.push('Used and second-hand product exclusion (Reg. 2026/2102)');
  }
  if (obj.isPackagingCarryingOtherGoods && direct.excludesPackagingSupportingOtherGoods) {
    exclusions.push('Packaging supporting/protecting/carrying another product exclusion (Reg. 2026/2102)');
  }
  if (obj.isMedicinalUse && direct.excludesMedicinalProducts) {
    exclusions.push('Human/veterinary medicinal product manufacture exclusion (Reg. 2026/2102)');
  }
  if (obj.isBambooOrRattan && direct.commodity === 'wood') {
    exclusions.push('Footnote (4) Bamboo, rattan & other woody non-wood material exclusion');
  }
  if (obj.isCorrespondenceOrMarketing && direct.excludesCorrespondenceAndMarketing) {
    exclusions.push('Items of correspondence & free marketing/information material exclusion (Reg. 2026/2102)');
  }
  if (obj.isRecoveredPaperOrPulp && direct.excludesRecoveredMaterial) {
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
      commodity: direct.commodity,
      matchedEntryCode: direct.displayCode,
      isExCode: direct.isEx,
      applicableFrom: null,
      operatorRole,
      submissionType: 'NONE_OUT_OF_SCOPE',
      ddsRequired: false,
      geolocationOptionalPostalAddressAllowed: false,
      subjectToEutrNoDeferral: Boolean(direct.eutrNoDeferral),
      producerCountryRisk,
      candidateSubheadings: [],
      exclusionsApplied: exclusions,
      informationSystemNotes: ['Verify commercial/customs documentation substantiates the applied Annex I exemption.'],
      verdictReason: `Exempt under horizontal exclusion: ${exclusions.join('; ')}.`,
    };
  }

  // Compute exact effective legal date
  let applicableFrom = direct.effectiveDate; // '2026-12-30' or '2027-12-30'
  if (direct.status === 'IN_SCOPE') {
    if (operatorSize === 'micro_or_small' && establishedBefore && !direct.eutrNoDeferral) {
      applicableFrom = '2027-06-30';
    } else {
      applicableFrom = '2026-12-30';
    }
  }

  // Evaluate Reg. 2025/2650 & Impl. Reg. (EU) 2026/1565 role obligations
  let submissionType: SubmissionType = 'FULL_DDS';
  let ddsRequired = true;
  let postalAllowed = false;
  const infoNotes: string[] = [];

  if (operatorRole === 'downstream_operator' || operatorRole === 'trader') {
    submissionType = 'NONE_DOWNSTREAM_EXEMPT';
    ddsRequired = false;
    applicableFrom = direct.status === 'ADDED_2027' ? '2027-12-30' : '2026-12-30';
    infoNotes.push(
      'Reg. (EU) 2025/2650 & Impl. Reg. (EU) 2026/1565: Downstream operators and traders do not submit DDS or geolocation in TRACES NT.',
      'First downstream operators/traders retain upstream DDS reference numbers or Simplified Declaration identifiers; non-SMEs must register in TRACES by 2026-12-30.',
    );
  } else if (operatorRole === 'micro_small_primary_operator') {
    if (producerCountryRisk && producerCountryRisk.riskTier !== 'low') {
      submissionType = 'FULL_DDS';
      ddsRequired = true;
      infoNotes.push(
        `Country ${producerCountryRisk.countryCode} is '${producerCountryRisk.riskTier}' risk: Art. 4a Simplified Declaration is restricted to low-risk countries; full DDS applies.`,
      );
    } else {
      submissionType = 'SIMPLIFIED_DECLARATION';
      ddsRequired = false;
      postalAllowed = true;
      if (direct.status === 'IN_SCOPE' && !direct.eutrNoDeferral && establishedBefore) {
        applicableFrom = '2027-06-30';
      }
      infoNotes.push(
        'Impl. Reg. (EU) 2026/1565 Art. 4a: Eligible micro/small primary operators established in low-risk countries file a one-time Simplified Declaration (SD) instead of per-shipment DDS.',
        'A postal address matching the production plot/establishment (not purely an administrative seat) may replace GeoJSON coordinates.',
      );
    }
  } else {
    infoNotes.push(
      'Impl. Reg. (EU) 2026/1565: TRACES automatically risk-profiles each DDS before issuing a reference and verification number; file prior to customs declarations.',
      'Grouping (Art. 8a) combines up to 1,000 DDS/SDs under one Group Head; Contingency (Art. 15a) provides EU-wide fallback numbers for unplanned outages > 60 minutes.',
    );
  }

  if (applicableFrom === '2027-06-30' && submissionType !== 'NONE_DOWNSTREAM_EXEMPT') {
    infoNotes.push('Imports/exports during the 2026-12-30 to 2027-06-29 transition period use TARIC exemption code Y141.');
  }

  const deferralNote =
    direct.status === 'ADDED_2027'
      ? 'Added by Delegated Reg. (EU) 2026/2102; obligations start 2027-12-30.'
      : direct.eutrNoDeferral && operatorSize === 'micro_or_small'
        ? 'EUTR wood/paper product: NO micro/small deferral (applies 2026-12-30 regardless of company size).'
        : applicableFrom === '2027-06-30'
          ? 'Eligible for micro/small deferral until 2027-06-30 (established by 2024-12-31).'
          : 'General EUDR application date 2026-12-30.';

  const roleSummary =
    submissionType === 'NONE_DOWNSTREAM_EXEMPT'
      ? `Role ${operatorRole}: no TRACES DDS submission required (retain upstream ref).`
      : submissionType === 'SIMPLIFIED_DECLARATION'
        ? 'Role micro_small_primary_operator: one-time Simplified Declaration eligible (postal address optional in low-risk country).'
        : '';

  const exNote = direct.isEx
    ? ` Leading "ex": covered ONLY when product meets description (${direct.description}).`
    : '';

  return {
    recordType: 'annex1-cn-check',
    name: `CN ${rawCode}`,
    isValid: true,
    billable: true,
    cnCode: rawCode,
    normalizedDigits: digits,
    inScope: true,
    scopeStatus: direct.status,
    commodity: direct.commodity,
    matchedEntryCode: direct.displayCode,
    isExCode: direct.isEx,
    applicableFrom,
    operatorRole,
    submissionType,
    ddsRequired,
    geolocationOptionalPostalAddressAllowed: postalAllowed,
    subjectToEutrNoDeferral: Boolean(direct.eutrNoDeferral),
    producerCountryRisk,
    candidateSubheadings: [],
    exclusionsApplied: [],
    informationSystemNotes: infoNotes,
    verdictReason: [
      `${direct.displayCode} (${direct.commodity}): ${deferralNote}`,
      roleSummary,
      exNote.trim(),
    ]
      .filter(Boolean)
      .join(' '),
  };
}
