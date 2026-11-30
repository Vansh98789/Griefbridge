"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CandleIcon } from "@/components/shared/candle-icon";

/** Shown when a page fails to load. Calm, no technical detail, and a way to try again. */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Page failed to load:", error);
  }, [error]);

  return (
    <div className="max-w-md mx-auto text-center py-20">
      <CandleIcon className="w-10 h-10 text-candle-400 mx-auto mb-6 animate-flicker" />
      <h1 className="font-serif text-2xl font-semibold mb-3">Something didn&apos;t load</h1>
      <p className="text-muted-foreground text-sm leading-relaxed mb-8">
        That&apos;s on our side, not yours. Everything you&apos;ve saved is still here. You can try
        again now, or come back whenever you&apos;re ready.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={reset} className="bg-candle-500 hover:bg-candle-600 text-white">
          Try again
        </Button>
        <Link href="/dashboard">
          <Button variant="outline">Back to the dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
