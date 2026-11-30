"use client";

import { motion } from "framer-motion";
import { FileText, CheckCircle, Loader2, AlertTriangle, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { DOCUMENT_TYPES } from "@griefbridge/shared";
import { DeleteButton } from "@/components/shared/delete-button";
import type { EstateDocument } from "@griefbridge/shared";

interface DocumentCardProps {
  document: EstateDocument;
  onDelete?: (id: string) => void | Promise<void>;
}

const priorityColors = {
  critical: "text-red-400 bg-red-500/10",
  high: "text-orange-400 bg-orange-500/10",
  medium: "text-yellow-400 bg-yellow-500/10",
  low: "text-green-400 bg-green-500/10",
};

export function DocumentCard({ document: doc, onDelete }: DocumentCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      className="glass-card rounded-2xl p-5 hover:border-memorial-400/30 transition-colors"
    >
      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        <div className="p-2.5 rounded-xl bg-memorial-500/10 shrink-0">
          <FileText className="w-5 h-5 text-memorial-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{doc.fileName}</p>
          <p className="text-xs text-muted-foreground">
            {DOCUMENT_TYPES[doc.fileType] ?? doc.fileType}
          </p>
        </div>
        {doc.processed ? (
          <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
        ) : (
          <Loader2 className="w-4 h-4 text-muted-foreground animate-spin shrink-0" />
        )}
      </div>

      {/* Extracted data */}
      {doc.extractedData && (
        <div className="space-y-3">
          {/* Summary */}
          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {doc.extractedData.summary}
          </p>

          {/* Key dates */}
          {doc.extractedData.importantDates?.length > 0 && (
            <div className="space-y-1">
              {doc.extractedData.importantDates.slice(0, 2).map((date, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <Calendar className="w-3 h-3 text-candle-400 shrink-0" />
                  <span className="text-muted-foreground">{date.label}:</span>
                  <span
                    className={cn(
                      "font-medium",
                      date.urgency === "critical" ? "text-red-400" : "text-candle-300"
                    )}
                  >
                    {date.date}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Action items count */}
          {doc.extractedData.actionItems?.length > 0 && (
            <div className="flex items-center gap-2 text-xs bg-muted/50 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3 h-3 text-candle-400" />
              <span className="text-muted-foreground">
                {doc.extractedData.actionItems.length} action items generated
              </span>
            </div>
          )}
        </div>
      )}

      {!doc.processed && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-3 h-3 animate-spin" />
          Analyzing document with AI…
        </div>
      )}

      {onDelete && (
        <div className="flex justify-end mt-4">
          <DeleteButton label="this document" onConfirm={() => onDelete(doc.id)} />
        </div>
      )}
    </motion.div>
  );
}
