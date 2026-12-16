import type { CountryRiskEntry, EukrRiskTier } from './types.js';

/**
 * Official EUDR Country Benchmarking under Commission Implementing Regulation (EU) 2025/1093
 * of 22 May 2025: 140 low-risk countries, 4 high-risk countries (BY, KP, MM, RU),
 * and all other countries assigned standard risk.
 */
export const EUDR_HIGH_RISK_COUNTRIES = new Set<string>([
  'BY', // Belarus
  'KP', // Democratic People's Republic of Korea
  'MM', // Myanmar
  'RU', // Russian Federation
]);

export const EUDR_LOW_RISK_COUNTRIES = new Set<string>([
  'AF', 'AL', 'DZ', 'AD', 'AG', 'AM', 'AU', 'AT', 'AZ', 'BS',
  'BH', 'BD', 'BB', 'BE', 'BT', 'BA', 'BN', 'BG', 'BI', 'CV',
  'CA', 'CF', 'CL', 'CN', 'KM', 'CG', 'CR', 'HR', 'CU', 'CY',
  'CZ', 'DK', 'DJ', 'DM', 'DO', 'EG', 'EE', 'SZ', 'FJ', 'FI',
  'FR', 'GA', 'GE', 'DE', 'GH', 'GR', 'GD', 'GY', 'HU', 'IS',
  'IN', 'IR', 'IQ', 'IE', 'IT', 'JM', 'JP', 'JO', 'KZ', 'KE',
  'KI', 'KW', 'KG', 'LA', 'LV', 'LB', 'LS', 'LY', 'LI', 'LT',
  'LU', 'MG', 'MV', 'ML', 'MT', 'MH', 'MU', 'FM', 'MC', 'MN',
  'ME', 'MA', 'NR', 'NP', 'NL', 'NZ', 'MK', 'NO', 'OM', 'PW',
  'PS', 'PG', 'PH', 'PL', 'PT', 'QA', 'KR', 'MD', 'RO', 'RW',
  'KN', 'LC', 'VC', 'WS', 'SM', 'ST', 'SA', 'RS', 'SC', 'SG',
  'SK', 'SI', 'SB', 'ZA', 'SS', 'ES', 'LK', 'SR', 'SE', 'CH',
  'SY', 'TJ', 'TH', 'TL', 'TG', 'TO', 'TT', 'TN', 'TR', 'TM',
  'TV', 'UA', 'AE', 'GB', 'US', 'UY', 'UZ', 'VU', 'VN', 'YE',
]);

export function classifyCountryRisk(countryCode: string, featureCount = 1): CountryRiskEntry {
  const code = countryCode.trim().toUpperCase();
  let riskTier: EukrRiskTier = 'standard';
  let checkRatePercent: 1 | 3 | 9 = 3;

  if (EUDR_HIGH_RISK_COUNTRIES.has(code)) {
    riskTier = 'high';
    checkRatePercent = 9;
  } else if (EUDR_LOW_RISK_COUNTRIES.has(code)) {
    riskTier = 'low';
    checkRatePercent = 1;
  }

  return {
    countryCode: code,
    riskTier,
    checkRatePercent,
    simplifiedDueDiligenceEligible: riskTier === 'low',
    featureCount,
  };
}
