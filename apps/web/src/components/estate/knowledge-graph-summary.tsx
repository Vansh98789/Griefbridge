"use client";

import { motion } from "framer-motion";
import { TrendingUp, DollarSign, User, Building } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { EstateDocument } from "@griefbridge/shared";

interface KnowledgeGraphSummaryProps {
  documents: EstateDocument[];
}

export function KnowledgeGraphSummary({ documents }: KnowledgeGraphSummaryProps) {
  // Aggregate data from all processed documents
  const processed = documents.filter((d) => d.processed && d.extractedData);
  const allEntities = processed.flatMap((d) => d.extractedData?.keyEntities ?? []);
  const allValues = processed.flatMap((d) => d.extractedData?.monetaryValues ?? []);
  const allActionItems = processed.flatMap((d) => d.extractedData?.actionItems ?? []);

  // Only add amounts that share a currency. Use the most common currency for the totals and
  // say so if some amounts in other currencies were left out.
  const amountOf = (value: { amount: unknown }) => {
    const n = Number(value.amount);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const currencyCounts = new Map<string, number>();
  for (const v of allValues) {
    const currency = v.currency || "USD";
    currencyCounts.set(currency, (currencyCounts.get(currency) ?? 0) + 1);
  }
  const mainCurrency =
    [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";
  const inMainCurrency = allValues.filter((v) => (v.currency || "USD") === mainCurrency);
  const leftOutCount = allValues.length - inMainCurrency.length;

  const totalAssets = inMainCurrency
    .filter((v) => v.type === "asset" || v.type === "account" || v.type === "insurance")
    .reduce((sum, v) => sum + amountOf(v), 0);

  const totalLiabilities = inMainCurrency
    .filter((v) => v.type === "liability")
    .reduce((sum, v) => sum + amountOf(v), 0);

  const criticalTasks = allActionItems.filter((t) => t.priority === "critical");

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="glass-card rounded-2xl p-6 mb-6"
    >
      <h3 className="font-serif text-lg font-semibold mb-4 flex items-center gap-2">
        <TrendingUp className="w-5 h-5 text-memorial-400" />
        Estate Overview
      </h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div className="bg-muted/30 rounded-xl p-4 text-center">
          <DollarSign className="w-5 h-5 text-green-400 mx-auto mb-1" />
          <p className="text-xs text-muted-foreground">Total Assets</p>
          <p className="text-lg font-semibold text-green-400 mt-1">
            {totalAssets > 0 ? formatCurrency(totalAssets, mainCurrency) : "—"}
          </p>
        </div>
        <div className="bg-muted/30 rounded-xl p-4 text-center">
          <DollarSign className="w-5 h-5 text-red-400 mx-auto mb-1" />
          <p className="text-xs text-muted-foreground">Liabilities</p>
          <p className="text-lg font-semibold text-red-400 mt-1">
            {totalLiabilities > 0 ? formatCurrency(totalLiabilities, mainCurrency) : "—"}
          </p>
        </div>
        <div className="bg-muted/30 rounded-xl p-4 text-center">
          <User className="w-5 h-5 text-memorial-400 mx-auto mb-1" />
          <p className="text-xs text-muted-foreground">Entities Found</p>
          <p className="text-lg font-semibold text-memorial-300 mt-1">
            {allEntities.length}
          </p>
        </div>
        <div className="bg-muted/30 rounded-xl p-4 text-center">
          <Building className="w-5 h-5 text-candle-400 mx-auto mb-1" />
          <p className="text-xs text-muted-foreground">Critical Items</p>
          <p className="text-lg font-semibold text-candle-400 mt-1">
            {criticalTasks.length}
          </p>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground/70 mb-4">
        These figures were read from your documents by AI. Please check them against the originals.
        {leftOutCount > 0 &&
          ` ${leftOutCount} amount${leftOutCount === 1 ? "" : "s"} in other currencies ${
            leftOutCount === 1 ? "is" : "are"
          } not included in the totals.`}
      </p>

      {allEntities.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
            Key entities identified
          </p>
          <div className="flex flex-wrap gap-2">
            {allEntities.slice(0, 8).map((entity, i) => (
              <span
                key={i}
                className="text-xs bg-memorial-500/10 text-memorial-300 px-2.5 py-1 rounded-full border border-memorial-400/20"
              >
                {entity.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
