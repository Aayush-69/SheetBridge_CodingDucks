import { Fragment, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Upload,
  Wand2,
  EyeOff,
  RotateCcw,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type {
  CleanOptions,
  DataQuality,
  DuplicatePolicy,
  EntityType,
  FieldDefinition,
  PreviewRow,
  PreviewSummary,
} from "../../types";
import { Badge } from "../../components/Badge";
import { formatMoney } from "../../lib/format";

interface Props {
  entityType: EntityType;
  fields: FieldDefinition[];
  mapping: Record<string, string>;
  rows: Record<string, unknown>[];
  previewRows: PreviewRow[];
  summary: PreviewSummary;
  quality: DataQuality;
  duplicatePolicy: DuplicatePolicy;
  cleanOptions: CleanOptions;
  currencies: string[];
  ignoredRows: number[];
  onChangePolicy: (p: DuplicatePolicy) => void;
  onChangeCleanOptions: (opts: CleanOptions) => void;
  onEditSourceCell: (rowIdxZeroBased: number, sourceCol: string, value: string) => void;
  onToggleIgnoreRow: (rowNumber: number) => void;
  onAutoFixAll: () => Promise<void>;
  onBulkTransform: (command: string) => Promise<void>;
  onBack: () => void;
  onCommit: (skipInvalid: boolean) => Promise<void>;
  busy: boolean;
}

type FilterKey = "all" | "new" | "update" | "skip" | "error" | "ignored";

function gradeStyle(grade: DataQuality["grade"]) {
  if (grade === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (grade === "B") return "bg-zinc-100 text-zinc-900 border-zinc-200";
  if (grade === "C") return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function scoreBarColor(val: number) {
  if (val >= 90) return "bg-emerald-500";
  if (val >= 75) return "bg-zinc-1000";
  if (val >= 55) return "bg-amber-500";
  return "bg-rose-500";
}

export function ReviewStep({
  entityType,
  fields,
  mapping,
  rows,
  previewRows,
  summary,
  quality,
  duplicatePolicy,
  cleanOptions,
  currencies,
  ignoredRows,
  onChangePolicy,
  onChangeCleanOptions,
  onEditSourceCell,
  onToggleIgnoreRow,
  onAutoFixAll,
  onBulkTransform,
  onBack,
  onCommit,
  busy,
}: Props) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [editing, setEditing] = useState<{ rowIdx: number; fieldKey: string; sourceCol: string; value: string } | null>(null);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [transformCmd, setTransformCmd] = useState("");

  const quickChips =
    entityType === "contacts"
      ? [
          "Remove error rows",
          "Set empty status to Qualified",
          "Set empty source to Excel Import",
          "Replace gmial.com with gmail.com",
        ]
      : entityType === "deals"
      ? [
          "Remove error rows",
          "Set all currency to INR",
          "Set empty stage to Qualified",
        ]
      : [
          "Remove error rows",
          "Set empty country to India",
        ];

  const handleRunTransform = async (e?: React.FormEvent, preset?: string) => {
    if (e) e.preventDefault();
    const cmd = (preset ?? transformCmd).trim();
    if (!cmd) return;
    await onBulkTransform(cmd);
    if (!preset) setTransformCmd("");
  };

  const fieldToSource: Record<string, string> = {};
  Object.entries(mapping).forEach(([src, target]) => {
    if (target && !fieldToSource[target]) fieldToSource[target] = src;
  });

  const activeFieldKeys = fields
    .map((f) => f.key)
    .filter((k) => {
      if (entityType === "contacts" && k === "full_name") return false;
      if (entityType === "contacts" && (k === "first_name" || k === "last_name")) {
        return Boolean(fieldToSource[k] || fieldToSource["full_name"]);
      }
      return Boolean(fieldToSource[k]);
    })
    .slice(0, 6);

  const visibleRows = previewRows.filter((r) => (filter === "all" ? true : r.status === filter));
  const readyCount = summary.valid_new + summary.valid_update;
  const ignoredSet = new Set(ignoredRows);

  const commitCell = () => {
    if (!editing) return;
    onEditSourceCell(editing.rowIdx, editing.sourceCol, editing.value);
    setEditing(null);
  };

  const renderStatusBadge = (r: PreviewRow) => {
    if (r.status === "ignored") return <Badge tone="slate">Ignored</Badge>;
    if (r.status === "new") return <Badge tone="emerald">New</Badge>;
    if (r.status === "update")
      return <Badge tone="indigo">{r.in_file_dup_of ? `Update (#${r.in_file_dup_of})` : "Update"}</Badge>;
    if (r.status === "skip")
      return <Badge tone="amber">{r.in_file_dup_of ? `Skip (#${r.in_file_dup_of})` : "Skip dup"}</Badge>;
    return <Badge tone="rose">Error</Badge>;
  };

  return (
    <div className="space-y-5">
      {/* AI Data Quality Score Banner */}
      <div className="grid gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:grid-cols-12 lg:items-center">
        <div className="flex items-center gap-4 lg:col-span-4">
          <div
            className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border ${gradeStyle(quality.grade)}`}
          >
            <span className="text-2xl font-bold leading-none tabular-nums">{quality.score}</span>
            <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider">Grade {quality.grade}</span>
          </div>
          <div>
            <div className="text-sm font-bold text-zinc-950">Data Quality Score</div>
            <p className="mt-0.5 text-xs text-zinc-500">
              Live score based on validity, uniqueness &amp; completeness.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 lg:col-span-5">
          {[
            { label: "Validity", value: quality.validity },
            { label: "Uniqueness", value: quality.uniqueness },
            { label: "Completeness", value: quality.completeness },
          ].map((m) => (
            <div key={m.label}>
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-600">
                <span>{m.label}</span>
                <span className="font-semibold tabular-nums text-zinc-950">{m.value}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${scoreBarColor(m.value)}`}
                  style={{ width: `${m.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-start lg:col-span-3 lg:justify-end">
          {quality.auto_fixable > 0 ? (
            <button
              onClick={onAutoFixAll}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-50"
            >
              <Wand2 className="h-4 w-4" />
              Auto-Fix {quality.auto_fixable} Issue{quality.auto_fixable === 1 ? "" : "s"}
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              No auto-fixes pending
            </div>
          )}
        </div>
      </div>

      {/* Smart Bulk Transform Command Bar */}
      <div className="rounded-xl border border-zinc-200 bg-gradient-to-r from-indigo-50/70 via-white to-slate-50 p-4 shadow-xs">
        <form onSubmit={handleRunTransform} className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
            <Wand2 className="h-3.5 w-3.5" />
            <span>Quick Transform</span>
          </div>
          <input
            type="text"
            value={transformCmd}
            onChange={(e) => setTransformCmd(e.target.value)}
            placeholder='Try: "Set empty status to Qualified", "Replace gmial.com with gmail.com", "Remove error rows"'
            className="min-w-[240px] flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-950 placeholder-slate-400 outline-none focus:border-zinc-900"
          />
          <button
            type="submit"
            disabled={busy || !transformCmd.trim()}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-40"
          >
            Apply Rule
          </button>
        </form>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mr-1">
            Presets:
          </span>
          {quickChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleRunTransform(undefined, chip)}
              disabled={busy}
              className="rounded-full border border-zinc-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Filter Cards */}
      <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-6">
        {[
          { key: "all" as FilterKey, label: "Total", value: summary.total, cls: "text-zinc-950" },
          { key: "new" as FilterKey, label: "Create", value: summary.valid_new, cls: "text-emerald-600" },
          { key: "update" as FilterKey, label: "Update", value: summary.valid_update, cls: "text-zinc-900" },
          { key: "skip" as FilterKey, label: "Skip dup", value: summary.skipped, cls: "text-amber-600" },
          { key: "ignored" as FilterKey, label: "Ignored", value: summary.ignored, cls: "text-zinc-500" },
          { key: "error" as FilterKey, label: "Errors", value: summary.errors, cls: summary.errors > 0 ? "text-rose-600" : "text-zinc-400" },
        ].map((card) => (
          <button
            key={card.key}
            onClick={() => setFilter(card.key)}
            className={`rounded-xl border px-3.5 py-2.5 text-left transition-all ${
              filter === card.key
                ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900"
                : "border-zinc-200/80 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-[11px] font-medium text-zinc-500">{card.label}</div>
            <div className={`mt-0.5 text-xl font-bold tabular-nums ${card.cls}`}>{card.value}</div>
          </button>
        ))}
      </div>

      {/* Cleaning & Duplicate Controls */}
      <div className="grid gap-4 rounded-xl border border-zinc-200/80 bg-white p-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Duplicate Handling
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["update", "Update Existing"],
                ["skip", "Skip Duplicates"],
                ...(entityType === "deals" ? [["create", "Allow Duplicates"]] : []),
              ] as Array<[DuplicatePolicy, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => onChangePolicy(val)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  duplicatePolicy === val
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-200/80 bg-zinc-50 text-zinc-800 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-zinc-900" />
            Smart Cleaning Rules
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-800">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={cleanOptions.trim_whitespace}
                onChange={(e) => onChangeCleanOptions({ ...cleanOptions, trim_whitespace: e.target.checked })}
                className="rounded border-slate-300 text-zinc-900"
              />
              Trim spaces
            </label>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={cleanOptions.normalize_email}
                onChange={(e) => onChangeCleanOptions({ ...cleanOptions, normalize_email: e.target.checked })}
                className="rounded border-slate-300 text-zinc-900"
              />
              Lowercase emails
            </label>
            {entityType === "contacts" && (
              <>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cleanOptions.title_case_names}
                    onChange={(e) => onChangeCleanOptions({ ...cleanOptions, title_case_names: e.target.checked })}
                    className="rounded border-slate-300 text-zinc-900"
                  />
                  Title-case names
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cleanOptions.normalize_phone}
                    onChange={(e) => onChangeCleanOptions({ ...cleanOptions, normalize_phone: e.target.checked })}
                    className="rounded border-slate-300 text-zinc-900"
                  />
                  Format phones
                </label>
              </>
            )}
            {entityType === "deals" && (
              <label className="flex items-center gap-1.5">
                Default currency:
                <select
                  value={cleanOptions.default_currency}
                  onChange={(e) => onChangeCleanOptions({ ...cleanOptions, default_currency: e.target.value })}
                  className="rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-xs font-medium"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Preview Table with Before -> After Diffs & Ignore Row */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-xs text-zinc-500">
          <span>Click any cell to edit inline, or expand a row arrow to inspect Before → After changes.</span>
          <span className="tabular-nums">Showing {visibleRows.length} row(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200/80 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="w-10 px-2 py-2.5" />
                <th className="w-10 px-2 py-2.5 text-center">#</th>
                <th className="w-32 px-3 py-2.5">Action</th>
                {activeFieldKeys.map((fk) => {
                  const def = fields.find((f) => f.key === fk);
                  return (
                    <th key={fk} className="whitespace-nowrap px-3 py-2.5">
                      {def?.label || fk}
                    </th>
                  );
                })}
                <th className="px-3 py-2.5">Issues / Suggestions</th>
                <th className="w-12 px-2 py-2.5 text-center" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={activeFieldKeys.length + 5} className="px-6 py-10 text-center text-zinc-400">
                    No rows match this filter.
                  </td>
                </tr>
              ) : (
                visibleRows.map((item) => {
                  const rowIdx0 = item.row_index - 1;
                  const isIgnored = ignoredSet.has(item.row_index);
                  const hasDiffs = (item.diffs?.length || 0) > 0;
                  const hasSug = (item.suggestions?.length || 0) > 0;
                  const isExpanded = expandedRow === item.row_index;

                  return (
                    <Fragment key={item.row_index}>
                      <tr
                        className={
                          isIgnored
                            ? "bg-zinc-50/90 opacity-60"
                            : item.status === "error"
                            ? "bg-rose-50/50"
                            : "hover:bg-zinc-50/70"
                        }
                      >
                        <td className="px-2 py-2.5 text-center">
                          {(hasDiffs || hasSug) && (
                            <button
                              onClick={() => setExpandedRow(isExpanded ? null : item.row_index)}
                              className="rounded p-0.5 text-zinc-400 hover:bg-slate-200 hover:text-zinc-800"
                              title="Inspect Before → After changes"
                            >
                              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-center text-zinc-400 tabular-nums">{item.row_index}</td>
                        <td className="px-3 py-2.5">{renderStatusBadge(item)}</td>
                        {activeFieldKeys.map((fk) => {
                          const srcCol = fieldToSource[fk];
                          const isEditing = editing && editing.rowIdx === rowIdx0 && editing.fieldKey === fk;
                          const cleanedVal = item.data[fk];
                          const displayVal =
                            fk === "value" && typeof cleanedVal === "number"
                              ? formatMoney(cleanedVal, String(item.data["currency"] || "USD"))
                              : String(cleanedVal ?? "");

                          if (isEditing) {
                            return (
                              <td key={fk} className="px-2 py-1.5">
                                <input
                                  autoFocus
                                  value={editing.value}
                                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                                  onBlur={commitCell}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") commitCell();
                                    if (e.key === "Escape") setEditing(null);
                                  }}
                                  className="w-full rounded border border-zinc-900 bg-white px-2 py-1 text-xs outline-none"
                                />
                              </td>
                            );
                          }

                          return (
                            <td key={fk} className="px-3 py-2.5">
                              <div
                                onClick={() => {
                                  if (!srcCol || isIgnored) return;
                                  setEditing({
                                    rowIdx: rowIdx0,
                                    fieldKey: fk,
                                    sourceCol: srcCol,
                                    value: String(rows[rowIdx0]?.[srcCol] ?? ""),
                                  });
                                }}
                                title={srcCol ? `Edit "${srcCol}"` : "Derived automatically"}
                                className={`max-w-[190px] truncate rounded px-1 py-0.5 ${
                                  srcCol && !isIgnored ? "cursor-text hover:bg-slate-100" : "text-zinc-600"
                                } ${fk === "value" ? "font-semibold tabular-nums" : ""}`}
                              >
                                {displayVal || <span className="text-slate-300">—</span>}
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-3 py-2.5 text-[11px]">
                          {isIgnored ? (
                            <span className="text-zinc-400">Excluded from import</span>
                          ) : item.errors.length > 0 ? (
                            <div className="space-y-0.5">
                              <div className="flex items-start gap-1 font-medium text-rose-700">
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{item.errors.join(" · ")}</span>
                              </div>
                              {hasSug && (
                                <div className="flex items-center gap-1 text-zinc-900">
                                  <Wand2 className="h-3 w-3 shrink-0" />
                                  <span>
                                    Suggestion: <strong>{item.suggestions[0].suggested}</strong>
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : hasSug ? (
                            <div className="flex items-center gap-1 font-medium text-zinc-900">
                              <Wand2 className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Fix typo → <strong>{item.suggestions[0].suggested}</strong>
                              </span>
                            </div>
                          ) : item.fuzzy_match_reason ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1 font-medium text-amber-700">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  Possible dup: {item.fuzzy_match_reason}
                                  {item.fuzzy_match_row ? ` (row #${item.fuzzy_match_row})` : " (in CRM)"}
                                </span>
                              </div>
                              {hasDiffs && (
                                <button
                                  onClick={() => setExpandedRow(isExpanded ? null : item.row_index)}
                                  className="text-[10.5px] font-medium text-emerald-700 hover:underline"
                                >
                                  + {item.diffs.length} auto-clean{item.diffs.length === 1 ? "" : "s"}
                                </button>
                              )}
                            </div>
                          ) : hasDiffs ? (
                            <button
                              onClick={() => setExpandedRow(isExpanded ? null : item.row_index)}
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {item.diffs.length} auto-clean{item.diffs.length === 1 ? "" : "s"}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Clean
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <button
                            onClick={() => onToggleIgnoreRow(item.row_index)}
                            title={isIgnored ? "Restore row" : "Ignore row"}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-slate-100 hover:text-zinc-800"
                          >
                            {isIgnored ? <RotateCcw className="h-3.5 w-3.5 text-zinc-900" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Before -> After Diff Panel */}
                      {isExpanded && (
                        <tr className="bg-zinc-50/90">
                          <td colSpan={activeFieldKeys.length + 5} className="px-8 py-3">
                            <div className="space-y-1.5">
                              {item.diffs.map((d, di) => (
                                <div key={di} className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="w-24 font-semibold uppercase tracking-wide text-zinc-500">
                                    {d.field}
                                  </span>
                                  <span className="rounded bg-rose-50 px-2 py-0.5 font-mono text-rose-700 line-through">
                                    {d.before || "(empty)"}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-zinc-400" />
                                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-700">
                                    {d.after}
                                  </span>
                                  <span className="text-zinc-400">({d.reason})</span>
                                </div>
                              ))}
                              {item.suggestions.map((sg, si) => (
                                <div key={`sg-${si}`} className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="w-24 font-semibold uppercase tracking-wide text-zinc-900">
                                    {sg.field}
                                  </span>
                                  <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-amber-800">
                                    {sg.current}
                                  </span>
                                  <ArrowRight className="h-3 w-3 text-zinc-400" />
                                  <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono font-semibold text-zinc-900">
                                    {sg.suggested}
                                  </span>
                                  <span className="text-zinc-500">({sg.reason} — click Auto-Fix above)</span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Mapping
        </button>

        <div className="flex items-center gap-3">
          {summary.errors > 0 && (
            <span className="text-xs text-rose-600">
              {summary.errors} error row(s) will be skipped &amp; downloadable as CSV.
            </span>
          )}
          <button
            onClick={() => onCommit(true)}
            disabled={busy || (readyCount === 0 && summary.skipped === 0)}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" />
            {busy ? "Importing..." : `Import ${readyCount} Valid Row(s) to CRM`}
          </button>
        </div>
      </div>
    </div>
  );
}
