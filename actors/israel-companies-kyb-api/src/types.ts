export type RegistryKind = 'companies' | 'amutot' | 'contractors';

export type DeltaChangeType = 'new' | 'updated' | 'snapshot';

export interface CompaniesRegistryInput {
  registries?: RegistryKind[];
  query?: string;
  entityNumbers?: Array<string | number>;
  companyNumbers?: Array<string | number>;
  activeOnly?: boolean;
  excludeViolating?: boolean;
  includeProperManagementCert?: boolean;
  city?: string;
  latestFirst?: boolean;
  maxResults?: number;
  onlyNew?: boolean;
  seenIds?: string[];
  stateStoreName?: string;
  stateRecordName?: string;
  stateKey?: string;
}

export interface CompanyDetails {
  corporationType: string | null;
  isGovernmentCompany: boolean;
  lastAnnualReportYear: number | null;
  purpose: string | null;
}

export interface AmutaDetails {
  primaryCategory: string | null;
  secondaryCategory: string | null;
  statusUpdatedAt: string | null;
  lastFinancialReportYear: number | null;
  revenueIls: number | null;
  expensesIls: number | null;
  volunteersCount: number | null;
  employeesCount: number | null;
  membersCount: number | null;
  activityRegions: string | null;
  goals: string | null;
  properManagementStatus: string | null;
  properManagementYear: number | null;
}

export interface ContractorBranchSummary {
  branchCode: string | null;
  branchDescription: string | null;
  group: string | null;
  classificationTier: string | null;
  classificationDate: string | null;
  financialScopeLimit: string | null;
  note: string | null;
}

export interface ContractorDetails {
  contractorLicenseNumber: string;
  corporateEntityNumber: string | null;
  branchCode: string | null;
  branchDescription: string | null;
  group: string | null;
  classificationTier: string | null;
  classificationDate: string | null;
  financialScopeLimit: string | null;
  recognizedContractorStatus: string | null;
  note: string | null;
  branches?: ContractorBranchSummary[];
}

export interface NormalizedIsraeliEntity {
  registry: RegistryKind;
  entityNumber: string;
  companyNumber: string | null;
  nameHe: string;
  nameEn: string | null;
  status: string | null;
  isActive: boolean;
  isViolating: boolean;
  registrationDate: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  companyDetails: CompanyDetails | null;
  amutaDetails: AmutaDetails | null;
  contractorDetails: ContractorDetails | null;
  changeType?: DeltaChangeType;
}

export interface CkanDatastoreResponse {
  success?: boolean;
  result?: {
    records?: Array<Record<string, unknown>>;
    total?: number;
  };
}

export interface KybSearchOutcome {
  items: NormalizedIsraeliEntity[];
  fetchedRawCount: number;
  filteredOutCount: number;
  hadPartialFetchError: boolean;
  warnings: string[];
}
