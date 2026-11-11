"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckSquare, Filter, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaskCard } from "@/components/estate/task-card";
import { DEFAULT_TASKS, TASK_TIMELINES } from "@griefbridge/shared";
import type { ActionItem, TaskCategory } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

type Timeline = "week1" | "month1" | "month3" | "month6" | "year1";

function buildDefaultTasks(): ActionItem[] {
  return DEFAULT_TASKS.map((t, i) => ({
    ...t,
    id: `default-${i}`,
    priority: t.priority as ActionItem["priority"],
    category: t.category as TaskCategory,
    timeline: t.timeline as ActionItem["timeline"],
    completed: false,
  }));
}

export default function TasksPage() {
  const [tasks, setTasks] = useState<ActionItem[]>(buildDefaultTasks());
  const [activeTimeline, setActiveTimeline] = useState<Timeline | "all">("all");
  const [activeCategory, setActiveCategory] = useState<TaskCategory | "all">("all");

  const toggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const filtered = tasks.filter((t) => {
    if (activeTimeline !== "all" && t.timeline !== activeTimeline) return false;
    if (activeCategory !== "all" && t.category !== activeCategory) return false;
    return true;
  });

  const completed = tasks.filter((t) => t.completed).length;
  const percent = Math.round((completed / tasks.length) * 100);

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <h1 className="font-serif text-3xl font-semibold flex items-center gap-3 mb-2">
          <CheckSquare className="w-8 h-8 text-green-400" />
          Estate Checklist
        </h1>
        <p className="text-muted-foreground">
          Everything that needs to happen, prioritized by urgency and timeline.
        </p>
      </motion.div>

      {/* Progress bar */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="glass-card rounded-xl p-5 mb-6"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium">Overall progress</span>
          <span className="text-sm text-muted-foreground">
            {completed} of {tasks.length} tasks complete
          </span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-candle-500 to-green-500 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.8, delay: 0.3 }}
          />
        </div>
        <p className="text-xs text-muted-foreground mt-2">{percent}% complete</p>
      </motion.div>

      {/* Timeline filter */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex flex-wrap gap-2 mb-4"
      >
        <Button
          size="sm"
          variant={activeTimeline === "all" ? "default" : "outline"}
          onClick={() => setActiveTimeline("all")}
          className="text-xs"
        >
          All timelines
        </Button>
        {(Object.entries(TASK_TIMELINES) as [Timeline, string][]).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={activeTimeline === key ? "default" : "outline"}
            onClick={() => setActiveTimeline(key)}
            className="text-xs"
          >
            <Clock className="w-3 h-3 mr-1" />
            {label}
          </Button>
        ))}
      </motion.div>

      {/* Task list */}
      <div className="space-y-3">
        <AnimatePresence>
          {filtered
            .sort((a, b) => {
              const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
              return priorityOrder[a.priority] - priorityOrder[b.priority];
            })
            .map((task) => (
              <TaskCard key={task.id} task={task} onToggle={toggleTask} />
            ))}
        </AnimatePresence>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <CheckSquare className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No tasks match the current filter.</p>
        </div>
      )}
    </div>
  );
}
