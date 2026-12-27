import type { ProcessedRow, RawRowData } from "../types";

export async function parseSpreadsheetFile(
  file: File
): Promise<{ filename: string; sheetName: string; headers: string[]; rows: RawRowData[] }> {
  const buf = await file.arrayBuffer();
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array", raw: false, cellDates: false });
  const sheetName = wb.SheetNames[0] || "Sheet1";
  const ws = wb.Sheets[sheetName];
  if (!ws) return { filename: file.name, sheetName, headers: [], rows: [] };

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: false });
  const headerIdx = matrix.findIndex((row) =>
    Array.isArray(row) && row.some((c) => String(c ?? "").trim() !== "")
  );
  if (headerIdx < 0) return { filename: file.name, sheetName, headers: [], rows: [] };

  const rawHeaders = (matrix[headerIdx] || []) as unknown[];
  const headers: string[] = [];
  const used = new Map<string, number>();
  rawHeaders.forEach((h, i) => {
    let label = String(h ?? "").trim() || `Column ${i + 1}`;
    const count = used.get(label) || 0;
    used.set(label, count + 1);
    if (count > 0) label = `${label} (${count + 1})`;
    headers.push(label);
  });

  const rows: RawRowData[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const arr = (matrix[r] || []) as unknown[];
    if (!arr.some((c) => String(c ?? "").trim() !== "")) continue;
    const raw: Record<string, string> = {};
    headers.forEach((h, idx) => {
      raw[h] = String(arr[idx] ?? "");
    });
    rows.push({ rowNumber: rows.length + 1, raw });
  }

  return { filename: file.name, sheetName, headers, rows };
}

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadBlockedRowsCSV(rows: ProcessedRow[], filename = "SheetBridge_Blocked_Rows.csv"): void {
  const targets = rows.filter(
    (r) => r.riskStatus === "Block" || r.approvalState === "Rejected" || r.riskStatus === "Review"
  );
  const header = [
    "row_number",
    "risk_status",
    "risk_score",
    "approval_state",
    "issues",
    "full_name",
    "email",
    "phone",
    "company",
    "city",
    "deal_value_inr",
    "invoice_amount_inr",
    "expected_invoice_18pct_gst",
    "invoice_date",
    "gstin",
    "notes",
  ];
  const lines = [
    header.join(","),
    ...targets.map((r) =>
      [
        r.rowNumber,
        r.riskStatus,
        r.riskScore,
        r.approvalState,
        r.issues.join(" | "),
        r.cleaned.full_name,
        r.cleaned.email,
        r.cleaned.phone,
        r.cleaned.company,
        r.cleaned.city,
        r.cleaned.deal_value_inr,
        r.cleaned.invoice_amount_inr,
        r.cleaned.expected_invoice_inr,
        r.cleaned.invoice_date,
        r.cleaned.gstin,
        r.cleaned.notes,
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
