"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckSquare, Filter, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaskCard } from "@/components/estate/task-card";
import { LetterDrafter } from "@/components/estate/letter-drafter";
import { TASK_TIMELINES, TASK_CATEGORIES } from "@griefbridge/shared";
import type { ActionItem, TaskCategory } from "@griefbridge/shared";
import Link from "next/link";
import { useApi, readApiError } from "@/lib/use-api";
import { localDateString, needsAttention } from "@/lib/dates";
import { useProfile } from "@/lib/use-profile";

export const dynamic = "force-dynamic";

type Timeline = "week1" | "month1" | "month3" | "month6" | "year1";

export default function TasksPage() {
  const api = useApi();
  const { profile, loaded: profileLoaded } = useProfile();
  const today = localDateString();
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [draftingTask, setDraftingTask] = useState<ActionItem | null>(null);
  const [tasks, setTasks] = useState<ActionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTimeline, setActiveTimeline] = useState<Timeline | "all">("all");
  const [activeCategory, setActiveCategory] = useState<TaskCategory | "all">("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api("/api/estate/tasks");
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        if (!cancelled) setTasks(data.tasks);
      } catch (err) {
        console.error("Failed to load tasks:", err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load your checklist.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const setCompleted = (id: string, completed: boolean) =>
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed } : t)));

  // Update immediately, save in the background, and undo if saving fails.
  const toggleTask = async (id: string) => {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    const next = !task.completed;
    setCompleted(id, next);
    setError(null);
    try {
      const response = await api(`/api/estate/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: next }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
    } catch (err) {
      console.error("Failed to save task:", err);
      setCompleted(id, !next);
      setError("Couldn't save that change. Please try again.");
    }
  };

  // Change a task's date, or pass null to go back to the suggested date. The server decides
  // the final date and where it came from, so we show what it sends back.
  const changeDueDate = async (id: string, dueDate: string | null) => {
    setError(null);
    try {
      const response = await api(`/api/estate/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...data.task } : t)));
    } catch (err) {
      console.error("Failed to save date:", err);
      setError("Couldn't save that date. Please try again.");
    }
  };

  const filtered = tasks.filter((t) => {
    if (activeTimeline !== "all" && t.timeline !== activeTimeline) return false;
    if (activeCategory !== "all" && t.category !== activeCategory) return false;
    if (attentionOnly && !needsAttention(t, today)) return false;
    return true;
  });
  const attentionCount = tasks.filter((t) => needsAttention(t, today)).length;
  const hasAnyDate = tasks.some((t) => t.dueDate);

  const completed = tasks.filter((t) => t.completed).length;
  const percent = tasks.length === 0 ? 0 : Math.round((completed / tasks.length) * 100);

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

      {/* Dates: offer to add the date of passing, or filter to what needs a look */}
      {profileLoaded && !profile?.dateOfPassing && !loading && (
        <div className="glass-card rounded-xl p-4 mb-6 text-sm text-muted-foreground">
          If you&apos;d like suggested dates for these tasks, you can share the date they passed.{" "}
          <Link
            href="/onboarding?edit=1"
            className="text-candle-400 hover:text-candle-300 underline-offset-2 hover:underline"
          >
            Add it
          </Link>
          . You can also set a date on any task yourself.
        </div>
      )}
      {hasAnyDate && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Button
            size="sm"
            variant={attentionOnly ? "default" : "outline"}
            onClick={() => setAttentionOnly((on) => !on)}
            className="text-xs"
            aria-pressed={attentionOnly}
          >
            Worth a look soon{attentionCount > 0 ? ` (${attentionCount})` : ""}
          </Button>
          <span className="text-xs text-muted-foreground">
            Dates are a guide, not a deadline you have to meet.
          </span>
        </div>
      )}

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

      {/* Category filter */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.25 }}
        className="flex flex-wrap gap-2 mb-6"
      >
        <Button
          size="sm"
          variant={activeCategory === "all" ? "default" : "outline"}
          onClick={() => setActiveCategory("all")}
          className="text-xs"
        >
          <Filter className="w-3 h-3 mr-1" />
          All categories
        </Button>
        {(Object.entries(TASK_CATEGORIES) as [TaskCategory, string][]).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={activeCategory === key ? "default" : "outline"}
            onClick={() => setActiveCategory(key)}
            className="text-xs"
          >
            {label}
          </Button>
        ))}
      </motion.div>

      {error && (
        <p role="alert" className="mb-4 text-sm text-red-300">
          {error}
        </p>
      )}

      {loading && (
        <p className="text-center py-16 text-muted-foreground">Gathering your checklist…</p>
      )}

      {/* Task list */}
      <div className="space-y-3">
        <AnimatePresence>
          {filtered
            .sort((a, b) => {
              const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
              const byPriority = priorityOrder[a.priority] - priorityOrder[b.priority];
              if (byPriority !== 0) return byPriority;
              // Within a priority, the sooner date comes first and tasks without a date come last.
              return (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31");
            })
            .map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={toggleTask}
                today={today}
                onDueDateChange={changeDueDate}
                onOpenDraft={setDraftingTask}
              />
            ))}
        </AnimatePresence>
      </div>

      {!loading && !error && filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <CheckSquare className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No tasks match the current filter.</p>
        </div>
      )}

      {/* The letter drafter, opened from a task */}
      <AnimatePresence>
        {draftingTask && (
          <LetterDrafter
            key={draftingTask.id}
            task={tasks.find((t) => t.id === draftingTask.id) ?? draftingTask}
            onClose={() => setDraftingTask(null)}
            onMarkComplete={async () => {
              const current = tasks.find((t) => t.id === draftingTask.id);
              if (current && !current.completed) await toggleTask(draftingTask.id);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
