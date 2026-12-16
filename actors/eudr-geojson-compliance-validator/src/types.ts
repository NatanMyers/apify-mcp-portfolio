export type EukrRiskTier = 'low' | 'standard' | 'high';

export type EudrCommodity =
  | 'cattle'
  | 'cocoa'
  | 'coffee'
  | 'oil_palm'
  | 'rubber'
  | 'soya'
  | 'wood';

export type TracesVariant = 'auto' | 'TypeI' | 'TypeII';

export type OperatorSize = 'medium_or_large' | 'micro_or_small';

export interface CnCodeQueryObject {
  code: string;
  commodity?: EudrCommodity;
  isWaste?: boolean;
  isUsedOrSecondHand?: boolean;
  isPackagingCarryingOtherGoods?: boolean;
  isSampleOrTest?: boolean;
  isMedicinalUse?: boolean;
  isBambooOrRattan?: boolean;
  isCorrespondenceOrMarketing?: boolean;
  isRecoveredPaperOrPulp?: boolean;
  operatorSize?: OperatorSize;
  establishedBefore20241231?: boolean;
  producerCountry?: string;
}

export type CnCodeInputItem = string | CnCodeQueryObject;

export interface GeoJsonBatchItem {
  name?: string;
  geoJson: unknown;
  variant?: TracesVariant;
  commodity?: EudrCommodity | 'auto';
  autoFix?: boolean;
}

export interface EudrActorInput {
  geoJson?: unknown;
  geoJsonList?: GeoJsonBatchItem[];
  geoJsonUrls?: string[];
  variant?: TracesVariant;
  commodity?: EudrCommodity | 'auto';
  autoFix?: boolean;
  stripAltitude?: boolean;
  cnCodes?: CnCodeInputItem[];
  operatorSize?: OperatorSize;
  establishedBefore20241231?: boolean;
  producerCountry?: string;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  featureIndex?: number;
  ringIndex?: number;
  vertexIndex?: number;
  path?: string;
}

export interface CountryRiskEntry {
  countryCode: string;
  riskTier: EukrRiskTier;
  checkRatePercent: 1 | 3 | 9;
  simplifiedDueDiligenceEligible: boolean;
  featureCount: number;
}

export interface GeoJsonValidationResult {
  recordType: 'geojson-validation';
  name: string;
  isValid: boolean;
  billable: boolean;
  variantChecked: 'TypeI' | 'TypeII';
  featureCount: number;
  byteSize: number;
  errorCount: number;
  warningCount: number;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  geometryTypes: string[];
  countryRiskSummary: CountryRiskEntry[];
  totalComputedHectares: number;
  autoFixed: boolean;
  fixedIsValid: boolean | null;
  fixedKvKey: string | null;
  fixedGeoJson: Record<string, unknown> | null;
  verdictReason: string;
}

export interface CnCodeCheckResult {
  recordType: 'annex1-cn-check';
  name: string;
  isValid: boolean;
  billable: boolean;
  cnCode: string;
  normalizedDigits: string;
  inScope: boolean;
  scopeStatus: 'IN_SCOPE' | 'ADDED_2027' | 'REMOVED' | 'EXCLUDED' | 'OUT_OF_SCOPE' | 'INVALID_CODE';
  commodity: EudrCommodity | null;
  matchedEntryCode: string | null;
  isExCode: boolean;
  applicableFrom: string | null;
  ddsRequired: boolean;
  subjectToEutrNoDeferral: boolean;
  producerCountryRisk: CountryRiskEntry | null;
  exclusionsApplied: string[];
  verdictReason: string;
}
