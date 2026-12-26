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

export type OperatorRole =
  | 'operator'
  | 'micro_small_primary_operator'
  | 'downstream_operator'
  | 'trader';

export type SubmissionType =
  | 'FULL_DDS'
  | 'SIMPLIFIED_DECLARATION'
  | 'NONE_DOWNSTREAM_EXEMPT'
  | 'NONE_OUT_OF_SCOPE';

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
  operatorRole?: OperatorRole;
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
  operatorRole?: OperatorRole;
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

export interface CoordinateDiffEntry {
  featureIndex: number;
  productionPlace: string | null;
  ringIndex: number | null;
  vertexIndex: number | null;
  reason:
    | 'SWAPPED_LAT_LON'
    | 'ROUNDED_6_DECIMALS'
    | 'STRIPPED_ALTITUDE'
    | 'DUPLICATE_VERTEX_REMOVED'
    | 'COLLINEAR_VERTEX_SIMPLIFIED'
    | 'RING_CLOSED';
  before: number[] | null;
  after: number[] | null;
}

export interface AutoFixPropertyChange {
  featureIndex: number;
  key: string;
  action: 'RENAMED' | 'NORMALIZED' | 'INFERRED' | 'DROPPED';
  before: unknown;
  after: unknown;
}

export interface AutoFixSummary {
  geometryModified: boolean;
  propertiesModified: boolean;
  coordinatesSwappedCount: number;
  coordinatesRoundedCount: number;
  altitudesStrippedCount: number;
  duplicateVerticesRemovedCount: number;
  collinearVerticesSimplifiedCount: number;
  ringsClosedCount: number;
  propertyChanges: AutoFixPropertyChange[];
  totalCoordinateDiffs: number;
  coordinateDiffsTruncated: boolean;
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
  originalSha256: string | null;
  originalKvKey: string | null;
  autoFixed: boolean;
  fixedIsValid: boolean | null;
  fixedKvKey: string | null;
  fixedSha256: string | null;
  fixedGeoJson: Record<string, unknown> | null;
  autoFixSummary: AutoFixSummary | null;
  coordinateDiffs: CoordinateDiffEntry[] | null;
  informationSystemNotes: string[];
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
  scopeStatus:
    | 'IN_SCOPE'
    | 'ADDED_2027'
    | 'PARTIAL_HEADING_MATCH'
    | 'REMOVED'
    | 'EXCLUDED'
    | 'OUT_OF_SCOPE'
    | 'INVALID_CODE';
  commodity: EudrCommodity | null;
  matchedEntryCode: string | null;
  isExCode: boolean;
  applicableFrom: string | null;
  operatorRole: OperatorRole;
  submissionType: SubmissionType;
  ddsRequired: boolean;
  geolocationOptionalPostalAddressAllowed: boolean;
  subjectToEutrNoDeferral: boolean;
  producerCountryRisk: CountryRiskEntry | null;
  candidateSubheadings: string[];
  exclusionsApplied: string[];
  informationSystemNotes: string[];
  verdictReason: string;
}
