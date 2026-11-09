"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Heart, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");

  const steps = [
    {
      title: "We're here with you.",
      body: "GriefBridge was built for this moment — when you're holding grief and paperwork at the same time, with no roadmap.\n\nWe'll help you with both. At your pace.",
      cta: "Continue",
    },
    {
      title: "Who did you lose?",
      body: "This helps us personalize the companion and estate intelligence for you. You can change this any time.",
      cta: "Continue",
    },
    {
      title: "You're not alone.",
      body: "GriefBridge will check in with you, help you work through the estate tasks one by one, and keep their memory close.\n\nWhenever you're ready, we can begin.",
      cta: "Open GriefBridge",
    },
  ];

  const current = steps[step];

  const handleNext = () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      router.push("/dashboard");
    }
  };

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
              <label className="block text-sm font-medium mb-2 text-muted-foreground">
                Their name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Margaret"
                className="w-full bg-card border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-candle-400/50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-muted-foreground">
                Your relationship
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full bg-card border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-candle-400/50"
              >
                <option value="">Select...</option>
                <option value="parent">Parent</option>
                <option value="spouse">Spouse / Partner</option>
                <option value="child">Child</option>
                <option value="sibling">Sibling</option>
                <option value="grandparent">Grandparent</option>
                <option value="friend">Friend</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
        )}

        <Button
          onClick={handleNext}
          size="lg"
          className="bg-candle-500 hover:bg-candle-600 text-white px-8 group"
        >
          {current.cta}
          <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </Button>

        {/* Step dots */}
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
      </motion.div>
    </div>
  );
}
