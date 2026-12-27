export type EntityType = "contacts" | "companies" | "deals";
export type DuplicatePolicy = "update" | "skip" | "create";
export type NavTab = "dashboard" | "import" | "duplicates" | "contacts" | "companies" | "deals" | "templates" | "history" | "integrations";

export interface FieldDefinition {
  key: string;
  label: string;
  type: string;
  required: boolean;
  group: string;
  hint?: string;
}

export interface CurrencyTotal {
  currency: string;
  deal_count?: number;
  total_value?: number;
  total?: number;
}

export interface CrmStats {
  contacts: number;
  companies: number;
  deals: number;
  imports: number;
  duplicates: number;
  pipeline_by_currency: CurrencyTotal[];
  deals_by_stage: Record<string, number>;
}

export interface AppMeta {
  fields: Record<EntityType, FieldDefinition[]>;
  deal_stages: string[];
  lead_statuses: string[];
  currencies: string[];
  stats: CrmStats;
}

export interface CleanOptions {
  trim_whitespace: boolean;
  normalize_email: boolean;
  title_case_names: boolean;
  normalize_phone: boolean;
  split_full_name: boolean;
  default_currency: string;
}

export interface AutoMapResponse {
  mapping: Record<string, string>;
  confidence: Record<string, number>;
  matched_count: number;
  total_columns: number;
}

export interface CellDiff {
  field: string;
  before: string;
  after: string;
  reason: string;
}

export interface FieldSuggestion {
  field: string;
  current: string;
  suggested: string;
  reason: string;
}

export interface DataQuality {
  score: number;
  grade: "A" | "B" | "C" | "D";
  validity: number;
  uniqueness: number;
  completeness: number;
  auto_fixable: number;
}

export interface PreviewRow {
  row_index: number;
  data: Record<string, unknown>;
  status: "new" | "update" | "skip" | "error" | "ignored";
  errors: string[];
  cleaning_notes: string[];
  diffs: CellDiff[];
  suggestions: FieldSuggestion[];
  existing_id: number | null;
  in_file_dup_of: number | null;
  fuzzy_match_reason?: string | null;
  fuzzy_match_row?: number | null;
  fuzzy_existing_id?: number | null;
}

export interface PreviewSummary {
  total: number;
  valid_new: number;
  valid_update: number;
  duplicates: number;
  fuzzy_duplicates?: number;
  skipped: number;
  errors: number;
  ignored: number;
}

export interface ValidateImportResponse {
  rows: PreviewRow[];
  summary: PreviewSummary;
  quality: DataQuality;
}

export interface WebhookConfig {
  id: number;
  name: string;
  url: string;
  has_secret: boolean;
  enabled: boolean;
  auto_push_on_import: boolean;
  events: string[];
  created_at: string;
  updated_at: string;
}

export interface WebhookDelivery {
  id: number;
  webhook_id: number | null;
  webhook_name: string;
  url: string;
  event_type: string;
  status_code: number | null;
  latency_ms: number | null;
  success: boolean;
  response_preview: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ImportBatch {
  id: number;
  filename: string;
  sheet_name: string;
  entity_type: EntityType;
  duplicate_policy: DuplicatePolicy;
  total_rows: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  failed_count: number;
  status: "completed" | "completed_with_errors" | "failed" | "rolled_back";
  mapping: Record<string, string>;
  errors: Array<{ row_index: number; errors: string[]; data: Record<string, unknown> }>;
  webhook_deliveries?: WebhookDelivery[];
  created_at: string;
  rolled_back_at: string | null;
}

export interface MappingTemplate {
  id: number;
  name: string;
  entity_type: EntityType;
  mapping: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  job_title: string;
  company_id: number | null;
  company_name: string;
  lead_status: string;
  source: string;
  city: string;
  country: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Company {
  id: number;
  name: string;
  domain: string;
  industry: string;
  size: string;
  phone: string;
  email: string;
  city: string;
  country: string;
  owner: string;
  notes: string;
  contact_count: number;
  deal_count: number;
  deal_totals: CurrencyTotal[];
  created_at: string;
  updated_at: string;
}

export interface Deal {
  id: number;
  title: string;
  company_id: number | null;
  company_name: string;
  contact_id: number | null;
  contact_email: string;
  value: number;
  currency: string;
  stage: string;
  close_date: string;
  owner: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ParsedSheetData {
  filename: string;
  sheetName: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface SampleDataset {
  filename: string;
  sheet_name: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface DashboardData {
  stats: CrmStats;
  lead_breakdown: Array<{ status: string; count: number }>;
  stage_funnel: Array<{ stage: string; count: number }>;
  duplicate_count: number;
  health_score: number;
  roi: {
    hours_saved: number;
    errors_prevented: number;
    velocity: Array<{ batch: string; rows: number; failed: number }>;
  };
  top_companies: Array<{
    id: number;
    name: string;
    domain: string;
    industry: string;
    contact_count: number;
    deal_count: number;
  }>;
  recent_imports: Array<{
    id: number;
    filename: string;
    entity_type: EntityType;
    total_rows: number;
    created_count: number;
    updated_count: number;
    skipped_count: number;
    failed_count: number;
    status: ImportBatch["status"];
    created_at: string;
  }>;
  import_metrics: {
    total_processed: number;
    total_succeeded: number;
    total_failed: number;
    success_rate: number;
    domains_enriched: number;
    templates_count: number;
    webhooks_count: number;
  };
}

export interface GlobalSearchResponse {
  contacts: Array<{
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    company_name: string;
    lead_status: string;
  }>;
  companies: Array<{ id: number; name: string; domain: string; industry: string }>;
  deals: Array<{
    id: number;
    title: string;
    company_name: string;
    value: number;
    currency: string;
    stage: string;
  }>;
}

export interface ContactDetailResponse {
  contact: Contact;
  company: Company | null;
  deals: Deal[];
}

export interface CompanyDetailResponse {
  company: Company;
  contacts: Contact[];
  deals: Deal[];
  deal_totals: CurrencyTotal[];
}

export type DrawerTarget =
  | { type: "contact"; id: number }
  | { type: "company"; id: number }
  | null;

export interface DuplicatePair {
  pair_id: string;
  entity_type: "contacts" | "companies";
  confidence: number;
  reasons: string[];
  record_a: Record<string, unknown>;
  record_b: Record<string, unknown>;
}

export interface DuplicatesResponse {
  contacts: DuplicatePair[];
  companies: DuplicatePair[];
  total: number;
}
