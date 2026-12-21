export type DeltaChangeType = 'new' | 'updated' | 'snapshot';

export interface CtisInput {
  query?: string;
  sponsor?: string;
  condition?: string;
  countries?: string[];
  statusCodes?: number[];
  decisionDateFrom?: string;
  decisionDateTo?: string;
  ctNumbers?: string[];
  includeFullDetails?: boolean;
  maxResults?: number;
  onlyNewOrChanged?: boolean;
  seenIds?: string[];
  stateStoreName?: string;
  stateRecordName?: string;
  stateKey?: string;
}

export interface NormalizedSponsorOrg {
  name: string;
  type: string | null;
  businessKey: string | null;
  primary: boolean;
}

export interface NormalizedCountryStatus {
  country: string;
  statusCode: number | null;
  statusLabel: string | null;
  decisionDate: string | null;
  recruitmentStarted: boolean | null;
}

export interface NormalizedProductSummary {
  name: string;
  activeSubstance: string | null;
  pharmaceuticalForm: string | null;
  orphanDrug: boolean;
}

export interface NormalizedCtisTrial {
  ctNumber: string;
  ctStatus: number | null;
  ctStatusLabel: string | null;
  shortTitle: string | null;
  publicTitle: string | null;
  fullTitle: string | null;
  conditions: string[];
  therapeuticAreas: string[];
  trialPhase: string | null;
  sponsor: string | null;
  sponsorType: string | null;
  sponsorOrgs: NormalizedSponsorOrg[];
  countries: NormalizedCountryStatus[];
  totalNumberEnrolled: number | string | null;
  decisionDateOverall: string | null;
  lastUpdated: string | null;
  lastPublicationUpdate: string | null;
  resultsFirstReceived: string | null;
  nctNumber: string | null;
  whoUniversalTrialNumber: string | null;
  eudraCtNumber: string | null;
  products: NormalizedProductSummary[];
  ctisUrl: string;
  changeType?: DeltaChangeType;
  changedFields?: string[];
}

export interface CtisSearchOutcome {
  items: NormalizedCtisTrial[];
  fetchedRawCount: number;
  filteredOutCount: number;
  skippedNotFoundCount: number;
  hadPartialFetchError: boolean;
  warnings: string[];
}
