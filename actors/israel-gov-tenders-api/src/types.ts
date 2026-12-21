export type TenderType = 'office' | 'central' | 'exemptions';

export type DeltaChangeType = 'new' | 'updated' | 'snapshot';

export interface TenderSearchInput {
  query?: string;
  tenderTypes?: TenderType[];
  includeExemptions?: boolean;
  publisher?: string;
  awardeeEntityId?: string;
  activeOnly?: boolean;
  publishedSince?: string;
  minVolumeIls?: number;
  maxResults?: number;
  onlyNew?: boolean;
  seenIds?: string[];
  stateStoreName?: string;
  stateRecordName?: string;
  stateKey?: string;
}

export interface NormalizedAwardee {
  entityName: string;
  entityKind: string | null;
  entityId: string | null;
  volume: number | null;
  executed: number | null;
}

export interface NormalizedTender {
  publicationId: number | string | null;
  tenderId: string | null;
  tenderType: string;
  tenderTypeHe: string | null;
  pageTitle: string;
  description: string | null;
  publisher: string | null;
  publisherUnit: string | null;
  subjects: string[];
  volume: number | null;
  contractVolume: number | null;
  contractExecuted: number | null;
  currency: string | null;
  status: string | null;
  decision: string | null;
  regulation: string | null;
  exemptionReason: string | null;
  approvingLevel: string | null;
  publicationDate: string | null;
  claimDate: string | null;
  startDate: string | null;
  endDate: string | null;
  lastUpdateDate: string | null;
  sourceUrl: string | null;
  budgetKeyUrl: string | null;
  awardees: NormalizedAwardee[];
  changeType?: DeltaChangeType;
}

export interface BudgetKeyRawAwardee {
  entity_name?: string | null;
  entity_kind?: string | null;
  entity_id?: string | null;
  volume?: number | null;
  executed?: number | null;
}

export interface BudgetKeyRawSource {
  publication_id?: number | string | null;
  tender_id?: string | null;
  tender_type?: string | null;
  tender_type_he?: string | null;
  page_title?: string | null;
  description?: string | null;
  publisher?: string | null;
  publisher_unit?: string | null;
  subject_list_keywords?: string[] | null;
  subjects?: string | null;
  volume?: number | null;
  contract_volume?: number | null;
  contract_executed?: number | null;
  source_currency?: string | null;
  status?: string | null;
  decision?: string | null;
  simple_decision?: string | null;
  regulation?: string | null;
  reason?: string | null;
  approving_level?: string | null;
  publication_date?: string | null;
  claim_date?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  last_update_date?: string | null;
  page_url?: string | null;
  'item-url'?: string | null;
  entity_id?: string | null;
  entity_kind?: string | null;
  entity_name?: string | null;
  awardees?: BudgetKeyRawAwardee[] | null;
  // Explicitly present in raw payloads; always stripped during normalization
  contact?: unknown;
  contact_email?: unknown;
}

export interface BudgetKeySearchResponse {
  search_results?: Array<{ source?: BudgetKeyRawSource }>;
  search_counts?: {
    _current?: {
      total_overall?: number;
    };
  };
}

export interface TenderSearchOutcome {
  items: NormalizedTender[];
  fetchedRawCount: number;
  filteredOutCount: number;
  hadPartialFetchError: boolean;
  warnings: string[];
}
