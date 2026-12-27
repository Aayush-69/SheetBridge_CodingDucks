import type { CanonicalField, FieldMeta, HeaderMapping } from "../types";
import { loadAliasMemory, normalizeAliasKey } from "./storage";

export const CRM_FIELDS: FieldMeta[] = [
  { key: "full_name", label: "Full Name", required: true },
  { key: "email", label: "Email", required: true },
  { key: "phone", label: "Phone", required: false },
  { key: "company", label: "Company", required: false },
  { key: "city", label: "City", required: false },
  { key: "deal_value_inr", label: "Deal Value (₹)", required: false },
  { key: "invoice_amount_inr", label: "Invoice Amount (₹)", required: true },
  { key: "invoice_date", label: "Invoice Date", required: false },
  { key: "gstin", label: "GSTIN", required: false },
  { key: "notes", label: "Notes", required: false },
];

export const FIELD_LABEL_MAP: Record<CanonicalField, string> = CRM_FIELDS.reduce(
  (acc, f) => {
    acc[f.key] = f.label;
    return acc;
  },
  {} as Record<CanonicalField, string>
);

const FIELD_SYNONYMS: Record<CanonicalField, string[]> = {
  full_name: [
    "full name", "fullname", "party name", "party", "client name", "client",
    "contact name", "contact", "customer name", "customer", "name", "lead name", "person",
  ],
  email: [
    "email", "mail id", "email id", "e mail", "e mail id", "email address",
    "mail", "work email", "billing email", "contact email", "gmail",
  ],
  phone: [
    "phone", "mob", "mobile", "mobile no", "mobile number", "phone no", "phone number",
    "contact no", "contact number", "tel", "telephone", "whatsapp", "cell", "number", "ph",
  ],
  company: [
    "company", "company name", "firm", "org", "organization", "business", "business name",
    "account", "account name", "co", "vendor",
  ],
  city: ["city", "location", "town", "place", "branch", "hq"],
  deal_value_inr: [
    "deal value inr", "deal value", "deal val", "base amount", "subtotal", "taxable value",
    "net amount", "order value", "deal amt", "base amt", "value", "deal",
  ],
  invoice_amount_inr: [
    "invoice amount inr", "invoice amount", "bill amt", "bill amount", "total amt",
    "total amount", "gross amount", "final amount", "amount inr", "invoice amt",
    "grand total", "payable", "total", "amount", "bill",
  ],
  invoice_date: [
    "invoice date", "bill date", "date", "txn date", "order date", "created date", "dt", "due date",
  ],
  gstin: ["gstin", "gst no", "gst number", "gst", "tax id"],
  notes: ["notes", "note", "remarks", "remark", "comments", "comment", "description", "desc"],
};

export function autoMapHeaders(headers: string[]): HeaderMapping[] {
  const memory = loadAliasMemory();
  const usedTargets = new Set<CanonicalField>();
  const results: Array<{ header: string; field: CanonicalField | ""; confidence: number; remembered: boolean }> = [];

  // Pass 1: exact alias memory matches win immediately (100% confidence)
  for (const h of headers) {
    const key = normalizeAliasKey(h);
    const saved = memory[key];
    if (saved && !usedTargets.has(saved)) {
      usedTargets.add(saved);
      results.push({ header: h, field: saved, confidence: 100, remembered: true });
    } else {
      results.push({ header: h, field: "", confidence: 0, remembered: false });
    }
  }

  // Pass 2: synonym scoring for remaining headers
  const candidates: Array<{ idx: number; field: CanonicalField; score: number }> = [];
  results.forEach((item, idx) => {
    if (item.field) return;
    const norm = normalizeAliasKey(item.header);
    if (!norm) return;
    for (const meta of CRM_FIELDS) {
      const f = meta.key;
      if (usedTargets.has(f)) continue;
      let best = 0;
      for (const syn of FIELD_SYNONYMS[f]) {
        if (norm === syn) best = Math.max(best, 98);
        else if (norm.replace(/\s+/g, "") === syn.replace(/\s+/g, "")) best = Math.max(best, 94);
        else if (syn.length >= 3 && norm.split(" ").includes(syn)) best = Math.max(best, 80);
        else if (syn.length >= 4 && norm.includes(syn)) best = Math.max(best, 72);
      }
      if (best >= 65) candidates.push({ idx, field: f, score: best });
    }
  });

  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    if (results[c.idx].field || usedTargets.has(c.field)) continue;
    results[c.idx].field = c.field;
    results[c.idx].confidence = c.score;
    usedTargets.add(c.field);
  }

  return results.map((r) => ({
    sourceHeader: r.header,
    targetField: r.field,
    confidence: r.confidence,
    remembered: r.remembered,
  }));
}
