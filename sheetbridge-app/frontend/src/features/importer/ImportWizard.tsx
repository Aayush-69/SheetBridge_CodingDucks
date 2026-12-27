import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type {
  AppMeta,
  CleanOptions,
  DataQuality,
  DuplicatePolicy,
  EntityType,
  ImportBatch,
  MappingTemplate,
  NavTab,
  ParsedSheetData,
  PreviewRow,
  PreviewSummary,
} from "../../types";
import { api } from "../../lib/api";
import { UploadStep } from "./UploadStep";
import { MapStep } from "./MapStep";
import { ReviewStep } from "./ReviewStep";
import { ResultStep } from "./ResultStep";

interface Props {
  meta: AppMeta;
  onStatsChange: () => Promise<void>;
  onGoToTab: (tab: NavTab) => void;
  notify: (text: string, kind?: "success" | "error" | "info") => void;
}

const STEPS = [
  { id: 1, label: "Upload File" },
  { id: 2, label: "Map Columns" },
  { id: 3, label: "Review & Clean" },
  { id: 4, label: "Done" },
];

const DEFAULT_CLEAN: CleanOptions = {
  trim_whitespace: true,
  normalize_email: true,
  title_case_names: true,
  normalize_phone: true,
  split_full_name: true,
  default_currency: "USD",
};

const EMPTY_QUALITY: DataQuality = {
  score: 100,
  grade: "A",
  validity: 100,
  uniqueness: 100,
  completeness: 100,
  auto_fixable: 0,
};

export function ImportWizard({ meta, onStatsChange, onGoToTab, notify }: Props) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [entityType, setEntityType] = useState<EntityType>("contacts");
  const [sheet, setSheet] = useState<ParsedSheetData | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [confidence, setConfidence] = useState<Record<string, number>>({});
  const [templates, setTemplates] = useState<MappingTemplate[]>([]);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>("update");
  const [cleanOptions, setCleanOptions] = useState<CleanOptions>(DEFAULT_CLEAN);
  const [ignoredRows, setIgnoredRows] = useState<number[]>([]);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [summary, setSummary] = useState<PreviewSummary>({
    total: 0,
    valid_new: 0,
    valid_update: 0,
    duplicates: 0,
    skipped: 0,
    errors: 0,
    ignored: 0,
  });
  const [quality, setQuality] = useState<DataQuality>(EMPTY_QUALITY);
  const [resultBatch, setResultBatch] = useState<ImportBatch | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTemplates = async (entity: EntityType) => {
    try {
      const res = await api.listTemplates(entity);
      setTemplates(res.templates);
    } catch {
      setTemplates([]);
    }
  };

  useEffect(() => {
    loadTemplates(entityType);
  }, [entityType]);

  const runAutoMap = async (data: ParsedSheetData, entity: EntityType) => {
    setBusy(true);
    try {
      const res = await api.autoMap(entity, data.headers, data.rows.slice(0, 15));
      setMapping(res.mapping);
      setConfidence(res.confidence);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Auto-mapping failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSheetReady = async (data: ParsedSheetData) => {
    setSheet(data);
    setIgnoredRows([]);
    await runAutoMap(data, entityType);
    setStep(2);
  };

  const handleLoadSample = async (entity: EntityType) => {
    setBusy(true);
    try {
      const ds = await api.getSample(entity);
      const parsed: ParsedSheetData = {
        filename: ds.filename,
        sheetName: ds.sheet_name,
        headers: ds.headers,
        rows: ds.rows,
      };
      setSheet(parsed);
      setIgnoredRows([]);
      const res = await api.autoMap(entity, parsed.headers, parsed.rows);
      setMapping(res.mapping);
      setConfidence(res.confidence);
      setStep(2);
      notify(`Loaded sample ${entity} spreadsheet (${parsed.rows.length} rows).`, "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not load sample file", "error");
    } finally {
      setBusy(false);
    }
  };

  const runValidate = async (
    rowsToCheck: Record<string, unknown>[],
    mapToUse: Record<string, string>,
    policy: DuplicatePolicy,
    clean: CleanOptions,
    ignored: number[] = ignoredRows
  ) => {
    setBusy(true);
    try {
      const res = await api.validateImport({
        entity_type: entityType,
        rows: rowsToCheck,
        mapping: mapToUse,
        duplicate_policy: policy,
        clean_options: clean,
        ignored_rows: ignored,
      });
      setPreviewRows(res.rows);
      setSummary(res.summary);
      setQuality(res.quality);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Validation failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleGoToReview = async () => {
    if (!sheet) return;
    await runValidate(sheet.rows, mapping, duplicatePolicy, cleanOptions, ignoredRows);
    setStep(3);
  };

  const handlePolicyChange = async (next: DuplicatePolicy) => {
    setDuplicatePolicy(next);
    if (sheet && step === 3) {
      await runValidate(sheet.rows, mapping, next, cleanOptions, ignoredRows);
    }
  };

  const handleCleanOptionsChange = async (next: CleanOptions) => {
    setCleanOptions(next);
    if (sheet && step === 3) {
      await runValidate(sheet.rows, mapping, duplicatePolicy, next, ignoredRows);
    }
  };

  const handleEditSourceCell = async (rowIdx0: number, sourceCol: string, value: string) => {
    if (!sheet) return;
    const nextRows = sheet.rows.map((r, i) => (i === rowIdx0 ? { ...r, [sourceCol]: value } : r));
    setSheet({ ...sheet, rows: nextRows });
    await runValidate(nextRows, mapping, duplicatePolicy, cleanOptions, ignoredRows);
  };

  const handleToggleIgnoreRow = async (rowNumber: number) => {
    if (!sheet) return;
    const nextIgnored = ignoredRows.includes(rowNumber)
      ? ignoredRows.filter((n) => n !== rowNumber)
      : [...ignoredRows, rowNumber];
    setIgnoredRows(nextIgnored);
    await runValidate(sheet.rows, mapping, duplicatePolicy, cleanOptions, nextIgnored);
  };

  const handleAutoFixAll = async () => {
    if (!sheet) return;
    const fieldToSource: Record<string, string> = {};
    Object.entries(mapping).forEach(([src, target]) => {
      if (target && !fieldToSource[target]) fieldToSource[target] = src;
    });

    let fixedCount = 0;
    const nextRows = sheet.rows.map((raw, idx) => {
      const pr = previewRows.find((p) => p.row_index === idx + 1);
      if (!pr || pr.status === "ignored" || !pr.suggestions?.length) return raw;
      const updated = { ...raw };
      for (const sg of pr.suggestions) {
        const srcCol = fieldToSource[sg.field];
        if (srcCol) {
          updated[srcCol] = sg.suggested;
          fixedCount += 1;
        }
      }
      return updated;
    });

    if (fixedCount === 0) return;
    setSheet({ ...sheet, rows: nextRows });
    await runValidate(nextRows, mapping, duplicatePolicy, cleanOptions, ignoredRows);
    notify(`Auto-fixed ${fixedCount} email/typo issue${fixedCount === 1 ? "" : "s"}!`, "success");
  };

  const handleBulkTransform = async (command: string) => {
    if (!sheet) return;
    const raw = command.trim();
    const low = raw.toLowerCase();

    const fieldToSource: Record<string, string> = {};
    Object.entries(mapping).forEach(([src, target]) => {
      if (target && !fieldToSource[target]) fieldToSource[target] = src;
    });

    const resolveCol = (name: string): string | null => {
      const k = name.trim().toLowerCase();
      const aliasMap: Record<string, string> = {
        status: entityType === "deals" ? "stage" : "lead_status",
        stage: entityType === "deals" ? "stage" : "lead_status",
        email: entityType === "deals" ? "contact_email" : "email",
        company: "company_name",
        currency: "currency",
        city: "city",
        country: "country",
        source: "source",
        owner: "owner",
        industry: "industry",
        phone: "phone",
      };
      const targetKey = aliasMap[k] || k;
      if (fieldToSource[targetKey]) return fieldToSource[targetKey];
      // Direct fallback to matching spreadsheet header
      const match = sheet.headers.find((h) => h.toLowerCase().includes(k));
      return match || null;
    };

    // 1. Remove / ignore error rows
    if (/^(remove|ignore|exclude|skip)\s+(all\s+)?(error|invalid|bad|broken)\s+rows?/.test(low)) {
      const errIds = previewRows.filter((p) => p.status === "error").map((p) => p.row_index);
      if (errIds.length === 0) {
        notify("No error rows to ignore.", "info");
        return;
      }
      const nextIgnored = Array.from(new Set([...ignoredRows, ...errIds]));
      setIgnoredRows(nextIgnored);
      await runValidate(sheet.rows, mapping, duplicatePolicy, cleanOptions, nextIgnored);
      notify(`Excluded ${errIds.length} error row(s) from import.`, "success");
      return;
    }

    // 2. Replace X with Y across all cells
    const repMatch = raw.match(/^replace\s+(.+?)\s+with\s+(.+)$/i);
    if (repMatch) {
      const from = repMatch[1].trim();
      const to = repMatch[2].trim();
      let changed = 0;
      const nextRows = sheet.rows.map((r) => {
        const copy = { ...r };
        let touched = false;
        for (const h of sheet.headers) {
          const val = String(copy[h] ?? "");
          if (val.toLowerCase().includes(from.toLowerCase())) {
            copy[h] = val.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), to);
            touched = true;
          }
        }
        if (touched) changed += 1;
        return copy;
      });
      if (changed === 0) {
        notify(`No cells contained "${from}".`, "info");
        return;
      }
      setSheet({ ...sheet, rows: nextRows });
      await runValidate(nextRows, mapping, duplicatePolicy, cleanOptions, ignoredRows);
      notify(`Replaced "${from}" → "${to}" in ${changed} row(s).`, "success");
      return;
    }

    // 3. Set all currency to XXX (updates default currency option cleanly even if unmapped)
    const curMatch = raw.match(/^set\s+(all|empty)\s+currenc(?:y|ies)\s+to\s+([a-z]{3})$/i);
    if (curMatch) {
      const code = curMatch[2].toUpperCase();
      const nextClean = { ...cleanOptions, default_currency: code };
      setCleanOptions(nextClean);
      const col = resolveCol("currency");
      const nextRows = col
        ? sheet.rows.map((r) => {
            if (curMatch[1].toLowerCase() === "empty" && String(r[col] ?? "").trim()) return r;
            return { ...r, [col]: code };
          })
        : sheet.rows;
      setSheet({ ...sheet, rows: nextRows });
      await runValidate(nextRows, mapping, duplicatePolicy, nextClean, ignoredRows);
      notify(`Set ${curMatch[1].toLowerCase()} currencies to ${code}.`, "success");
      return;
    }

    // 4. Set empty/all <field> to <value>
    const setMatch = raw.match(/^set\s+(empty|blank|all)\s+([a-z_ ]+?)\s+to\s+(.+)$/i);
    if (setMatch) {
      const mode = setMatch[1].toLowerCase();
      const fieldName = setMatch[2].trim();
      const value = setMatch[3].trim();
      const col = resolveCol(fieldName);
      if (!col) {
        notify(`Could not find a mapped column for "${fieldName}".`, "error");
        return;
      }
      let changed = 0;
      const nextRows = sheet.rows.map((r) => {
        const cur = String(r[col] ?? "").trim();
        if ((mode === "empty" || mode === "blank") && cur !== "") return r;
        if (cur === value) return r;
        changed += 1;
        return { ...r, [col]: value };
      });
      if (changed === 0) {
        notify(`No matching rows updated for "${fieldName}".`, "info");
        return;
      }
      setSheet({ ...sheet, rows: nextRows });
      await runValidate(nextRows, mapping, duplicatePolicy, cleanOptions, ignoredRows);
      notify(`Updated "${col}" to "${value}" across ${changed} row(s).`, "success");
      return;
    }

    notify('Try: "Remove error rows", "Set empty status to Qualified", "Set all currency to INR", or "Replace X with Y".', "info");
  };

  const handleSaveTemplate = async (name: string) => {
    try {
      await api.createTemplate({ name, entity_type: entityType, mapping });
      await loadTemplates(entityType);
      notify(`Saved mapping template "${name}".`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save template", "error");
    }
  };

  const handleApplyTemplate = (tpl: MappingTemplate) => {
    if (!sheet) return;
    const next: Record<string, string> = {};
    const nextConf: Record<string, number> = {};
    sheet.headers.forEach((h) => {
      if (tpl.mapping[h]) {
        next[h] = tpl.mapping[h];
        nextConf[h] = 100;
      } else {
        next[h] = mapping[h] || "";
        nextConf[h] = confidence[h] || 0;
      }
    });
    setMapping(next);
    setConfidence(nextConf);
    notify(`Applied template "${tpl.name}".`, "info");
  };

  const handleCommit = async (skipInvalid: boolean) => {
    if (!sheet) return;
    setBusy(true);
    try {
      const res = await api.commitImport({
        filename: sheet.filename,
        sheet_name: sheet.sheetName,
        entity_type: entityType,
        rows: sheet.rows,
        mapping,
        duplicate_policy: duplicatePolicy,
        clean_options: cleanOptions,
        skip_invalid: skipInvalid,
        ignored_rows: ignoredRows,
      });
      setResultBatch(res.batch);
      await onStatsChange();
      setStep(4);
      const hooksCount = res.batch.webhook_deliveries?.length ?? 0;
      notify(
        `Imported ${res.batch.created_count} created, ${res.batch.updated_count} updated${
          hooksCount ? ` · pushed to ${hooksCount} webhook(s)` : ""
        }.`,
        res.batch.failed_count > 0 ? "info" : "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Import failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (batchId: number) => {
    setBusy(true);
    try {
      const res = await api.rollbackBatch(batchId);
      setResultBatch(res.batch);
      await onStatsChange();
      notify(`Rolled back batch #${batchId} (${res.deleted} deleted, ${res.restored} restored).`, "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Rollback failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const resetWizard = () => {
    setSheet(null);
    setMapping({});
    setConfidence({});
    setIgnoredRows([]);
    setPreviewRows([]);
    setQuality(EMPTY_QUALITY);
    setResultBatch(null);
    setStep(1);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Stepper */}
      <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-6 py-3.5 shadow-xs">
        {STEPS.map((s, idx) => {
          const done = step > s.id;
          const active = step === s.id;
          return (
            <div key={s.id} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                    done
                      ? "bg-emerald-600 text-white"
                      : active
                      ? "bg-zinc-950 text-white"
                      : "bg-slate-100 text-zinc-400"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                </div>
                <span
                  className={`hidden text-xs font-semibold sm:inline ${
                    active ? "text-zinc-950" : done ? "text-emerald-700" : "text-zinc-400"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div className={`mx-4 h-0.5 flex-1 rounded ${done ? "bg-emerald-300" : "bg-slate-200"}`} />
              )}
            </div>
          );
        })}
      </div>

      {step === 1 && (
        <UploadStep
          entityType={entityType}
          onChangeEntity={setEntityType}
          onReady={handleSheetReady}
          onLoadSample={handleLoadSample}
          onError={(m) => notify(m, "error")}
          busy={busy}
        />
      )}

      {step === 2 && sheet && (
        <MapStep
          entityType={entityType}
          sheet={sheet}
          fields={meta.fields[entityType] || []}
          mapping={mapping}
          confidence={confidence}
          templates={templates}
          onChangeMapping={setMapping}
          onApplyTemplate={handleApplyTemplate}
          onSaveTemplate={handleSaveTemplate}
          onAutoMatch={() => runAutoMap(sheet, entityType)}
          onBack={() => setStep(1)}
          onNext={handleGoToReview}
          busy={busy}
        />
      )}

      {step === 3 && sheet && (
        <ReviewStep
          entityType={entityType}
          fields={meta.fields[entityType] || []}
          mapping={mapping}
          rows={sheet.rows}
          previewRows={previewRows}
          summary={summary}
          quality={quality}
          duplicatePolicy={duplicatePolicy}
          cleanOptions={cleanOptions}
          currencies={meta.currencies}
          ignoredRows={ignoredRows}
          onChangePolicy={handlePolicyChange}
          onChangeCleanOptions={handleCleanOptionsChange}
          onEditSourceCell={handleEditSourceCell}
          onToggleIgnoreRow={handleToggleIgnoreRow}
          onAutoFixAll={handleAutoFixAll}
          onBulkTransform={handleBulkTransform}
          onBack={() => setStep(2)}
          onCommit={handleCommit}
          busy={busy}
        />
      )}

      {step === 4 && resultBatch && (
        <ResultStep
          batch={resultBatch}
          onGoToTab={onGoToTab}
          onStartNew={resetWizard}
          onRollback={handleRollback}
          busy={busy}
        />
      )}
    </div>
  );
}
