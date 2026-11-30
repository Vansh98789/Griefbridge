import { CandleIcon } from "@/components/shared/candle-icon";

/** Shown while a page is being prepared. */
export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center py-24 gap-4">
      <CandleIcon className="w-8 h-8 text-candle-400 animate-flicker" />
      <p className="text-sm text-muted-foreground">One moment…</p>
    </div>
  );
}
