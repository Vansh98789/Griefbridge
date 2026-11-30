"use client";

import { motion } from "framer-motion";
import { CheckCircle, Circle, Clock, Info, PenLine } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { TASK_TIMELINES } from "@griefbridge/shared";
import { describeDue, type DueTone } from "@/lib/dates";
import type { ActionItem } from "@griefbridge/shared";

interface TaskCardProps {
  task: ActionItem;
  onToggle: (id: string) => void;
  /** The user's local date, YYYY-MM-DD, used to word the due date. */
  today: string;
  /** Change a task's date; pass null to go back to the suggested date. */
  onDueDateChange?: (id: string, dueDate: string | null) => void | Promise<void>;
  /** Open the letter drafter for this task. Offered only for tasks that mean contacting someone. */
  onOpenDraft?: (task: ActionItem) => void;
}

const dueToneClass: Record<DueTone, string> = {
  none: "text-muted-foreground",
  normal: "text-muted-foreground",
  soon: "text-candle-300",
  past: "text-orange-300",
};

const priorityConfig = {
  critical: {
    border: "border-l-red-500",
    badge: "bg-red-500/10 text-red-400 border-red-500/20",
    label: "Critical",
  },
  high: {
    border: "border-l-orange-500",
    badge: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    label: "High",
  },
  medium: {
    border: "border-l-yellow-500",
    badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    label: "Medium",
  },
  low: {
    border: "border-l-green-500",
    badge: "bg-green-500/10 text-green-400 border-green-500/20",
    label: "Low",
  },
};

export function TaskCard({ task, onToggle, today, onDueDateChange, onOpenDraft }: TaskCardProps) {
  const [expanded, setExpanded] = useState(false);
  const config = priorityConfig[task.priority];
  const due = describeDue(task, today);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className={cn(
        "glass-card rounded-xl border-l-4 transition-all duration-200",
        config.border,
        task.completed ? "opacity-60" : ""
      )}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          {/* Checkbox */}
          <button
            onClick={() => onToggle(task.id)}
            className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground transition-colors"
          >
            {task.completed ? (
              <CheckCircle className="w-5 h-5 text-green-400" />
            ) : (
              <Circle className="w-5 h-5" />
            )}
          </button>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <p
                className={cn(
                  "text-sm font-medium leading-snug",
                  task.completed && "line-through text-muted-foreground"
                )}
              >
                {task.title}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    "text-[10px] font-medium px-2 py-0.5 rounded-full border",
                    config.badge
                  )}
                >
                  {config.label}
                </span>
                <button
                  onClick={() => setExpanded(!expanded)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-1.5">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="w-3 h-3" />
                {TASK_TIMELINES[task.timeline as keyof typeof TASK_TIMELINES]}
              </span>
              <span className="text-xs text-muted-foreground capitalize">
                {task.category.replace("_", " ")}
              </span>
            </div>
            {due.text && (
              <p className={cn("text-xs mt-1.5", dueToneClass[due.tone])}>{due.text}</p>
            )}
            {task.canDraft && onOpenDraft && (
              <button
                type="button"
                onClick={() => onOpenDraft(task)}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-candle-400 hover:text-candle-300 border border-candle-400/30 hover:border-candle-400/60 rounded-full px-3 py-1 transition-colors"
              >
                <PenLine className="w-3 h-3" />
                Handle it for me
              </button>
            )}

            {/* Expanded details */}
            {expanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-3 space-y-2"
              >
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {task.description}
                </p>
                {onDueDateChange && (
                  <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor={`due-${task.id}`} className="text-xs text-muted-foreground">
                      {task.dueDate ? "Change the date" : "Set a date"}
                    </label>
                    <input
                      id={`due-${task.id}`}
                      type="date"
                      value={task.dueDate ?? ""}
                      min="1900-01-01"
                      max="2100-12-31"
                      onChange={(e) => {
                        if (e.target.value) onDueDateChange(task.id, e.target.value);
                      }}
                      className="bg-card border border-border rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-candle-400/50"
                    />
                    {task.dueSource && task.dueSource !== "suggested" && (
                      <button
                        type="button"
                        onClick={() => onDueDateChange(task.id, null)}
                        className="text-xs text-candle-400 hover:text-candle-300"
                      >
                        Use the suggested date
                      </button>
                    )}
                  </div>
                )}
                {task.legalContext && (
                  <div className="bg-memorial-500/10 rounded-lg p-3 border border-memorial-400/20">
                    <p className="text-xs text-memorial-300 font-medium mb-1">
                      Legal context
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {task.legalContext}
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
