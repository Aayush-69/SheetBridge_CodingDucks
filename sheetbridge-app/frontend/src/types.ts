export type TabId = "upload" | "gate" | "crm";

export type CanonicalField =
  | "full_name"
  | "email"
  | "phone"
  | "company"
  | "city"
  | "deal_value_inr"
  | "invoice_amount_inr"
  | "invoice_date"
  | "gstin"
  | "notes";

export type RiskStatus = "Safe" | "Review" | "Block";
export type ApprovalState = "Pending" | "Approved" | "Synced" | "Rejected";
export type DuplicateResolution = "merge" | "keep_new" | "skip";

export type IssueCode =
  | "DUPLICATE EMAIL"
  | "INVALID PHONE"
  | "GST MISMATCH (18%)"
  | "MISSING FIELD"
  | "NEGATIVE AMOUNT"
  | "DATE FIXED"
  | "INVALID EMAIL"
  | "CASE/SPACE FIXED";

export type AuditAction =
  | "UPLOADED"
  | "CLEANED"
  | "DUPLICATE_BLOCKED"
  | "APPROVED"
  | "REJECTED"
  | "SYNCED"
  | "BATCH_UNDONE";

export interface FieldMeta {
  key: CanonicalField;
  label: string;
  required: boolean;
}

export interface HeaderMapping {
  sourceHeader: string;
  targetField: CanonicalField | "";
  confidence: number;
  remembered: boolean;
}

export interface RawRowData {
  rowNumber: number;
  raw: Record<string, string>;
}

export interface FieldDiff {
  field: CanonicalField;
  label: string;
  raw: string;
  cleaned: string;
  changed: boolean;
  reason?: string;
}

export interface ProcessedRow {
  id: string;
  rowNumber: number;
  raw: Record<CanonicalField, string>;
  cleaned: {
    full_name: string;
    email: string;
    phone: string;
    company: string;
    city: string;
    deal_value_inr: number;
    invoice_amount_inr: number;
    expected_invoice_inr: number;
    gst_amount_inr: number;
    invoice_date: string;
    gstin: string;
    notes: string;
  };
  diffs: FieldDiff[];
  issues: IssueCode[];
  issueDetails: string[];
  riskScore: number; // 0 (clean) to 100 (blocked)
  riskStatus: RiskStatus;
  approvalState: ApprovalState;
  duplicateOfRow?: number;
  duplicateResolution?: DuplicateResolution;
  rejectionReason?: string;
  syncedBatchId?: string;
  invoiceNumber?: string;
}

export interface CrmRecord {
  email: string; // normalized lowercase primary key for idempotency
  full_name: string;
  phone: string;
  company: string;
  city: string;
  gstin: string;
  deal_value_inr: number;
  gst_amount_inr: number;
  invoice_amount_inr: number;
  invoice_date: string;
  invoice_number: string;
  notes: string;
  batch_id: string;
  sync_count: number;
  last_synced_at: string;
  source_row_id: string;
}

export interface BatchSnapshotItem {
  email: string;
  action: "created" | "updated";
  previousRecord: CrmRecord | null;
  rowId: string;
  previousApprovalState: ApprovalState;
  previousInvoiceNumber?: string;
  previousBatchId?: string;
}

export interface SyncBatch {
  batch_id: string;
  created_count: number;
  updated_count: number;
  total_value_inr: number;
  timestamp: string;
  undone: boolean;
  undone_at?: string;
  snapshots: BatchSnapshotItem[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditAction;
  message: string;
  batch_id?: string;
  row_id?: string;
  email?: string;
}

export interface PersistedState {
  version: number;
  filename: string;
  sheetName: string;
  headers: string[];
  rawRows: RawRowData[];
  mappings: HeaderMapping[];
  processedRows: ProcessedRow[];
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
  invoiceSeq: number;
  batchSeq: number;
}
