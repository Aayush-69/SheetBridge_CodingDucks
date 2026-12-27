import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CanonicalField,
  CrmRecord,
  DuplicateResolution,
  PersistedState,
  ProcessedRow,
  RawRowData,
  TabId,
} from "./types";
import { Header } from "./components/Header";
import { Toast, type ToastMessage } from "./components/Toast";
import { EditRowModal } from "./components/EditRowModal";
import { InvoiceModal } from "./components/InvoiceModal";
import { UploadCleanView } from "./views/UploadCleanView";
import { ApprovalGateView } from "./views/ApprovalGateView";
import { CrmInvoicesView } from "./views/CrmInvoicesView";
import { generateMessy100Demo } from "./lib/demoData";
import { autoMapHeaders } from "./lib/mapper";
import { parseSpreadsheetFile } from "./lib/spreadsheet";
import {
  canRowBeApproved,
  createAudit,
  processMappedRows,
  syncApprovedRows,
  undoLastBatch,
} from "./lib/engine";
import {
  clearAliasMemory,
  clearPersistedState,
  EMPTY_STATE,
  loadAliasMemory,
  loadState,
  saveAlias,
  saveState,
} from "./lib/storage";

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabId>("upload");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [editingRow, setEditingRow] = useState<ProcessedRow | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{ rec: CrmRecord; mode: "invoice" | "json" } | null>(null);
  const [aliasCount, setAliasCount] = useState<number>(() => Object.keys(loadAliasMemory()).length);
  const timerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: "default" | "crimson" = "default") => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const id = Date.now();
    setToast({ id, tone, text });
    timerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4200);
  }, []);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const ingestDataset = useCallback(
    (payload: { filename: string; sheetName: string; headers: string[]; rows: RawRowData[] }) => {
      const mappings = autoMapHeaders(payload.headers);
      const processed = processMappedRows(payload.rows, mappings);
      const dupCount = processed.filter((r) => r.issues.includes("DUPLICATE EMAIL")).length;
      const fixedCount = processed.filter((r) => r.diffs.some((d) => d.changed)).length;

      const newLogs = [
        createAudit(
          "CLEANED",
          `Cleaned ${processed.length} rows (${fixedCount} normalized with Raw → Cleaned diffs).`
        ),
        ...(dupCount > 0
          ? [createAudit("DUPLICATE_BLOCKED", `Blocked ${dupCount} duplicate email row(s) pending resolution.`)]
          : []),
        createAudit(
          "UPLOADED",
          `Loaded "${payload.filename}" (${payload.rows.length} rows, ${payload.headers.length} columns).`
        ),
      ];

      setState((prev) => ({
        ...prev,
        filename: payload.filename,
        sheetName: payload.sheetName,
        headers: payload.headers,
        rawRows: payload.rows,
        mappings,
        processedRows: processed,
        auditLogs: [...newLogs, ...prev.auditLogs].slice(0, 250),
      }));

      notify(
        `Loaded ${payload.rows.length} rows (${dupCount} duplicate${dupCount === 1 ? "" : "s"} blocked).`,
        dupCount > 0 ? "crimson" : "default"
      );
    },
    [notify]
  );

  const handleUploadFile = async (file: File) => {
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.rows.length === 0) {
        notify("Uploaded file contains no data rows.", "crimson");
        return;
      }
      ingestDataset(parsed);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to parse spreadsheet.", "crimson");
    }
  };

  const handleLoadDemo = () => {
    const demo = generateMessy100Demo();
    ingestDataset(demo);
  };

  const handleChangeMapping = (sourceHeader: string, targetField: CanonicalField | "") => {
    if (targetField) {
      saveAlias(sourceHeader, targetField);
      setAliasCount(Object.keys(loadAliasMemory()).length);
    }

    setState((prev) => {
      const nextMappings = prev.mappings.map((m) => {
        if (m.sourceHeader === sourceHeader) {
          return {
            ...m,
            targetField,
            confidence: targetField ? 100 : 0,
            remembered: Boolean(targetField),
          };
        }
        if (targetField && m.targetField === targetField) {
          return { ...m, targetField: "" as const, confidence: 0, remembered: false };
        }
        return m;
      });
      const existingById = new Map(prev.processedRows.map((r) => [r.id, r]));
      const nextProcessed = processMappedRows(prev.rawRows, nextMappings, existingById);
      return {
        ...prev,
        mappings: nextMappings,
        processedRows: nextProcessed,
      };
    });
    if (targetField) {
      notify(`Remembered alias: "${sourceHeader}" → "${targetField}" in localStorage.`);
    }
  };

  const handleClearAliases = () => {
    clearAliasMemory();
    setAliasCount(0);
    notify("Header alias memory cleared.");
  };

  const handleApproveRow = (rowId: string) => {
    setState((prev) => {
      const target = prev.processedRows.find((r) => r.id === rowId);
      if (!target || !canRowBeApproved(target)) {
        notify("Cannot approve: fix missing/invalid fields or resolve duplicate first.", "crimson");
        return prev;
      }
      const nextRows = prev.processedRows.map((r) =>
        r.id === rowId ? { ...r, approvalState: "Approved" as const } : r
      );
      const log = createAudit(
        "APPROVED",
        `Approved Row #${target.rowNumber} (${target.cleaned.full_name} · ${target.cleaned.email}).`,
        { row_id: rowId, email: target.cleaned.email }
      );
      return {
        ...prev,
        processedRows: nextRows,
        auditLogs: [log, ...prev.auditLogs].slice(0, 250),
      };
    });
  };

  const handleApproveAllSafe = () => {
    setState((prev) => {
      let count = 0;
      const nextRows = prev.processedRows.map((r) => {
        if (r.approvalState === "Pending" && r.riskStatus === "Safe" && canRowBeApproved(r)) {
          count += 1;
          return { ...r, approvalState: "Approved" as const };
        }
        return r;
      });
      if (count === 0) return prev;
      const log = createAudit("APPROVED", `Bulk-approved ${count} Safe row(s).`);
      notify(`Approved ${count} Safe row(s). Ready to sync.`);
      return {
        ...prev,
        processedRows: nextRows,
        auditLogs: [log, ...prev.auditLogs].slice(0, 250),
      };
    });
  };

  const handleRejectRow = (rowId: string) => {
    setState((prev) => {
      const target = prev.processedRows.find((r) => r.id === rowId);
      if (!target || target.approvalState === "Synced") return prev;
      const nextRows = prev.processedRows.map((r) =>
        r.id === rowId
          ? { ...r, approvalState: "Rejected" as const, rejectionReason: "Rejected at Approval Gate" }
          : r
      );
      const log = createAudit(
        "REJECTED",
        `Rejected Row #${target.rowNumber} (${target.cleaned.email || target.cleaned.full_name || "blank"}).`,
        { row_id: rowId, email: target.cleaned.email }
      );
      return {
        ...prev,
        processedRows: nextRows,
        auditLogs: [log, ...prev.auditLogs].slice(0, 250),
      };
    });
  };

  const handleResolveDuplicate = (rowId: string, resolution: DuplicateResolution) => {
    setState((prev) => {
      const target = prev.processedRows.find((r) => r.id === rowId);
      if (!target) return prev;

      const existingMap = new Map(prev.processedRows.map((r) => [r.id, r]));
      existingMap.set(rowId, {
        ...target,
        duplicateResolution: resolution,
        approvalState: resolution === "skip" ? "Rejected" : "Pending",
      });

      const reprocessed = processMappedRows(prev.rawRows, prev.mappings, existingMap);
      const log = createAudit(
        resolution === "skip" ? "REJECTED" : "CLEANED",
        `Duplicate Row #${target.rowNumber} marked "${resolution.replace("_", " ")}".`,
        { row_id: rowId, email: target.cleaned.email }
      );
      return {
        ...prev,
        processedRows: reprocessed,
        auditLogs: [log, ...prev.auditLogs].slice(0, 250),
      };
    });
    notify(`Duplicate resolution set to "${resolution.replace("_", " ")}".`);
  };

  const handleSaveEdit = (rowId: string, patch: Partial<Record<CanonicalField, string>>) => {
    setState((prev) => {
      const target = prev.processedRows.find((r) => r.id === rowId);
      if (!target) return prev;

      const fieldToSource: Partial<Record<CanonicalField, string>> = {};
      for (const m of prev.mappings) {
        if (m.targetField && !fieldToSource[m.targetField]) {
          fieldToSource[m.targetField] = m.sourceHeader;
        }
      }

      const nextRawRows = prev.rawRows.map((rr) => {
        if (rr.rowNumber !== target.rowNumber) return rr;
        const copy = { ...rr.raw };
        for (const [field, val] of Object.entries(patch)) {
          const src = fieldToSource[field as CanonicalField];
          if (src) copy[src] = val ?? "";
        }
        return { ...rr, raw: copy };
      });

      const existingMap = new Map(prev.processedRows.map((r) => [r.id, r]));
      existingMap.set(rowId, { ...target, approvalState: "Pending" });
      const reprocessed = processMappedRows(nextRawRows, prev.mappings, existingMap);

      const log = createAudit(
        "CLEANED",
        `Edited Row #${target.rowNumber} and re-validated.`,
        { row_id: rowId }
      );
      return {
        ...prev,
        rawRows: nextRawRows,
        processedRows: reprocessed,
        auditLogs: [log, ...prev.auditLogs].slice(0, 250),
      };
    });
    notify("Row updated and re-validated.");
  };

  const handleSyncApproved = () => {
    setState((prev) => {
      const res = syncApprovedRows({
        processedRows: prev.processedRows,
        crmRecords: prev.crmRecords,
        batches: prev.batches,
        auditLogs: prev.auditLogs,
        invoiceSeq: prev.invoiceSeq,
        batchSeq: prev.batchSeq,
      });
      if (res.syncedCount === 0) {
        notify("No Approved rows ready to sync. Approve rows first.", "crimson");
        return prev;
      }
      notify(
        `Synced ${res.syncedCount} row(s) (${res.createdCount} new, ${res.updatedCount} updated) in ${res.batchId}.`
      );
      setActiveTab("crm");
      return {
        ...prev,
        processedRows: res.processedRows,
        crmRecords: res.crmRecords,
        batches: res.batches,
        auditLogs: res.auditLogs,
        invoiceSeq: res.invoiceSeq,
        batchSeq: res.batchSeq,
      };
    });
  };

  const handleUndoLastBatch = () => {
    setState((prev) => {
      const res = undoLastBatch({
        processedRows: prev.processedRows,
        crmRecords: prev.crmRecords,
        batches: prev.batches,
        auditLogs: prev.auditLogs,
      });
      if (!res.undoneBatchId) {
        notify("No active batch to roll back.", "crimson");
        return prev;
      }
      notify(`Rolled back ${res.undoneBatchId}. Records restored.`, "crimson");
      return {
        ...prev,
        processedRows: res.processedRows,
        crmRecords: res.crmRecords,
        batches: res.batches,
        auditLogs: res.auditLogs,
      };
    });
  };

  const handleResetAll = () => {
    clearPersistedState();
    setState(EMPTY_STATE);
    setActiveTab("upload");
    notify("Workspace cleared (alias memory preserved).");
  };

  const gateCount = state.processedRows.filter(
    (r) => r.approvalState === "Pending" || r.approvalState === "Approved"
  ).length;

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F5F5]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        totalRows={state.processedRows.length}
        gateCount={gateCount}
        crmCount={state.crmRecords.length}
        onResetAll={handleResetAll}
      />

      <main className="mx-auto max-w-[1360px] px-5 py-6 sm:px-7">
        {activeTab === "upload" && (
          <UploadCleanView
            filename={state.filename}
            sheetName={state.sheetName}
            headers={state.headers}
            mappings={state.mappings}
            processedRows={state.processedRows}
            onUploadFile={handleUploadFile}
            onLoadDemo={handleLoadDemo}
            onChangeMapping={handleChangeMapping}
            onClearAliases={handleClearAliases}
            onProceedToGate={() => setActiveTab("gate")}
            aliasCount={aliasCount}
          />
        )}

        {activeTab === "gate" && (
          <ApprovalGateView
            rows={state.processedRows}
            onApproveRow={handleApproveRow}
            onApproveAllSafe={handleApproveAllSafe}
            onRejectRow={handleRejectRow}
            onEditRow={setEditingRow}
            onResolveDuplicate={handleResolveDuplicate}
            onSyncApproved={handleSyncApproved}
            onGoToUpload={() => setActiveTab("upload")}
          />
        )}

        {activeTab === "crm" && (
          <CrmInvoicesView
            crmRecords={state.crmRecords}
            batches={state.batches}
            auditLogs={state.auditLogs}
            onUndoLastBatch={handleUndoLastBatch}
            onInspectInvoice={(rec, mode) => setInspectTarget({ rec, mode })}
            onGoToGate={() => setActiveTab("gate")}
          />
        )}
      </main>

      <EditRowModal
        row={editingRow}
        onClose={() => setEditingRow(null)}
        onSave={handleSaveEdit}
      />

      <InvoiceModal
        record={inspectTarget?.rec ?? null}
        initialMode={inspectTarget?.mode ?? "invoice"}
        onClose={() => setInspectTarget(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
