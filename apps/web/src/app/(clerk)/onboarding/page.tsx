"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { RELATIONSHIPS } from "@griefbridge/shared";
import type { Profile, Relationship } from "@griefbridge/shared";
import { localDateString } from "@/lib/dates";
import { useProfile } from "@/lib/use-profile";

export const dynamic = "force-dynamic";

const INPUT_CLASS =
  "w-full bg-card border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-candle-400/50";

export default function OnboardingPage() {
  const router = useRouter();
  const editing = useSearchParams().get("edit") === "1";
  const { profile, loaded, save } = useProfile();

  const [step, setStep] = useState(editing ? 1 : 0);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState<Relationship | "">("");
  const [dateOfPassing, setDateOfPassing] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // When coming back to edit, fill the form with what was saved.
  useEffect(() => {
    if (!profile) return;
    setName(profile.lovedOneName ?? "");
    setRelationship(profile.relationship ?? "");
    setDateOfPassing(profile.dateOfPassing ?? "");
  }, [profile]);

  const steps = [
    {
      title: "We're here with you.",
      body: "GriefBridge was built for this moment — when you're holding grief and paperwork at the same time, with no roadmap.\n\nWe'll help you with both. At your pace.",
      cta: "Continue",
    },
    {
      title: "Who did you lose?",
      body: "Everything here is optional. If you share it, the companion can speak with more care, and we can set realistic deadlines. You can change it any time.",
      cta: editing ? "Save" : "Continue",
    },
    {
      title: "You're not alone.",
      body: "GriefBridge will help you work through the estate tasks one by one, and keep their memory close.\n\nWhenever you're ready, we can begin.",
      cta: "Open GriefBridge",
    },
  ];

  const current = steps[step];
  const hasAnswers = Boolean(name.trim() || relationship || dateOfPassing);

  const handleNext = async () => {
    if (step === 1) {
      // Save what was shared. If saving fails, say so once, then let them carry on.
      const nothingToClear = !hasAnswers && !profile;
      if (!nothingToClear && !(saveError && !editing)) {
        setSaving(true);
        setSaveError(null);
        try {
          const next: Profile = {
            lovedOneName: name.trim() || null,
            relationship: relationship || null,
            dateOfPassing: dateOfPassing || null,
          };
          await save(next);
        } catch (err) {
          setSaveError(
            err instanceof Error
              ? `${err.message} ${editing ? "" : "You can continue and add it later."}`.trim()
              : "We couldn't save that just now."
          );
          setSaving(false);
          return;
        }
        setSaving(false);
      }
      if (editing) {
        router.push("/dashboard");
        return;
      }
    }

    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      router.push("/dashboard");
    }
  };

  // While the saved profile loads in edit mode, avoid showing an empty form that then jumps.
  if (editing && !loaded) {
    return <div className="min-h-screen bg-background" aria-busy="true" />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-6">
      <motion.div
        key={step}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -24 }}
        transition={{ duration: 0.5 }}
        className="max-w-lg w-full text-center"
      >
        <div className="text-6xl mb-8 animate-float">🕯️</div>

        <h1 className="font-serif text-3xl md:text-4xl font-semibold mb-6 leading-tight">
          {current.title}
        </h1>

        <p className="text-muted-foreground text-lg leading-relaxed mb-8 whitespace-pre-line">
          {current.body}
        </p>

        {step === 1 && (
          <div className="space-y-4 mb-8 text-left">
            <div>
              <label htmlFor="loved-one-name" className="block text-sm font-medium mb-2 text-muted-foreground">
                Their name
              </label>
              <input
                id="loved-one-name"
                type="text"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Margaret"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="relationship" className="block text-sm font-medium mb-2 text-muted-foreground">
                Who they were to you
              </label>
              <select
                id="relationship"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as Relationship | "")}
                className={INPUT_CLASS}
              >
                <option value="">Select...</option>
                {(Object.entries(RELATIONSHIPS) as [Relationship, string][]).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="date-of-passing" className="block text-sm font-medium mb-2 text-muted-foreground">
                The date they passed
              </label>
              <input
                id="date-of-passing"
                type="date"
                value={dateOfPassing}
                max={localDateString()}
                onChange={(e) => setDateOfPassing(e.target.value)}
                className={INPUT_CLASS}
              />
              <p className="text-xs text-muted-foreground/70 mt-1.5">
                Only if you&apos;d like to. It lets us suggest real dates for the tasks that have deadlines.
              </p>
            </div>
            {saveError && (
              <p role="alert" className="text-sm text-red-300">
                {saveError}
              </p>
            )}
          </div>
        )}

        <Button
          onClick={handleNext}
          disabled={saving}
          size="lg"
          className="bg-candle-500 hover:bg-candle-600 text-white px-8 group"
        >
          {saving ? "Saving…" : current.cta}
          <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </Button>

        {editing && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Back to GriefBridge
            </button>
          </div>
        )}

        {/* Step dots */}
        {!editing && (
          <div className="flex justify-center gap-2 mt-8">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all ${
                  i === step ? "bg-candle-400 w-6" : "bg-muted"
                }`}
              />
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
