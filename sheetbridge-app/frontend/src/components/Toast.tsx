import { AlertTriangle, Check, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  tone: "default" | "crimson";
  text: string;
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  if (!toast) return null;
  const isErr = toast.tone === "crimson";
  return (
    <div
      className={`no-print fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl ${
        isErr
          ? "border-[#DC2626] bg-[#4C0519] text-[#F5F5F5]"
          : "border-[#3F3F46] bg-[#141418] text-[#F5F5F5]"
      }`}
    >
      {isErr ? (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
      ) : (
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F5F5F5]" />
      )}
      <span className="flex-1 leading-relaxed">{toast.text}</span>
      <button onClick={onDismiss} className="text-[#A1A1AA] hover:text-white" aria-label="Dismiss">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
