"use client";

import { motion } from "framer-motion";
import { CalendarClock, Copy, FileQuestion, Link2 } from "lucide-react";
import type { EstateInsights } from "@griefbridge/shared";

interface EstateInsightsPanelProps {
  insights: EstateInsights;
  /** Closes a suggestion. The page saves it so it stays closed. `key` is the insight's own key. */
  onDismiss: (key: string) => void;
}

/** How many names to show before saying "and N more". */
const MAX_FILES_SHOWN = 3;

function fileList(files: { fileName: string }[]): string {
  const names = files.slice(0, MAX_FILES_SHOWN).map((f) => f.fileName);
  const extra = files.length - names.length;
  return extra > 0 ? `${names.join(", ")} and ${extra} more` : names.join(", ");
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-4 first:pt-0 last:pb-0 border-b border-border/30 last:border-0">
      <h3 className="text-sm font-medium flex items-center gap-2 mb-2">
        {icon}
        {title}
      </h3>
      <ul className="space-y-2">{children}</ul>
    </section>
  );
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-xs text-muted-foreground hover:text-candle-300 underline-offset-2 hover:underline shrink-0"
    >
      {label}
    </button>
  );
}

/** What is worth a gentle look across all the documents. Renders nothing when there is nothing. */
export function EstateInsightsPanel({ insights, onDismiss }: EstateInsightsPanelProps) {
  const { expiring, connections, duplicates, missing } = insights;
  if (!expiring.length && !connections.length && !duplicates.length && !missing.length) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl p-6 mb-6"
    >
      <h2 className="font-serif text-lg font-semibold mb-1">Worth a gentle look</h2>
      <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
        Worked out from what was already read from your documents. Nothing new is sent to an AI.
        These are suggestions, so close anything that doesn&apos;t apply.
      </p>

      {expiring.length > 0 && (
        <Section icon={<CalendarClock className="w-4 h-4 text-candle-400" />} title="Dates that are ending">
          {expiring.map((item) => (
            <li key={item.key} className="text-sm">
              <span className={item.status === "soon" ? "text-candle-300" : "text-muted-foreground"}>
                {item.label}
              </span>
              <span className="text-xs text-muted-foreground block">
                {item.status === "passed" ? "Passed: " : ""}
                {item.message}
              </span>
            </li>
          ))}
        </Section>
      )}

      {missing.length > 0 && (
        <Section icon={<FileQuestion className="w-4 h-4 text-candle-400" />} title="Papers you may want to look for">
          {missing.map((item) => (
            <li key={item.key} className="flex items-start justify-between gap-4 text-sm">
              <div>
                <span>{item.title}</span>
                <span className="text-xs text-muted-foreground block">{item.body}</span>
              </div>
              <CloseButton label="Not needed" onClick={() => onDismiss(item.key)} />
            </li>
          ))}
        </Section>
      )}

      {duplicates.length > 0 && (
        <Section icon={<Copy className="w-4 h-4 text-candle-400" />} title="Possibly the same document">
          {duplicates.map((item) => (
            <li key={item.key} className="flex items-start justify-between gap-4 text-sm">
              <div>
                <span>{fileList(item.documents)}</span>
                <span className="text-xs text-muted-foreground block">
                  These may be one document uploaded more than once ({item.reason}).
                </span>
              </div>
              <CloseButton label="They're different" onClick={() => onDismiss(item.key)} />
            </li>
          ))}
        </Section>
      )}

      {connections.length > 0 && (
        <Section icon={<Link2 className="w-4 h-4 text-candle-400" />} title="Names that appear in more than one document">
          {connections.map((item) => (
            <li key={`${item.type}:${item.name}`} className="text-sm">
              <span>{item.name}</span>
              <span className="text-xs text-muted-foreground block">
                In {item.documents.length} documents: {fileList(item.documents)}
              </span>
            </li>
          ))}
        </Section>
      )}
    </motion.div>
  );
}
