"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface DeleteButtonProps {
  /** Describes what will be removed, e.g. "this document". Used in the confirmation. */
  label: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
}

/** A trash icon that asks for a second click before anything is permanently removed. */
export function DeleteButton({ label, onConfirm, className }: DeleteButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setConfirming(true);
        }}
        aria-label={`Delete ${label}`}
        className={cn("text-muted-foreground/60 hover:text-red-400 transition-colors", className)}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      role="alertdialog"
      aria-label={`Confirm deleting ${label}`}
      className={cn("flex items-center gap-2 text-[11px]", className)}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="text-muted-foreground">Remove {label} for good?</span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setConfirming(false);
          }
        }}
        className="text-red-400 hover:text-red-300 font-medium disabled:opacity-50"
      >
        {busy ? "Removing…" : "Remove"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setConfirming(false)}
        className="text-muted-foreground hover:text-foreground"
      >
        Keep
      </button>
    </div>
  );
}
