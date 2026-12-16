export interface SecFilingsInput {
  tickers: string[];
  forms?: string[];
  filedSince?: string;
  includeFinancialHighlights?: boolean;
  maxFilingsPerTicker?: number;
}

export interface FinancialMetricSnapshot {
  value: number;
  unit: string;
  endDate: string | null;
  form: string | null;
  fiscalYear: number | null;
  fiscalPeriod: string | null;
}

export interface FinancialHighlights {
  revenues: FinancialMetricSnapshot | null;
  netIncome: FinancialMetricSnapshot | null;
  assets: FinancialMetricSnapshot | null;
  cash: FinancialMetricSnapshot | null;
  dilutedEps: FinancialMetricSnapshot | null;
}

export interface NormalizedSecFiling {
  ticker: string;
  cik: string;
  companyName: string;
  sic: string | null;
  sicDescription: string | null;
  exchanges: string[];
  form: string;
  filingDate: string;
  reportDate: string | null;
  accessionNumber: string;
  primaryDocument: string | null;
  primaryDocDescription: string | null;
  filingUrl: string;
  financialHighlights?: FinancialHighlights | null;
}
