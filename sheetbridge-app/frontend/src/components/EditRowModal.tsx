import { useEffect, useState } from "react";
import { Calculator, X } from "lucide-react";
import type { CanonicalField, ProcessedRow } from "../types";
import { formatINR } from "../lib/format";

interface Props {
  row: ProcessedRow | null;
  onClose: () => void;
  onSave: (rowId: string, patch: Partial<Record<CanonicalField, string>>) => void;
}

export function EditRowModal({ row, onClose, onSave }: Props) {
  const [form, setForm] = useState<Record<CanonicalField, string>>({
    full_name: "",
    email: "",
    phone: "",
    company: "",
    city: "",
    deal_value_inr: "",
    invoice_amount_inr: "",
    invoice_date: "",
    gstin: "",
    notes: "",
  });

  useEffect(() => {
    if (!row) return;
    setForm({
      full_name: row.cleaned.full_name || row.raw.full_name,
      email: row.cleaned.email || row.raw.email,
      phone: row.cleaned.phone || row.raw.phone,
      company: row.cleaned.company || row.raw.company,
      city: row.cleaned.city || row.raw.city,
      deal_value_inr: row.cleaned.deal_value_inr ? String(row.cleaned.deal_value_inr) : row.raw.deal_value_inr,
      invoice_amount_inr: row.cleaned.invoice_amount_inr ? String(row.cleaned.invoice_amount_inr) : row.raw.invoice_amount_inr,
      invoice_date: row.cleaned.invoice_date || row.raw.invoice_date,
      gstin: row.cleaned.gstin || row.raw.gstin,
      notes: row.cleaned.notes || row.raw.notes,
    });
  }, [row]);

  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [row, onClose]);

  if (!row) return null;

  const dealNum = Number(String(form.deal_value_inr).replace(/[₹,\s]/g, "")) || 0;
  const expectedGst = Math.round(dealNum * 1.18 * 100) / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(row.id, form);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#26262C] bg-[#141418] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#26262C] px-6 py-4">
          <div>
            <h3 className="text-sm font-bold text-[#F5F5F5]">Edit Row #{row.rowNumber}</h3>
            <p className="mt-0.5 text-[11.5px] text-[#A1A1AA]">
              Saving immediately re-runs validation, 18% GST verification, and risk scoring.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#26262C] hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 text-xs">
          {row.issueDetails.length > 0 && (
            <div className="rounded-xl border border-[#DC2626]/40 bg-[#4C0519]/40 px-4 py-2.5 text-[#F5F5F5]">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                Active Issues
              </div>
              <ul className="space-y-0.5 text-[11.5px]">
                {row.issueDetails.map((d, i) => (
                  <li key={i}>• {d}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Full Name *</span>
              <input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Email *</span>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Phone</span>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Company</span>
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Deal Value (₹)</span>
              <input
                value={form.deal_value_inr}
                onChange={(e) => setForm({ ...form, deal_value_inr: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-semibold text-[#A1A1AA]">Invoice Amount (₹) *</span>
                {dealNum > 0 && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, invoice_amount_inr: String(expectedGst) })}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#DC2626] hover:underline"
                  >
                    <Calculator className="h-3 w-3" />
                    Set 18% ({formatINR(expectedGst)})
                  </button>
                )}
              </div>
              <input
                value={form.invoice_amount_inr}
                onChange={(e) => setForm({ ...form, invoice_amount_inr: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Invoice Date (YYYY-MM-DD)</span>
              <input
                value={form.invoice_date}
                onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label>
              <span className="mb-1 block font-semibold text-[#A1A1AA]">City</span>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label className="col-span-2">
              <span className="mb-1 block font-semibold text-[#A1A1AA]">GSTIN</span>
              <input
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 font-mono text-[11.5px] text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
            <label className="col-span-2">
              <span className="mb-1 block font-semibold text-[#A1A1AA]">Notes</span>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-[#26262C] bg-[#0B0B0D] px-3 py-2 text-[#F5F5F5] outline-none focus:border-[#DC2626]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#26262C] bg-[#0B0B0D] px-4 py-2 font-semibold text-[#A1A1AA] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#DC2626] px-5 py-2 font-semibold text-white hover:bg-[#B91C1C]"
            >
              Save &amp; Re-Validate
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
