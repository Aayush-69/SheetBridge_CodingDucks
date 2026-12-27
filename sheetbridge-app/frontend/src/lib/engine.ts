import type {
  AuditAction,
  AuditLogEntry,
  BatchSnapshotItem,
  CanonicalField,
  CrmRecord,
  FieldDiff,
  HeaderMapping,
  IssueCode,
  ProcessedRow,
  RawRowData,
  RiskStatus,
  SyncBatch,
} from "../types";
import { FIELD_LABEL_MAP } from "./mapper";
import { makeBatchId, makeInvoiceNumber, nowIso } from "./format";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

function collapseSpaces(val: string): string {
  return (val || "").replace(/\s+/g, " ").trim();
}

function titleCase(val: string): string {
  return collapseSpaces(val)
    .split(" ")
    .filter(Boolean)
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

function parseMoneyINR(raw: string): number {
  const s = (raw || "").replace(/[₹,\s]|INR|Rs\.?/gi, "").trim();
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** Normalize phone to +91-XXXXX-XXXXX when 10 digits or 91+10 digits */
function normalizeIndianPhone(raw: string): { value: string; valid: boolean } {
  const trimmed = collapseSpaces(raw);
  if (!trimmed) return { value: "", valid: true }; // optional
  const digits = trimmed.replace(/\D/g, "");
  let core = digits;
  if (digits.length === 12 && digits.startsWith("91")) {
    core = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    core = digits.slice(1);
  }
  if (core.length === 10 && /^[6-9]/.test(core)) {
    return { value: `+91-${core.slice(0, 5)}-${core.slice(5)}`, valid: true };
  }
  if (digits.length >= 10 && digits.length <= 13) {
    return { value: trimmed, valid: true };
  }
  return { value: trimmed, valid: false };
}

/** Normalize YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or Excel serial to YYYY-MM-DD */
function normalizeDate(raw: string): { value: string; fixed: boolean } {
  const s = collapseSpaces(raw);
  if (!s) return { value: "", fixed: false };
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { value: s, fixed: false };

  // DD/MM/YYYY or DD-MM-YYYY
  const m = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const yr = Number(m[3]);
    let dy = a;
    let mo = b;
    if (b > 12 && a <= 12) {
      mo = a;
      dy = b;
    }
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return {
        value: `${yr}-${String(mo).padStart(2, "0")}-${String(dy).padStart(2, "0")}`,
        fixed: true,
      };
    }
  }

  // Excel serial number (e.g. 46032)
  if (/^\d{5}$/.test(s)) {
    const serial = Number(s);
    if (serial >= 25000 && serial <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return { value: dt.toISOString().slice(0, 10), fixed: true };
    }
  }

  return { value: s, fixed: false };
}

export function createAudit(
  action: AuditAction,
  message: string,
  extra?: { batch_id?: string; row_id?: string; email?: string }
): AuditLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowIso(),
    action,
    message,
    ...extra,
  };
}

/**
 * Core cleaning + validation + risk scoring pipeline.
 * Produces side-by-side Raw vs Cleaned diffs without silently hiding mutations.
 */
export function processMappedRows(
  rawRows: RawRowData[],
  mappings: HeaderMapping[],
  existingById?: Map<string, ProcessedRow>
): ProcessedRow[] {
  const fieldToSource: Partial<Record<CanonicalField, string>> = {};
  for (const m of mappings) {
    if (m.targetField && !fieldToSource[m.targetField]) {
      fieldToSource[m.targetField] = m.sourceHeader;
    }
  }

  const seenEmails = new Map<string, number>(); // lowercase email -> first rowNumber
  const output: ProcessedRow[] = [];

  for (const rr of rawRows) {
    const rowId = `row-${rr.rowNumber}`;
    const prev = existingById?.get(rowId);

    const rawCanonical: Record<CanonicalField, string> = {
      full_name: rr.raw[fieldToSource.full_name || ""] ?? "",
      email: rr.raw[fieldToSource.email || ""] ?? "",
      phone: rr.raw[fieldToSource.phone || ""] ?? "",
      company: rr.raw[fieldToSource.company || ""] ?? "",
      city: rr.raw[fieldToSource.city || ""] ?? "",
      deal_value_inr: rr.raw[fieldToSource.deal_value_inr || ""] ?? "",
      invoice_amount_inr: rr.raw[fieldToSource.invoice_amount_inr || ""] ?? "",
      invoice_date: rr.raw[fieldToSource.invoice_date || ""] ?? "",
      gstin: rr.raw[fieldToSource.gstin || ""] ?? "",
      notes: rr.raw[fieldToSource.notes || ""] ?? "",
    };

    const issues = new Set<IssueCode>();
    const issueDetails: string[] = [];
    const diffs: FieldDiff[] = [];
    let riskScore = 0;

    // 1. Clean Name
    const cleanName = titleCase(rawCanonical.full_name);
    const nameChanged = cleanName !== rawCanonical.full_name;
    if (nameChanged && rawCanonical.full_name.trim()) {
      issues.add("CASE/SPACE FIXED");
    }
    diffs.push({
      field: "full_name",
      label: FIELD_LABEL_MAP.full_name,
      raw: rawCanonical.full_name,
      cleaned: cleanName,
      changed: nameChanged,
      reason: nameChanged ? "Trimmed & title-cased" : undefined,
    });
    if (!cleanName) {
      issues.add("MISSING FIELD");
      issueDetails.push("Missing full name");
      riskScore += 45;
    }

    // 2. Clean Email
    const cleanEmail = collapseSpaces(rawCanonical.email).toLowerCase();
    const emailChanged = cleanEmail !== rawCanonical.email;
    if (emailChanged && rawCanonical.email.trim()) {
      issues.add("CASE/SPACE FIXED");
    }
    diffs.push({
      field: "email",
      label: FIELD_LABEL_MAP.email,
      raw: rawCanonical.email,
      cleaned: cleanEmail,
      changed: emailChanged,
      reason: emailChanged ? "Lowercased & trimmed" : undefined,
    });
    let duplicateOfRow: number | undefined;
    if (!cleanEmail) {
      issues.add("MISSING FIELD");
      issueDetails.push("Missing email address");
      riskScore += 55;
    } else if (!EMAIL_RE.test(cleanEmail) || cleanEmail.includes("..") || cleanEmail.split("@").length !== 2) {
      issues.add("INVALID EMAIL");
      issueDetails.push(`Invalid email format: '${cleanEmail}'`);
      riskScore += 55;
    } else {
      const firstRow = seenEmails.get(cleanEmail);
      if (firstRow !== undefined) {
        duplicateOfRow = firstRow;
        issues.add("DUPLICATE EMAIL");
        issueDetails.push(`Duplicate of Row #${firstRow} (${cleanEmail})`);
        riskScore += 60;
      } else {
        seenEmails.set(cleanEmail, rr.rowNumber);
      }
    }

    // 3. Clean Phone
    const phRes = normalizeIndianPhone(rawCanonical.phone);
    diffs.push({
      field: "phone",
      label: FIELD_LABEL_MAP.phone,
      raw: rawCanonical.phone,
      cleaned: phRes.value,
      changed: phRes.value !== rawCanonical.phone,
      reason: phRes.value !== rawCanonical.phone ? "Normalized to +91 format" : undefined,
    });
    if (!phRes.valid) {
      issues.add("INVALID PHONE");
      issueDetails.push(`Phone looks incomplete: '${rawCanonical.phone}'`);
      riskScore += 28;
    }

    // 4. Company & City
    const cleanCompany = collapseSpaces(rawCanonical.company);
    const cleanCity = titleCase(rawCanonical.city);
    if (cleanCity !== rawCanonical.city && rawCanonical.city.trim()) {
      issues.add("CASE/SPACE FIXED");
    }
    diffs.push({
      field: "company",
      label: FIELD_LABEL_MAP.company,
      raw: rawCanonical.company,
      cleaned: cleanCompany,
      changed: cleanCompany !== rawCanonical.company,
    });
    diffs.push({
      field: "city",
      label: FIELD_LABEL_MAP.city,
      raw: rawCanonical.city,
      cleaned: cleanCity,
      changed: cleanCity !== rawCanonical.city,
      reason: cleanCity !== rawCanonical.city ? "Trimmed & formatted" : undefined,
    });

    // 5. Money + 18% GST Math Verification
    const rawDealNum = parseMoneyINR(rawCanonical.deal_value_inr);
    const rawInvNum = parseMoneyINR(rawCanonical.invoice_amount_inr);
    const dealVal = Number.isFinite(rawDealNum) ? rawDealNum : 0;
    const invVal = Number.isFinite(rawInvNum) ? rawInvNum : NaN;
    const expectedInv =
      dealVal > 0 ? Math.round(dealVal * 1.18 * 100) / 100 : Number.isFinite(invVal) ? Math.round(invVal * 100) / 100 : 0;
    const gstAmt =
      dealVal > 0
        ? Math.round(dealVal * 0.18 * 100) / 100
        : Number.isFinite(invVal) && invVal > 0
        ? Math.round((invVal - invVal / 1.18) * 100) / 100
        : 0;

    if (!Number.isFinite(invVal)) {
      issues.add("MISSING FIELD");
      issueDetails.push("Missing invoice amount (INR)");
      riskScore += 55;
    } else if (invVal < 0 || dealVal < 0) {
      issues.add("NEGATIVE AMOUNT");
      issueDetails.push(`Negative amount detected (₹${invVal})`);
      riskScore += 65;
    } else if (dealVal > 0 && Math.abs(invVal - expectedInv) > 2) {
      issues.add("GST MISMATCH (18%)");
      issueDetails.push(
        `Invoice ₹${invVal.toLocaleString("en-IN")} ≠ Deal × 1.18 (₹${expectedInv.toLocaleString("en-IN")})`
      );
      riskScore += 32;
    }

    diffs.push({
      field: "deal_value_inr",
      label: FIELD_LABEL_MAP.deal_value_inr,
      raw: rawCanonical.deal_value_inr,
      cleaned: dealVal ? String(dealVal) : "",
      changed: rawCanonical.deal_value_inr.trim() !== "" && String(dealVal) !== rawCanonical.deal_value_inr.trim(),
    });
    diffs.push({
      field: "invoice_amount_inr",
      label: FIELD_LABEL_MAP.invoice_amount_inr,
      raw: rawCanonical.invoice_amount_inr,
      cleaned: Number.isFinite(invVal) ? String(invVal) : "",
      changed:
        rawCanonical.invoice_amount_inr.trim() !== "" &&
        Number.isFinite(invVal) &&
        String(invVal) !== rawCanonical.invoice_amount_inr.trim(),
    });

    // 6. Date Normalization
    const dtRes = normalizeDate(rawCanonical.invoice_date);
    if (dtRes.fixed) {
      issues.add("DATE FIXED");
    }
    diffs.push({
      field: "invoice_date",
      label: FIELD_LABEL_MAP.invoice_date,
      raw: rawCanonical.invoice_date,
      cleaned: dtRes.value,
      changed: dtRes.value !== rawCanonical.invoice_date,
      reason: dtRes.fixed ? "Standardized to YYYY-MM-DD" : undefined,
    });

    // 7. GSTIN & Notes
    const cleanGstin = collapseSpaces(rawCanonical.gstin).toUpperCase();
    const cleanNotes = collapseSpaces(rawCanonical.notes);
    diffs.push({
      field: "notes",
      label: FIELD_LABEL_MAP.notes,
      raw: rawCanonical.notes,
      cleaned: cleanNotes,
      changed: cleanNotes !== rawCanonical.notes,
    });

    // Determine single RiskStatus: Block > Review > Safe
    const issueArr = Array.from(issues);
    const hasBlocking =
      issueArr.includes("MISSING FIELD") ||
      issueArr.includes("INVALID EMAIL") ||
      issueArr.includes("NEGATIVE AMOUNT") ||
      (issueArr.includes("DUPLICATE EMAIL") && prev?.duplicateResolution !== "keep_new" && prev?.duplicateResolution !== "merge");

    const hasReview =
      issueArr.includes("GST MISMATCH (18%)") ||
      issueArr.includes("INVALID PHONE") ||
      issueArr.includes("DATE FIXED") ||
      issueArr.includes("CASE/SPACE FIXED");

    let riskStatus: RiskStatus = "Safe";
    if (hasBlocking) riskStatus = "Block";
    else if (hasReview) riskStatus = "Review";

    // Clamp score 0..100
    if (riskStatus === "Safe") riskScore = Math.min(riskScore, 10);
    else if (riskStatus === "Review") riskScore = Math.max(15, Math.min(riskScore || 18, 59));
    else riskScore = Math.max(65, Math.min(riskScore, 100));

    // Preserve previous valid approval state if row wasn't newly broken
    let approvalState = prev?.approvalState ?? "Pending";
    if (approvalState === "Approved" && !canRowBeApproved({
      riskStatus,
      cleaned: {
        email: cleanEmail,
        full_name: cleanName,
        invoice_amount_inr: Number.isFinite(invVal) ? invVal : 0,
      },
      issues: issueArr,
      duplicateResolution: prev?.duplicateResolution,
    })) {
      approvalState = "Pending";
    }

    output.push({
      id: rowId,
      rowNumber: rr.rowNumber,
      raw: rawCanonical,
      cleaned: {
        full_name: cleanName,
        email: cleanEmail,
        phone: phRes.value,
        company: cleanCompany,
        city: cleanCity,
        deal_value_inr: dealVal,
        invoice_amount_inr: Number.isFinite(invVal) ? invVal : 0,
        expected_invoice_inr: expectedInv,
        gst_amount_inr: gstAmt,
        invoice_date: dtRes.value,
        gstin: cleanGstin,
        notes: cleanNotes,
      },
      diffs,
      issues: issueArr,
      issueDetails,
      riskScore,
      riskStatus,
      approvalState,
      duplicateOfRow,
      duplicateResolution: prev?.duplicateResolution,
      rejectionReason: prev?.rejectionReason,
      syncedBatchId: prev?.syncedBatchId,
      invoiceNumber: prev?.invoiceNumber,
    });
  }

  return output;
}

/**
 * Strict Human Approval Gate Guard.
 * NO row can become Approved or Synced unless critical fields are valid.
 */
export function canRowBeApproved(row: {
  riskStatus: RiskStatus;
  cleaned: { email: string; full_name: string; invoice_amount_inr: number };
  issues: IssueCode[];
  duplicateResolution?: string;
}): boolean {
  if (!row.cleaned.full_name.trim()) return false;
  if (!row.cleaned.email.trim() || !EMAIL_RE.test(row.cleaned.email)) return false;
  if (!(row.cleaned.invoice_amount_inr > 0)) return false;
  if (row.issues.includes("NEGATIVE AMOUNT")) return false;
  if (row.issues.includes("DUPLICATE EMAIL") && row.duplicateResolution !== "merge" && row.duplicateResolution !== "keep_new") {
    return false;
  }
  return true;
}

/**
 * Idempotent Email-Keyed CRM Sync.
 * ONLY rows where `approvalState === "Approved"` AND critical fields pass are synced.
 */
export function syncApprovedRows(params: {
  processedRows: ProcessedRow[];
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
  invoiceSeq: number;
  batchSeq: number;
}): {
  processedRows: ProcessedRow[];
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
  invoiceSeq: number;
  batchSeq: number;
  syncedCount: number;
  createdCount: number;
  updatedCount: number;
  batchId: string | null;
} {
  const approvedTargets = params.processedRows.filter(
    (r) => r.approvalState === "Approved" && canRowBeApproved(r)
  );
  if (approvedTargets.length === 0) {
    return {
      ...params,
      syncedCount: 0,
      createdCount: 0,
      updatedCount: 0,
      batchId: null,
    };
  }

  const nextBatchSeq = params.batchSeq + 1;
  const batchId = makeBatchId(nextBatchSeq);
  let nextInvSeq = params.invoiceSeq;
  const crmMap = new Map<string, CrmRecord>();
  for (const rec of params.crmRecords) {
    crmMap.set(rec.email.toLowerCase(), { ...rec });
  }

  const snapshots: BatchSnapshotItem[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let totalValue = 0;
  const newLogs: AuditLogEntry[] = [];
  const rowUpdates = new Map<string, { invoiceNumber: string; batchId: string }>();

  for (const row of approvedTargets) {
    const key = row.cleaned.email.toLowerCase();
    const existing = crmMap.get(key) || null;
    const invNum = existing?.invoice_number || row.invoiceNumber || makeInvoiceNumber(++nextInvSeq);

    snapshots.push({
      email: key,
      action: existing ? "updated" : "created",
      previousRecord: existing ? { ...existing } : null,
      rowId: row.id,
      previousApprovalState: row.approvalState,
      previousInvoiceNumber: row.invoiceNumber,
      previousBatchId: row.syncedBatchId,
    });

    const record: CrmRecord = {
      email: key,
      full_name: row.cleaned.full_name,
      phone: row.cleaned.phone || existing?.phone || "",
      company: row.cleaned.company || existing?.company || "",
      city: row.cleaned.city || existing?.city || "",
      gstin: row.cleaned.gstin || existing?.gstin || "",
      deal_value_inr: row.cleaned.deal_value_inr,
      gst_amount_inr: row.cleaned.gst_amount_inr,
      invoice_amount_inr: row.cleaned.invoice_amount_inr,
      invoice_date: row.cleaned.invoice_date || new Date().toISOString().slice(0, 10),
      invoice_number: invNum,
      notes: row.cleaned.notes || existing?.notes || "",
      batch_id: batchId,
      sync_count: (existing?.sync_count || 0) + 1,
      last_synced_at: nowIso(),
      source_row_id: row.id,
    };

    crmMap.set(key, record);
    rowUpdates.set(row.id, { invoiceNumber: invNum, batchId });
    totalValue += record.invoice_amount_inr;

    if (existing) updatedCount += 1;
    else createdCount += 1;
  }

  const nextRows = params.processedRows.map((r) => {
    const u = rowUpdates.get(r.id);
    if (!u) return r;
    return {
      ...r,
      approvalState: "Synced" as const,
      invoiceNumber: u.invoiceNumber,
      syncedBatchId: u.batchId,
    };
  });

  const batch: SyncBatch = {
    batch_id: batchId,
    created_count: createdCount,
    updated_count: updatedCount,
    total_value_inr: Math.round(totalValue * 100) / 100,
    timestamp: nowIso(),
    undone: false,
    snapshots,
  };

  newLogs.push(
    createAudit(
      "SYNCED",
      `Synced ${approvedTargets.length} approved row(s) (${createdCount} created, ${updatedCount} updated idempotently) in ${batchId}.`,
      { batch_id: batchId }
    )
  );

  return {
    processedRows: nextRows,
    crmRecords: Array.from(crmMap.values()).sort((a, b) =>
      b.last_synced_at.localeCompare(a.last_synced_at)
    ),
    batches: [batch, ...params.batches],
    auditLogs: [...newLogs, ...params.auditLogs].slice(0, 250),
    invoiceSeq: nextInvSeq,
    batchSeq: nextBatchSeq,
    syncedCount: approvedTargets.length,
    createdCount,
    updatedCount,
    batchId,
  };
}

/**
 * One-Click Undo (Batch Rollback) of the most recent non-undone sync batch.
 */
export function undoLastBatch(params: {
  processedRows: ProcessedRow[];
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
}): {
  processedRows: ProcessedRow[];
  crmRecords: CrmRecord[];
  batches: SyncBatch[];
  auditLogs: AuditLogEntry[];
  undoneBatchId: string | null;
} {
  const target = params.batches.find((b) => !b.undone);
  if (!target) {
    return { ...params, undoneBatchId: null };
  }

  const crmMap = new Map<string, CrmRecord>();
  for (const r of params.crmRecords) crmMap.set(r.email.toLowerCase(), r);

  // Reverse snapshots so multiple updates to same email inside one batch restore accurately
  for (const snap of [...target.snapshots].reverse()) {
    if (snap.action === "created") {
      crmMap.delete(snap.email);
    } else if (snap.previousRecord) {
      crmMap.set(snap.email, snap.previousRecord);
    }
  }

  const rowSnapMap = new Map<string, BatchSnapshotItem>();
  for (const s of target.snapshots) rowSnapMap.set(s.rowId, s);

  const nextRows = params.processedRows.map((r) => {
    const snap = rowSnapMap.get(r.id);
    if (!snap) return r;
    return {
      ...r,
      approvalState: snap.previousApprovalState,
      invoiceNumber: snap.previousInvoiceNumber,
      syncedBatchId: snap.previousBatchId,
    };
  });

  const nextBatches = params.batches.map((b) =>
    b.batch_id === target.batch_id ? { ...b, undone: true, undone_at: nowIso() } : b
  );

  const log = createAudit(
    "BATCH_UNDONE",
    `Rolled back ${target.batch_id} (${target.created_count} removed, ${target.updated_count} restored).`,
    { batch_id: target.batch_id }
  );

  return {
    processedRows: nextRows,
    crmRecords: Array.from(crmMap.values()),
    batches: nextBatches,
    auditLogs: [log, ...params.auditLogs].slice(0, 250),
    undoneBatchId: target.batch_id,
  };
}

/** Build exact CRM / ERP Webhook JSON payload for a synced record */
export function buildWebhookPayload(record: CrmRecord) {
  return {
    event: "crm.invoice.synced",
    idempotency_key: `${record.email}:${record.batch_id}`,
    batch_id: record.batch_id,
    synced_at: record.last_synced_at,
    contact: {
      email: record.email,
      full_name: record.full_name,
      phone: record.phone,
      company: record.company,
      city: record.city,
      gstin: record.gstin,
    },
    invoice: {
      invoice_number: record.invoice_number,
      invoice_date: record.invoice_date,
      currency: "INR",
      deal_value_inr: record.deal_value_inr,
      gst_rate_pct: 18,
      gst_amount_inr: record.gst_amount_inr,
      invoice_amount_inr: record.invoice_amount_inr,
      expected_18pct_total: Math.round(record.deal_value_inr * 1.18 * 100) / 100,
    },
    notes: record.notes,
  };
}
