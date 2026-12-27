import type { CanonicalField, PersistedState } from "../types";

export const STATE_KEY = "sheetbridge_mvp_state_v1";
export const ALIAS_KEY = "sheetbridge_alias_memory_v1";

export const EMPTY_STATE: PersistedState = {
  version: 1,
  filename: "",
  sheetName: "",
  headers: [],
  rawRows: [],
  mappings: [],
  processedRows: [],
  crmRecords: [],
  batches: [],
  auditLogs: [],
  invoiceSeq: 0,
  batchSeq: 0,
};

export function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...EMPTY_STATE,
      ...parsed,
      headers: Array.isArray(parsed.headers) ? parsed.headers : [],
      rawRows: Array.isArray(parsed.rawRows) ? parsed.rawRows : [],
      mappings: Array.isArray(parsed.mappings) ? parsed.mappings : [],
      processedRows: Array.isArray(parsed.processedRows) ? parsed.processedRows : [],
      crmRecords: Array.isArray(parsed.crmRecords) ? parsed.crmRecords : [],
      batches: Array.isArray(parsed.batches) ? parsed.batches : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function saveState(state: PersistedState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors gracefully
  }
}

export function clearPersistedState(): void {
  try {
    localStorage.removeItem(STATE_KEY);
  } catch {
    // ignore
  }
}

export function normalizeAliasKey(header: string): string {
  return (header || "").trim().toLowerCase().replace(/[\s_\-./]+/g, " ").replace(/[^a-z0-9 ]+/g, "").trim();
}

export function loadAliasMemory(): Record<string, CanonicalField> {
  try {
    const raw = localStorage.getItem(ALIAS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CanonicalField>;
  } catch {
    return {};
  }
}

export function saveAlias(header: string, field: CanonicalField): void {
  const key = normalizeAliasKey(header);
  if (!key) return;
  const mem = loadAliasMemory();
  mem[key] = field;
  try {
    localStorage.setItem(ALIAS_KEY, JSON.stringify(mem));
  } catch {
    // ignore
  }
}

export function clearAliasMemory(): void {
  try {
    localStorage.removeItem(ALIAS_KEY);
  } catch {
    // ignore
  }
}
