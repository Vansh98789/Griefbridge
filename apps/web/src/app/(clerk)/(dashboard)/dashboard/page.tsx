"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useUser } from "@clerk/nextjs";
import { Heart, FileText, BookOpen, CheckSquare, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { describeDue, localDateString, type DueTone } from "@/lib/dates";
import { readApiError, useApi } from "@/lib/use-api";
import { useProfile } from "@/lib/use-profile";
import type { DashboardSummary } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

const panels = [
  {
    href: "/companion",
    icon: Heart,
    color: "text-candle-400",
    bg: "bg-candle-500/10",
    border: "hover:border-candle-400/40",
    title: "The Companion",
    description: "Talk to your AI grief companion. It remembers, it listens, it helps.",
    cta: "Open Companion",
    emoji: "🤍",
    stat: () => null,
  },
  {
    href: "/estate",
    icon: FileText,
    color: "text-memorial-400",
    bg: "bg-memorial-500/10",
    border: "hover:border-memorial-400/40",
    title: "Estate Intelligence",
    description: "Upload documents and let AI build your estate roadmap.",
    cta: "Open Estate",
    emoji: "📋",
    stat: (s: DashboardSummary) =>
      s.documents > 0 ? `${s.documents} ${s.documents === 1 ? "document" : "documents"} uploaded` : null,
  },
  {
    href: "/vault",
    icon: BookOpen,
    color: "text-purple-400",
    bg: "bg-purple-500/10",
    border: "hover:border-purple-400/40",
    title: "Memory Vault",
    description: "Preserve their story. Talk to their memory.",
    cta: "Open Vault",
    emoji: "📷",
    stat: (s: DashboardSummary) =>
      s.memories > 0 ? `${s.memories} ${s.memories === 1 ? "memory" : "memories"} kept` : null,
  },
  {
    href: "/tasks",
    icon: CheckSquare,
    color: "text-green-400",
    bg: "bg-green-500/10",
    border: "hover:border-green-400/40",
    title: "Task Checklist",
    description: "Your prioritized list of what needs to happen, and when.",
    cta: "View Tasks",
    emoji: "✅",
    stat: (s: DashboardSummary) =>
      s.tasks.total > 0 ? `${s.tasks.completed} of ${s.tasks.total} done` : null,
  },
];

const toneClass: Record<DueTone, string> = {
  none: "text-muted-foreground",
  normal: "text-muted-foreground",
  soon: "text-candle-300",
  past: "text-orange-300",
};

export default function DashboardPage() {
  const { user } = useUser();
  const api = useApi();
  const { profile, loaded } = useProfile();
  const lovedOneName = profile?.lovedOneName ?? null;
  const today = localDateString();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api(`/api/dashboard/summary?today=${localDateString()}`);
        if (!response.ok) throw new Error(await readApiError(response));
        const data = await response.json();
        if (!cancelled) setSummary(data);
      } catch (err) {
        // The panels still work without the numbers.
        console.error("Failed to load the dashboard summary:", err);
        if (!cancelled) setSummaryFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const percent =
    summary && summary.tasks.total > 0
      ? Math.round((summary.tasks.completed / summary.tasks.total) * 100)
      : 0;
  const lookSoon = summary ? summary.tasks.overdue + summary.tasks.dueSoon : 0;
  const topAlert = summary?.alerts.top[0];

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-10"
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl animate-flicker">🕯️</span>
          <h1 className="font-serif text-3xl font-semibold">
            Hello, {user?.firstName ?? "friend"}
          </h1>
        </div>
        <p className="text-muted-foreground text-lg">
          GriefBridge is here with you. Take things one step at a time.
        </p>
        {loaded && (
          <p className="text-sm text-muted-foreground/80 mt-3">
            {lovedOneName ? (
              <>
                Remembering <span className="text-candle-300">{lovedOneName}</span>.{" "}
              </>
            ) : (
              <>You can tell us who you lost, so the companion can speak with more care. </>
            )}
            <Link
              href="/onboarding?edit=1"
              className="text-candle-400 hover:text-candle-300 underline-offset-2 hover:underline"
            >
              {profile ? "Edit these details" : "Add details"}
            </Link>
          </p>
        )}
      </motion.div>

      {/* Something worth a look: the most important alert, or a nudge to begin */}
      {summary && summary.documents === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card rounded-xl p-4 mb-8 flex items-start gap-3 border-orange-500/30"
        >
          <AlertTriangle className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-orange-300">
              Upload your first document to get started
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              GriefBridge will analyze it and build your personalized estate checklist with deadlines.
            </p>
          </div>
          <Link
            href="/estate"
            className="ml-auto text-xs text-candle-400 hover:text-candle-300 whitespace-nowrap"
          >
            Upload now →
          </Link>
        </motion.div>
      )}
      {summary && topAlert && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card rounded-xl p-4 mb-8 flex items-start gap-3 border-orange-500/30"
        >
          <AlertTriangle className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-orange-300">{topAlert.description}</p>
            {topAlert.suggestedAction && (
              <p className="text-xs text-muted-foreground mt-0.5">{topAlert.suggestedAction}</p>
            )}
            {summary.alerts.count > 1 && (
              <p className="text-xs text-muted-foreground/70 mt-1">
                and {summary.alerts.count - 1} more {summary.alerts.count - 1 === 1 ? "note" : "notes"} on your documents
              </p>
            )}
          </div>
          <Link
            href="/estate"
            className="ml-auto text-xs text-candle-400 hover:text-candle-300 whitespace-nowrap"
          >
            Take a look →
          </Link>
        </motion.div>
      )}

      {/* Progress and what's next */}
      {summary && summary.tasks.total > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="glass-card rounded-2xl p-6 mb-8"
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif text-lg font-semibold">Where things stand</h2>
            <Link href="/tasks" className="text-xs text-candle-400 hover:text-candle-300">
              All tasks →
            </Link>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-candle-500 to-green-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.8, delay: 0.3 }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            {summary.tasks.completed} of {summary.tasks.total} tasks done
            {lookSoon > 0 && ` · ${lookSoon} ${lookSoon === 1 ? "is" : "are"} worth a look soon`}
          </p>

          {summary.nextUp.length > 0 && (
            <div className="mt-5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                When you&apos;re ready
              </p>
              <ul className="space-y-2">
                {summary.nextUp.map((task) => {
                  const due = describeDue(task, today);
                  return (
                    <li key={task.id}>
                      <Link
                        href="/tasks"
                        className="block rounded-lg px-3 py-2 hover:bg-muted/30 transition-colors"
                      >
                        <p className="text-sm">{task.title}</p>
                        {due.text && (
                          <p className={cn("text-xs mt-0.5", toneClass[due.tone])}>{due.text}</p>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </motion.div>
      )}
      {summaryFailed && (
        <p className="text-xs text-muted-foreground mb-6">
          Couldn&apos;t load your progress just now. Everything below still works.
        </p>
      )}

      {/* Panels grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {panels.map((panel, i) => {
          const stat = summary ? panel.stat(summary) : null;
          return (
            <motion.div
              key={panel.href}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.1 }}
            >
              <Link href={panel.href}>
                <div
                  className={`glass-card rounded-2xl p-7 h-full cursor-pointer transition-all duration-200 ${panel.border} group hover:bg-card/80`}
                >
                  <div className="flex items-start gap-4">
                    <div className={`p-3 rounded-xl ${panel.bg} shrink-0`}>
                      <panel.icon className={`w-6 h-6 ${panel.color}`} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xl">{panel.emoji}</span>
                        <h3 className="font-serif text-xl font-semibold">{panel.title}</h3>
                      </div>
                      <p className="text-muted-foreground text-sm leading-relaxed mb-2">
                        {panel.description}
                      </p>
                      {stat && <p className="text-xs text-muted-foreground/80 mb-3">{stat}</p>}
                      <span className={`text-sm font-medium ${panel.color} group-hover:underline`}>
                        {panel.cta} →
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      {/* Daily quote */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="mt-10 text-center py-8"
      >
        <p className="font-serif text-lg italic text-muted-foreground">
          &ldquo;Grief is the price we pay for love.&rdquo;
        </p>
        <p className="text-sm text-muted-foreground/60 mt-2">— Queen Elizabeth II</p>
      </motion.div>
    </div>
  );
}
