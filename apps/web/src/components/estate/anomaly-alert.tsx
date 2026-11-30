"use client";

import { motion } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Anomaly } from "@griefbridge/shared";

interface AnomalyAlertProps {
  anomaly: Anomaly;
  /** Called when the user closes the alert; the page saves it so it stays dismissed. */
  onDismiss?: () => void;
}

const urgencyConfig = {
  critical: {
    bg: "bg-red-500/10 border-red-500/30",
    icon: "text-red-400",
    text: "text-red-300",
  },
  high: {
    bg: "bg-orange-500/10 border-orange-500/30",
    icon: "text-orange-400",
    text: "text-orange-300",
  },
  medium: {
    bg: "bg-yellow-500/10 border-yellow-500/30",
    icon: "text-yellow-400",
    text: "text-yellow-300",
  },
};

export function AnomalyAlert({ anomaly, onDismiss }: AnomalyAlertProps) {
  const [dismissed, setDismissed] = useState(false);
  // Older saved data can hold an urgency this component has no style for; never crash on it.
  const config = urgencyConfig[anomaly.urgency] ?? urgencyConfig.medium;

  if (dismissed) return null;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className={cn("rounded-xl border p-4 mb-4 flex items-start gap-3", config.bg)}
    >
      <AlertTriangle className={cn("w-5 h-5 mt-0.5 shrink-0", config.icon)} />
      <div className="flex-1">
        <p className={cn("text-sm font-medium", config.text)}>
          {anomaly.type === "expiring_soon" && "⏰ Expiring Soon"}
          {anomaly.type === "urgent_action" && "🚨 Urgent Action Required"}
          {anomaly.type === "missing_document" && "📋 Missing Document"}
          {anomaly.type === "discrepancy" && "⚠️ Discrepancy Detected"}
        </p>
        <p className="text-sm text-muted-foreground mt-1">{anomaly.description}</p>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Suggested: {anomaly.suggestedAction}
        </p>
      </div>
      <button
        onClick={() => {
          setDismissed(true);
          onDismiss?.();
        }}
        aria-label="Dismiss alert"
        className="text-muted-foreground hover:text-foreground"
      >
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}
