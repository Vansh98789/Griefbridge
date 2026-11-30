"use client";

import { motion } from "framer-motion";
import { useUser } from "@clerk/nextjs";
import { Heart, FileText, BookOpen, CheckSquare, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useProfile } from "@/lib/use-profile";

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
  },
];

export default function DashboardPage() {
  const { user } = useUser();
  const { profile, loaded } = useProfile();
  const lovedOneName = profile?.lovedOneName ?? null;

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

      {/* Alert banner */}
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

      {/* Panels grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {panels.map((panel, i) => (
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
                    <p className="text-muted-foreground text-sm leading-relaxed mb-4">
                      {panel.description}
                    </p>
                    <span className={`text-sm font-medium ${panel.color} group-hover:underline`}>
                      {panel.cta} →
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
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
