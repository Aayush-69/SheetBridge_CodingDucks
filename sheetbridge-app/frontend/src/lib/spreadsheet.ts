import type { ParsedSheetData } from "../types";

export interface LoadedWorkbook {
  filename: string;
  sheetNames: string[];
  buffer: ArrayBuffer;
}

export interface SheetParseResult extends ParsedSheetData {
  headerRowIndex: number;
  previewMatrix: string[][];
}

/**
 * Dynamically imports SheetJS only when needed, keeping the initial bundle small.
 */
export async function openSpreadsheetFile(file: File): Promise<LoadedWorkbook> {
  const buffer = await file.arrayBuffer();
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buffer, { type: "array", raw: true });
  return {
    filename: file.name,
    sheetNames: wb.SheetNames,
    buffer,
  };
}

export async function parseSheetFromWorkbook(
  workbook: LoadedWorkbook,
  sheetName: string,
  explicitHeaderRow?: number
): Promise<SheetParseResult> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(workbook.buffer, { type: "array", raw: true, cellDates: false });
  const ws = wb.Sheets[sheetName];
  if (!ws) {
    return { filename: workbook.filename, sheetName, headers: [], rows: [], headerRowIndex: 0, previewMatrix: [] };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: true });
  if (matrix.length === 0) {
    return { filename: workbook.filename, sheetName, headers: [], rows: [], headerRowIndex: 0, previewMatrix: [] };
  }

  let headerIdx =
    typeof explicitHeaderRow === "number" && explicitHeaderRow >= 0 && explicitHeaderRow < matrix.length
      ? explicitHeaderRow
      : matrix.findIndex((row) =>
          Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== "")
        );
  if (headerIdx < 0) headerIdx = 0;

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

  const rows: Record<string, unknown>[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const arr = (matrix[r] || []) as unknown[];
    const hasData = arr.some((c) => c !== null && c !== undefined && String(c).trim() !== "");
    if (!hasData) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      const val = arr[cIdx];
      obj[h] = val === undefined || val === null ? "" : val;
    });
    rows.push(obj);
  }

  const previewMatrix = matrix.slice(0, 6).map((row) =>
    (Array.isArray(row) ? row : []).slice(0, 8).map((c) => String(c ?? "").trim())
  );

  return { filename: workbook.filename, sheetName, headers, rows, headerRowIndex: headerIdx, previewMatrix };
}

export async function exportRecordsToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, unknown>[]
): Promise<void> {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}
