export type EdiMode = 'auto' | 'parse' | 'validate' | 'generate';
export type EdiStandard = 'X12' | 'EDIFACT' | 'UNKNOWN';

export interface EdiDocumentInput {
  name?: string;
  mode?: EdiMode;
  ediText?: string;
  generatePayload?: EdiGeneratePayload;
}

export interface EdiInput {
  mode?: EdiMode;
  ediText?: string;
  generatePayload?: EdiGeneratePayload;
  documents?: Array<string | EdiDocumentInput>;
  includeRawSegments?: boolean;
}

export interface EdiGenerateLineItem {
  lineNumber?: string | number;
  quantity: number;
  unit?: string;
  unitPrice?: number;
  sku?: string;
  gtin?: string;
  description?: string;
  ackStatus?: string;
}

export interface EdiGeneratePayload {
  standard: 'X12' | 'EDIFACT';
  transactionSet: string;
  senderId?: string;
  receiverId?: string;
  senderQualifier?: string;
  receiverQualifier?: string;
  interchangeControlNumber?: string;
  groupControlNumber?: string;
  transactionControlNumber?: string;
  documentNumber?: string;
  documentDate?: string;
  currency?: string;
  purposeCode?: string;
  buyerName?: string;
  buyerId?: string;
  sellerName?: string;
  sellerId?: string;
  shipDate?: string;
  ackGroupCode?: string;
  ackOriginalSet?: string;
  ackOriginalControl?: string;
  ackStatus?: 'A' | 'R' | 'E';
  totalAmount?: number;
  items?: EdiGenerateLineItem[];
}

export interface ParsedSegment {
  tag: string;
  elements: string[];
  raw: string;
}

export interface EdiResultRecord {
  name: string;
  mode: EdiMode;
  standard: EdiStandard;
  transactionSet: string | null;
  status:
    | 'PROCESSED'
    | 'GENERATED'
    | 'VALIDATION_FAILED'
    | 'REJECTED_HIPAA_PHI_BLOCKED'
    | 'UNSUPPORTED_OR_EMPTY';
  billable: boolean;
  isValid: boolean;
  errorCount: number;
  warningCount: number;
  errors: string[];
  warnings: string[];
  interchangeControlNumber: string | null;
  senderId: string | null;
  receiverId: string | null;
  segmentCount: number;
  summary: Record<string, unknown> | null;
  generatedEdi: string | null;
  segments: ParsedSegment[] | null;
}
