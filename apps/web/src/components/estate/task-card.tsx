"use client";

import { motion } from "framer-motion";
import { CheckCircle, Circle, Clock, Info } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { TASK_TIMELINES } from "@griefbridge/shared";
import type { ActionItem } from "@griefbridge/shared";

interface TaskCardProps {
  task: ActionItem;
  onToggle: (id: string) => void;
}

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

export function TaskCard({ task, onToggle }: TaskCardProps) {
  const [expanded, setExpanded] = useState(false);
  const config = priorityConfig[task.priority];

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
