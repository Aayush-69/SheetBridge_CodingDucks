import type {
  AppMeta,
  AutoMapResponse,
  CleanOptions,
  Company,
  CompanyDetailResponse,
  Contact,
  ContactDetailResponse,
  CrmStats,
  CurrencyTotal,
  DashboardData,
  Deal,
  DuplicatePolicy,
  DuplicatesResponse,
  EntityType,
  GlobalSearchResponse,
  ImportBatch,
  MappingTemplate,
  SampleDataset,
  ValidateImportResponse,
  WebhookConfig,
  WebhookDelivery,
} from "../types";

const API_BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // keep fallback message
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMeta: () => request<AppMeta>("/meta"),
  getStats: () => request<CrmStats>("/crm/stats"),
  getDashboard: () => request<DashboardData>("/crm/dashboard"),
  globalSearch: (q: string) =>
    request<GlobalSearchResponse>(`/crm/search?q=${encodeURIComponent(q)}`),
  getContactDetail: (id: number) => request<ContactDetailResponse>(`/crm/contacts/${id}/detail`),
  getCompanyDetail: (id: number) => request<CompanyDetailResponse>(`/crm/companies/${id}/detail`),
  getSample: (entityType: EntityType) => request<SampleDataset>(`/sample/${entityType}`),
  seedShowcase: () => request<{ ok: boolean; stats: CrmStats }>("/workspace/seed-showcase", { method: "POST" }),
  resetWorkspace: () => request<{ ok: boolean; stats: CrmStats }>("/workspace/reset", { method: "POST" }),

  // AI Note Parser
  parseText: (entity_type: EntityType, text: string) =>
    request<SampleDataset & { parsed_count: number }>("/imports/parse-text", {
      method: "POST",
      body: JSON.stringify({ entity_type, text }),
    }),

  // Duplicate Merge Studio
  listDuplicates: () => request<DuplicatesResponse>("/crm/duplicates"),
  mergeDuplicates: (payload: {
    entity_type: "contacts" | "companies";
    primary_id: number;
    secondary_id: number;
    field_values: Record<string, unknown>;
  }) =>
    request<{ merged: Record<string, unknown>; removed_id: number; deals_moved?: number; contacts_moved?: number; stats: CrmStats }>(
      "/crm/duplicates/merge",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  // Importer
  autoMap: (entity_type: EntityType, headers: string[], sample_rows: Record<string, unknown>[]) =>
    request<AutoMapResponse>("/imports/auto-map", {
      method: "POST",
      body: JSON.stringify({ entity_type, headers, sample_rows }),
    }),

  validateImport: (payload: {
    entity_type: EntityType;
    rows: Record<string, unknown>[];
    mapping: Record<string, string>;
    duplicate_policy: DuplicatePolicy;
    clean_options: CleanOptions;
    ignored_rows?: number[];
  }) =>
    request<ValidateImportResponse>("/imports/validate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  commitImport: (payload: {
    filename: string;
    sheet_name: string;
    entity_type: EntityType;
    rows: Record<string, unknown>[];
    mapping: Record<string, string>;
    duplicate_policy: DuplicatePolicy;
    clean_options: CleanOptions;
    skip_invalid: boolean;
    ignored_rows?: number[];
  }) =>
    request<{ batch: ImportBatch; stats: CrmStats }>("/imports/commit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listBatches: () => request<{ batches: ImportBatch[] }>("/imports"),
  rollbackBatch: (batchId: number) =>
    request<{ batch: ImportBatch; deleted: number; restored: number; already_rolled_back: boolean; stats: CrmStats }>(
      `/imports/${batchId}/rollback`,
      { method: "POST" }
    ),
  errorCsvUrl: (batchId: number) => `${API_BASE}/imports/${batchId}/errors.csv`,

  // Templates
  listTemplates: (entityType?: EntityType) =>
    request<{ templates: MappingTemplate[] }>(
      entityType ? `/templates?entity_type=${encodeURIComponent(entityType)}` : "/templates"
    ),
  createTemplate: (payload: { name: string; entity_type: EntityType; mapping: Record<string, string> }) =>
    request<MappingTemplate>("/templates", { method: "POST", body: JSON.stringify(payload) }),
  updateTemplate: (id: number, payload: { name?: string; mapping?: Record<string, string> }) =>
    request<MappingTemplate>(`/templates/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteTemplate: (id: number) => request<{ deleted: boolean }>(`/templates/${id}`, { method: "DELETE" }),

  // CRM: Contacts
  listContacts: (q = "") =>
    request<{ contacts: Contact[] }>(`/crm/contacts${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createContact: (payload: Partial<Contact>) =>
    request<Contact>("/crm/contacts", { method: "POST", body: JSON.stringify(payload) }),
  updateContact: (id: number, payload: Partial<Contact>) =>
    request<Contact>(`/crm/contacts/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteContact: (id: number) => request<{ deleted: boolean }>(`/crm/contacts/${id}`, { method: "DELETE" }),

  // CRM: Companies
  listCompanies: (q = "") =>
    request<{ companies: Company[] }>(`/crm/companies${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createCompany: (payload: Partial<Company>) =>
    request<Company>("/crm/companies", { method: "POST", body: JSON.stringify(payload) }),
  updateCompany: (id: number, payload: Partial<Company>) =>
    request<Company>(`/crm/companies/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteCompany: (id: number) => request<{ deleted: boolean }>(`/crm/companies/${id}`, { method: "DELETE" }),

  // CRM: Deals
  listDeals: (q = "", stage = "") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (stage) params.set("stage", stage);
    const qs = params.toString();
    return request<{ deals: Deal[]; totals_by_currency: CurrencyTotal[] }>(`/crm/deals${qs ? `?${qs}` : ""}`);
  },
  createDeal: (payload: Partial<Deal>) =>
    request<Deal>("/crm/deals", { method: "POST", body: JSON.stringify(payload) }),
  updateDeal: (id: number, payload: Partial<Deal>) =>
    request<Deal>(`/crm/deals/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteDeal: (id: number) => request<{ deleted: boolean }>(`/crm/deals/${id}`, { method: "DELETE" }),

  // Integrations (Webhooks)
  listWebhooks: () =>
    request<{ webhooks: WebhookConfig[]; deliveries: WebhookDelivery[] }>("/integrations/webhooks"),
  createWebhook: (payload: {
    name: string;
    url: string;
    secret?: string;
    enabled?: boolean;
    auto_push_on_import?: boolean;
    events?: string[];
  }) => request<WebhookConfig>("/integrations/webhooks", { method: "POST", body: JSON.stringify(payload) }),
  updateWebhook: (id: number, payload: Partial<WebhookConfig> & { secret?: string }) =>
    request<WebhookConfig>(`/integrations/webhooks/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteWebhook: (id: number) =>
    request<{ deleted: boolean }>(`/integrations/webhooks/${id}`, { method: "DELETE" }),
  testWebhook: (id: number) =>
    request<WebhookDelivery>(`/integrations/webhooks/${id}/test`, { method: "POST" }),
};
