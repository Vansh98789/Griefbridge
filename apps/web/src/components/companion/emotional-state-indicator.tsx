"use client";

import { cn } from "@/lib/utils";
import type { EmotionalContext } from "@griefbridge/shared";

interface EmotionalStateIndicatorProps {
  context: EmotionalContext;
}

const emotionConfig: Record<
  string,
  { label: string; color: string; bg: string; dot: string }
> = {
  grief: {
    label: "Grief space",
    color: "text-blue-300",
    bg: "bg-blue-500/10",
    dot: "bg-blue-400",
  },
  anger: {
    label: "Holding space",
    color: "text-red-300",
    bg: "bg-red-500/10",
    dot: "bg-red-400",
  },
  overwhelmed: {
    label: "Support mode",
    color: "text-orange-300",
    bg: "bg-orange-500/10",
    dot: "bg-orange-400",
  },
  calm: {
    label: "Calm presence",
    color: "text-green-300",
    bg: "bg-green-500/10",
    dot: "bg-green-400",
  },
  hopeful: {
    label: "Hopeful space",
    color: "text-candle-300",
    bg: "bg-candle-500/10",
    dot: "bg-candle-400",
  },
  neutral: {
    label: "Listening",
    color: "text-muted-foreground",
    bg: "bg-muted/50",
    dot: "bg-muted-foreground",
  },
};

const modeLabels: Record<string, string> = {
  support: "Emotional support",
  task: "Task guidance",
  memory: "Memory reflection",
};

export function EmotionalStateIndicator({ context }: EmotionalStateIndicatorProps) {
  const config = emotionConfig[context.detectedEmotion] ?? emotionConfig.neutral;

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border border-current/20",
        config.bg,
        config.color
      )}
    >
      <span
        className={cn(
          "w-1.5 h-1.5 rounded-full animate-pulse-soft",
          config.dot
        )}
      />
      {config.label}
    </div>
  );
}
