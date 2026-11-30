"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { CandleIcon } from "@/components/shared/candle-icon";
import { Button } from "@/components/ui/button";
import { ArrowRight, Heart, FileText, BookOpen, Shield } from "lucide-react";

export const dynamic = "force-dynamic";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Background particles */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {Array.from({ length: 20 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 rounded-full bg-candle-400/20"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.2, 0.6, 0.2],
            }}
            transition={{
              duration: 3 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 4,
            }}
          />
        ))}
      </div>

      {/* Nav */}
      <nav className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-6 border-b border-border/30">
        <div className="flex items-center gap-3">
          <CandleIcon className="w-8 h-8 text-candle-400 animate-flicker" />
          <span className="font-serif text-2xl gradient-text">GriefBridge</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/sign-in">
            <Button variant="ghost" size="sm">Sign In</Button>
          </Link>
          <Link href="/sign-up">
            <Button size="sm" className="bg-candle-500 hover:bg-candle-600 text-white">
              Get Started
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="max-w-4xl"
        >
          {/* Candle */}
          <motion.div
            className="flex justify-center mb-8 candle-flame"
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="text-8xl">🕯️</div>
          </motion.div>

          <h1 className="font-serif text-4xl sm:text-5xl md:text-7xl font-bold mb-6 leading-tight">
            You don&apos;t have to{" "}
            <span className="gradient-text italic">navigate this alone.</span>
          </h1>

          <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto mb-4 leading-relaxed">
            When someone you love passes, the world doesn&apos;t pause. You&apos;re
            handed grief and a mountain of paperwork at the same time.
          </p>

          <p className="text-lg text-muted-foreground/80 max-w-xl mx-auto mb-12">
            GriefBridge holds both. An AI companion that listens, an estate
            intelligence engine that handles the bureaucracy, and a memory vault
            that keeps them close.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link href="/sign-up">
              <Button
                size="lg"
                className="bg-candle-500 hover:bg-candle-600 text-white px-8 py-6 text-lg group"
              >
                Begin Your Journey
                <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
            <Link href="#how-it-works">
              <Button size="lg" variant="outline" className="px-8 py-6 text-lg border-border/50">
                See How It Works
              </Button>
            </Link>
          </div>
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-3xl w-full"
        >
          {[
            { number: "60M+", label: "families face this every year in the US" },
            { number: "$300/hr", label: "average estate attorney cost" },
            { number: "100+", label: "tasks required after a death" },
          ].map((stat) => (
            <div
              key={stat.number}
              className="glass-card rounded-2xl p-6 text-center"
            >
              <div className="text-3xl font-serif font-bold text-candle-400 mb-2">
                {stat.number}
              </div>
              <div className="text-sm text-muted-foreground">{stat.label}</div>
            </div>
          ))}
        </motion.div>
      </main>

      {/* Features */}
      <section id="how-it-works" className="relative z-10 px-6 py-24 max-w-6xl mx-auto w-full">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="font-serif text-4xl font-bold mb-4">
            Three pillars of support
          </h2>
          <p className="text-muted-foreground text-lg">
            Every aspect of loss, handled with care.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              icon: Heart,
              color: "text-candle-400",
              bg: "bg-candle-500/10",
              title: "The Companion",
              subtitle: "AI Grief Agent",
              description:
                "A conversational AI that adapts its tone to how you're feeling. It remembers your story, checks in daily, and gently guides you through grief — shifting from task-mode to support-mode when you need it most.",
            },
            {
              icon: FileText,
              color: "text-memorial-400",
              bg: "bg-memorial-500/10",
              title: "Estate Intelligence",
              subtitle: "Document AI Engine",
              description:
                "Upload any document — a will, insurance policy, or bank statement. The AI extracts, classifies, and builds a knowledge graph of the estate, generating a prioritized checklist with legal context and deadline alerts.",
            },
            {
              icon: BookOpen,
              color: "text-purple-400",
              bg: "bg-purple-500/10",
              title: "Memory Vault",
              subtitle: "Living Memorial",
              description:
                "Upload photos, voice memos, and videos. The AI builds a living memorial — a conversational space where you can hear what they might have said, grounded in what they left behind.",
            },
          ].map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15 }}
              className="glass-card rounded-2xl p-8 group hover:border-candle-400/30 transition-colors"
            >
              <div className={`inline-flex p-3 rounded-xl ${feature.bg} mb-6`}>
                <feature.icon className={`w-6 h-6 ${feature.color}`} />
              </div>
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                {feature.subtitle}
              </div>
              <h3 className="font-serif text-2xl font-semibold mb-4">
                {feature.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Privacy note */}
      <section className="relative z-10 px-6 pb-16 max-w-2xl mx-auto text-center">
        <div className="glass-card rounded-2xl p-8">
          <Shield className="w-8 h-8 text-candle-400 mx-auto mb-4" />
          <h3 className="font-serif text-xl mb-3">Your story stays yours</h3>
          <p className="text-muted-foreground text-sm leading-relaxed">
            You can download a copy of everything you share, or remove it all, at any time from
            Settings. To read your documents and reply to you, GriefBridge uses AI services, and
            once you sign in, Settings tells you plainly what goes to which service. Your grief
            is yours — we are only here to help you carry it.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-border/30 px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <CandleIcon className="w-4 h-4 text-candle-400" />
          <span>GriefBridge — Built for Kiroween 2026</span>
        </div>
        <span>Made with 🕯️ using Kiro</span>
      </footer>
    </div>
  );
}
