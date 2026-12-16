export type TenderType = 'office' | 'central' | 'exemptions';

export interface TenderSearchInput {
  query?: string;
  tenderTypes?: TenderType[];
  publisher?: string;
  activeOnly?: boolean;
  publishedSince?: string;
  minVolumeIls?: number;
  maxResults?: number;
}

export interface NormalizedAwardee {
  entityName: string;
  entityKind: string | null;
  entityId: string | null;
  volume: number | null;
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
  currency: string | null;
  status: string | null;
  decision: string | null;
  publicationDate: string | null;
  claimDate: string | null;
  startDate: string | null;
  endDate: string | null;
  sourceUrl: string | null;
  budgetKeyUrl: string | null;
  awardees: NormalizedAwardee[];
}

export interface BudgetKeyRawAwardee {
  entity_name?: string | null;
  entity_kind?: string | null;
  entity_id?: string | null;
  volume?: number | null;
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
  source_currency?: string | null;
  status?: string | null;
  decision?: string | null;
  simple_decision?: string | null;
  publication_date?: string | null;
  claim_date?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  page_url?: string | null;
  'item-url'?: string | null;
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
