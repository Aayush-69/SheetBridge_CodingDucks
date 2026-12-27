import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface ToastItem {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}

export function Toast({ toast, onDismiss }: { toast: ToastItem | null; onDismiss: () => void }) {
  if (!toast) return null;
  const styles =
    toast.kind === "error"
      ? "border-rose-200 bg-rose-50 text-rose-800"
      : toast.kind === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-slate-200 bg-white text-slate-800";

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${styles}`}
    >
      {toast.kind === "error" ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
      )}
      <span className="flex-1 leading-relaxed">{toast.text}</span>
      <button onClick={onDismiss} className="opacity-60 hover:opacity-100" aria-label="Dismiss">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
